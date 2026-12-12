import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ChallengeStatus, XpCategory } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { ChallengesService } from '../challenges/challenges.service';
import { competitionXp, dynamicPoints } from '../common/scoring.util';
import { AuthUser, hasRoleAtLeast } from '../common/types';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AddCompetitionChallengeDto, CompetitionDto } from './competitions.dto';

/**
 * Kompetisi selalu terbuka (tanpa jadwal/season). Nilai memakai dynamic scoring berdasarkan jumlah solve,
 * XP masuk pool COMPETITION yang terpisah, dan scoreboard selalu live.
 */
@Injectable()
export class CompetitionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly challenges: ChallengesService,
    private readonly audit: AuditService,
  ) {}

  async list(user?: AuthUser) {
    const isMod = user && hasRoleAtLeast(user.role, Role.MODERATOR);
    const rows = await this.prisma.competition.findMany({
      where: isMod ? {} : { isPublic: true },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { participants: true, challenges: true } },
        participants: user ? { where: { userId: user.id }, select: { id: true } } : false,
      },
    });
    return rows.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      description: c.description,
      isPublic: c.isPublic,
      participantCount: c._count.participants,
      challengeCount: c._count.challenges,
      joined: Array.isArray(c.participants) && c.participants.length > 0,
    }));
  }

  private async bySlug(slug: string) {
    const c = await this.prisma.competition.findUnique({ where: { slug } });
    if (!c) throw new NotFoundException('Kompetisi tidak ditemukan');
    return c;
  }

  private async isJoined(competitionId: string, userId?: string) {
    if (!userId) return false;
    return Boolean(
      await this.prisma.competitionParticipant.findUnique({ where: { competitionId_userId: { competitionId, userId } } }),
    );
  }

  private async autoJoin(competitionId: string, userId: string) {
    await this.prisma.competitionParticipant.upsert({
      where: { competitionId_userId: { competitionId, userId } },
      update: {},
      create: { competitionId, userId },
    });
  }

  async detail(slug: string, user?: AuthUser) {
    const c = await this.bySlug(slug);
    const joined = await this.isJoined(c.id, user?.id);
    const isMod = Boolean(user && hasRoleAtLeast(user.role, Role.MODERATOR));
    if (!c.isPublic && !joined && !isMod) throw new NotFoundException('Kompetisi tidak ditemukan');

    const links = await this.prisma.competitionChallenge.findMany({
      where: { competitionId: c.id, challenge: { status: ChallengeStatus.APPROVED } },
      include: { challenge: { select: { id: true, slug: true, title: true, category: true, difficulty: true, labImageId: true } } },
    });
    const solveCounts = await this.prisma.solve.groupBy({ by: ['challengeId'], where: { context: c.id }, _count: { _all: true } });
    const countMap = new Map(solveCounts.map((s) => [s.challengeId, s._count._all]));
    const mine = user
      ? new Set((await this.prisma.solve.findMany({ where: { context: c.id, userId: user.id }, select: { challengeId: true } })).map((s) => s.challengeId))
      : new Set<string>();
    const challenges = links
      .map((l) => {
        const solves = countMap.get(l.challengeId) ?? 0;
        return {
          id: l.challenge.id,
          slug: l.challenge.slug,
          title: l.challenge.title,
          category: l.challenge.category,
          difficulty: l.challenge.difficulty,
          hasLab: Boolean(l.challenge.labImageId),
          currentPoints: dynamicPoints(l.initialPoints, l.minPoints, l.decay, solves),
          initialPoints: l.initialPoints,
          solveCount: solves,
          solved: mine.has(l.challengeId),
        };
      })
      .sort((a, b) => a.currentPoints - b.currentPoints);
    const participantCount = await this.prisma.competitionParticipant.count({ where: { competitionId: c.id } });
    return { ...c, joined, participantCount, challenges };
  }

  async join(user: AuthUser, id: string) {
    const c = await this.prisma.competition.findUnique({ where: { id } });
    if (!c || (!c.isPublic && !hasRoleAtLeast(user.role, Role.MODERATOR))) throw new NotFoundException('Kompetisi tidak ditemukan');
    await this.autoJoin(id, user.id);
    return { ok: true, joined: true };
  }

  async challengeDetail(slug: string, challengeSlug: string, user?: AuthUser) {
    const c = await this.bySlug(slug);
    const isMod = Boolean(user && hasRoleAtLeast(user.role, Role.MODERATOR));
    if (!c.isPublic && !isMod && !(await this.isJoined(c.id, user?.id))) {
      throw new ForbiddenException('Kompetisi privat — bergabung dulu');
    }
    const ch = await this.prisma.challenge.findUnique({ where: { slug: challengeSlug } });
    if (!ch) throw new NotFoundException();
    const link = await this.prisma.competitionChallenge.findUnique({
      where: { competitionId_challengeId: { competitionId: c.id, challengeId: ch.id } },
    });
    if (!link) throw new NotFoundException('Challenge tidak ada di kompetisi ini');
    const base = await this.challenges.detail(challengeSlug, user, c.id);
    const solves = await this.prisma.solve.count({ where: { context: c.id, challengeId: ch.id } });
    return {
      ...base,
      status: undefined,
      points: dynamicPoints(link.initialPoints, link.minPoints, link.decay, solves),
      competition: { id: c.id, slug: c.slug, title: c.title },
    };
  }

  async submit(user: AuthUser, competitionId: string, challengeId: string, flag: string, ip?: string) {
    const c = await this.prisma.competition.findUnique({ where: { id: competitionId } });
    if (!c || (!c.isPublic && !hasRoleAtLeast(user.role, Role.MODERATOR))) throw new NotFoundException('Kompetisi tidak ditemukan');
    const link = await this.prisma.competitionChallenge.findUnique({
      where: { competitionId_challengeId: { competitionId, challengeId } },
    });
    if (!link) throw new NotFoundException('Challenge tidak ada di kompetisi ini');
    await this.autoJoin(competitionId, user.id); // bergabung otomatis saat pertama kali bermain
    const challenge = await this.challenges.getApprovedById(challengeId);
    const solvesBefore = await this.prisma.solve.count({ where: { context: competitionId, challengeId } });
    return this.challenges.processSubmission(user, challenge, flag, {
      context: competitionId,
      competitionId,
      basePoints: dynamicPoints(link.initialPoints, link.minPoints, link.decay, solvesBefore),
      xpCategory: XpCategory.COMPETITION,
      xpFor: competitionXp,
      ip,
    });
  }

  /**
   * Scoreboard live: skor = total poin terkunci saat solve (early solver diuntungkan).
   * Tie-break: solve terakhir paling awal.
   */
  async scoreboard(slug: string) {
    const c = await this.bySlug(slug);
    const grouped = await this.prisma.solve.groupBy({
      by: ['userId'],
      where: { context: c.id },
      _sum: { pointsAwarded: true },
      _count: { _all: true },
      _max: { createdAt: true },
    });
    const participants = await this.prisma.competitionParticipant.findMany({
      where: { competitionId: c.id },
      include: { user: { select: { id: true, username: true, displayName: true, avatarUrl: true, isBanned: true } } },
    });
    const firstBloods = await this.prisma.solve.groupBy({ by: ['userId'], where: { context: c.id, firstBlood: true }, _count: { _all: true } });
    const fbMap = new Map(firstBloods.map((f) => [f.userId, f._count._all]));
    const gMap = new Map(grouped.map((g) => [g.userId, g]));
    const rows = participants
      .filter((p) => !p.user.isBanned)
      .map((p) => {
        const g = gMap.get(p.userId);
        return {
          userId: p.userId,
          username: p.user.username,
          displayName: p.user.displayName,
          avatarUrl: p.user.avatarUrl,
          score: g?._sum.pointsAwarded ?? 0,
          solves: g?._count._all ?? 0,
          firstBloods: fbMap.get(p.userId) ?? 0,
          lastSolveAt: g?._max.createdAt ?? null,
        };
      })
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const at = a.lastSolveAt ? a.lastSolveAt.getTime() : Infinity;
        const bt = b.lastSolveAt ? b.lastSolveAt.getTime() : Infinity;
        return at - bt;
      })
      .map((r, i) => ({ position: i + 1, ...r }));
    return { competition: { id: c.id, slug: c.slug, title: c.title }, rows };
  }

  // ============ Manajemen (Admin) ============

  async create(user: AuthUser, dto: CompetitionDto) {
    const c = await this.prisma.competition.create({
      data: { slug: dto.slug, title: dto.title, description: dto.description, isPublic: dto.isPublic ?? true, createdById: user.id },
    });
    await this.audit.log({ actorId: user.id, action: 'competition.create', targetType: 'competition', targetId: c.id });
    return c;
  }

  async update(user: AuthUser, id: string, dto: CompetitionDto) {
    const c = await this.prisma.competition.update({
      where: { id },
      data: { slug: dto.slug, title: dto.title, description: dto.description, isPublic: dto.isPublic ?? true },
    });
    await this.audit.log({ actorId: user.id, action: 'competition.update', targetType: 'competition', targetId: id });
    return c;
  }

  async addChallenge(user: AuthUser, id: string, dto: AddCompetitionChallengeDto) {
    if (dto.minPoints > dto.initialPoints) throw new BadRequestException('minPoints tidak boleh > initialPoints');
    await this.challenges.getApprovedById(dto.challengeId);
    const link = await this.prisma.competitionChallenge.upsert({
      where: { competitionId_challengeId: { competitionId: id, challengeId: dto.challengeId } },
      update: { initialPoints: dto.initialPoints, minPoints: dto.minPoints, decay: dto.decay },
      create: { competitionId: id, challengeId: dto.challengeId, initialPoints: dto.initialPoints, minPoints: dto.minPoints, decay: dto.decay },
    });
    await this.audit.log({ actorId: user.id, action: 'competition.add_challenge', targetType: 'competition', targetId: id, meta: { challengeId: dto.challengeId } });
    return link;
  }

  async removeChallenge(user: AuthUser, id: string, challengeId: string) {
    await this.prisma.competitionChallenge.delete({ where: { competitionId_challengeId: { competitionId: id, challengeId } } });
    await this.audit.log({ actorId: user.id, action: 'competition.remove_challenge', targetType: 'competition', targetId: id, meta: { challengeId } });
    return { ok: true };
  }

  async adminChallenges(id: string) {
    return this.prisma.competitionChallenge.findMany({
      where: { competitionId: id },
      include: { challenge: { select: { id: true, title: true, slug: true, category: true } } },
    });
  }
}
