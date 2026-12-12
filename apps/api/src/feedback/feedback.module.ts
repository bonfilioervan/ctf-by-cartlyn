import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, Post } from '@nestjs/common';
import { ChallengeStatus, Role } from '@prisma/client';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { CurrentUser, MinRole } from '../common/decorators';
import { AuthUser } from '../common/types';
import { PrismaService } from '../prisma/prisma.service';
import { PRACTICE } from '../common/constants';

export class ChallengeFeedbackDto {
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  message?: string;
}

export class GeneralFeedbackDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @IsString()
  @MaxLength(1000)
  message!: string;
}

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  /** Feedback challenge: hanya boleh setelah menyelesaikan challenge tersebut. */
  async submitForChallenge(user: AuthUser, challengeId: string, dto: ChallengeFeedbackDto) {
    const challenge = await this.prisma.challenge.findUnique({ where: { id: challengeId } });
    if (!challenge || challenge.status !== ChallengeStatus.APPROVED) throw new NotFoundException('Challenge tidak ditemukan');
    const solved = await this.prisma.solve.count({ where: { userId: user.id, challengeId } });
    if (!solved) throw new ForbiddenException('Selesaikan challenge ini dulu sebelum memberi feedback');
    await this.prisma.feedback.upsert({
      where: { userId_challengeId: { userId: user.id, challengeId } },
      update: { rating: dto.rating, message: dto.message ?? null },
      create: { userId: user.id, challengeId, rating: dto.rating, message: dto.message ?? null },
    });
    return { ok: true };
  }

  async submitGeneral(user: AuthUser, dto: GeneralFeedbackDto) {
    const recent = await this.prisma.feedback.count({
      where: { userId: user.id, challengeId: null, createdAt: { gte: new Date(Date.now() - 60_000) } },
    });
    if (recent >= 3) throw new BadRequestException('Terlalu banyak feedback, coba lagi sebentar lagi');
    await this.prisma.feedback.create({ data: { userId: user.id, challengeId: null, rating: dto.rating ?? 5, message: dto.message } });
    return { ok: true };
  }

  async adminList() {
    const items = await this.prisma.feedback.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: { user: { select: { username: true } }, challenge: { select: { slug: true, title: true } } },
    });
    return items;
  }
}

@Controller()
export class FeedbackController {
  constructor(private readonly feedback: FeedbackService) {}

  @Post('challenges/:id/feedback')
  @HttpCode(200)
  challenge(@Param('id') id: string, @Body() dto: ChallengeFeedbackDto, @CurrentUser() user: AuthUser) {
    return this.feedback.submitForChallenge(user, id, dto);
  }

  @Post('feedback')
  @HttpCode(200)
  general(@Body() dto: GeneralFeedbackDto, @CurrentUser() user: AuthUser) {
    return this.feedback.submitGeneral(user, dto);
  }

  @MinRole(Role.ADMIN)
  @Get('admin/feedback')
  adminList() {
    return this.feedback.adminList();
  }
}

@Module({ controllers: [FeedbackController], providers: [FeedbackService] })
export class FeedbackModule {}
