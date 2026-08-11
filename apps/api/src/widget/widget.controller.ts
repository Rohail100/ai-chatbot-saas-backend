import { Controller, Get, Res, Req, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiKeyGuard } from '@app/common';
import { WidgetService } from './widget.service';

interface KeyRequest extends Request {
  organizationId: string;
  projectId: string;
}

@Controller('widget')
export class WidgetController {
  constructor(private readonly widget: WidgetService) {}

  @UseGuards(ApiKeyGuard)
  @Get('config')
  async config(@Req() req: KeyRequest) {
    return this.widget.getConfig(req.projectId);
  }

  @Get('embed.js')
  embed(@Res() res: Response) {
    res.type('text/javascript').send(this.widget.getEmbed());
  }

  @Get()
  page(@Res() res: Response) {
    res.type('text/html').send(this.widget.getPage());
  }
}
