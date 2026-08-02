import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, Inject } from '@nestjs/common';
import { Job } from 'bullmq';
import { eq, sql } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { documents, chunks } from '@app/database/schema';
import { EmbeddingService } from '@app/ai';
import { EMBEDDING_QUEUE, type EmbeddingJobData } from '@app/queue';

const BATCH_SIZE = 32;

@Processor(EMBEDDING_QUEUE)
export class EmbeddingProcessor extends WorkerHost {
  private readonly logger = new Logger(EmbeddingProcessor.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly embedder: EmbeddingService,
  ) {
    super();
  }

  async process(job: Job<EmbeddingJobData>): Promise<void> {
    const { documentId } = job.data;
    const t0 = performance.now();
    this.logger.log(`Processing embeddings for document ${documentId}`);

    try {
      const rows = await this.db
        .select({ id: chunks.id, content: chunks.content })
        .from(chunks)
        .where(eq(chunks.document_id, documentId));

      const total = rows.length;

      for (let i = 0; i < total; i += BATCH_SIZE) {
        const tb = performance.now();
        await this.embedBatch(rows.slice(i, i + BATCH_SIZE));
        this.logger.debug(`Document ${documentId}: batch ${Math.min(i + BATCH_SIZE, total)}/${total} done in ${Math.round(performance.now() - tb)}ms`);
      }

      await this.db
        .update(documents)
        .set({ status: 'ready' })
        .where(eq(documents.id, documentId));

      this.logger.log(`Document ${documentId}: ready in ${Math.round(performance.now() - t0)}ms`);
    } catch (error) {
      this.logger.error(`Document ${documentId}: failed after ${Math.round(performance.now() - t0)}ms`, error);
      await this.db
        .update(documents)
        .set({ status: 'failed' })
        .where(eq(documents.id, documentId));
      throw error;
    }
  }

  private async embedBatch(batch: Array<{ id: string; content: string }>): Promise<void> {
    const texts = batch.map(r => r.content);
    const embeddings = await this.embedder.generateEmbeddings(texts);

    for (let j = 0; j < batch.length; j++) {
      const vectorStr = `[${embeddings[j].join(',')}]`;
      await this.db
        .update(chunks)
        .set({ embedding: sql`${vectorStr}::vector` })
        .where(eq(chunks.id, batch[j].id));
    }
  }
}
