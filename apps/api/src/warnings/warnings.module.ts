import { Controller, Get, Global, Injectable, Module, Query } from '@nestjs/common';
import { NotificationType, Role } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, MinRole } from '../common/decorators';
import { AuthUser } from '../common/types';
import { NotificationsService } from '../notifications/notifications.module';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class WarningsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Peringatan OTOMATIS (diminta: tidak ada ban otomatis, hanya peringatan otomatis).
   * De-dupe: satu sumber yang sama tidak di-spam dalam 10 menit terakhir.
   */
  async issueAutomatic(userId: string, source: string, reason: string, meta?: Record<string, unknown>) {
    const recent = await this.prisma.warning.findFirst({
      where: { userId, source, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } },
    });
    if (recent) return recent;
    const warning = await this.prisma.warning.create({ data: { userId, source, reason, automatic: true } });
    await this.notifications.notify({
      userId,
      type: NotificationType.WARNING,
      title: '⚠️ Peringatan otomatis',
      body: reason,
      link: '/settings',
    });
    await this.audit.log({ action: 'security.auto_warning', targetType: 'user', targetId: userId, meta: { source, ...meta } });
    return warning;
  }

  async issueManual(actor: AuthUser, userId: string, reason: string) {
    const warning = await this.prisma.warning.create({ data: { userId, source: 'manual', reason, automatic: false, issuedById: actor.id } });
    await this.notifications.notify({ userId, type: NotificationType.WARNING, title: '⚠️ Peringatan moderator', body: reason, link: '/settings' });
    await this.audit.log({ actorId: actor.id, action: 'moderation.warn_user', targetType: 'user', targetId: userId, meta: { reason } });
    return warning;
  }

  async forUser(userId: string) {
    return this.prisma.warning.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 50 });
  }

  async all() {
    return this.prisma.warning.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { user: { select: { username: true } }, issuedBy: { select: { username: true } } },
    });
  }
}

@Controller()
export class WarningsController {
  constructor(private readonly warnings: WarningsService) {}

  @Get('me/warnings')
  mine(@CurrentUser() user: AuthUser) {
    return this.warnings.forUser(user.id);
  }

  @MinRole(Role.MODERATOR)
  @Get('moderation/warnings')
  all() {
    return this.warnings.all();
  }
}

@Global()
@Module({
  controllers: [WarningsController],
  providers: [WarningsService],
  exports: [WarningsService],
})
export class WarningsModule {}
