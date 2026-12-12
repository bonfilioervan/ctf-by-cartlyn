import { IsBoolean, IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class StartLabDto {
  @IsString()
  labImageId!: string;

  @IsOptional()
  @IsString()
  challengeId?: string;
}

export class LabImageDto {
  @IsString()
  @Length(3, 60)
  name!: string;

  @IsString()
  @Length(3, 255)
  image!: string;

  @IsString()
  @Length(5, 2000)
  description!: string;

  @IsOptional()
  @IsString()
  shell?: string;

  @IsOptional()
  @IsInt()
  @Min(32)
  @Max(1024)
  memoryMb?: number;

  @IsOptional()
  @IsInt()
  @Min(50)
  @Max(2000)
  cpuMillis?: number;

  @IsOptional()
  @IsInt()
  @Min(16)
  @Max(512)
  pidsLimit?: number;

  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(240)
  ttlMinutes?: number;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
}
