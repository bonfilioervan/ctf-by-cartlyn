import { Global, Injectable, Module } from '@nestjs/common';
import { Prisma, XpCategory } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { rankFor } from '../common/rank.util';

type Tx = Prisma.TransactionClient;

/** Kolom pool XP per kategori. totalXp selalu diperbarui bersamaan agar rank & leaderboard konsisten. */
const POOL_FIELD: Record<XpCategory, 'xp' | 'learningXp' | 'competitionXp'> = {
  PRACTICE: 'xp',
  LEARNING: 'learningXp',
  COMPETITION: 'competitionXp',
};

@Injectable()
export class XpService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Menambah XP ke pool kategori terkait + totalXp, serta mencatat ledger XpEvent — dalam transaksi yang sama.
   * Learning XP, Practice XP, dan Competition XP disimpan terpisah (diminta), rank memakai totalXp.
   */
  async award(tx: Tx, userId: string, amount: number, category: XpCategory, reason: string, refId?: string) {
    if (amount === 0) {
      const u = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { totalXp: true } });
      return { totalXp: u.totalXp, rank: rankFor(u.totalXp), rankUp: false };
    }
    const before = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { totalXp: true } });
    await tx.xpEvent.create({ data: { userId, amount, category, reason, refId } });
    const after = await tx.user.update({
      where: { id: userId },
      data: { [POOL_FIELD[category]]: { increment: amount }, totalXp: { increment: amount } },
      select: { totalXp: true },
    });
    const rb = rankFor(before.totalXp);
    const ra = rankFor(after.totalXp);
    return { totalXp: after.totalXp, rank: ra, rankUp: ra.level > rb.level };
  }

  async summary(userId: string) {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { xp: true, learningXp: true, competitionXp: true, totalXp: true },
    });
    const position = await this.prisma.user.count({ where: { totalXp: { gt: u.totalXp }, isBanned: false } });
    return { ...u, rank: rankFor(u.totalXp), globalPosition: position + 1 };
  }
}

@Global()
@Module({ providers: [XpService], exports: [XpService] })
export class XpModule {}
