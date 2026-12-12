import { IsBoolean, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from 'class-validator';

export class CompetitionDto {
  @IsString()
  @Length(3, 100)
  title!: string;

  @IsString()
  @Length(3, 60)
  @Matches(/^[a-z0-9-]+$/)
  slug!: string;

  @IsString()
  @Length(10, 10000)
  description!: string;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class AddCompetitionChallengeDto {
  @IsString()
  challengeId!: string;

  @IsInt()
  @Min(10)
  @Max(5000)
  initialPoints!: number;

  @IsInt()
  @Min(1)
  @Max(5000)
  minPoints!: number;

  @IsInt()
  @Min(1)
  @Max(1000)
  decay!: number;
}
