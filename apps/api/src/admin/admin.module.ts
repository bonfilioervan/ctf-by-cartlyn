import { BadRequestException, Body, Controller, Get, Injectable, Module, NotFoundException, Param, Patch, Query } from '@nestjs/common';
import { ChallengeStatus, LabStatus, ReportStatus, Role } from '@prisma/client';
import { IsEnum } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { ClientIp, CurrentUser, MinRole } from '../common/decorators';
import { rankFor } from '../common/rank.util';
import { AuthUser } from '../common/types';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';

class RoleDto {
  @IsEnum(Role)
  role!: Role;
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
  ) {}

  async stats() {
    const dayAgo = new Date(Date.now() - 86400_000);
    const [users, byRole, banned, challengesByStatus, solves24, subs24, wrong24, labsActive, labsTotal, openReports, pending, comps, posts, warnings7d, certificates, feedbackCount] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
        this.prisma.user.count({ where: { isBanned: true } }),
        this.prisma.challenge.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.solve.count({ where: { createdAt: { gte: dayAgo } } }),
        this.prisma.submission.count({ where: { createdAt: { gte: dayAgo } } }),
        this.prisma.submission.count({ where: { createdAt: { gte: dayAgo }, correct: false } }),
        this.prisma.labInstance.count({ where: { status: { in: [LabStatus.RUNNING, LabStatus.STARTING] } } }),
        this.prisma.labInstance.count(),
        this.prisma.report.count({ where: { status: ReportStatus.OPEN } }),
        this.prisma.challenge.count({ where: { status: ChallengeStatus.PENDING_REVIEW } }),
        this.prisma.competition.count(),
        this.prisma.post.count(),
        this.prisma.warning.count({ where: { createdAt: { gte: new Date(Date.now() - 7 * 86400_000) } } }),
        this.prisma.certificate.count(),
        this.prisma.feedback.count(),
      ]);
    // Seri 14 hari: solve & user baru per hari.
    const since = new Date(Date.now() - 13 * 86400_000);
    since.setUTCHours(0, 0, 0, 0);
    const [solveRows, userRows] = await Promise.all([
      this.prisma.solve.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
      this.prisma.user.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } }),
    ]);
    const days: { date: string; solves: number; signups: number }[] = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date(since.getTime() + i * 86400_000);
      days.push({ date: d.toISOString().slice(0, 10), solves: 0, signups: 0 });
    }
    const idx = (d: Date) => Math.floor((d.getTime() - since.getTime()) / 86400_000);
    solveRows.forEach((r) => days[idx(r.createdAt)] && days[idx(r.createdAt)].solves++);
    userRows.forEach((r) => days[idx(r.createdAt)] && days[idx(r.createdAt)].signups++);
    const suspicious = await this.prisma.auditLog.count({
      where: { action: { startsWith: 'security.' }, createdAt: { gte: new Date(Date.now() - 7 * 86400_000) } },
    });
    return {
      users: { total: users, banned, byRole: Object.fromEntries(byRole.map((r) => [r.role, r._count._all])) },
      challenges: Object.fromEntries(challengesByStatus.map((c) => [c.status, c._count._all])),
      activity24h: { solves: solves24, submissions: subs24, wrongSubmissions: wrong24 },
      labs: { active: labsActive, total: labsTotal },
      moderation: { openReports, pendingChallenges: pending },
      competitions: comps,
      posts,
      securityEvents7d: suspicious,
      warnings7d,
      certificates,
      feedback: feedbackCount,
      series: days,
    };
  }

  async users(q?: string) {
    const users = await this.prisma.user.findMany({
      where: q ? { OR: [{ username: { contains: q } }, { email: { contains: q } }, { displayName: { contains: q } }] } : {},
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        email: true,
        username: true,
        displayName: true,
        role: true,
        xp: true,
        isBanned: true,
        banReason: true,
        createdAt: true,
        lastLoginAt: true,
      },
    });
    return users.map((u) => ({ ...u, rank: rankFor(u.xp).name }));
  }

  async setRole(admin: AuthUser, id: string, role: Role, ip?: string) {
    if (admin.id === id) throw new BadRequestException('Tidak bisa mengubah role diri sendiri');
    const target = await this.prisma.user.findUnique({ where: { id } });
    if (!target) throw new NotFoundException();
    await this.prisma.user.update({ where: { id }, data: { role } });
    // Paksa login ulang supaya token lama (berisi role lama) tidak dipakai.
    await this.auth.revokeAllSessions(id);
    await this.audit.log({ actorId: admin.id, action: 'admin.role_change', targetType: 'user', targetId: id, meta: { from: target.role, to: role }, ip });
    return { ok: true, role };
  }

  async auditLogs(action?: string) {
    return this.prisma.auditLog.findMany({
      where: action ? { action: { startsWith: action } } : {},
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { actor: { select: { username: true } } },
    });
  }
}

@Controller('admin')
@MinRole(Role.ADMIN)
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  @Get('users')
  users(@Query('q') q?: string) {
    return this.admin.users(q?.slice(0, 60));
  }

  @Patch('users/:id/role')
  setRole(@Param('id') id: string, @Body() dto: RoleDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    return this.admin.setRole(user, id, dto.role, ip);
  }

  @Get('audit-logs')
  audit(@Query('action') action?: string) {
    return this.admin.auditLogs(action?.slice(0, 64));
  }
}

@Module({ controllers: [AdminController], providers: [AdminService] })
export class AdminModule {}
