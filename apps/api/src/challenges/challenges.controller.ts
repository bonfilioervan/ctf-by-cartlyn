import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser, MinRole, Public } from '../common/decorators';
import { AuthUser } from '../common/types';
import { CreateChallengeDto, ListChallengesQuery, ReviewDto, SubmitFlagDto, UpdateChallengeDto } from './challenge.dto';
import { ChallengesService } from './challenges.service';

@Controller('challenges')
export class ChallengesController {
  constructor(private readonly challenges: ChallengesService) {}

  @Public()
  @Get()
  list(@Query() q: ListChallengesQuery, @CurrentUser() user?: AuthUser) {
    return this.challenges.listPractice(user, q);
  }

  @Public()
  @Get(':slug')
  detail(@Param('slug') slug: string, @CurrentUser() user?: AuthUser) {
    return this.challenges.detail(slug, user);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(':id/submit')
  @HttpCode(200)
  submit(@Param('id') id: string, @Body() dto: SubmitFlagDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    return this.challenges.submitPractice(user, id, dto.flag, ip);
  }

  @Post('hints/:hintId/unlock')
  @HttpCode(200)
  unlockHint(@Param('hintId') hintId: string, @CurrentUser() user: AuthUser) {
    return this.challenges.unlockHint(user, hintId);
  }
}

@Controller('studio/challenges')
@MinRole(Role.CREATOR)
export class StudioController {
  constructor(private readonly challenges: ChallengesService) {}

  @Get()
  mine(@CurrentUser() user: AuthUser) {
    return this.challenges.myChallenges(user);
  }

  @Get(':id')
  detail(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.challenges.studioDetail(user, id);
  }

  @Post()
  create(@Body() dto: CreateChallengeDto, @CurrentUser() user: AuthUser) {
    return this.challenges.create(user, dto);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateChallengeDto, @CurrentUser() user: AuthUser) {
    return this.challenges.update(user, id, dto);
  }

  @Post(':id/submit-review')
  @HttpCode(200)
  submitReview(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.challenges.submitForReview(user, id);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.challenges.remove(user, id);
  }
}

@Controller('moderation/challenges')
@MinRole(Role.MODERATOR)
export class ChallengeModerationController {
  constructor(private readonly challenges: ChallengesService) {}

  @Get()
  queue() {
    return this.challenges.reviewQueue();
  }

  @Patch(':id/approve')
  approve(@Param('id') id: string, @Body() dto: ReviewDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    return this.challenges.review(user, id, true, dto.note, ip);
  }

  @Patch(':id/reject')
  reject(@Param('id') id: string, @Body() dto: ReviewDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    return this.challenges.review(user, id, false, dto.note, ip);
  }
}
