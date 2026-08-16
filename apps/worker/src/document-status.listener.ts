import { Inject } from '@nestjs/common';
import {
  QueueEventsHost,
  QueueEventsListener,
  OnQueueEvent,
} from '@nestjs/bullmq';
import { eq, and, count } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { documents } from '@app/database/schema';
import { INGESTION_QUEUE, EMBEDDING_QUEUE } from '@app/queue';
import {
  RedisPubSubService,
  pubSubChannel,
  PROJECT_CHANNEL,
  type DocumentStatus,
  type DocumentStatusUpdate,
  type ProjectEvent,
} from '@app/common';

async function countReadyDocuments(
  db: DrizzleDb,
  projectId: string,
): Promise<number> {
  const [result] = await Promise.all([
    db
      .select({ count: count() })
      .from(documents)
      .where(
        and(eq(documents.project_id, projectId), eq(documents.status, 'ready')),
      ),
  ]);
  return result[0]?.count ?? 0;
}

@QueueEventsListener(INGESTION_QUEUE)
export class IngestionStatusListener extends QueueEventsHost {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly pubSub: RedisPubSubService,
  ) {
    super();
  }

  @OnQueueEvent('active')
  async onActive(job: { jobId: string }) {
    const [row] = await this.db
      .update(documents)
      .set({ status: 'processing' })
      .where(eq(documents.id, job.jobId))
      .returning({ projectId: documents.project_id });
    if (!row) return;
    await this.publishStatus(row.projectId, job.jobId, 'processing');
  }

  @OnQueueEvent('completed')
  async onCompleted(job: {
    jobId: string;
    returnvalue?: { chunkCount?: number };
  }) {
    const chunkCount = job.returnvalue?.chunkCount;
    if (chunkCount == null) return;
    const [row] = await this.db
      .update(documents)
      .set({ chunk_count: chunkCount })
      .where(eq(documents.id, job.jobId))
      .returning({ projectId: documents.project_id });
    if (!row) return;
    await this.publishStatus(
      row.projectId,
      job.jobId,
      'processing',
      chunkCount,
    );
  }

  @OnQueueEvent('retries-exhausted')
  async onRetriesExhausted(job: { jobId: string }) {
    const [row] = await this.db
      .update(documents)
      .set({ status: 'failed' })
      .where(eq(documents.id, job.jobId))
      .returning({ projectId: documents.project_id });
    if (!row) return;
    const readyDocumentCount = await countReadyDocuments(
      this.db,
      row.projectId,
    );
    await this.publishStatus(
      row.projectId,
      job.jobId,
      'failed',
      undefined,
      readyDocumentCount,
    );
  }

  private async publishStatus(
    projectId: string,
    documentId: string,
    status: DocumentStatus,
    chunkCount?: number,
    readyDocumentCount?: number,
  ) {
    const update: DocumentStatusUpdate = {
      documentId,
      status,
    };
    if (chunkCount != null) update.chunkCount = chunkCount;
    if (readyDocumentCount != null) update.readyDocumentCount = readyDocumentCount; 
    await this.pubSub.publish(pubSubChannel(PROJECT_CHANNEL, projectId), {
      event: 'document-status',
      data: update,
    } satisfies ProjectEvent);
  }
}

@QueueEventsListener(EMBEDDING_QUEUE)
export class EmbeddingStatusListener extends QueueEventsHost {
  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly pubSub: RedisPubSubService,
  ) {
    super();
  }

  @OnQueueEvent('completed')
  async onCompleted(job: { jobId: string }) {
    const [row] = await this.db
      .update(documents)
      .set({ status: 'ready' })
      .where(eq(documents.id, job.jobId))
      .returning({ projectId: documents.project_id });
    if (!row) return;
    const readyDocumentCount = await countReadyDocuments(
      this.db,
      row.projectId,
    );
    await this.publishStatus(
      row.projectId,
      job.jobId,
      'ready',
      readyDocumentCount,
    );
  }

  @OnQueueEvent('retries-exhausted')
  async onRetriesExhausted(job: { jobId: string }) {
    const [row] = await this.db
      .update(documents)
      .set({ status: 'failed' })
      .where(eq(documents.id, job.jobId))
      .returning({ projectId: documents.project_id });
    if (!row) return;
    const readyDocumentCount = await countReadyDocuments(
      this.db,
      row.projectId,
    );
    await this.publishStatus(
      row.projectId,
      job.jobId,
      'failed',
      readyDocumentCount,
    );
  }

  private async publishStatus(
    projectId: string,
    documentId: string,
    status: DocumentStatus,
    readyDocumentCount?: number,
  ) {
    await this.pubSub.publish(pubSubChannel(PROJECT_CHANNEL, projectId), {
      event: 'document-status',
      data: {
        documentId,
        status,
        readyDocumentCount: readyDocumentCount,
      },
    } satisfies ProjectEvent);
  }
}
