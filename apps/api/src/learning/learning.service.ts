import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, XpCategory } from '@prisma/client';
import { AchievementsService } from '../achievements/achievements.module';
import { AuditService } from '../audit/audit.service';
import { CertificatesService } from '../certificates/certificates.module';
import { AuthUser } from '../common/types';
import { PrismaService } from '../prisma/prisma.service';
import { XpService } from '../xp/xp.service';
import { LessonDto, PathDto } from './learning.dto';

@Injectable()
export class LearningService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly xp: XpService,
    private readonly audit: AuditService,
    private readonly certificates: CertificatesService,
    private readonly achievements: AchievementsService,
  ) {}

  async paths(user?: AuthUser) {
    const paths = await this.prisma.learningPath.findMany({
      where: { published: true },
      orderBy: { order: 'asc' },
      include: { lessons: { select: { id: true, xpReward: true } } },
    });
    const done = user
      ? new Set(
          (await this.prisma.lessonProgress.findMany({ where: { userId: user.id }, select: { lessonId: true } })).map(
            (p) => p.lessonId,
          ),
        )
      : new Set<string>();
    return paths.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      description: p.description,
      level: p.level,
      lessonCount: p.lessons.length,
      totalXp: p.lessons.reduce((s, l) => s + l.xpReward, 0),
      completedCount: p.lessons.filter((l) => done.has(l.id)).length,
    }));
  }

  async path(slug: string, user?: AuthUser) {
    const p = await this.prisma.learningPath.findUnique({
      where: { slug },
      include: {
        lessons: {
          orderBy: { order: 'asc' },
          select: { id: true, slug: true, title: true, order: true, xpReward: true, challengeId: true, labImageId: true },
        },
      },
    });
    if (!p || !p.published) throw new NotFoundException('Learning path tidak ditemukan');
    const done = user
      ? new Set(
          (
            await this.prisma.lessonProgress.findMany({
              where: { userId: user.id, lessonId: { in: p.lessons.map((l) => l.id) } },
              select: { lessonId: true },
            })
          ).map((x) => x.lessonId),
        )
      : new Set<string>();
    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      description: p.description,
      level: p.level,
      lessons: p.lessons.map((l) => ({
        ...l,
        hasChallenge: Boolean(l.challengeId),
        hasLab: Boolean(l.labImageId),
        completed: done.has(l.id),
      })),
    };
  }

  async lesson(pathSlug: string, lessonSlug: string, user?: AuthUser) {
    const path = await this.prisma.learningPath.findUnique({
      where: { slug: pathSlug },
      include: { lessons: { orderBy: { order: 'asc' }, select: { id: true, slug: true, title: true } } },
    });
    if (!path || !path.published) throw new NotFoundException('Learning path tidak ditemukan');
    const lesson = await this.prisma.lesson.findUnique({
      where: { pathId_slug: { pathId: path.id, slug: lessonSlug } },
      include: {
        questions: { orderBy: { order: 'asc' } },
        challenge: { select: { slug: true, title: true, status: true } },
        labImage: { select: { id: true, name: true, description: true, ttlMinutes: true, enabled: true } },
      },
    });
    if (!lesson) throw new NotFoundException('Lesson tidak ditemukan');
    const idx = path.lessons.findIndex((l) => l.id === lesson.id);
    const completed = user
      ? Boolean(await this.prisma.lessonProgress.findUnique({ where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } } }))
      : false;
    return {
      id: lesson.id,
      slug: lesson.slug,
      title: lesson.title,
      content: lesson.content,
      xpReward: lesson.xpReward,
      completed,
      path: { slug: path.slug, title: path.title },
      prev: idx > 0 ? path.lessons[idx - 1] : null,
      next: idx < path.lessons.length - 1 ? path.lessons[idx + 1] : null,
      challenge: lesson.challenge && lesson.challenge.status === 'APPROVED' ? { slug: lesson.challenge.slug, title: lesson.challenge.title } : null,
      lab: lesson.labImage && lesson.labImage.enabled ? lesson.labImage : null,
      // answerIndex TIDAK pernah dikirim ke client.
      questions: lesson.questions.map((q) => ({ id: q.id, question: q.question, options: q.options as string[] })),
    };
  }

  async complete(user: AuthUser, lessonId: string, answers: number[]) {
    const lesson = await this.prisma.lesson.findUnique({
      where: { id: lessonId },
      include: { questions: { orderBy: { order: 'asc' } }, path: true },
    });
    if (!lesson || !lesson.path.published) throw new NotFoundException('Lesson tidak ditemukan');
    if (answers.length !== lesson.questions.length) {
      throw new BadRequestException(`Harus menjawab ${lesson.questions.length} pertanyaan`);
    }
    const results = lesson.questions.map((q, i) => ({
      questionId: q.id,
      correct: answers[i] === q.answerIndex,
      explanation: answers[i] === q.answerIndex ? q.explanation : null,
    }));
    const passed = results.every((r) => r.correct);
    if (!passed) return { passed: false, results, xpAwarded: 0 };

    let outcome: { passed: true; results: typeof results; xpAwarded: number; totalXp: number; rank: unknown; rankUp: boolean };
    try {
      outcome = await this.prisma.$transaction(async (tx) => {
        const progress = await tx.lessonProgress.create({ data: { userId: user.id, lessonId } });
        // XP Learning masuk pool LEARNING yang terpisah.
        const xp = await this.xp.award(tx, user.id, lesson.xpReward, XpCategory.LEARNING, 'lesson_complete', progress.id);
        return { passed: true as const, results, xpAwarded: lesson.xpReward, totalXp: xp.totalXp, rank: xp.rank, rankUp: xp.rankUp };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return { passed: true, results, xpAwarded: 0, alreadyCompleted: true };
      }
      throw e;
    }

    // Efek samping pasca-selesai (best-effort): sertifikat bila path tuntas + achievement.
    let certificate: { serial: string; title: string } | null = null;
    try {
      const cert = await this.certificates.maybeIssueForPath(user.id, lesson.pathId);
      if (cert) certificate = { serial: cert.serial, title: cert.title };
      const achievements = await this.achievements.checkAndGrant(user.id);
      return { ...outcome, certificate, achievements };
    } catch {
      return { ...outcome, certificate };
    }
  }

  // ============ Manajemen konten (Moderator/Admin) ============

  async createPath(user: AuthUser, dto: PathDto) {
    const p = await this.prisma.learningPath.create({ data: { ...dto, order: dto.order ?? 0, published: dto.published ?? true } });
    await this.audit.log({ actorId: user.id, action: 'learning.path_create', targetType: 'path', targetId: p.id });
    return p;
  }

  async updatePath(user: AuthUser, id: string, dto: PathDto) {
    const p = await this.prisma.learningPath.update({ where: { id }, data: dto });
    await this.audit.log({ actorId: user.id, action: 'learning.path_update', targetType: 'path', targetId: id });
    return p;
  }

  async upsertLesson(user: AuthUser, pathId: string, dto: LessonDto, lessonId?: string) {
    const data = {
      title: dto.title,
      slug: dto.slug,
      content: dto.content,
      order: dto.order ?? 0,
      xpReward: dto.xpReward,
      challengeId: dto.challengeId ?? null,
      labImageId: dto.labImageId ?? null,
    };
    const questions = (dto.questions ?? []).map((q, i) => {
      if (q.answerIndex >= q.options.length) throw new BadRequestException('answerIndex di luar jumlah opsi');
      return { question: q.question, options: q.options, answerIndex: q.answerIndex, explanation: q.explanation, order: i };
    });
    const lesson = await this.prisma.$transaction(async (tx) => {
      if (lessonId) {
        await tx.quizQuestion.deleteMany({ where: { lessonId } });
        return tx.lesson.update({ where: { id: lessonId }, data: { ...data, questions: { create: questions } } });
      }
      return tx.lesson.create({ data: { ...data, pathId, questions: { create: questions } } });
    });
    await this.audit.log({ actorId: user.id, action: lessonId ? 'learning.lesson_update' : 'learning.lesson_create', targetType: 'lesson', targetId: lesson.id });
    return lesson;
  }

  async deleteLesson(user: AuthUser, id: string) {
    await this.prisma.lesson.delete({ where: { id } });
    await this.audit.log({ actorId: user.id, action: 'learning.lesson_delete', targetType: 'lesson', targetId: id });
    return { ok: true };
  }
}
