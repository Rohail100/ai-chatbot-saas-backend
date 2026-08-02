import { Controller, Get, Post, Delete, Param, Query, UseGuards, UseInterceptors, UploadedFile, ParseUUIDPipe } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard, CurrentUser, PaginationQueryDto } from '@app/common';
import { DocumentsService, type UploadFile } from './documents.service';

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
    @UploadedFile() file: UploadFile,
  ) {
    return this.docs.upload(orgId, projectId, user.sub, file);
  }

  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: { sub: string },
    @Query() query: PaginationQueryDto,
  ) {
    return this.docs.list(orgId, projectId, user.sub, query.page ?? 1, query.limit ?? 20);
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
