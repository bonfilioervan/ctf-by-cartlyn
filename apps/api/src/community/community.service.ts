import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { LabStatus, PostTag, Prisma, ReportStatus, ReportTarget, Role } from '@prisma/client';
import { AchievementsService } from '../achievements/achievements.module';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { AuthUser, hasRoleAtLeast, ROLE_WEIGHT } from '../common/types';
import { PrismaService } from '../prisma/prisma.service';
import { WarningsService } from '../warnings/warnings.module';
import { CreatePostDto, ListPostsQuery, ModeratePostDto, ReportDto, UpdatePostDto } from './community.dto';

const PAGE_SIZE = 20;

@Injectable()
export class CommunityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly achievements: AchievementsService,
  ) {}

  async list(q: ListPostsQuery, viewer?: AuthUser) {
    const isMod = Boolean(viewer && hasRoleAtLeast(viewer.role, Role.MODERATOR));
    const page = q.page ?? 1;
    const where: Prisma.PostWhereInput = {
      ...(isMod ? {} : { hidden: false }),
      ...(q.tag ? { tag: q.tag } : {}),
      ...(q.q ? { OR: [{ title: { contains: q.q } }, { body: { contains: q.q } }] } : {}),
    };
    const [total, posts] = await Promise.all([
      this.prisma.post.count({ where }),
      this.prisma.post.findMany({
        where,
        orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          title: true,
          tag: true,
          pinned: true,
          locked: true,
          hidden: true,
          score: true,
          createdAt: true,
          challenge: { select: { slug: true, title: true } },
          author: { select: { username: true, displayName: true, avatarUrl: true, role: true } },
          _count: { select: { comments: { where: { hidden: false } } } },
        },
      }),
    ]);
    return { page, pageSize: PAGE_SIZE, total, posts };
  }

  /** Writeup hanya bisa dibaca oleh user yang sudah solve challenge terkait (atau moderator). */
  private async canReadWriteup(viewer: AuthUser | undefined, challengeId: string | null, authorId: string) {
    if (!challengeId) return true;
    if (!viewer) return false;
    if (viewer.id === authorId || hasRoleAtLeast(viewer.role, Role.MODERATOR)) return true;
    return (await this.prisma.solve.count({ where: { userId: viewer.id, challengeId } })) > 0;
  }

  async get(id: string, viewer?: AuthUser) {
    const isMod = Boolean(viewer && hasRoleAtLeast(viewer.role, Role.MODERATOR));
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: {
        author: { select: { id: true, username: true, displayName: true, avatarUrl: true, role: true } },
        challenge: { select: { id: true, slug: true, title: true } },
        comments: {
          where: isMod ? {} : { hidden: false },
          orderBy: { createdAt: 'asc' },
          include: { author: { select: { username: true, displayName: true, avatarUrl: true, role: true } } },
        },
      },
    });
    if (!post || (post.hidden && !isMod)) throw new NotFoundException('Post tidak ditemukan');
    const locked = post.tag === PostTag.WRITEUP && !(await this.canReadWriteup(viewer, post.challengeId, post.authorId));
    const myVote = viewer
      ? (await this.prisma.postVote.findUnique({ where: { postId_userId: { postId: id, userId: viewer.id } } }))?.value ?? 0
      : 0;
    return {
      ...post,
      author: { ...post.author, id: undefined },
      isAuthor: viewer?.id === post.authorId,
      body: locked ? null : post.body,
      writeupLocked: locked,
      comments: locked ? [] : post.comments,
      myVote,
    };
  }

  async create(user: AuthUser, dto: CreatePostDto) {
    if (dto.tag === PostTag.ANNOUNCEMENT && !hasRoleAtLeast(user.role, Role.MODERATOR)) {
      throw new ForbiddenException('Hanya moderator yang dapat membuat pengumuman');
    }
    if (dto.tag === PostTag.WRITEUP) {
      if (!dto.challengeId) throw new BadRequestException('Writeup harus terkait challenge');
      const solved = await this.prisma.solve.count({ where: { userId: user.id, challengeId: dto.challengeId } });
      if (!solved) throw new ForbiddenException('Kamu harus solve challenge ini sebelum menulis writeup');
    }
    const recent = await this.prisma.post.count({ where: { authorId: user.id, createdAt: { gte: new Date(Date.now() - 60_000) } } });
    if (recent >= 3) throw new BadRequestException('Terlalu cepat membuat post, tunggu sebentar');
    const post = await this.prisma.post.create({
      data: { authorId: user.id, title: dto.title, body: dto.body, tag: dto.tag, challengeId: dto.challengeId },
      select: { id: true },
    });
    if (dto.tag === PostTag.WRITEUP) await this.achievements.checkAndGrant(user.id).catch(() => undefined);
    return post;
  }

  async update(user: AuthUser, id: string, dto: UpdatePostDto) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) throw new NotFoundException();
    if (post.authorId !== user.id) throw new ForbiddenException('Bukan post milikmu');
    if (post.locked) throw new ForbiddenException('Post dikunci moderator');
    return this.prisma.post.update({ where: { id }, data: dto, select: { id: true } });
  }

  async remove(user: AuthUser, id: string) {
    const post = await this.prisma.post.findUnique({ where: { id } });
    if (!post) throw new NotFoundException();
    const isMod = hasRoleAtLeast(user.role, Role.MODERATOR);
    if (post.authorId !== user.id && !isMod) throw new ForbiddenException();
    await this.prisma.post.delete({ where: { id } });
    if (isMod && post.authorId !== user.id) {
      await this.audit.log({ actorId: user.id, action: 'moderation.post_delete', targetType: 'post', targetId: id });
    }
    return { ok: true };
  }

  async comment(user: AuthUser, postId: string, body: string) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post || post.hidden) throw new NotFoundException();
    if (post.locked && !hasRoleAtLeast(user.role, Role.MODERATOR)) throw new ForbiddenException('Diskusi dikunci');
    if (post.tag === PostTag.WRITEUP && !(await this.canReadWriteup(user, post.challengeId, post.authorId))) {
      throw new ForbiddenException('Solve challenge dulu untuk ikut diskusi writeup');
    }
    return this.prisma.comment.create({ data: { postId, authorId: user.id, body }, select: { id: true, createdAt: true } });
  }

  async vote(user: AuthUser, postId: string, value: number) {
    const post = await this.prisma.post.findUnique({ where: { id: postId } });
    if (!post || post.hidden) throw new NotFoundException();
    return this.prisma.$transaction(async (tx) => {
      if (value === 0) await tx.postVote.deleteMany({ where: { postId, userId: user.id } });
      else
        await tx.postVote.upsert({
          where: { postId_userId: { postId, userId: user.id } },
          update: { value },
          create: { postId, userId: user.id, value },
        });
      const agg = await tx.postVote.aggregate({ where: { postId }, _sum: { value: true } });
      const score = agg._sum.value ?? 0;
      await tx.post.update({ where: { id: postId }, data: { score } });
      return { score, myVote: value };
    });
  }

  async report(user: AuthUser, dto: ReportDto) {
    const exists = await this.targetExists(dto.targetType, dto.targetId);
    if (!exists) throw new NotFoundException('Target laporan tidak ditemukan');
    const dup = await this.prisma.report.findFirst({
      where: { reporterId: user.id, targetType: dto.targetType, targetId: dto.targetId, status: ReportStatus.OPEN },
    });
    if (dup) return { ok: true, duplicate: true };
    await this.prisma.report.create({ data: { reporterId: user.id, ...dto } });
    return { ok: true };
  }

  private async targetExists(type: ReportTarget, id: string) {
    switch (type) {
      case ReportTarget.POST:
        return this.prisma.post.count({ where: { id } });
      case ReportTarget.COMMENT:
        return this.prisma.comment.count({ where: { id } });
      case ReportTarget.USER:
        return this.prisma.user.count({ where: { id } });
      case ReportTarget.CHALLENGE:
        return this.prisma.challenge.count({ where: { id } });
    }
  }

  // =========== Moderasi ===========

  async moderatePost(mod: AuthUser, id: string, dto: ModeratePostDto) {
    const post = await this.prisma.post.update({ where: { id }, data: dto, select: { id: true, pinned: true, locked: true, hidden: true } });
    await this.audit.log({ actorId: mod.id, action: 'moderation.post_update', targetType: 'post', targetId: id, meta: { ...dto } });
    return post;
  }

  async hideComment(mod: AuthUser, id: string, hidden: boolean) {
    await this.prisma.comment.update({ where: { id }, data: { hidden } });
    await this.audit.log({ actorId: mod.id, action: hidden ? 'moderation.comment_hide' : 'moderation.comment_unhide', targetType: 'comment', targetId: id });
    return { ok: true };
  }
}

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly auth: AuthService,
    private readonly warnings: WarningsService,
  ) {}

  async reports(status: ReportStatus = ReportStatus.OPEN) {
    const reports = await this.prisma.report.findMany({
      where: { status },
      orderBy: { createdAt: 'asc' },
      take: 100,
      include: {
        reporter: { select: { username: true } },
        handledBy: { select: { username: true } },
      },
    });
    // Lampirkan cuplikan konten target agar moderator tidak perlu membuka halaman lain.
    return Promise.all(
      reports.map(async (r) => ({ ...r, target: await this.targetPreview(r.targetType, r.targetId) })),
    );
  }

  private async targetPreview(type: ReportTarget, id: string) {
    switch (type) {
      case ReportTarget.POST: {
        const p = await this.prisma.post.findUnique({ where: { id }, select: { title: true, body: true, hidden: true, author: { select: { id: true, username: true } } } });
        return p ? { title: p.title, excerpt: p.body.slice(0, 300), hidden: p.hidden, author: p.author } : null;
      }
      case ReportTarget.COMMENT: {
        const c = await this.prisma.comment.findUnique({ where: { id }, select: { body: true, hidden: true, postId: true, author: { select: { id: true, username: true } } } });
        return c ? { excerpt: c.body.slice(0, 300), hidden: c.hidden, postId: c.postId, author: c.author } : null;
      }
      case ReportTarget.USER: {
        const u = await this.prisma.user.findUnique({ where: { id }, select: { id: true, username: true, isBanned: true } });
        return u ? { title: u.username, author: { id: u.id, username: u.username }, isBanned: u.isBanned } : null;
      }
      case ReportTarget.CHALLENGE: {
        const ch = await this.prisma.challenge.findUnique({ where: { id }, select: { title: true, slug: true, author: { select: { id: true, username: true } } } });
        return ch ? { title: ch.title, slug: ch.slug, author: ch.author } : null;
      }
    }
  }

  async resolve(mod: AuthUser, id: string, action: 'dismiss' | 'hide' | 'warn' | 'ban', resolution?: string, ip?: string) {
    const r = await this.prisma.report.findUnique({ where: { id } });
    if (!r) throw new NotFoundException();
    if (r.status !== ReportStatus.OPEN) throw new BadRequestException('Laporan sudah ditangani');
    const preview = await this.targetPreview(r.targetType, r.targetId);
    if (action === 'hide') {
      if (r.targetType === ReportTarget.POST) await this.prisma.post.update({ where: { id: r.targetId }, data: { hidden: true } });
      else if (r.targetType === ReportTarget.COMMENT) await this.prisma.comment.update({ where: { id: r.targetId }, data: { hidden: true } });
      else throw new BadRequestException('Aksi hide hanya untuk post/komentar');
    }
    if (action === 'warn') {
      const authorId = (preview as { author?: { id: string } } | null)?.author?.id;
      if (!authorId) throw new BadRequestException('Pemilik konten tidak ditemukan');
      await this.warnings.issueManual(mod, authorId, resolution ?? `Peringatan terkait laporan ${id}`);
    }
    if (action === 'ban') {
      const authorId = (preview as { author?: { id: string } } | null)?.author?.id;
      if (!authorId) throw new BadRequestException('Pemilik konten tidak ditemukan');
      await this.ban(mod, authorId, resolution ?? `Pelanggaran (laporan ${id})`, ip);
    }
    await this.prisma.report.update({
      where: { id },
      data: {
        status: action === 'dismiss' ? ReportStatus.DISMISSED : ReportStatus.RESOLVED,
        handledById: mod.id,
        handledAt: new Date(),
        resolution: resolution ?? action,
      },
    });
    await this.audit.log({ actorId: mod.id, action: `moderation.report_${action}`, targetType: 'report', targetId: id, ip });
    return { ok: true };
  }

  /** Moderator hanya bisa ban USER/CREATOR; Admin bisa ban siapa pun kecuali diri sendiri. */
  async ban(actor: AuthUser, userId: string, reason: string, ip?: string) {
    if (actor.id === userId) throw new BadRequestException('Tidak bisa ban diri sendiri');
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new NotFoundException('User tidak ditemukan');
    if (ROLE_WEIGHT[target.role] >= ROLE_WEIGHT[actor.role]) {
      throw new ForbiddenException('Tidak bisa ban user dengan role setara/lebih tinggi');
    }
    await this.prisma.user.update({ where: { id: userId }, data: { isBanned: true, banReason: reason } });
    await this.auth.revokeAllSessions(userId);
    // Lab user yang diblokir segera dihentikan oleh reaper.
    await this.prisma.labInstance.updateMany({
      where: { userId, status: { in: [LabStatus.STARTING, LabStatus.RUNNING] } },
      data: { expiresAt: new Date() },
    });
    await this.audit.log({ actorId: actor.id, action: 'moderation.user_ban', targetType: 'user', targetId: userId, meta: { reason }, ip });
    return { ok: true };
  }

  async unban(actor: AuthUser, userId: string, ip?: string) {
    const target = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new NotFoundException();
    if (ROLE_WEIGHT[target.role] >= ROLE_WEIGHT[actor.role]) throw new ForbiddenException();
    await this.prisma.user.update({ where: { id: userId }, data: { isBanned: false, banReason: null } });
    await this.audit.log({ actorId: actor.id, action: 'moderation.user_unban', targetType: 'user', targetId: userId, ip });
    return { ok: true };
  }
}
