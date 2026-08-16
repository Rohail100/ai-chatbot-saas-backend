import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Res,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard, CurrentUser, initSse, relaySse } from '@app/common';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@UseGuards(JwtAuthGuard)
@Controller('organizations/:orgId/projects')
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentUser() user: { sub: string },
  ) {
    return this.projects.list(orgId, user.sub);
  }

  @Post()
  create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @CurrentUser() user: { sub: string },
    @Body() dto: CreateProjectDto,
  ) {
    return this.projects.create(orgId, user.sub, dto);
  }

  @Get(':id/events')
  async events(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
    @Res() res: Response,
  ) {
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    const stream = await this.projects.projectUpdateStream(
      orgId,
      id,
      user.sub,
      controller.signal,
    );
    initSse(res);
    await relaySse(res, stream);
  }

  @Get(':id')
  get(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
  ) {
    return this.projects.get(orgId, id, user.sub);
  }

  @Patch(':id')
  update(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projects.update(orgId, id, user.sub, dto);
  }

  @Delete(':id')
  remove(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
  ) {
    return this.projects.remove(orgId, id, user.sub);
  }
}
