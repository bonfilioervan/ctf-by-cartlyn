import { Body, Controller, Delete, Get, HttpCode, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ReportStatus, Role } from '@prisma/client';
import { ClientIp, CurrentUser, MinRole, Public } from '../common/decorators';
import { AuthUser } from '../common/types';
import { WarningsService } from '../warnings/warnings.module';
import {
  BanDto,
  CommentDto,
  CreatePostDto,
  ListPostsQuery,
  ModeratePostDto,
  ReportDto,
  ResolveReportDto,
  UpdatePostDto,
  VoteDto,
  WarnDto,
} from './community.dto';
import { CommunityService, ModerationService } from './community.service';

@Controller('community')
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Public()
  @Get('posts')
  list(@Query() q: ListPostsQuery, @CurrentUser() user?: AuthUser) {
    return this.community.list(q, user);
  }

  @Public()
  @Get('posts/:id')
  get(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.community.get(id, user);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('posts')
  create(@Body() dto: CreatePostDto, @CurrentUser() user: AuthUser) {
    return this.community.create(user, dto);
  }

  @Patch('posts/:id')
  update(@Param('id') id: string, @Body() dto: UpdatePostDto, @CurrentUser() user: AuthUser) {
    return this.community.update(user, id, dto);
  }

  @Delete('posts/:id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.community.remove(user, id);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('posts/:id/comments')
  comment(@Param('id') id: string, @Body() dto: CommentDto, @CurrentUser() user: AuthUser) {
    return this.community.comment(user, id, dto.body);
  }

  @Post('posts/:id/vote')
  @HttpCode(200)
  vote(@Param('id') id: string, @Body() dto: VoteDto, @CurrentUser() user: AuthUser) {
    return this.community.vote(user, id, dto.value);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('reports')
  report(@Body() dto: ReportDto, @CurrentUser() user: AuthUser) {
    return this.community.report(user, dto);
  }
}

@Controller('moderation')
@MinRole(Role.MODERATOR)
export class ModerationController {
  constructor(
    private readonly moderation: ModerationService,
    private readonly community: CommunityService,
    private readonly warnings: WarningsService,
  ) {}

  @Get('reports')
  reports(@Query('status') status?: ReportStatus) {
    const s = Object.values(ReportStatus).includes(status as ReportStatus) ? status : ReportStatus.OPEN;
    return this.moderation.reports(s);
  }

  @Patch('reports/:id')
  resolve(@Param('id') id: string, @Body() dto: ResolveReportDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    return this.moderation.resolve(user, id, dto.action, dto.resolution, ip);
  }

  @Patch('posts/:id')
  moderatePost(@Param('id') id: string, @Body() dto: ModeratePostDto, @CurrentUser() user: AuthUser) {
    return this.community.moderatePost(user, id, dto);
  }

  @Patch('comments/:id/hide')
  hideComment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.community.hideComment(user, id, true);
  }

  @Patch('comments/:id/unhide')
  unhideComment(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.community.hideComment(user, id, false);
  }

  @Post('users/:id/warn')
  @HttpCode(200)
  warn(@Param('id') id: string, @Body() dto: WarnDto, @CurrentUser() user: AuthUser) {
    return this.warnings.issueManual(user, id, dto.reason);
  }

  @Post('users/:id/ban')
  @HttpCode(200)
  ban(@Param('id') id: string, @Body() dto: BanDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    return this.moderation.ban(user, id, dto.reason, ip);
  }

  @Post('users/:id/unban')
  @HttpCode(200)
  unban(@Param('id') id: string, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    return this.moderation.unban(user, id, ip);
  }
}

@Module({
  controllers: [CommunityController, ModerationController],
  providers: [CommunityService, ModerationService],
})
export class CommunityModule {}
