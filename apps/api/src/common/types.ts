import { Role } from '@prisma/client';
import type { Request } from 'express';

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  displayName: string;
  role: Role;
  xp: number; // practice XP
  learningXp: number;
  competitionXp: number;
  totalXp: number;
  avatarUrl: string | null;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

export const ROLE_WEIGHT: Record<Role, number> = {
  USER: 0,
  CREATOR: 1,
  MODERATOR: 2,
  ADMIN: 3,
};

export function hasRoleAtLeast(role: Role, min: Role): boolean {
  return ROLE_WEIGHT[role] >= ROLE_WEIGHT[min];
}

export const ACCESS_COOKIE = 'ctl_at';
export const REFRESH_COOKIE = 'ctl_rt';
