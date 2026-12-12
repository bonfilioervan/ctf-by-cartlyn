import { Body, Controller, Delete, Get, HttpCode, Module, Param, Post, Put } from '@nestjs/common';
import { Role } from '@prisma/client';
import { CurrentUser, MinRole, Public } from '../common/decorators';
import { AuthUser } from '../common/types';
import { CompleteLessonDto, LessonDto, PathDto } from './learning.dto';
import { LearningService } from './learning.service';

@Controller('learning')
export class LearningController {
  constructor(private readonly learning: LearningService) {}

  @Public()
  @Get('paths')
  paths(@CurrentUser() user?: AuthUser) {
    return this.learning.paths(user);
  }

  @Public()
  @Get('paths/:slug')
  path(@Param('slug') slug: string, @CurrentUser() user?: AuthUser) {
    return this.learning.path(slug, user);
  }

  @Public()
  @Get('paths/:slug/lessons/:lesson')
  lesson(@Param('slug') slug: string, @Param('lesson') lesson: string, @CurrentUser() user?: AuthUser) {
    return this.learning.lesson(slug, lesson, user);
  }

  @Post('lessons/:id/complete')
  @HttpCode(200)
  complete(@Param('id') id: string, @Body() dto: CompleteLessonDto, @CurrentUser() user: AuthUser) {
    return this.learning.complete(user, id, dto.answers);
  }

  @MinRole(Role.MODERATOR)
  @Post('paths')
  createPath(@Body() dto: PathDto, @CurrentUser() user: AuthUser) {
    return this.learning.createPath(user, dto);
  }

  @MinRole(Role.MODERATOR)
  @Put('paths/:id')
  updatePath(@Param('id') id: string, @Body() dto: PathDto, @CurrentUser() user: AuthUser) {
    return this.learning.updatePath(user, id, dto);
  }

  @MinRole(Role.MODERATOR)
  @Post('paths/:id/lessons')
  createLesson(@Param('id') id: string, @Body() dto: LessonDto, @CurrentUser() user: AuthUser) {
    return this.learning.upsertLesson(user, id, dto);
  }

  @MinRole(Role.MODERATOR)
  @Put('paths/:pathId/lessons/:id')
  updateLesson(@Param('pathId') pathId: string, @Param('id') id: string, @Body() dto: LessonDto, @CurrentUser() user: AuthUser) {
    return this.learning.upsertLesson(user, pathId, dto, id);
  }

  @MinRole(Role.MODERATOR)
  @Delete('lessons/:id')
  deleteLesson(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.learning.deleteLesson(user, id);
  }
}

@Module({ controllers: [LearningController], providers: [LearningService] })
export class LearningModule {}
