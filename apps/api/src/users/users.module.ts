import { BadRequestException, Body, Controller, Get, Injectable, Module, NotFoundException, Param, Patch } from '@nestjs/common';
import { ChallengeStatus, LabStatus, Prisma } from '@prisma/client';
import { IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { AchievementsService } from '../achievements/achievements.module';
import { CurrentUser, Public } from '../common/decorators';
import { rankFor } from '../common/rank.util';
import { AuthUser } from '../common/types';
import { PrismaService } from '../prisma/prisma.service';
import { PRACTICE } from '../common/constants';

class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @Length(2, 60)
  displayName?: string;

  @IsOptional()
  @IsString()
  @Length(3, 24)
  @Matches(/^[a-z0-9_]+$/, { message: 'Username hanya huruf kecil, angka, underscore' })
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly achievements: AchievementsService,
  ) {}

  async profile(username: string) {
    const u = await this.prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        bio: true,
        role: true,
        xp: true,
        learningXp: true,
        competitionXp: true,
        totalXp: true,
        isBanned: true,
        createdAt: true,
        _count: { select: { solves: true, lessonProgress: true, posts: true } },
      },
    });
    if (!u || u.isBanned) throw new NotFoundException('User tidak ditemukan');
    const [byCategory, recent, firstBloods, position, achievements, certificates] = await Promise.all([
      this.prisma.$queryRaw<{ category: string; count: bigint }[]>(
        Prisma.sql`SELECT c.category AS category, COUNT(*) AS count FROM Solve s JOIN Challenge c ON c.id = s.challengeId WHERE s.userId = ${u.id} GROUP BY c.category`,
      ),
      this.prisma.solve.findMany({
        where: { userId: u.id },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          createdAt: true,
          pointsAwarded: true,
          firstBlood: true,
          context: true,
          challenge: { select: { slug: true, title: true, category: true, difficulty: true } },
        },
      }),
      this.prisma.solve.count({ where: { userId: u.id, firstBlood: true } }),
      this.prisma.user.count({ where: { totalXp: { gt: u.totalXp }, isBanned: false } }),
      this.achievements.forProfile(u.id),
      this.prisma.certificate.findMany({
        where: { userId: u.id },
        orderBy: { issuedAt: 'desc' },
        select: { serial: true, title: true, issuedAt: true, path: { select: { slug: true, level: true } } },
      }),
    ]);
    const { isBanned: _b, ...rest } = u;
    return {
      ...rest,
      rank: rankFor(u.totalXp),
      globalPosition: position + 1,
      firstBloods,
      solvesByCategory: Object.fromEntries(byCategory.map((r) => [r.category, Number(r.count)])),
      recentSolves: recent.map((r) => ({ ...r, mode: r.context === PRACTICE ? 'practice' : 'competition' })),
      achievements,
      certificates,
    };
  }

  async updateMe(user: AuthUser, dto: UpdateProfileDto) {
    if (dto.username && dto.username !== user.username) {
      const taken = await this.prisma.user.findUnique({ where: { username: dto.username } });
      if (taken) throw new BadRequestException('Username sudah dipakai');
    }
    const u = await this.prisma.user.update({
      where: { id: user.id },
      data: { displayName: dto.displayName, username: dto.username, bio: dto.bio },
      select: { username: true, displayName: true, bio: true },
    });
    return u;
  }

  /** Ringkasan untuk halaman dashboard pemain. */
  async dashboard(user: AuthUser) {
    const [me, totalChallenges, solvedPractice, lessonsDone, totalLessons, recent, activeLab, xpWeek, certCount, achvCount, warnCount] =
      await Promise.all([
        this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { xp: true, learningXp: true, competitionXp: true, totalXp: true } }),
        this.prisma.challenge.count({ where: { status: ChallengeStatus.APPROVED, availableInPractice: true } }),
        this.prisma.solve.findMany({ where: { userId: user.id, context: PRACTICE }, select: { challengeId: true } }),
        this.prisma.lessonProgress.count({ where: { userId: user.id } }),
        this.prisma.lesson.count({ where: { path: { published: true } } }),
        this.prisma.xpEvent.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 8 }),
        this.prisma.labInstance.findFirst({
          where: { userId: user.id, status: { in: [LabStatus.STARTING, LabStatus.RUNNING] } },
          include: { labImage: { select: { name: true } }, challenge: { select: { slug: true, title: true } } },
        }),
        this.prisma.xpEvent.aggregate({ where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 7 * 86400_000) } }, _sum: { amount: true } }),
        this.prisma.certificate.count({ where: { userId: user.id } }),
        this.prisma.userAchievement.count({ where: { userId: user.id } }),
        this.prisma.warning.count({ where: { userId: user.id } }),
      ]);
    const position = await this.prisma.user.count({ where: { totalXp: { gt: me.totalXp }, isBanned: false } });
    const solvedIds = solvedPractice.map((s) => s.challengeId);
    const recommended = await this.prisma.challenge.findMany({
      where: { status: ChallengeStatus.APPROVED, availableInPractice: true, id: { notIn: solvedIds.length ? solvedIds : ['-'] } },
      orderBy: [{ difficulty: 'asc' }, { points: 'asc' }],
      take: 4,
      select: { slug: true, title: true, category: true, difficulty: true, points: true },
    });
    const competitions = await this.prisma.competition.findMany({
      where: { isPublic: true },
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: { slug: true, title: true, _count: { select: { challenges: true, participants: true } } },
    });
    return {
      xp: me.xp,
      learningXp: me.learningXp,
      competitionXp: me.competitionXp,
      totalXp: me.totalXp,
      rank: rankFor(me.totalXp),
      globalPosition: position + 1,
      xpThisWeek: xpWeek._sum.amount ?? 0,
      practice: { solved: solvedIds.length, total: totalChallenges },
      learning: { completed: lessonsDone, total: totalLessons },
      counts: { certificates: certCount, achievements: achvCount, warnings: warnCount },
      recentActivity: recent,
      activeLab: activeLab
        ? { id: activeLab.id, status: activeLab.status, expiresAt: activeLab.expiresAt, image: activeLab.labImage.name, challenge: activeLab.challenge }
        : null,
      recommended,
      competitions,
    };
  }
}

@Controller()
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Public()
  @Get('users/:username')
  profile(@Param('username') username: string) {
    return this.users.profile(username);
  }

  @Patch('me')
  update(@Body() dto: UpdateProfileDto, @CurrentUser() user: AuthUser) {
    return this.users.updateMe(user, dto);
  }

  @Get('me/dashboard')
  dashboard(@CurrentUser() user: AuthUser) {
    return this.users.dashboard(user);
  }
}

@Module({ controllers: [UsersController], providers: [UsersService] })
export class UsersModule {}
