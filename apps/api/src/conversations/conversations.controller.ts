import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard, CurrentUser, PaginationQueryDto } from '@app/common';
import { ChatService } from '../chat/chat.service';
import { OrganizationsService } from '../organizations/organizations.service';
import {
  CreateConversationDto,
  SendMessageDto,
} from '../chat/dto/chat-request.dto';
import { initSse, relaySse } from '../chat/sse.util';

@UseGuards(JwtAuthGuard)
@Controller('organizations/:orgId/projects/:projectId/conversations')
export class ConversationsController {
  constructor(
    private readonly chat: ChatService,
    private readonly orgs: OrganizationsService,
  ) {}

  @Post()
  async create(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: { sub: string },
    @Body() dto: CreateConversationDto,
  ) {
    await this.orgs.verifyMembership(orgId, user.sub);
    return this.chat.create(orgId, projectId, dto.sessionId);
  }

  @Get()
  async list(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: { sub: string },
    @Query() query: PaginationQueryDto,
  ) {
    await this.orgs.verifyMembership(orgId, user.sub);
    return this.chat.list(orgId, projectId, query.page ?? 1, query.limit ?? 20);
  }

  @Get(':id')
  async get(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
  ) {
    await this.orgs.verifyMembership(orgId, user.sub);
    return this.chat.get(orgId, projectId, id);
  }

  @Get(':id/messages')
  async messages(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
  ) {
    await this.orgs.verifyMembership(orgId, user.sub);
    return this.chat.messages(orgId, projectId, id);
  }

  @Post(':id/messages')
  async send(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
    @Res() res: Response,
    @Body() dto: SendMessageDto,
  ) {
    await this.orgs.verifyMembership(orgId, user.sub);
    initSse(res);
    await relaySse(
      res,
      this.chat.streamMessage(orgId, projectId, id, dto.content),
    );
  }

  @Delete(':id')
  async remove(
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: { sub: string },
  ) {
    await this.orgs.verifyAdmin(orgId, user.sub);
    return this.chat.remove(orgId, projectId, id);
  }
}
