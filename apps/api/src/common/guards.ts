import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { IS_PUBLIC_KEY, MIN_ROLE_KEY } from './decorators';
import { ACCESS_COOKIE, AuthedRequest, AuthUser, hasRoleAtLeast } from './types';

export interface AccessPayload {
  sub: string;
  role: Role;
  typ: 'access';
}

/** Memverifikasi JWT dari cookie httpOnly lalu memuat ulang user dari DB (role & status ban selalu terbaru). */
export async function resolveUserFromToken(
  token: string | undefined,
  jwt: JwtService,
  prisma: PrismaService,
): Promise<AuthUser | null> {
  if (!token) return null;
  let payload: AccessPayload;
  try {
    payload = await jwt.verifyAsync<AccessPayload>(token, { secret: process.env.JWT_ACCESS_SECRET });
  } catch {
    return null;
  }
  if (payload.typ !== 'access') return null;
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user || user.isBanned) return null;
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    xp: user.xp,
    learningXp: user.learningXp,
    competitionXp: user.competitionXp,
    totalXp: user.totalXp,
    avatarUrl: user.avatarUrl,
  };
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [ctx.getHandler(), ctx.getClass()]);
    const user = await resolveUserFromToken(req.cookies?.[ACCESS_COOKIE], this.jwt, this.prisma);
    if (user) req.user = user;
    if (isPublic) return true;
    if (!user) throw new UnauthorizedException('Sesi tidak valid atau kedaluwarsa');
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    if (ctx.getType() !== 'http') return true;
    const min = this.reflector.getAllAndOverride<Role>(MIN_ROLE_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!min) return true;
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) throw new UnauthorizedException();
    if (!hasRoleAtLeast(user.role, min)) throw new ForbiddenException(`Butuh role minimal ${min}`);
    return true;
  }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Proteksi CSRF untuk autentikasi berbasis cookie:
 * setiap request yang mengubah state wajib membawa Origin/Referer dari WEB_ORIGIN.
 * (Dilapisi juga oleh cookie SameSite=Lax.)
 */
@Injectable()
export class OriginGuard implements CanActivate {
  private readonly allowed = new Set(
    (process.env.WEB_ORIGIN ?? 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean),
  );

  canActivate(ctx: ExecutionContext): boolean {
    if (ctx.getType() !== 'http') return true;
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (SAFE_METHODS.has(req.method)) return true;
    const origin = (req.headers.origin as string | undefined) ?? this.originFromReferer(req.headers.referer);
    if (!origin || !this.allowed.has(origin.replace(/\/$/, ''))) {
      throw new ForbiddenException('Origin tidak diizinkan (CSRF protection)');
    }
    return true;
  }

  private originFromReferer(referer?: string): string | undefined {
    if (!referer) return undefined;
    try {
      return new URL(referer).origin;
    } catch {
      return undefined;
    }
  }
}
