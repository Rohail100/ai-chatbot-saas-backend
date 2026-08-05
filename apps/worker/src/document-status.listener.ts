import { Inject } from '@nestjs/common';
import {
  QueueEventsHost,
  QueueEventsListener,
  OnQueueEvent,
} from '@nestjs/bullmq';
import { eq } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { documents } from '@app/database/schema';
import { INGESTION_QUEUE, EMBEDDING_QUEUE } from '@app/queue';

@QueueEventsListener(INGESTION_QUEUE)
export class IngestionStatusListener extends QueueEventsHost {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {
    super();
  }

  @OnQueueEvent('active')
  async onActive(job: { jobId: string }) {
    await this.db
      .update(documents)
      .set({ status: 'processing' })
      .where(eq(documents.id, job.jobId));
  }

  @OnQueueEvent('completed')
  async onCompleted(job: {
    jobId: string;
    returnvalue?: { chunkCount?: number };
  }) {
    const chunkCount = job.returnvalue?.chunkCount;
    if (chunkCount == null) return;
    await this.db
      .update(documents)
      .set({ chunk_count: chunkCount })
      .where(eq(documents.id, job.jobId));
  }

  @OnQueueEvent('retries-exhausted')
  async onRetriesExhausted(job: { jobId: string }) {
    await this.db
      .update(documents)
      .set({ status: 'failed' })
      .where(eq(documents.id, job.jobId));
  }
}

@QueueEventsListener(EMBEDDING_QUEUE)
export class EmbeddingStatusListener extends QueueEventsHost {
  constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {
    super();
  }

  @OnQueueEvent('completed')
  async onCompleted(job: { jobId: string }) {
    await this.db
      .update(documents)
      .set({ status: 'ready' })
      .where(eq(documents.id, job.jobId));
  }

  @OnQueueEvent('retries-exhausted')
  async onRetriesExhausted(job: { jobId: string }) {
    await this.db
      .update(documents)
      .set({ status: 'failed' })
      .where(eq(documents.id, job.jobId));
  }
}
