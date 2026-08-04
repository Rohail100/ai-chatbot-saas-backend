import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UploadFileDto } from './upload-file.dto';

@Injectable()
export class UploadFileValidationPipe implements PipeTransform {
  async transform(file: unknown) {
    if (!file) {
      throw new BadRequestException('File is required');
    }

    const dto = plainToInstance(UploadFileDto, file);
    const errors = await validate(dto);
    if (errors.length > 0) {
      throw new BadRequestException(
        errors
          .map((e) => Object.values(e.constraints ?? {}).join(', '))
          .join('; '),
      );
    }

    return dto;
  }
}
