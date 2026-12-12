import { Controller, Get, Global, Injectable, Module, NotFoundException, Param } from '@nestjs/common';
import { CertificateType, NotificationType, Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { CurrentUser, Public } from '../common/decorators';
import { AuthUser } from '../common/types';
import { NotificationsService } from '../notifications/notifications.module';
import { PrismaService } from '../prisma/prisma.service';

function makeSerial(): string {
  const s = randomBytes(6).toString('hex').toUpperCase();
  return `CART-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

@Injectable()
export class CertificatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Dipanggil setelah menuntaskan sebuah lesson: bila seluruh lesson di path sudah selesai,
   * terbitkan sertifikat (sekali per user+path).
   */
  async maybeIssueForPath(userId: string, pathId: string) {
    const path = await this.prisma.learningPath.findUnique({ where: { id: pathId }, include: { lessons: { select: { id: true } } } });
    if (!path || path.lessons.length === 0) return null;
    const doneCount = await this.prisma.lessonProgress.count({ where: { userId, lessonId: { in: path.lessons.map((l) => l.id) } } });
    if (doneCount < path.lessons.length) return null;

    const existing = await this.prisma.certificate.findUnique({ where: { userId_pathId: { userId, pathId } } });
    if (existing) return existing;
    try {
      const cert = await this.prisma.certificate.create({
        data: { userId, pathId, type: CertificateType.LEARNING_PATH, title: `Penyelesaian: ${path.title}`, serial: makeSerial() },
      });
      await this.notifications.notify({
        userId,
        type: NotificationType.CERTIFICATE,
        title: '🎓 Sertifikat diterbitkan',
        body: `Kamu menuntaskan learning path "${path.title}".`,
        link: `/certificates/${cert.serial}`,
      });
      return cert;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        return this.prisma.certificate.findUnique({ where: { userId_pathId: { userId, pathId } } });
      }
      throw e;
    }
  }

  async mine(userId: string) {
    return this.prisma.certificate.findMany({
      where: { userId },
      orderBy: { issuedAt: 'desc' },
      include: { path: { select: { slug: true, title: true, level: true } } },
    });
  }

  /** Verifikasi publik berdasarkan serial. */
  async verify(serial: string) {
    const cert = await this.prisma.certificate.findUnique({
      where: { serial },
      include: {
        user: { select: { username: true, displayName: true } },
        path: { select: { title: true, level: true } },
      },
    });
    if (!cert) throw new NotFoundException('Sertifikat tidak ditemukan');
    return {
      serial: cert.serial,
      title: cert.title,
      issuedAt: cert.issuedAt,
      recipient: cert.user.displayName,
      username: cert.user.username,
      path: cert.path,
      valid: true,
    };
  }
}

@Controller()
export class CertificatesController {
  constructor(private readonly certificates: CertificatesService) {}

  @Get('me/certificates')
  mine(@CurrentUser() user: AuthUser) {
    return this.certificates.mine(user.id);
  }

  @Public()
  @Get('certificates/:serial')
  verify(@Param('serial') serial: string) {
    return this.certificates.verify(serial);
  }
}

@Global()
@Module({
  controllers: [CertificatesController],
  providers: [CertificatesService],
  exports: [CertificatesService],
})
export class CertificatesModule {}
