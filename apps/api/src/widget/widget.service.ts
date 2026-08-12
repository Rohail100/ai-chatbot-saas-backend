import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { projects } from '@app/database/schema';
import { OrganizationsService } from '../organizations/organizations.service';
import { EMBED_JS, WIDGET_HTML } from './widget-assets';

@Injectable()
export class WidgetService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly orgs: OrganizationsService,
  ) {}

  async getConfig(projectId: string, userId: string | null) {
    const project = await this.db.query.projects.findFirst({
      where: eq(projects.id, projectId),
    });
    if (!project) throw new NotFoundException('Project not found');
    // for dashboard, verify that the user is a member
    if (userId) {
      await this.orgs.verifyMembership(project.organization_id, userId);
    }
    return {
      projectId: project.id,
      name: project.name,
      widget: project.widget,
    };
  }

  getEmbed(): string {
    return EMBED_JS;
  }

  getPage(): string {
    return WIDGET_HTML;
  }
}
