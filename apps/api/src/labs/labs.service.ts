import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { ChallengeStatus, LabStatus, Role } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { generateDynamicFlag, hashFlag } from '../common/crypto.util';
import { AuthUser, hasRoleAtLeast } from '../common/types';
import { labsEnabled } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { DockerService } from './docker.service';
import { FLAG_PATH_RE, IMAGE_NAME_RE, SHELL_RE } from './lab-security';
import { LabImageDto, StartLabDto } from './labs.dto';

const ACTIVE = [LabStatus.STARTING, LabStatus.RUNNING];

@Injectable()
export class LabsService implements OnModuleInit {
  private readonly logger = new Logger(LabsService.name);
  /** Mutex per user: mencegah race dua request start bersamaan melewati kuota. */
  private readonly starting = new Set<string>();
  private reaping = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly docker: DockerService,
    private readonly audit: AuditService,
  ) {}

  get maxPerUser() {
    return Math.max(1, Number(process.env.LAB_MAX_PER_USER ?? 1));
  }
  get maxGlobal() {
    return Math.max(1, Number(process.env.LAB_MAX_GLOBAL ?? 50));
  }

  async onModuleInit() {
    if (!labsEnabled()) return;
    if (await this.docker.ping()) {
      await this.cleanupOrphans().catch((e) => this.logger.warn(`Cleanup orphan gagal: ${e.message}`));
    } else {
      this.logger.warn('Docker daemon tidak terjangkau — fitur lab tidak tersedia sampai Docker aktif.');
    }
  }

  async status() {
    const enabled = labsEnabled();
    const dockerOnline = enabled ? await this.docker.ping() : false;
    const running = await this.prisma.labInstance.count({ where: { status: { in: ACTIVE } } });
    return { enabled, dockerOnline, running, maxGlobal: this.maxGlobal, maxPerUser: this.maxPerUser };
  }

  async images() {
    return this.prisma.labImage.findMany({
      where: { enabled: true },
      select: { id: true, name: true, description: true, ttlMinutes: true, memoryMb: true, cpuMillis: true },
      orderBy: { name: 'asc' },
    });
  }

  async mine(user: AuthUser) {
    return this.prisma.labInstance.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: {
        id: true,
        status: true,
        labImageId: true,
        challengeId: true,
        expiresAt: true,
        createdAt: true,
        stoppedAt: true,
        error: true,
        labImage: { select: { name: true, description: true } },
        challenge: { select: { slug: true, title: true } },
      },
    });
  }

  async get(user: AuthUser, id: string) {
    const inst = await this.prisma.labInstance.findUnique({
      where: { id },
      include: { labImage: { select: { name: true, description: true, ttlMinutes: true } }, challenge: { select: { slug: true, title: true } } },
    });
    if (!inst || (inst.userId !== user.id && !hasRoleAtLeast(user.role, Role.ADMIN))) throw new NotFoundException('Lab tidak ditemukan');
    const { flagHash: _f, containerId: _c, ...rest } = inst;
    return rest;
  }

  async start(user: AuthUser, dto: StartLabDto, ip?: string) {
    if (!labsEnabled()) throw new ServiceUnavailableException('Fitur lab dinonaktifkan');
    if (!(await this.docker.ping())) throw new ServiceUnavailableException('Docker daemon tidak tersedia');
    if (this.starting.has(user.id)) throw new ConflictException('Lab sedang disiapkan, tunggu sebentar');
    this.starting.add(user.id);
    try {
      return await this.doStart(user, dto, ip);
    } finally {
      this.starting.delete(user.id);
    }
  }

  private async doStart(user: AuthUser, dto: StartLabDto, ip?: string) {
    const image = await this.prisma.labImage.findUnique({ where: { id: dto.labImageId } });
    if (!image || !image.enabled) throw new NotFoundException('Lab image tidak tersedia');

    let challengeId: string | null = null;
    let dynamic = false;
    if (dto.challengeId) {
      const c = await this.prisma.challenge.findUnique({ where: { id: dto.challengeId } });
      if (!c || c.status !== ChallengeStatus.APPROVED || c.labImageId !== image.id) {
        throw new BadRequestException('Challenge tidak cocok dengan lab image');
      }
      challengeId = c.id;
      dynamic = c.dynamicFlag;
    }

    const active = await this.prisma.labInstance.count({ where: { userId: user.id, status: { in: ACTIVE } } });
    if (active >= this.maxPerUser) throw new ConflictException(`Maksimal ${this.maxPerUser} lab aktif per user. Hentikan lab lain dulu.`);
    const globalActive = await this.prisma.labInstance.count({ where: { status: { in: ACTIVE } } });
    if (globalActive >= this.maxGlobal) throw new ServiceUnavailableException('Kapasitas lab penuh, coba beberapa menit lagi');

    const meta = await this.docker.inspectLabImage(image.image).catch((e: Error) => {
      throw new ServiceUnavailableException(e.message);
    });
    if (dynamic && (!meta.flagPath || !FLAG_PATH_RE.test(meta.flagPath))) {
      throw new ServiceUnavailableException('Image lab tidak mendefinisikan label cartlyn.flag.path yang valid');
    }

    const expiresAt = new Date(Date.now() + image.ttlMinutes * 60_000);
    const inst = await this.prisma.labInstance.create({
      data: { userId: user.id, labImageId: image.id, challengeId, status: LabStatus.STARTING, expiresAt },
    });

    let containerId: string | undefined;
    try {
      containerId = await this.docker.createAndStart({
        instanceId: inst.id,
        userId: user.id,
        image: image.image,
        network: this.docker.network,
        memoryMb: image.memoryMb,
        cpuMillis: image.cpuMillis,
        pidsLimit: image.pidsLimit,
        expiresAt,
        runtime: process.env.LAB_RUNTIME || undefined,
      });
      let flagHash: string | null = null;
      if (dynamic && meta.flagPath) {
        const flag = generateDynamicFlag();
        await this.docker.injectFlag(containerId, meta.flagPath, flag);
        flagHash = hashFlag(flag);
      }
      await this.prisma.labInstance.update({
        where: { id: inst.id },
        data: { containerId, status: LabStatus.RUNNING, flagHash },
      });
      await this.audit.log({ actorId: user.id, action: 'lab.start', targetType: 'lab', targetId: inst.id, meta: { image: image.name }, ip });
      return this.get(user, inst.id);
    } catch (e) {
      this.logger.error(`Gagal start lab ${inst.id}: ${(e as Error).message}`);
      if (containerId) await this.docker.remove(containerId).catch(() => undefined);
      await this.prisma.labInstance.update({
        where: { id: inst.id },
        data: { status: LabStatus.ERROR, error: (e as Error).message.slice(0, 480), stoppedAt: new Date() },
      });
      throw new ServiceUnavailableException('Gagal menjalankan lab. Coba lagi nanti.');
    }
  }

  async stop(user: AuthUser, id: string, reason: LabStatus = LabStatus.STOPPED) {
    const inst = await this.prisma.labInstance.findUnique({ where: { id } });
    if (!inst || (inst.userId !== user.id && !hasRoleAtLeast(user.role, Role.ADMIN))) throw new NotFoundException('Lab tidak ditemukan');
    await this.terminate(inst.id, inst.containerId, reason);
    await this.audit.log({ actorId: user.id, action: 'lab.stop', targetType: 'lab', targetId: id });
    return { ok: true };
  }

  /** Perpanjang sekali sebesar TTL, maksimal 2x TTL sejak dibuat. */
  async extend(user: AuthUser, id: string) {
    const inst = await this.prisma.labInstance.findUnique({ where: { id }, include: { labImage: true } });
    if (!inst || inst.userId !== user.id) throw new NotFoundException('Lab tidak ditemukan');
    if (inst.status !== LabStatus.RUNNING) throw new BadRequestException('Lab tidak berjalan');
    const ttl = inst.labImage.ttlMinutes * 60_000;
    const max = inst.createdAt.getTime() + ttl * 2;
    const next = Math.min(max, inst.expiresAt.getTime() + ttl);
    if (next <= inst.expiresAt.getTime()) throw new BadRequestException('Batas perpanjangan tercapai');
    return this.prisma.labInstance.update({ where: { id }, data: { expiresAt: new Date(next) }, select: { id: true, expiresAt: true } });
  }

  private async terminate(id: string, containerId: string | null, status: LabStatus) {
    if (containerId) await this.docker.remove(containerId).catch((e) => this.logger.warn(`Remove ${containerId} gagal: ${e.message}`));
    await this.prisma.labInstance.updateMany({
      where: { id, status: { in: ACTIVE } },
      data: { status, stoppedAt: new Date() },
    });
  }

  /** Dipakai gateway terminal: hanya pemilik lab yang RUNNING & belum kedaluwarsa. */
  async resolveForTerminal(userId: string, instanceId: string) {
    const inst = await this.prisma.labInstance.findUnique({ where: { id: instanceId }, include: { labImage: true } });
    if (!inst || inst.userId !== userId) throw new ForbiddenException('Lab bukan milikmu');
    if (inst.status !== LabStatus.RUNNING || !inst.containerId) throw new BadRequestException('Lab tidak berjalan');
    if (inst.expiresAt < new Date()) throw new BadRequestException('Lab sudah kedaluwarsa');
    const shell = SHELL_RE.test(inst.labImage.shell) ? inst.labImage.shell : '/bin/sh';
    return { containerId: inst.containerId, shell, expiresAt: inst.expiresAt };
  }

  /** Reaper: hentikan lab kedaluwarsa, lab milik user yang diblokir, dan container yang mati. */
  @Interval(15_000)
  async reap() {
    if (!labsEnabled() || this.reaping) return;
    this.reaping = true;
    try {
      const now = new Date();
      const due = await this.prisma.labInstance.findMany({
        where: { status: { in: ACTIVE }, OR: [{ expiresAt: { lt: now } }, { user: { isBanned: true } }] },
        take: 50,
      });
      for (const inst of due) {
        await this.terminate(inst.id, inst.containerId, LabStatus.EXPIRED);
        this.logger.log(`Lab ${inst.id} dihentikan (expired/banned)`);
      }
      const running = await this.prisma.labInstance.findMany({
        where: { status: LabStatus.RUNNING, containerId: { not: null }, createdAt: { lt: new Date(now.getTime() - 30_000) } },
        take: 100,
      });
      for (const inst of running) {
        if (!(await this.docker.isRunning(inst.containerId!))) await this.terminate(inst.id, inst.containerId, LabStatus.STOPPED);
      }
    } catch (e) {
      this.logger.warn(`Reaper error: ${(e as Error).message}`);
    } finally {
      this.reaping = false;
    }
  }

  /** Hapus container berlabel cartlyn.lab yang tidak lagi tercatat aktif di database. */
  async cleanupOrphans() {
    const containers = await this.docker.listLabContainers();
    const ids = containers.map((c) => c.Labels['cartlyn.instance']).filter(Boolean);
    const active = new Set(
      (await this.prisma.labInstance.findMany({ where: { id: { in: ids }, status: { in: ACTIVE } }, select: { id: true } })).map((i) => i.id),
    );
    let removed = 0;
    for (const c of containers) {
      if (!active.has(c.Labels['cartlyn.instance'])) {
        await this.docker.remove(c.Id).catch(() => undefined);
        removed++;
      }
    }
    if (removed) this.logger.log(`Membersihkan ${removed} container lab yatim`);
    return removed;
  }

  // ========= Admin =========

  async adminActive() {
    return this.prisma.labInstance.findMany({
      where: { status: { in: ACTIVE } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        createdAt: true,
        expiresAt: true,
        containerId: true,
        user: { select: { username: true } },
        labImage: { select: { name: true } },
      },
    });
  }

  async adminImages() {
    return this.prisma.labImage.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { instances: true, challenges: true } } } });
  }

  private validateImage(dto: LabImageDto) {
    if (!IMAGE_NAME_RE.test(dto.image)) throw new BadRequestException('Nama image tidak valid (wajib menyertakan tag, mis. cartlyn/lab-x:1.0)');
    if (dto.image.endsWith(':latest')) throw new BadRequestException('Tag :latest tidak diizinkan — pin versi image');
    if (dto.shell && !SHELL_RE.test(dto.shell)) throw new BadRequestException('Shell tidak valid');
  }

  async createImage(user: AuthUser, dto: LabImageDto) {
    this.validateImage(dto);
    const img = await this.prisma.labImage.create({ data: dto });
    await this.audit.log({ actorId: user.id, action: 'admin.lab_image_create', targetType: 'labImage', targetId: img.id, meta: { image: dto.image } });
    return img;
  }

  async updateImage(user: AuthUser, id: string, dto: LabImageDto) {
    this.validateImage(dto);
    const img = await this.prisma.labImage.update({ where: { id }, data: dto });
    await this.audit.log({ actorId: user.id, action: 'admin.lab_image_update', targetType: 'labImage', targetId: id, meta: { image: dto.image, enabled: dto.enabled ?? null } });
    return img;
  }

  async verifyImage(id: string) {
    const img = await this.prisma.labImage.findUnique({ where: { id } });
    if (!img) throw new NotFoundException();
    try {
      const meta = await this.docker.inspectLabImage(img.image);
      return { ok: true, ...meta };
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
  }
}
