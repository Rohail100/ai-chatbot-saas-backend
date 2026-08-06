import {
  Injectable,
  Inject,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { eq, and, count } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { documents } from '@app/database/schema';
import { StorageService } from '@app/storage';
import { INGESTION_QUEUE, type IngestionJobData } from '@app/queue';
import {
  RedisPubSubService,
  pubSubChannel,
  DOCUMENT_STATUS_CHANNEL,
  type DocumentStatusUpdate,
  type SseFrame,
} from '@app/common';
import { OrganizationsService } from '../organizations/organizations.service';
import {
  MAX_FILE_SIZE,
  type CreateSignedUploadDto,
} from './create-signed-upload.dto';
import { UploadFileDto } from './upload-file.dto';

type DocumentRow = typeof documents.$inferSelect;

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly storage: StorageService,
    private readonly orgs: OrganizationsService,
    private readonly config: ConfigService,
    private readonly pubSub: RedisPubSubService,
    @InjectQueue(INGESTION_QUEUE) private readonly ingestionQueue: Queue,
  ) {}

  async upload(
    orgId: string,
    projectId: string,
    userId: string,
    file: UploadFileDto,
  ) {
    await this.orgs.verifyMembership(orgId, userId);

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

    await this.ingestionQueue.add(
      'ingest',
      {
        documentId: doc.id,
        organizationId: orgId,
        projectId,
        storageKey,
        mimeType: file.mimetype,
      } satisfies IngestionJobData,
      { jobId: doc.id },
    );

    return doc;
  }

  async createSignedUpload(
    orgId: string,
    projectId: string,
    userId: string,
    dto: CreateSignedUploadDto,
  ) {
    await this.orgs.verifyMembership(orgId, userId);

    const id = randomUUID();
    const storageKey = `orgs/${orgId}/projects/${projectId}/docs/${id}-${dto.filename}`;

    const [doc] = await this.db
      .insert(documents)
      .values({
        id,
        organization_id: orgId,
        project_id: projectId,
        filename: dto.filename,
        storage_key: storageKey,
        mime_type: dto.mimeType,
        status: 'pending',
      })
      .returning();

    const ttl = Number(
      this.config.get('STORAGE_UPLOAD_URL_TTL_SECONDS', '900'),
    );
    const uploadUrl = await this.storage.getPresignedUrl(storageKey, 'upload', {
      mimeType: dto.mimeType,
      expiresIn: ttl,
    });

    return {
      documentId: doc.id,
      uploadUrl,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  async confirmUpload(
    orgId: string,
    projectId: string,
    documentId: string,
    userId: string,
  ) {
    await this.orgs.verifyMembership(orgId, userId);

    const doc = await this.db.query.documents.findFirst({
      where: and(
        eq(documents.id, documentId),
        eq(documents.organization_id, orgId),
        eq(documents.project_id, projectId),
      ),
    });
    if (!doc) throw new NotFoundException('Document not found');

    if (doc.status !== 'pending') {
      this.logger.log(
        `Document ${documentId} not pending (${doc.status}), skipping`,
      );
      return;
    }

    const size = await this.storage.objectSize(doc.storage_key);
    if (size === null) {
      throw new BadRequestException(
        'Upload not found in storage; upload the file before completing',
      );
    }
    if (size > MAX_FILE_SIZE) {
      await this.storage.delete(doc.storage_key);
      await this.db.delete(documents).where(eq(documents.id, documentId));
      throw new BadRequestException('File exceeds 10MB limit');
    }

    await this.ingestionQueue.add(
      'ingest',
      {
        documentId: doc.id,
        organizationId: doc.organization_id,
        projectId: doc.project_id,
        storageKey: doc.storage_key,
        mimeType: doc.mime_type,
      } satisfies IngestionJobData,
      { jobId: doc.id },
    );
  }

  async list(
    orgId: string,
    projectId: string,
    userId: string,
    page: number,
    limit: number,
  ) {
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

  async get(
    orgId: string,
    projectId: string,
    documentId: string,
    userId: string,
  ) {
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

  async remove(
    orgId: string,
    projectId: string,
    documentId: string,
    userId: string,
  ) {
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

  async *streamStatus(doc: DocumentRow): AsyncGenerator<SseFrame> {
    yield {
      event: 'status',
      data: {
        documentId: doc.id,
        status: doc.status,
        chunkCount: doc.chunk_count,
      } satisfies DocumentStatusUpdate,
    };
    if (doc.status === 'ready' || doc.status === 'failed') return;

    const channel = pubSubChannel(DOCUMENT_STATUS_CHANNEL, doc.id);
    const queue: DocumentStatusUpdate[] = [];
    let resolveWait: (() => void) | null = null;
    const unsubscribe = this.pubSub.subscribe<DocumentStatusUpdate>(
      channel,
      (update) => {
        queue.push(update);
        resolveWait?.();
        resolveWait = null;
      },
    );
    try {
      while (true) {
        const update = queue.shift();
        if (update) {
          yield { event: 'status', data: update };
          if (update.status === 'ready' || update.status === 'failed') return;
        } else {
          await new Promise<void>((resolve) => {
            resolveWait = resolve;
          });
        }
      }
    } finally {
      unsubscribe();
    }
  }
}
