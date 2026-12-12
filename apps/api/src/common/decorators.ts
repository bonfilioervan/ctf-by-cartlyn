import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';
import { AuthUser } from './types';

export const IS_PUBLIC_KEY = 'isPublic';
/** Endpoint boleh diakses tanpa login (user tetap di-attach jika ada cookie valid). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const MIN_ROLE_KEY = 'minRole';
/** Role minimum (hierarki USER < CREATOR < MODERATOR < ADMIN). */
export const MinRole = (role: Role) => SetMetadata(MIN_ROLE_KEY, role);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser | undefined => {
  const req = ctx.switchToHttp().getRequest();
  return req.user;
});

export const ClientIp = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest();
  return (req.ip || req.socket?.remoteAddress || 'unknown').toString().slice(0, 64);
});
