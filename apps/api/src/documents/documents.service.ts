import { Injectable, Inject, BadRequestException, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { eq, and, count, sql } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { documents } from '@app/database/schema';
import { StorageService } from '@app/storage';
import { INGESTION_QUEUE, type IngestionJobData } from '@app/queue';
import { OrganizationsService } from '../organizations/organizations.service';

const ALLOWED_MIME_TYPES = ['text/plain', 'text/markdown', 'application/pdf'] as const;
const MAX_FILE_SIZE = 10 * 1024 * 1024;

export interface UploadFile {
  originalname: string;
  buffer: Buffer;
  mimetype: string;
  size: number;
}

@Injectable()
export class DocumentsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly storage: StorageService,
    private readonly orgs: OrganizationsService,
    @InjectQueue(INGESTION_QUEUE) private readonly ingestionQueue: Queue,
  ) {}

  async upload(
    orgId: string,
    projectId: string,
    userId: string,
    file: UploadFile,
  ) {
    await this.orgs.verifyMembership(orgId, userId);

    if (!ALLOWED_MIME_TYPES.includes(file.mimetype as any)) {
      throw new BadRequestException(
        `Unsupported file type: ${file.mimetype}. Allowed: ${ALLOWED_MIME_TYPES.join(', ')}`,
      );
    }
    if (file.size > MAX_FILE_SIZE) {
      throw new BadRequestException('File exceeds 10MB limit');
    }

    const id = randomUUID();
    const storageKey = `orgs/${orgId}/projects/${projectId}/docs/${id}-${file.originalname}`;

    await this.storage.upload(storageKey, file.buffer, file.mimetype);

    const [doc] = await this.db
      .insert(documents)
      .values({
        id,
        organization_id: orgId,
        project_id: projectId,
        filename: file.originalname,
        storage_key: storageKey,
        mime_type: file.mimetype,
        status: 'pending',
      })
      .returning();

    await this.ingestionQueue.add('ingest', {
      documentId: doc.id,
      organizationId: orgId,
      projectId,
      storageKey,
      mimeType: file.mimetype,
    } satisfies IngestionJobData);

    return doc;
  }

  async list(orgId: string, projectId: string, userId: string, page: number, limit: number) {
    await this.orgs.verifyMembership(orgId, userId);

    const offset = (page - 1) * limit;

    const [totalResult, items] = await Promise.all([
      this.db
        .select({ count: count() })
        .from(documents)
        .where(
          and(
            eq(documents.organization_id, orgId),
            eq(documents.project_id, projectId),
          ),
        ),
      this.db.query.documents.findMany({
        where: and(
          eq(documents.organization_id, orgId),
          eq(documents.project_id, projectId),
        ),
        orderBy: (docs, { desc }) => [desc(docs.created_at)],
        offset,
        limit,
      }),
    ]);

    const total = totalResult[0]?.count ?? 0;

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async get(orgId: string, projectId: string, documentId: string, userId: string) {
    await this.orgs.verifyMembership(orgId, userId);
    const doc = await this.db.query.documents.findFirst({
      where: and(
        eq(documents.id, documentId),
        eq(documents.organization_id, orgId),
        eq(documents.project_id, projectId),
      ),
    });
    if (!doc) throw new NotFoundException('Document not found');
    return doc;
  }

  async remove(orgId: string, projectId: string, documentId: string, userId: string) {
    await this.orgs.verifyAdmin(orgId, userId);

    const doc = await this.db.query.documents.findFirst({
      where: and(
        eq(documents.id, documentId),
        eq(documents.organization_id, orgId),
        eq(documents.project_id, projectId),
      ),
    });
    if (!doc) throw new NotFoundException('Document not found');

    await this.storage.delete(doc.storage_key);
    await this.db.delete(documents).where(eq(documents.id, documentId));
  }
}
