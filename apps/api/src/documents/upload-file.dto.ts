import {
  IsDefined,
  IsIn,
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE } from './create-signed-upload.dto';

export class UploadFileDto {
  @IsString()
  @MinLength(1)
  @MaxLength(255)
  @Matches(/^[^/\\]+$/, {
    message: 'filename must not contain path separators',
  })
  originalname!: string;

  @IsIn(ALLOWED_MIME_TYPES)
  mimetype!: (typeof ALLOWED_MIME_TYPES)[number];

  @IsInt()
  @Min(1)
  @Max(MAX_FILE_SIZE, { message: 'file exceeds 10MB limit' })
  size!: number;

  @IsDefined()
  buffer!: Buffer;
}
