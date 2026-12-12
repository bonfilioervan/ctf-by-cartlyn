import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AchievementsModule } from './achievements/achievements.module';
import { AdminModule } from './admin/admin.module';
import { AuditModule } from './audit/audit.service';
import { AuthModule } from './auth/auth.module';
import { CertificatesModule } from './certificates/certificates.module';
import { ChallengesModule } from './challenges/challenges.module';
import { Public } from './common/decorators';
import { JwtAuthGuard, OriginGuard, RolesGuard } from './common/guards';
import { CommunityModule } from './community/community.controller';
import { CompetitionsModule } from './competitions/competitions.controller';
import { validateEnv } from './config/env';
import { FeedbackModule } from './feedback/feedback.module';
import { LabsModule } from './labs/labs.module';
import { LeaderboardModule } from './leaderboard/leaderboard.module';
import { LearningModule } from './learning/learning.controller';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { PrismaService } from './prisma/prisma.service';
import { UsersModule } from './users/users.module';
import { WarningsModule } from './warnings/warnings.module';
import { XpModule } from './xp/xp.service';

@Controller('health')
class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  async health() {
    await this.prisma.$queryRawUnsafe('SELECT 1');
    return { status: 'ok', time: new Date().toISOString() };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv, envFilePath: ['.env'] }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: Number(process.env.RATE_LIMIT_PER_MIN ?? 120) }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuditModule,
    NotificationsModule,
    WarningsModule,
    AchievementsModule,
    CertificatesModule,
    XpModule,
    AuthModule,
    UsersModule,
    ChallengesModule,
    LearningModule,
    CompetitionsModule,
    LeaderboardModule,
    CommunityModule,
    FeedbackModule,
    LabsModule,
    AdminModule,
  ],
  controllers: [HealthController],
  providers: [
    // Urutan guard: rate limit → CSRF origin → autentikasi → otorisasi role
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
