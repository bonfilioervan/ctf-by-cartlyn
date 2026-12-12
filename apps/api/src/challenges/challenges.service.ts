import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Challenge, ChallengeStatus, NotificationType, Prisma, Role, XpCategory } from '@prisma/client';
import { AchievementsService } from '../achievements/achievements.module';
import { AuditService } from '../audit/audit.service';
import { hashFlag, verifyFlag } from '../common/crypto.util';
import { practiceXp } from '../common/scoring.util';
import { uniqueSlug } from '../common/slug.util';
import { AuthUser, hasRoleAtLeast } from '../common/types';
import { NotificationsService } from '../notifications/notifications.module';
import { PrismaService } from '../prisma/prisma.service';
import { WarningsService } from '../warnings/warnings.module';
import { XpService } from '../xp/xp.service';
import { PRACTICE, WRONG_SUBMIT_LIMIT } from '../common/constants';
import { CreateChallengeDto, ListChallengesQuery, UpdateChallengeDto } from './challenge.dto';

// Re-export agar import lama tetap bekerja.
export { PRACTICE, WRONG_SUBMIT_LIMIT } from '../common/constants';

export interface SubmissionContext {
  context: string; // "practice" atau competitionId
  competitionId?: string;
  /** Nilai poin (sudah dinamis untuk kompetisi). Hint gratis → tidak ada potongan. */
  basePoints: number;
  xpCategory: XpCategory;
  /** Menghitung XP dari poin & status first blood. */
  xpFor: (points: number, firstBlood: boolean) => number;
  ip?: string;
}

export interface SubmissionResult {
  correct: boolean;
  alreadySolved?: boolean;
  points?: number;
  xpAwarded?: number;
  xpCategory?: XpCategory;
  firstBlood?: boolean;
  totalXp?: number;
  rank?: unknown;
  rankUp?: boolean;
  achievements?: { code: string; name: string; icon: string }[];
  message: string;
}

const publicSelect = {
  id: true,
  slug: true,
  title: true,
  category: true,
  difficulty: true,
  points: true,
  dynamicFlag: true,
  labImageId: true,
  author: { select: { username: true, displayName: true } },
  _count: { select: { solves: true } },
} satisfies Prisma.ChallengeSelect;

