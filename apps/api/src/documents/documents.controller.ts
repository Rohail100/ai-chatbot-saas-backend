import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Query,
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ParseUUIDPipe,
  Body,
} from '@nestjs/common';
import type { Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  JwtAuthGuard,
  CurrentUser,
  PaginationQueryDto,
  initSse,
  relaySse,
} from '@app/common';
import { DocumentsService } from './documents.service';
import { CreateSignedUploadDto } from './create-signed-upload.dto';
import { UploadFileDto } from './upload-file.dto';
import { UploadFileValidationPipe } from './upload-file-validation.pipe';

@UseGuards(JwtAuthGuard)
@Controller('organizations/:orgId/projects/:projectId/documents')
export class DocumentsController {
  constructor(private readonly docs: DocumentsService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  upload(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: { sub: string },
    @UploadedFile(new UploadFileValidationPipe()) file: UploadFileDto,
  ) {
    return this.docs.upload(orgId, projectId, user.sub, file);
  }

  @Post('signed-url')
  createSignedUpload(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: { sub: string },
    @Body() dto: CreateSignedUploadDto,
  ) {
    return this.docs.createSignedUpload(orgId, projectId, user.sub, dto);
  }

  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: { sub: string },
    @Query() query: PaginationQueryDto,
  ) {
    return this.docs.list(
      orgId,
      projectId,
      user.sub,
      query.page ?? 1,
      query.limit ?? 20,
    );
  }

  @Post(':id/complete')
  complete(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
  ) {
    return this.docs.confirmUpload(orgId, projectId, id, user.sub);
  }

  @Get(':id')
  get(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
  ) {
    return this.docs.get(orgId, projectId, id, user.sub);
  }

  @Get(':id/events')
  async events(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
    @Res() res: Response,
  ) {
    const doc = await this.docs.get(orgId, projectId, id, user.sub);
    initSse(res);
    await relaySse(res, this.docs.streamStatus(doc));
  }

  @Delete(':id')
  remove(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
  ) {
    return this.docs.remove(orgId, projectId, id, user.sub);
  }
}
