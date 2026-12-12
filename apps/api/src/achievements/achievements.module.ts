import { Controller, Get, Global, Injectable, Module } from '@nestjs/common';
import { NotificationType } from '@prisma/client';
import { CurrentUser, Public } from '../common/decorators';
import { rankFor } from '../common/rank.util';
import { AuthUser } from '../common/types';
import { NotificationsService } from '../notifications/notifications.module';
import { PrismaService } from '../prisma/prisma.service';
import { PRACTICE } from '../common/constants';

/** Katalog achievement default — di-seed ke DB. metric + threshold dipakai untuk evaluasi & progres. */
export const ACHIEVEMENT_CATALOG = [
  { code: 'FIRST_SOLVE', name: 'First Blood Drawn', description: 'Selesaikan challenge pertamamu', icon: '🩸', metric: 'solves', threshold: 1, order: 1 },
  { code: 'SOLVER_10', name: 'Getting Warmed Up', description: 'Selesaikan 10 challenge practice', icon: '🔥', metric: 'solves', threshold: 10, order: 2 },
  { code: 'SOLVER_25', name: 'Flag Collector', description: 'Selesaikan 25 challenge practice', icon: '🏴', metric: 'solves', threshold: 25, order: 3 },
  { code: 'FIRST_BLOOD', name: 'Blood Hunter', description: 'Dapatkan first blood sebuah challenge', icon: '⚔️', metric: 'first_blood', threshold: 1, order: 4 },
  { code: 'FIRST_BLOOD_5', name: 'Apex Predator', description: 'Dapatkan 5 first blood', icon: '🦈', metric: 'first_blood', threshold: 5, order: 5 },
  { code: 'LEARNER', name: 'Student of the Grid', description: 'Tuntaskan 1 lesson', icon: '📘', metric: 'lessons', threshold: 1, order: 6 },
  { code: 'PATH_MASTER', name: 'Path Master', description: 'Tuntaskan seluruh learning path', icon: '🎓', metric: 'path', threshold: 1, order: 7 },
  { code: 'COMPETITOR', name: 'Into the Arena', description: 'Selesaikan challenge di kompetisi', icon: '🏆', metric: 'competition_solves', threshold: 1, order: 8 },
  { code: 'COMPETITOR_10', name: 'Arena Veteran', description: 'Selesaikan 10 challenge kompetisi', icon: '🥇', metric: 'competition_solves', threshold: 10, order: 9 },
  { code: 'RANK_HACKER', name: 'Certified Hacker', description: 'Capai rank Hacker', icon: '💀', metric: 'rank', threshold: 4, order: 10 },
  { code: 'RANK_ELITE', name: 'Elite Operator', description: 'Capai rank Elite', icon: '🥷', metric: 'rank', threshold: 5, order: 11 },
  { code: 'WRITEUP_AUTHOR', name: 'Knowledge Sharer', description: 'Publikasikan sebuah writeup', icon: '✍️', metric: 'writeup', threshold: 1, order: 12 },
];

interface Metrics {
  solves: number;
  competition_solves: number;
  first_blood: number;
  lessons: number;
  path: number;
  rank: number;
  writeup: number;
}

@Injectable()
export class AchievementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private async metrics(userId: string): Promise<Metrics> {
    const [practice, comp, fb, lessons, writeup, user, paths] = await Promise.all([
      this.prisma.solve.count({ where: { userId, context: PRACTICE } }),
      this.prisma.solve.count({ where: { userId, context: { not: PRACTICE } } }),
      this.prisma.solve.count({ where: { userId, firstBlood: true } }),
      this.prisma.lessonProgress.count({ where: { userId } }),
      this.prisma.post.count({ where: { authorId: userId, tag: 'WRITEUP', hidden: false } }),
      this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { totalXp: true } }),
      this.completedPathCount(userId),
    ]);
    return {
      solves: practice,
      competition_solves: comp,
      first_blood: fb,
      lessons,
      path: paths,
      rank: rankFor(user.totalXp).level,
      writeup,
    };
  }

  /** Jumlah learning path yang seluruh lesson-nya telah dituntaskan user. */
  async completedPathCount(userId: string): Promise<number> {
    const paths = await this.prisma.learningPath.findMany({ where: { published: true }, include: { lessons: { select: { id: true } } } });
    if (paths.length === 0) return 0;
    const done = new Set(
      (await this.prisma.lessonProgress.findMany({ where: { userId }, select: { lessonId: true } })).map((p) => p.lessonId),
    );
    return paths.filter((p) => p.lessons.length > 0 && p.lessons.every((l) => done.has(l.id))).length;
  }

  /** Evaluasi & beri achievement yang baru tercapai. Idempotent (unique constraint). */
  async checkAndGrant(userId: string): Promise<{ code: string; name: string; icon: string }[]> {
    const [catalog, earned, m] = await Promise.all([
      this.prisma.achievement.findMany(),
      this.prisma.userAchievement.findMany({ where: { userId }, select: { achievementId: true } }),
      this.metrics(userId),
    ]);
    const earnedSet = new Set(earned.map((e) => e.achievementId));
    const granted: { code: string; name: string; icon: string }[] = [];
    for (const a of catalog) {
      if (earnedSet.has(a.id)) continue;
      const value = m[a.metric as keyof Metrics] ?? 0;
      if (value >= a.threshold) {
        try {
          await this.prisma.userAchievement.create({ data: { userId, achievementId: a.id } });
          granted.push({ code: a.code, name: a.name, icon: a.icon });
          await this.notifications.notify({
            userId,
            type: NotificationType.ACHIEVEMENT,
            title: `${a.icon} Achievement terbuka: ${a.name}`,
            body: a.description,
            link: '/me/achievements',
          });
        } catch {
          /* race: sudah diberikan */
        }
      }
    }
    return granted;
  }

  async catalogForUser(userId?: string) {
    const [catalog, earned, m] = await Promise.all([
      this.prisma.achievement.findMany({ orderBy: { order: 'asc' } }),
      userId ? this.prisma.userAchievement.findMany({ where: { userId } }) : Promise.resolve([]),
      userId ? this.metrics(userId) : Promise.resolve(null),
    ]);
    const earnedMap = new Map(earned.map((e) => [e.achievementId, e.createdAt]));
    return catalog.map((a) => ({
      code: a.code,
      name: a.name,
      description: a.description,
      icon: a.icon,
      metric: a.metric,
      threshold: a.threshold,
      earned: earnedMap.has(a.id),
      earnedAt: earnedMap.get(a.id) ?? null,
      progress: m ? Math.min(a.threshold, m[a.metric as keyof Metrics] ?? 0) : 0,
    }));
  }

  async forProfile(userId: string) {
    const earned = await this.prisma.userAchievement.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { achievement: true },
    });
    return earned.map((e) => ({ code: e.achievement.code, name: e.achievement.name, icon: e.achievement.icon, description: e.achievement.description, earnedAt: e.createdAt }));
  }
}

@Controller('achievements')
export class AchievementsController {
  constructor(private readonly achievements: AchievementsService) {}

  @Public()
  @Get()
  catalog(@CurrentUser() user?: AuthUser) {
    return this.achievements.catalogForUser(user?.id);
  }
}

@Global()
@Module({
  controllers: [AchievementsController],
  providers: [AchievementsService],
  exports: [AchievementsService],
})
export class AchievementsModule {}
