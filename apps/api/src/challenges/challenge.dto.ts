import { Category, Difficulty } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class HintInputDto {
  @IsString()
  @Length(3, 2000)
  content!: string;
}

export class CreateChallengeDto {
  @IsString()
  @Length(3, 80)
  title!: string;

  @IsString()
  @Length(10, 20000)
  description!: string;

  @IsEnum(Category)
  category!: Category;

  @IsEnum(Difficulty)
  difficulty!: Difficulty;

  @IsInt()
  @Min(10)
  @Max(1000)
  points!: number;

  /** Wajib untuk flag statis. Diabaikan bila dynamicFlag=true (flag dibangkitkan per instance lab). */
  @IsOptional()
  @IsString()
  @Length(6, 200)
  @Matches(/^[\x21-\x7e]+$/, { message: 'Flag hanya boleh karakter ASCII yang terlihat tanpa spasi' })
  flag?: string;

  @IsOptional()
  @IsBoolean()
  dynamicFlag?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  flagFormat?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  attachmentUrl?: string;

  @IsOptional()
  @IsString()
  labImageId?: string;

  @IsOptional()
  @IsBoolean()
  availableInPractice?: boolean;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => HintInputDto)
  hints?: HintInputDto[];
}

export class UpdateChallengeDto extends CreateChallengeDto {}

export class SubmitFlagDto {
  @IsString()
  @Length(1, 200)
  flag!: string;
}

export class ListChallengesQuery {
  @IsOptional()
  @IsEnum(Category)
  category?: Category;

  @IsOptional()
  @IsEnum(Difficulty)
  difficulty?: Difficulty;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;

  @IsOptional()
  @IsString()
  @Matches(/^(solved|unsolved|all)$/)
  status?: string;
}

export class ReviewDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