@Injectable()
export class ChallengesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly xp: XpService,
    private readonly audit: AuditService,
    private readonly achievements: AchievementsService,
    private readonly notifications: NotificationsService,
    private readonly warnings: WarningsService,
  ) {}

  async listPractice(user: AuthUser | undefined, q: ListChallengesQuery) {
    const where: Prisma.ChallengeWhereInput = {
      status: ChallengeStatus.APPROVED,
      availableInPractice: true,
      ...(q.category ? { category: q.category } : {}),
      ...(q.difficulty ? { difficulty: q.difficulty } : {}),
      ...(q.q ? { title: { contains: q.q } } : {}),
    };
    const items = await this.prisma.challenge.findMany({
      where,
      select: { ...publicSelect, _count: { select: { solves: { where: { context: PRACTICE } } } } },
      orderBy: [{ difficulty: 'asc' }, { points: 'asc' }],
    });
    const solved = user
      ? new Set(
          (
            await this.prisma.solve.findMany({
              where: { userId: user.id, context: PRACTICE },
              select: { challengeId: true },
            })
          ).map((s) => s.challengeId),
        )
      : new Set<string>();
    const mapped = items.map((c) => ({
      id: c.id,
      slug: c.slug,
      title: c.title,
      category: c.category,
      difficulty: c.difficulty,
      points: c.points,
      hasLab: Boolean(c.labImageId),
      dynamicFlag: c.dynamicFlag,
      author: c.author,
      solveCount: c._count.solves,
      solved: solved.has(c.id),
    }));
    if (q.status === 'solved') return mapped.filter((c) => c.solved);
    if (q.status === 'unsolved') return mapped.filter((c) => !c.solved);
    return mapped;
  }

  /** Detail challenge untuk pemain. Hint GRATIS: belum dibuka → konten disembunyikan sampai diklik. */
  async detail(slug: string, user: AuthUser | undefined, context = PRACTICE) {
    const c = await this.prisma.challenge.findUnique({
      where: { slug },
      include: {
        author: { select: { username: true, displayName: true } },
        labImage: { select: { id: true, name: true, description: true, ttlMinutes: true, enabled: true } },
        hints: { orderBy: { order: 'asc' } },
      },
    });
    if (!c) throw new NotFoundException('Challenge tidak ditemukan');
    const privileged = user && (c.authorId === user.id || hasRoleAtLeast(user.role, Role.MODERATOR));
    if (c.status !== ChallengeStatus.APPROVED && !privileged) throw new NotFoundException('Challenge tidak ditemukan');
    if (context === PRACTICE && !c.availableInPractice && !privileged) throw new NotFoundException('Challenge tidak ditemukan');

    const unlocked = user
      ? new Set(
          (
            await this.prisma.hintUnlock.findMany({
              where: { userId: user.id, hint: { challengeId: c.id } },
              select: { hintId: true },
            })
          ).map((h) => h.hintId),
        )
      : new Set<string>();
    const [solveCount, mySolve, firstBlood, feedback, myFeedback] = await Promise.all([
      this.prisma.solve.count({ where: { challengeId: c.id, context } }),
      user ? this.prisma.solve.findUnique({ where: { userId_challengeId_context: { userId: user.id, challengeId: c.id, context } } }) : null,
      this.prisma.solve.findFirst({
        where: { challengeId: c.id, context, firstBlood: true },
        select: { createdAt: true, user: { select: { username: true } } },
      }),
      this.prisma.feedback.aggregate({ where: { challengeId: c.id }, _avg: { rating: true }, _count: { _all: true } }),
      user ? this.prisma.feedback.findUnique({ where: { userId_challengeId: { userId: user.id, challengeId: c.id } } }) : null,
    ]);
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      description: c.description,
      category: c.category,
      difficulty: c.difficulty,
      points: c.points,
      status: c.status,
      flagFormat: c.flagFormat,
      dynamicFlag: c.dynamicFlag,
      attachmentUrl: c.attachmentUrl,
      author: c.author,
      lab: c.labImage && c.labImage.enabled ? c.labImage : null,
      hints: c.hints.map((h) => ({
        id: h.id,
        order: h.order,
        free: true,
        unlocked: unlocked.has(h.id),
        content: unlocked.has(h.id) ? h.content : null,
      })),
      solveCount,
      solved: Boolean(mySolve),
      solvedAt: mySolve?.createdAt ?? null,
      firstBlood: firstBlood ? { username: firstBlood.user.username, at: firstBlood.createdAt } : null,
      feedback: { average: feedback._avg.rating ? Number(feedback._avg.rating.toFixed(2)) : null, count: feedback._count._all, mine: myFeedback ? { rating: myFeedback.rating, message: myFeedback.message } : null },
    };
  }

  async getApprovedById(id: string): Promise<Challenge> {
    const c = await this.prisma.challenge.findUnique({ where: { id } });
    if (!c || c.status !== ChallengeStatus.APPROVED) throw new NotFoundException('Challenge tidak ditemukan');
    return c;
  }

  async submitPractice(user: AuthUser, challengeId: string, flag: string, ip?: string) {
    const c = await this.getApprovedById(challengeId);
    if (!c.availableInPractice) throw new ForbiddenException('Challenge ini tidak tersedia di Practice Mode');
    return this.processSubmission(user, c, flag, {
      context: PRACTICE,
      basePoints: c.points,
      xpCategory: XpCategory.PRACTICE,
      xpFor: practiceXp,
      ip,
    });
  }

  /** Inti pemeriksaan flag — dipakai Practice & Competition. */
  async processSubmission(user: AuthUser, c: Challenge, flag: string, ctx: SubmissionContext): Promise<SubmissionResult> {
    const existing = await this.prisma.solve.findUnique({
      where: { userId_challengeId_context: { userId: user.id, challengeId: c.id, context: ctx.context } },
    });
    if (existing) return { correct: true, alreadySolved: true, message: 'Challenge ini sudah kamu selesaikan' };

    const windowStart = new Date(Date.now() - 60_000);
    const recentWrong = await this.prisma.submission.count({
      where: { userId: user.id, challengeId: c.id, correct: false, createdAt: { gte: windowStart } },
    });
    if (recentWrong >= WRONG_SUBMIT_LIMIT) {
      // Peringatan OTOMATIS (bukan ban) — sesuai spesifikasi.
      await this.warnings.issueAutomatic(
        user.id,
        'spam_submit',
        `Terlalu banyak percobaan flag yang salah pada challenge "${c.title}". Mohon jangan brute-force; gunakan hint (gratis).`,
        { challengeId: c.id },
      );
      throw new HttpException('Terlalu banyak percobaan salah. Tunggu 1 menit.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const correct = await this.checkFlag(user, c, flag, ctx.ip);
    await this.prisma.submission.create({
      data: { userId: user.id, challengeId: c.id, competitionId: ctx.competitionId, correct, ip: ctx.ip },
    });
    if (!correct) return { correct: false, message: 'Flag salah. Coba lagi!' };

    let result: SubmissionResult;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const solvesBefore = await tx.solve.count({ where: { challengeId: c.id, context: ctx.context } });
        const firstBlood = solvesBefore === 0;
        // Hint gratis → poin penuh. Pool XP terpisah per kategori → tidak ada supresi lintas mode.
        const points = ctx.basePoints;
        const xpAmount = ctx.xpFor(points, firstBlood);
        const solve = await tx.solve.create({
          data: {
            userId: user.id,
            challengeId: c.id,
            context: ctx.context,
            competitionId: ctx.competitionId,
            pointsAwarded: points,
            xpAwarded: xpAmount,
            firstBlood,
          },
        });
        const xp = await this.xp.award(tx, user.id, xpAmount, ctx.xpCategory, firstBlood ? 'solve_first_blood' : 'solve', solve.id);
        return {
          correct: true,
          points,
          xpAwarded: xpAmount,
          xpCategory: ctx.xpCategory,
          firstBlood,
          totalXp: xp.totalXp,
          rank: xp.rank,
          rankUp: xp.rankUp,
          message: firstBlood ? 'FIRST BLOOD! Flag benar 🩸' : 'Flag benar!',
        };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return { correct: true, alreadySolved: true, message: 'Challenge ini sudah kamu selesaikan' };
      }
      throw e;
    }

    // Efek samping pasca-solve (best-effort, di luar transaksi).
    try {
      if (result.rankUp && result.rank) {
        await this.notifications.notify({
          userId: user.id,
          type: NotificationType.RANK_UP,
          title: `⬆️ Rank naik: ${(result.rank as { name: string }).name}`,
          body: `Total XP kamu kini ${result.totalXp}.`,
          link: `/profile/${user.username}`,
        });
      }
      result.achievements = await this.achievements.checkAndGrant(user.id);
    } catch {
      /* best-effort */
    }
    return result;
  }

  /**
   * Flag statis: HMAC dibandingkan constant-time.
   * Flag dinamis: dicocokkan ke instance lab milik user sendiri; bila cocok dengan instance user lain
   * dicatat sebagai indikasi flag sharing + PERINGATAN OTOMATIS (tanpa ban).
   */
  private async checkFlag(user: AuthUser, c: Challenge, flag: string, ip?: string): Promise<boolean> {
    if (!c.dynamicFlag) return verifyFlag(flag, c.flagHash);
    const h = hashFlag(flag);
    const inst = await this.prisma.labInstance.findFirst({ where: { challengeId: c.id, flagHash: h } });
    if (!inst) return false;
    if (inst.userId !== user.id) {
      await this.audit.log({
        actorId: user.id,
        action: 'security.flag_sharing_suspected',
        targetType: 'challenge',
        targetId: c.id,
        meta: { flagOwnerId: inst.userId, instanceId: inst.id },
        ip,
      });
      await this.warnings.issueAutomatic(
        user.id,
        'flag_sharing',
        `Flag dinamis yang kamu kirim pada "${c.title}" berasal dari lab milik pengguna lain. Jalankan lab-mu sendiri dan dapatkan flag uniknya.`,
        { challengeId: c.id },
      );
      return false;
    }
    return true;
  }

  async unlockHint(user: AuthUser, hintId: string) {
    const hint = await this.prisma.hint.findUnique({ where: { id: hintId }, include: { challenge: true } });
    if (!hint || hint.challenge.status !== ChallengeStatus.APPROVED) throw new NotFoundException('Hint tidak ditemukan');
    // Hint GRATIS — pencatatan hanya untuk statistik.
    await this.prisma.hintUnlock.upsert({
      where: { userId_hintId: { userId: user.id, hintId } },
      update: {},
      create: { userId: user.id, hintId },
    });
    return { id: hint.id, content: hint.content, free: true };
  }

  // ===================== Creator Studio =====================

  async myChallenges(user: AuthUser) {
    return this.prisma.challenge.findMany({
      where: hasRoleAtLeast(user.role, Role.ADMIN) ? {} : { authorId: user.id },
      select: {
        id: true,
        slug: true,
        title: true,
        category: true,
        difficulty: true,
        points: true,
        status: true,
        reviewNote: true,
        dynamicFlag: true,
        updatedAt: true,
        author: { select: { username: true } },
        _count: { select: { solves: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async studioDetail(user: AuthUser, id: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id }, include: { hints: { orderBy: { order: 'asc' } } } });
    if (!c) throw new NotFoundException();
    this.assertCanEdit(user, c, false);
    const { flagHash: _omit, ...rest } = c;
    return rest;
  }

  private assertCanEdit(user: AuthUser, c: Challenge, requireEditable = true) {
    const isAdmin = hasRoleAtLeast(user.role, Role.ADMIN);
    if (c.authorId !== user.id && !isAdmin) throw new ForbiddenException('Bukan challenge milikmu');
    if (requireEditable && !isAdmin && !([ChallengeStatus.DRAFT, ChallengeStatus.REJECTED] as ChallengeStatus[]).includes(c.status)) {
      throw new BadRequestException('Challenge yang sedang direview/sudah terbit tidak bisa diubah');
    }
  }

  private async assertLabImage(id?: string) {
    if (!id) return;
    const img = await this.prisma.labImage.findUnique({ where: { id } });
    if (!img || !img.enabled) throw new BadRequestException('Lab image tidak terdaftar/aktif');
  }

  async create(user: AuthUser, dto: CreateChallengeDto) {
    if (!dto.dynamicFlag && !dto.flag) throw new BadRequestException('Flag wajib diisi untuk flag statis');
    if (dto.dynamicFlag && !dto.labImageId) throw new BadRequestException('Flag dinamis membutuhkan lab image');
    await this.assertLabImage(dto.labImageId);
    const c = await this.prisma.challenge.create({
      data: {
        slug: uniqueSlug(dto.title),
        title: dto.title,
        description: dto.description,
        category: dto.category,
        difficulty: dto.difficulty,
        points: dto.points,
        flagHash: dto.flag ? hashFlag(dto.flag) : '',
        dynamicFlag: dto.dynamicFlag ?? false,
        flagFormat: dto.flagFormat ?? 'cartlyn{...}',
        attachmentUrl: dto.attachmentUrl,
        labImageId: dto.labImageId,
        availableInPractice: dto.availableInPractice ?? true,
        authorId: user.id,
        hints: { create: (dto.hints ?? []).map((h, i) => ({ content: h.content, order: i })) },
      },
    });
    await this.audit.log({ actorId: user.id, action: 'challenge.create', targetType: 'challenge', targetId: c.id });
    return { id: c.id, slug: c.slug, status: c.status };
  }

  async update(user: AuthUser, id: string, dto: UpdateChallengeDto) {
    const c = await this.prisma.challenge.findUnique({ where: { id } });
    if (!c) throw new NotFoundException();
    this.assertCanEdit(user, c);
    if (dto.dynamicFlag && !dto.labImageId) throw new BadRequestException('Flag dinamis membutuhkan lab image');
    if (!dto.dynamicFlag && !dto.flag && !c.flagHash) throw new BadRequestException('Flag wajib diisi');
    await this.assertLabImage(dto.labImageId);
    await this.prisma.$transaction([
      this.prisma.hint.deleteMany({ where: { challengeId: id } }),
      this.prisma.challenge.update({
        where: { id },
        data: {
          title: dto.title,
          description: dto.description,
          category: dto.category,
          difficulty: dto.difficulty,
          points: dto.points,
          ...(dto.flag ? { flagHash: hashFlag(dto.flag) } : {}),
          dynamicFlag: dto.dynamicFlag ?? false,
          flagFormat: dto.flagFormat ?? c.flagFormat,
          attachmentUrl: dto.attachmentUrl ?? null,
          labImageId: dto.labImageId ?? null,
          availableInPractice: dto.availableInPractice ?? true,
          status: c.status === ChallengeStatus.REJECTED ? ChallengeStatus.DRAFT : c.status,
          hints: { create: (dto.hints ?? []).map((h, i) => ({ content: h.content, order: i })) },
        },
      }),
    ]);
    await this.audit.log({ actorId: user.id, action: 'challenge.update', targetType: 'challenge', targetId: id });
    return { ok: true };
  }

  async submitForReview(user: AuthUser, id: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id } });
    if (!c) throw new NotFoundException();
    this.assertCanEdit(user, c);
    await this.prisma.challenge.update({ where: { id }, data: { status: ChallengeStatus.PENDING_REVIEW, reviewNote: null } });
    await this.audit.log({ actorId: user.id, action: 'challenge.submit_review', targetType: 'challenge', targetId: id });
    return { ok: true, status: ChallengeStatus.PENDING_REVIEW };
  }

  async remove(user: AuthUser, id: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id }, include: { _count: { select: { solves: true } } } });
    if (!c) throw new NotFoundException();
    this.assertCanEdit(user, c, false);
    if (c._count.solves > 0) {
      await this.prisma.challenge.update({ where: { id }, data: { status: ChallengeStatus.ARCHIVED } });
      return { ok: true, archived: true };
    }
    await this.prisma.challenge.delete({ where: { id } });
    await this.audit.log({ actorId: user.id, action: 'challenge.delete', targetType: 'challenge', targetId: id });
    return { ok: true, deleted: true };
  }

  // ===================== Moderation =====================

  async reviewQueue() {
    return this.prisma.challenge.findMany({
      where: { status: ChallengeStatus.PENDING_REVIEW },
      include: {
        author: { select: { username: true, displayName: true } },
        hints: { orderBy: { order: 'asc' }, select: { content: true } },
        labImage: { select: { name: true } },
      },
      orderBy: { updatedAt: 'asc' },
    }).then((rows) => rows.map(({ flagHash: _f, ...r }) => r));
  }

  async review(moderator: AuthUser, id: string, approve: boolean, note?: string, ip?: string) {
    const c = await this.prisma.challenge.findUnique({ where: { id } });
    if (!c) throw new NotFoundException();
    if (c.status !== ChallengeStatus.PENDING_REVIEW) throw new BadRequestException('Challenge tidak sedang menunggu review');
    if (c.authorId === moderator.id && !hasRoleAtLeast(moderator.role, Role.ADMIN)) {
      throw new ForbiddenException('Tidak boleh mereview challenge sendiri');
    }
    if (!approve && !note) throw new BadRequestException('Alasan penolakan wajib diisi');
    const updated = await this.prisma.challenge.update({
      where: { id },
      data: {
        status: approve ? ChallengeStatus.APPROVED : ChallengeStatus.REJECTED,
        reviewerId: moderator.id,
        reviewNote: note ?? null,
        publishedAt: approve ? new Date() : null,
      },
    });
    await this.audit.log({
      actorId: moderator.id,
      action: approve ? 'moderation.challenge_approve' : 'moderation.challenge_reject',
      targetType: 'challenge',
      targetId: id,
      meta: { note: note ?? null },
      ip,
    });
    await this.notifications.notify({
      userId: c.authorId,
      type: approve ? NotificationType.CHALLENGE_APPROVED : NotificationType.CHALLENGE_REJECTED,
      title: approve ? `✅ Challenge disetujui: ${c.title}` : `❌ Challenge ditolak: ${c.title}`,
      body: approve ? 'Challenge-mu kini tayang di Practice Mode.' : `Alasan: ${note}`,
      link: approve ? `/practice/${updated.slug}` : '/studio',
    });
    return { ok: true, status: approve ? ChallengeStatus.APPROVED : ChallengeStatus.REJECTED };
  }
}
