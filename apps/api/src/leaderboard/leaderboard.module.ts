import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { IsIn, IsOptional } from 'class-validator';
import { CurrentUser, Public } from '../common/decorators';
import { rankFor } from '../common/rank.util';
import { AuthUser } from '../common/types';
import { PrismaService } from '../prisma/prisma.service';

type Pool = 'overall' | 'practice' | 'learning' | 'competition';
const POOL_FIELD: Record<Pool, 'totalXp' | 'xp' | 'learningXp' | 'competitionXp'> = {
  overall: 'totalXp',
  practice: 'xp',
  learning: 'learningXp',
  competition: 'competitionXp',
};

class LeaderboardQuery {
  @IsOptional()
  @IsIn(['overall', 'practice', 'learning', 'competition'])
  pool?: Pool;
}

@Injectable()
export class LeaderboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** Leaderboard GLOBAL ALL-TIME. Pool default "overall" (totalXp); bisa difilter per sumber XP. */
  async global(q: LeaderboardQuery, me?: AuthUser) {
    const pool = q.pool ?? 'overall';
    const field = POOL_FIELD[pool];
    const users = await this.prisma.user.findMany({
      where: { isBanned: false, [field]: { gt: 0 } },
      orderBy: [{ [field]: 'desc' }, { createdAt: 'asc' }],
      take: 100,
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        role: true,
        xp: true,
        learningXp: true,
        competitionXp: true,
        totalXp: true,
        _count: { select: { solves: true } },
      },
    });
    const entries = users.map((u, i) => ({
      position: i + 1,
      userId: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl,
      role: u.role,
      score: u[field],
      totalXp: u.totalXp,
      practiceXp: u.xp,
      learningXp: u.learningXp,
      competitionXp: u.competitionXp,
      solves: u._count.solves,
      rank: rankFor(u.totalXp),
    }));
    const myEntry = me ? entries.find((e) => e.userId === me.id) ?? null : null;
    return { pool, entries, me: myEntry };
  }
}

@Controller('leaderboard')
export class LeaderboardController {
  constructor(private readonly lb: LeaderboardService) {}

  @Public()
  @Get()
  get(@Query() q: LeaderboardQuery, @CurrentUser() user?: AuthUser) {
    return this.lb.global(q, user);
  }
}

@Module({ controllers: [LeaderboardController], providers: [LeaderboardService] })
export class LeaderboardModule {}
