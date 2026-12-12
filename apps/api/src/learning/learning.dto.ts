import { Difficulty } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CompleteLessonDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  answers!: number[];
}

export class PathDto {
  @IsString()
  @Length(3, 80)
  title!: string;

  @IsString()
  @Length(3, 60)
  @Matches(/^[a-z0-9-]+$/)
  slug!: string;

  @IsString()
  @Length(10, 5000)
  description!: string;

  @IsEnum(Difficulty)
  level!: Difficulty;

  @IsOptional()
  @IsInt()
  order?: number;

  @IsOptional()
  @IsBoolean()
  published?: boolean;
}

export class QuizInputDto {
  @IsString()
  @Length(3, 1000)
  question!: string;

  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(6)
  @IsString({ each: true })
  options!: string[];

  @IsInt()
  @Min(0)
  @Max(5)
  answerIndex!: number;

  @IsOptional()
  @IsString()
  explanation?: string;
}

export class LessonDto {
  @IsString()
  @Length(3, 100)
  title!: string;

  @IsString()
  @Length(3, 60)
  @Matches(/^[a-z0-9-]+$/)
  slug!: string;

  @IsString()
  @Length(10, 100000)
  content!: string;

  @IsOptional()
  @IsInt()
  order?: number;

  @IsInt()
  @Min(0)
  @Max(500)
  xpReward!: number;

  @IsOptional()
  @IsString()
  challengeId?: string;

  @IsOptional()
  @IsString()
  labImageId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => QuizInputDto)
  questions?: QuizInputDto[];
}
