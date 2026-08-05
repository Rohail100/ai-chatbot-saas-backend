import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const ALLOWED_MIME_TYPES = [
  'text/plain',
  'text/markdown',
  'application/pdf',
] as const;

export const MAX_FILE_SIZE = 10 * 1024 * 1024;

export class CreateSignedUploadDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/^[^/\\]+$/, {
    message: 'filename must not contain path separators',
  })
  filename!: string;

  @IsIn(ALLOWED_MIME_TYPES)
  mimeType!: (typeof ALLOWED_MIME_TYPES)[number];

  @Type(() => Number)
  @IsInt()
  @Min(1, { message: 'size must be at least 1 byte' })
  @Max(MAX_FILE_SIZE, { message: 'file exceeds 10MB limit' })
  size!: number;
}
