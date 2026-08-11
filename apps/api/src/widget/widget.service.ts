import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { projects } from '@app/database/schema';
import { mergeWidgetConfig, type WidgetConfig } from './widget-config';
import { EMBED_JS, WIDGET_HTML } from './widget-assets';

export interface WidgetConfigResponse {
  projectId: string;
  name: string;
  widget: WidgetConfig;
}

@Injectable()
export class WidgetService {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}

  async getConfig(projectId: string): Promise<WidgetConfigResponse> {
    const project = await this.db.query.projects.findFirst({
      where: eq(projects.id, projectId),
    });
    if (!project) throw new NotFoundException('Project not found');
    return {
      projectId: project.id,
      name: project.name,
      widget: mergeWidgetConfig(project.widget),
    };
  }

  getEmbed(): string {
    return EMBED_JS;
  }

  getPage(): string {
    return WIDGET_HTML;
  }
}
