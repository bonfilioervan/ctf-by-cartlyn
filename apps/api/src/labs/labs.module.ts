import { Body, Controller, Delete, Get, HttpCode, Module, Param, Post, Put } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { ClientIp, CurrentUser, MinRole, Public } from '../common/decorators';
import { AuthUser } from '../common/types';
import { DockerService } from './docker.service';
import { LabImageDto, StartLabDto } from './labs.dto';
import { LabsService } from './labs.service';
import { TerminalGateway } from './terminal.gateway';

@Controller('labs')
export class LabsController {
  constructor(private readonly labs: LabsService) {}

  @Public()
  @Get('status')
  status() {
    return this.labs.status();
  }

  @Get('images')
  images() {
    return this.labs.images();
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthUser) {
    return this.labs.mine(user);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.labs.get(user, id);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  start(@Body() dto: StartLabDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    return this.labs.start(user, dto, ip);
  }

  @Post(':id/extend')
  @HttpCode(200)
  extend(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.labs.extend(user, id);
  }

  @Delete(':id')
  stop(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.labs.stop(user, id);
  }
}

@Controller('admin/labs')
@MinRole(Role.ADMIN)
export class AdminLabsController {
  constructor(private readonly labs: LabsService) {}

  @Get('active')
  active() {
    return this.labs.adminActive();
  }

  @Delete('active/:id')
  kill(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.labs.stop(user, id);
  }

  @Post('cleanup')
  @HttpCode(200)
  async cleanup() {
    return { removed: await this.labs.cleanupOrphans() };
  }

  @Get('images')
  images() {
    return this.labs.adminImages();
  }

  @Post('images')
  create(@Body() dto: LabImageDto, @CurrentUser() user: AuthUser) {
    return this.labs.createImage(user, dto);
  }

  @Put('images/:id')
  update(@Param('id') id: string, @Body() dto: LabImageDto, @CurrentUser() user: AuthUser) {
    return this.labs.updateImage(user, id, dto);
  }

  @Get('images/:id/verify')
  verify(@Param('id') id: string) {
    return this.labs.verifyImage(id);
  }
}

@Module({
  controllers: [LabsController, AdminLabsController],
  providers: [DockerService, LabsService, TerminalGateway],
  exports: [LabsService],
})
export class LabsModule {}
