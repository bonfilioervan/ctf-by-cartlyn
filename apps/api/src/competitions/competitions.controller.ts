import { Body, Controller, Delete, Get, HttpCode, Module, Param, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { ChallengesModule } from '../challenges/challenges.module';
import { SubmitFlagDto } from '../challenges/challenge.dto';
import { ClientIp, CurrentUser, MinRole, Public } from '../common/decorators';
import { AuthUser } from '../common/types';
import { AddCompetitionChallengeDto, CompetitionDto } from './competitions.dto';
import { CompetitionsService } from './competitions.service';

@Controller('competitions')
export class CompetitionsController {
  constructor(private readonly comps: CompetitionsService) {}

  @Public()
  @Get()
  list(@CurrentUser() user?: AuthUser) {
    return this.comps.list(user);
  }

  @Public()
  @Get(':slug')
  detail(@Param('slug') slug: string, @CurrentUser() user?: AuthUser) {
    return this.comps.detail(slug, user);
  }

  @Public()
  @Get(':slug/scoreboard')
  scoreboard(@Param('slug') slug: string) {
    return this.comps.scoreboard(slug);
  }

  @Get(':slug/challenges/:challengeSlug')
  challenge(@Param('slug') slug: string, @Param('challengeSlug') cs: string, @CurrentUser() user: AuthUser) {
    return this.comps.challengeDetail(slug, cs, user);
  }

  @Post(':id/join')
  @HttpCode(200)
  join(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.comps.join(user, id);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post(':id/challenges/:challengeId/submit')
  @HttpCode(200)
  submit(
    @Param('id') id: string,
    @Param('challengeId') challengeId: string,
    @Body() dto: SubmitFlagDto,
    @CurrentUser() user: AuthUser,
    @ClientIp() ip: string,
  ) {
    return this.comps.submit(user, id, challengeId, dto.flag, ip);
  }

  @MinRole(Role.ADMIN)
  @Post()
  create(@Body() dto: CompetitionDto, @CurrentUser() user: AuthUser) {
    return this.comps.create(user, dto);
  }

  @MinRole(Role.ADMIN)
  @Put(':id')
  update(@Param('id') id: string, @Body() dto: CompetitionDto, @CurrentUser() user: AuthUser) {
    return this.comps.update(user, id, dto);
  }

  @MinRole(Role.ADMIN)
  @Get(':id/admin/challenges')
  adminChallenges(@Param('id') id: string) {
    return this.comps.adminChallenges(id);
  }

  @MinRole(Role.ADMIN)
  @Post(':id/admin/challenges')
  addChallenge(@Param('id') id: string, @Body() dto: AddCompetitionChallengeDto, @CurrentUser() user: AuthUser) {
    return this.comps.addChallenge(user, id, dto);
  }

  @MinRole(Role.ADMIN)
  @Delete(':id/admin/challenges/:challengeId')
  removeChallenge(@Param('id') id: string, @Param('challengeId') challengeId: string, @CurrentUser() user: AuthUser) {
    return this.comps.removeChallenge(user, id, challengeId);
  }
}

@Module({ imports: [ChallengesModule], controllers: [CompetitionsController], providers: [CompetitionsService] })
export class CompetitionsModule {}
