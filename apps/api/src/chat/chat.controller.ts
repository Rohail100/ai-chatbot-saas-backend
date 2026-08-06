import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Req,
  Res,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiKeyGuard } from '@app/common';
import { ChatService } from './chat.service';
import { WidgetConversationDto, SendMessageDto } from './dto/chat-request.dto';
import { initSse, relaySse } from '@app/common';

interface KeyRequest extends Request {
  organizationId: string;
  projectId: string;
}

@UseGuards(ApiKeyGuard)
@Controller('chat')
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Post('conversations')
  createConversation(
    @Req() req: KeyRequest,
    @Body() dto: WidgetConversationDto,
  ) {
    return this.chat.findOrCreate(
      req.organizationId,
      req.projectId,
      dto.sessionId,
    );
  }

  @Get('conversations/:id/messages')
  messages(@Req() req: KeyRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.chat.messages(req.organizationId, req.projectId, id);
  }

  @Post('conversations/:id/messages')
  async send(
    @Req() req: KeyRequest,
    @Res() res: Response,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    initSse(res);
    await relaySse(
      res,
      this.chat.streamMessage(
        req.organizationId,
        req.projectId,
        id,
        dto.content,
      ),
    );
  }
}
