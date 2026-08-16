import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { eq, and, sql, count } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import {
  projects,
  documents,
  chunks,
  conversations,
} from '@app/database/schema';
import { OrganizationsService } from '../organizations/organizations.service';
import type { CreateProjectDto } from './dto/create-project.dto';
import type { UpdateProjectDto } from './dto/update-project.dto';
import {
  RedisPubSubService,
  pubSubChannel,
  PROJECT_CHANNEL,
  type ProjectEvent,
  type SseFrame,
} from '@app/common';

@Injectable()
export class ProjectsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly orgs: OrganizationsService,
    private readonly pubSub: RedisPubSubService,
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
      columns: {
        widget: false,
      },
      where: and(
        eq(projects.id, projectId),
        eq(projects.organization_id, orgId),
      ),
    });
    if (!project) throw new NotFoundException('Project not found');

    const projectScoped = and(
      eq(documents.organization_id, orgId),
      eq(documents.project_id, projectId),
    );

    const [docResult, chunkResult, convResult] = await Promise.all([
      this.db.select({ count: count() }).from(documents).where(projectScoped),
      this.db
        .select({ count: count() })
        .from(chunks)
        .innerJoin(documents, eq(chunks.document_id, documents.id))
        .where(projectScoped),
      this.db
        .select({ count: count() })
        .from(conversations)
        .where(
          and(
            eq(conversations.organization_id, orgId),
            eq(conversations.project_id, projectId),
          ),
        ),
    ]);

    return {
      ...project,
      total_documents: docResult[0]?.count ?? 0,
      total_chunks: chunkResult[0]?.count ?? 0,
      total_conversations: convResult[0]?.count ?? 0,
    };
  }

  async create(orgId: string, userId: string, dto: CreateProjectDto) {
    await this.orgs.verifyMembership(orgId, userId);
    const slug = dto.slug ?? sql`gen_random_uuid()`;
    const [project] = await this.db
      .insert(projects)
      .values({ organization_id: orgId, name: dto.name, slug })
      .returning();
    return project;
  }

  async update(
    orgId: string,
    projectId: string,
    userId: string,
    dto: UpdateProjectDto,
  ) {
    await this.orgs.verifyMembership(orgId, userId);
    const values: Record<string, unknown> = {};
    if (dto.name !== undefined) values.name = dto.name;
    if (dto.slug !== undefined) values.slug = dto.slug;
    if (dto.widget !== undefined) {
      if (Object.values(dto.widget).some((v) => !v)) {
        throw new BadRequestException('widget values cannot be empty');
      }
      values.widget = dto.widget;
    }
    if (Object.keys(values).length === 0)
      return this.get(orgId, projectId, userId);

    const [updated] = await this.db
      .update(projects)
      .set(values)
      .where(
        and(eq(projects.id, projectId), eq(projects.organization_id, orgId)),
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
        and(eq(projects.id, projectId), eq(projects.organization_id, orgId)),
      )
      .returning({ id: projects.id });
    if (result.length === 0) throw new NotFoundException('Project not found');
  }

  async projectUpdateStream(
    orgId: string,
    projectId: string,
    userId: string,
    signal: AbortSignal,
  ): Promise<AsyncGenerator<SseFrame>> {
    await this.orgs.verifyMembership(orgId, userId);

    return this.streamProjectUpdates(orgId, projectId, signal);
  }

  private async *streamProjectUpdates(
    orgId: string,
    projectId: string,
    signal: AbortSignal,
  ): AsyncGenerator<SseFrame> {
    const channel = pubSubChannel(PROJECT_CHANNEL, projectId);
    const queue: ProjectEvent[] = [];
    let resolveWait: (() => void) | null = null;
    const unsubscribe = this.pubSub.subscribe<ProjectEvent>(
      channel,
      (update) => {
        queue.push(update);
        resolveWait?.();
        resolveWait = null;
      },
    );

    const abort = new Promise<void>((resolve) => {
      signal.addEventListener('abort', () => resolve(), { once: true });
    });

    try {
      const [readyResult] = await Promise.all([
        this.db
          .select({ count: count() })
          .from(documents)
          .where(
            and(
              eq(documents.organization_id, orgId),
              eq(documents.project_id, projectId),
              eq(documents.status, 'ready'),
            ),
          ),
      ]);
      yield {
        event: 'ready-doc-count',
        data: { count: readyResult[0]?.count ?? 0 },
      };
      while (true) {
        const update = queue.shift();
        if (!update) {
          await Promise.race([
            new Promise<void>((resolve) => {
              resolveWait = resolve;
            }),
            abort,
          ]);
          if (signal.aborted) return;
          continue;
        }
        yield { event: update.event, data: update.data };
      }
    } finally {
      unsubscribe();
    }
  }
}
