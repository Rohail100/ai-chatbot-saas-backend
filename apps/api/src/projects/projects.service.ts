import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { eq, and, sql } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { projects } from '@app/database/schema';
import { OrganizationsService } from '../organizations/organizations.service';
import type { CreateProjectDto } from './dto/create-project.dto';
import type { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly orgs: OrganizationsService,
  ) {}

  async list(orgId: string, userId: string) {
    await this.orgs.verifyMembership(orgId, userId);
    return this.db.query.projects.findMany({
      where: eq(projects.organization_id, orgId),
    });
  }

  async get(orgId: string, projectId: string, userId: string) {
    await this.orgs.verifyMembership(orgId, userId);
    const project = await this.db.query.projects.findFirst({
      where: and(
        eq(projects.id, projectId),
        eq(projects.organization_id, orgId),
      ),
    });
    if (!project) throw new NotFoundException('Project not found');
    return project;
  }

  async create(orgId: string, userId: string, dto: CreateProjectDto) {
    await this.orgs.verifyMembership(orgId, userId);
    const slug = dto.slug ?? sql`gen_random_uuid()`;
    const widget = dto.widget ?? {};
    const [project] = await this.db
      .insert(projects)
      .values({ organization_id: orgId, name: dto.name, slug, widget })
      .returning();
    return project;
  }

  async update(orgId: string, projectId: string, userId: string, dto: UpdateProjectDto) {
    await this.orgs.verifyMembership(orgId, userId);
    const values: Record<string, unknown> = {};
    if (dto.name !== undefined) values.name = dto.name;
    if (dto.slug !== undefined) values.slug = dto.slug;
    if (dto.widget !== undefined) {
      values.widget = dto.widget;
    }
    if (Object.keys(values).length === 0) return this.get(orgId, projectId, userId);

    const [updated] = await this.db
      .update(projects)
      .set(values)
      .where(
        and(
          eq(projects.id, projectId),
          eq(projects.organization_id, orgId),
        ),
      )
      .returning();
    if (!updated) throw new NotFoundException('Project not found');
    return updated;
  }

  async remove(orgId: string, projectId: string, userId: string) {
    await this.orgs.verifyAdmin(orgId, userId);
    const result = await this.db
      .delete(projects)
      .where(
        and(
          eq(projects.id, projectId),
          eq(projects.organization_id, orgId),
        ),
      )
      .returning({ id: projects.id });
    if (result.length === 0) throw new NotFoundException('Project not found');
  }
}
