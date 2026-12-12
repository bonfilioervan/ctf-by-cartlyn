import { PostTag, ReportTarget } from '@prisma/client';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePostDto {
  @IsString()
  @Length(5, 160)
  title!: string;

  @IsString()
  @Length(10, 20000)
  body!: string;

  @IsEnum(PostTag)
  tag!: PostTag;

  @IsOptional()
  @IsString()
  challengeId?: string;
}

export class UpdatePostDto {
  @IsOptional()
  @IsString()
  @Length(5, 160)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(10, 20000)
  body?: string;
}

export class CommentDto {
  @IsString()
  @Length(1, 5000)
  body!: string;
}

export class VoteDto {
  @IsInt()
  @IsIn([-1, 0, 1])
  value!: number;
}

export class ReportDto {
  @IsEnum(ReportTarget)
  targetType!: ReportTarget;

  @IsString()
  targetId!: string;

  @IsString()
  @Length(5, 500)
  reason!: string;
}

export class ListPostsQuery {
  @IsOptional()
  @IsEnum(PostTag)
  tag?: PostTag;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  page?: number;
}

export class ModeratePostDto {
  @IsOptional()
  @IsBoolean()
  pinned?: boolean;

  @IsOptional()
  @IsBoolean()
  locked?: boolean;

  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}

export class ResolveReportDto {
  @IsIn(['dismiss', 'hide', 'warn', 'ban'])
  action!: 'dismiss' | 'hide' | 'warn' | 'ban';

  @IsOptional()
  @IsString()
  @MaxLength(500)
  resolution?: string;
}

export class BanDto {
  @IsString()
  @Length(3, 255)
  reason!: string;
}

export class WarnDto {
  @IsString()
  @Length(3, 500)
  reason!: string;
}
