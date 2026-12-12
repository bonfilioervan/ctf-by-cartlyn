import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@prisma/client';
import { OriginGuard, RolesGuard } from './guards';
import { hasRoleAtLeast } from './types';

function ctx(req: Record<string, unknown>): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => () => undefined,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('OriginGuard (CSRF)', () => {
  beforeAll(() => {
    process.env.WEB_ORIGIN = 'http://localhost:3000';
  });
  const guard = () => new OriginGuard();

  it('GET selalu diizinkan', () => {
    expect(guard().canActivate(ctx({ method: 'GET', headers: {} }))).toBe(true);
  });
  it('POST dengan Origin valid diizinkan', () => {
    expect(guard().canActivate(ctx({ method: 'POST', headers: { origin: 'http://localhost:3000' } }))).toBe(true);
  });
  it('POST dengan Referer valid diizinkan', () => {
    expect(guard().canActivate(ctx({ method: 'DELETE', headers: { referer: 'http://localhost:3000/labs' } }))).toBe(true);
  });
  it('POST tanpa Origin / Origin asing ditolak', () => {
    expect(() => guard().canActivate(ctx({ method: 'POST', headers: {} }))).toThrow(ForbiddenException);
    expect(() => guard().canActivate(ctx({ method: 'POST', headers: { origin: 'https://evil.example' } }))).toThrow(ForbiddenException);
    expect(() => guard().canActivate(ctx({ method: 'PUT', headers: { origin: 'http://localhost:3000.evil.example' } }))).toThrow(ForbiddenException);
  });
});

describe('RolesGuard & hierarki role', () => {
  it('hierarki USER < CREATOR < MODERATOR < ADMIN', () => {
    expect(hasRoleAtLeast(Role.ADMIN, Role.MODERATOR)).toBe(true);
    expect(hasRoleAtLeast(Role.CREATOR, Role.MODERATOR)).toBe(false);
    expect(hasRoleAtLeast(Role.USER, Role.USER)).toBe(true);
  });

  it('menolak role di bawah minimum', () => {
    const reflector = { getAllAndOverride: () => Role.MODERATOR } as unknown as Reflector;
    const g = new RolesGuard(reflector);
    expect(() => g.canActivate(ctx({ user: { role: Role.CREATOR } }))).toThrow(ForbiddenException);
    expect(g.canActivate(ctx({ user: { role: Role.ADMIN } }))).toBe(true);
  });

  it('tanpa metadata role → lolos', () => {
    const reflector = { getAllAndOverride: () => undefined } as unknown as Reflector;
    expect(new RolesGuard(reflector).canActivate(ctx({}))).toBe(true);
  });
});
