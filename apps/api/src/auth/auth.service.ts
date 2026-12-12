import { Injectable, UnauthorizedException, ForbiddenException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role, User } from '@prisma/client';
import type { CookieOptions, Response } from 'express';
import { randomToken, sha256 } from '../common/crypto.util';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '../common/types';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { GoogleProfile } from './google-oauth.client';
import { randomUUID } from 'crypto';

export const ACCESS_TTL_SEC = 15 * 60;
export const REFRESH_TTL_SEC = 7 * 24 * 60 * 60;

export interface ClientMeta {
  ip?: string;
  userAgent?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  private baseCookie(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    };
  }

  async signAccess(user: Pick<User, 'id' | 'role'>): Promise<string> {
    return this.jwt.signAsync(
      { sub: user.id, role: user.role, typ: 'access' },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: ACCESS_TTL_SEC },
    );
  }

  /** Membuat sesi baru (refresh token acak, hanya hash-nya yang disimpan) dan menulis cookie. */
  async startSession(user: User, res: Response, meta: ClientMeta, familyId: string = randomUUID()) {
    const raw = randomToken(48);
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        tokenHash: sha256(raw),
        familyId,
        ip: meta.ip?.slice(0, 64),
        userAgent: meta.userAgent?.slice(0, 255),
        expiresAt: new Date(Date.now() + REFRESH_TTL_SEC * 1000),
      },
    });
    await this.writeCookies(res, await this.signAccess(user), raw);
    return session;
  }

  async writeCookies(res: Response, access: string, refresh: string) {
    res.cookie(ACCESS_COOKIE, access, { ...this.baseCookie(), path: '/', maxAge: ACCESS_TTL_SEC * 1000 });
    res.cookie(REFRESH_COOKIE, refresh, { ...this.baseCookie(), path: '/api/auth', maxAge: REFRESH_TTL_SEC * 1000 });
  }

  clearCookies(res: Response) {
    res.clearCookie(ACCESS_COOKIE, { ...this.baseCookie(), path: '/' });
    res.clearCookie(REFRESH_COOKIE, { ...this.baseCookie(), path: '/api/auth' });
  }

  /**
   * Rotasi refresh token dengan deteksi reuse: bila token yang sudah dirotasi dipakai lagi,
   * seluruh family sesi dicabut (indikasi token dicuri).
   */
  async refresh(raw: string | undefined, res: Response, meta: ClientMeta) {
    if (!raw) throw new UnauthorizedException('Refresh token tidak ada');
    const session = await this.prisma.session.findUnique({ where: { tokenHash: sha256(raw) }, include: { user: true } });
    if (!session) throw new UnauthorizedException('Refresh token tidak dikenal');
    if (session.revokedAt) {
      await this.prisma.session.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.log({ actorId: session.userId, action: 'auth.refresh_reuse_detected', ip: meta.ip });
      this.clearCookies(res);
      throw new UnauthorizedException('Sesi dicabut karena refresh token dipakai ulang');
    }
    if (session.expiresAt < new Date() || session.user.isBanned) {
      this.clearCookies(res);
      throw new UnauthorizedException('Sesi kedaluwarsa');
    }
    const next = await this.startSession(session.user, res, meta, session.familyId);
    await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: new Date(), replacedBy: next.id } });
    return session.user;
  }

  async logout(raw: string | undefined, res: Response) {
    if (raw) {
      await this.prisma.session.updateMany({
        where: { tokenHash: sha256(raw), revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    this.clearCookies(res);
  }

  async revokeAllSessions(userId: string) {
    await this.prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  private async uniqueUsername(email: string): Promise<string> {
    const base = (email.split('@')[0] || 'hacker').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'hacker';
    let candidate = base;
    for (let i = 0; i < 50; i++) {
      const exists = await this.prisma.user.findUnique({ where: { username: candidate } });
      if (!exists) return candidate;
      candidate = `${base}${Math.floor(Math.random() * 9000 + 1000)}`;
    }
    return `${base}${Date.now().toString(36)}`;
  }

  async upsertGoogleUser(profile: GoogleProfile): Promise<User> {
    if (!profile.emailVerified) throw new ForbiddenException('Email Google belum terverifikasi');
    const adminEmails = (process.env.ADMIN_EMAILS ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    const existing =
      (await this.prisma.user.findUnique({ where: { googleId: profile.sub } })) ??
      (await this.prisma.user.findUnique({ where: { email: profile.email } }));

    if (existing) {
      if (existing.isBanned) throw new ForbiddenException(`Akun diblokir: ${existing.banReason ?? '-'}`);
      return this.prisma.user.update({
        where: { id: existing.id },
        data: {
          googleId: profile.sub,
          avatarUrl: profile.picture ?? existing.avatarUrl,
          lastLoginAt: new Date(),
          role: adminEmails.includes(profile.email) ? Role.ADMIN : existing.role,
        },
      });
    }
    return this.prisma.user.create({
      data: {
        email: profile.email,
        googleId: profile.sub,
        username: await this.uniqueUsername(profile.email),
        displayName: profile.name.slice(0, 60),
        avatarUrl: profile.picture,
        role: adminEmails.includes(profile.email) ? Role.ADMIN : Role.USER,
        lastLoginAt: new Date(),
      },
    });
  }
}
