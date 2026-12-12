import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Logger,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import type { Request, Response } from 'express';
import { ClientIp, CurrentUser, Public } from '../common/decorators';
import { rankFor } from '../common/rank.util';
import { AuthUser, REFRESH_COOKIE } from '../common/types';
import { devLoginEnabled, googleConfigured } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthService } from './auth.service';
import { GoogleOAuthClient } from './google-oauth.client';

const OAUTH_COOKIE = 'ctl_oauth';

class DevLoginDto {
  @IsString()
  @MaxLength(40)
  @Matches(/^[a-z0-9_]+$/)
  username!: string;
}

class RegisterDto {
  @IsString()
  @MinLength(3)
  @MaxLength(30)
  @Matches(/^[a-z0-9_]+$/, { message: 'Username hanya boleh huruf kecil, angka, dan underscore' })
  username!: string;

  @IsString()
  @MinLength(8, { message: 'Password minimal 8 karakter' })
  @MaxLength(100)
  password!: string;
}

class PasswordLoginDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  identifier!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  password!: string;
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly auth: AuthService,
    private readonly google: GoogleOAuthClient,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Public()
  @Get('providers')
  providers() {
    return { google: googleConfigured(), devLogin: devLoginEnabled() };
  }

  @Public()
  @Get('me')
  me(@CurrentUser() user?: AuthUser) {
    if (!user) return { user: null };
    return { user: { ...user, rank: rankFor(user.totalXp) } };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('google')
  googleStart(@Res() res: Response) {
    if (!googleConfigured()) throw new BadRequestException('Google OAuth belum dikonfigurasi (GOOGLE_CLIENT_ID/SECRET)');
    const { verifier, challenge, state } = this.google.createPkce();
    res.cookie(OAUTH_COOKIE, JSON.stringify({ state, verifier }), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/auth/google',
      maxAge: 10 * 60 * 1000,
    });
    return res.redirect(this.google.buildAuthUrl(state, challenge));
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Req() req: Request,
    @Res() res: Response,
    @ClientIp() ip: string,
  ) {
    const web = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',')[0];
    const fail = (reason: string) => res.redirect(`${web}/login?error=${encodeURIComponent(reason)}`);
    let stored: { state?: string; verifier?: string } = {};
    try {
      stored = JSON.parse(req.cookies?.[OAUTH_COOKIE] ?? '{}');
    } catch {
      stored = {};
    }
    res.clearCookie(OAUTH_COOKIE, { path: '/api/auth/google' });
    if (error) return fail('Login Google dibatalkan');
    if (!code || !state || !stored.state || state !== stored.state || !stored.verifier) {
      await this.audit.log({ action: 'auth.oauth_state_mismatch', ip });
      return fail('State OAuth tidak valid');
    }
    try {
      const profile = await this.google.exchangeCode(code, stored.verifier);
      const user = await this.auth.upsertGoogleUser(profile);
      await this.auth.startSession(user, res, { ip, userAgent: req.headers['user-agent'] });
      await this.audit.log({ actorId: user.id, action: 'auth.login_google', ip });
      return res.redirect(`${web}/dashboard`);
    } catch (e) {
      this.logger.warn(`OAuth gagal: ${(e as Error).message}`);
      return fail((e as Error).message.includes('diblokir') ? (e as Error).message : 'Login Google gagal');
    }
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('register')
  @HttpCode(201)
  async register(@Body() dto: RegisterDto, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    const username = dto.username.trim().toLowerCase();
    const email = `${username}@local.cartlyn.ctf`;
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ username }, { email }] },
      select: { username: true },
    });
    if (existing) {
      throw new ConflictException('Username sudah dipakai');
    }

    const user = await this.prisma.user.create({
      data: {
        email,
        username,
        displayName: username,
        passwordHash: hashPassword(dto.password),
        lastLoginAt: new Date(),
      },
    });
    await this.auth.startSession(user, res, { ip, userAgent: req.headers['user-agent'] });
    await this.audit.log({ actorId: user.id, action: 'auth.register', ip });
    return { ok: true, username: user.username, role: user.role };
  }

  @Public()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: PasswordLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    const identifier = dto.identifier.trim().toLowerCase();
    const user = await this.prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { username: identifier }] },
    });
    if (!user || !user.passwordHash || !verifyPassword(dto.password, user.passwordHash)) {
      throw new UnauthorizedException('Email/username atau password salah');
    }
    if (user.isBanned) throw new ForbiddenException('Akun diblokir');
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.auth.startSession(user, res, { ip, userAgent: req.headers['user-agent'] });
    await this.audit.log({ actorId: user.id, action: 'auth.login_password', ip });
    return { ok: true, username: user.username, role: user.role };
  }

  /** Daftar akun seed untuk login development. Hanya aktif jika DEV_LOGIN_ENABLED=true & bukan production. */
  @Public()
  @Get('dev/users')
  async devUsers() {
    if (!devLoginEnabled()) throw new NotFoundException();
    return this.prisma.user.findMany({
      where: { isBanned: false },
      select: { username: true, displayName: true, role: true, xp: true },
      orderBy: [{ role: 'desc' }, { username: 'asc' }],
      take: 20,
    });
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('dev/login')
  @HttpCode(200)
  async devLogin(@Body() dto: DevLoginDto, @Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    if (!devLoginEnabled()) throw new NotFoundException();
    const user = await this.prisma.user.findUnique({ where: { username: dto.username } });
    if (!user) throw new NotFoundException('User tidak ditemukan');
    if (user.isBanned) throw new ForbiddenException('Akun diblokir');
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await this.auth.startSession(user, res, { ip, userAgent: req.headers['user-agent'] });
    await this.audit.log({ actorId: user.id, action: 'auth.login_dev', ip });
    return { ok: true, username: user.username, role: user.role };
  }

  @Public()
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response, @ClientIp() ip: string) {
    const user = await this.auth.refresh(req.cookies?.[REFRESH_COOKIE], res, { ip, userAgent: req.headers['user-agent'] });
    return { ok: true, username: user.username };
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(req.cookies?.[REFRESH_COOKIE], res);
    return { ok: true };
  }
}
