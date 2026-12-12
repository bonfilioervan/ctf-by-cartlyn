import { Module } from '@nestjs/common';
import { ChallengeModerationController, ChallengesController, StudioController } from './challenges.controller';
import { ChallengesService } from './challenges.service';

@Module({
  controllers: [ChallengesController, StudioController, ChallengeModerationController],
  providers: [ChallengesService],
  exports: [ChallengesService],
})
export class ChallengesModule {}
