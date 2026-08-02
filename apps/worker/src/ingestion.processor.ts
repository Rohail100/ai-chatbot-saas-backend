import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, Inject } from '@nestjs/common';
import { Job } from 'bullmq';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { documents, chunks } from '@app/database/schema';
import { StorageService } from '@app/storage';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { INGESTION_QUEUE, EMBEDDING_QUEUE, type IngestionJobData, type EmbeddingJobData } from '@app/queue';
import { PDFParse } from 'pdf-parse';

function chunkText(text: string): string[] {
  const paragraphs = text.split(/\n\s*\n/);
  const merged: string[] = [];
  let current = '';

  for (const p of paragraphs) {
    const trimmed = p.trim();
    if (!trimmed) continue;
    if (current.length + trimmed.length > 1000) {
      if (current) merged.push(current);
      current = trimmed;
    } else {
      current = current ? `${current}\n\n${trimmed}` : trimmed;
    }
  }
  if (current) merged.push(current);

  const result: string[] = [];
  for (const chunk of merged) {
    if (chunk.length > 1000) {
      const sentences = chunk.match(/[^.!?\n]+[.!?\n]*/g) ?? [chunk];
      let sub = '';
      for (const s of sentences) {
        if (sub.length + s.length > 1000) {
          if (sub) result.push(sub);
          sub = s;
        } else {
          sub += s;
        }
      }
      if (sub) result.push(sub);
    } else {
      result.push(chunk);
    }
  }

  return result.filter(c => c.trim().length > 0);
}

@Processor(INGESTION_QUEUE)
export class IngestionProcessor extends WorkerHost {
  private readonly logger = new Logger(IngestionProcessor.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly storage: StorageService,
    @InjectQueue(EMBEDDING_QUEUE) private readonly embeddingQueue: Queue,
  ) {
    super();
  }

  async process(job: Job<IngestionJobData>): Promise<void> {
    const { documentId, organizationId, storageKey, mimeType } = job.data;
    this.logger.log(`Processing document ${documentId}`);

    try {
      let t0 = performance.now();
      const data = await this.storage.download(storageKey);
      const raw = Buffer.from(data);
      this.logger.log(`Document ${documentId}: downloaded in ${Math.round(performance.now() - t0)}ms`);

      t0 = performance.now();
      let text: string;
      if (mimeType === 'application/pdf') {
        const parser = new PDFParse({ data: raw });
        text = (await parser.getText()).text;
      } else {
        text = raw.toString('utf-8');
      }
      this.logger.log(`Document ${documentId}: parsed in ${Math.round(performance.now() - t0)}ms`);

      const textChunks = chunkText(text);

      const chunkRows = textChunks.map((content, idx) => ({
        id: randomUUID(),
        document_id: documentId,
        organization_id: organizationId,
        content,
        idx,
      }));

      await this.db.insert(chunks).values(chunkRows);

      await this.db
        .update(documents)
        .set({ status: 'processing', chunk_count: chunkRows.length })
        .where(eq(documents.id, documentId));

      await this.embeddingQueue.add(
        'embed',
        { documentId, organizationId } satisfies EmbeddingJobData,
        { attempts: 3, backoff: { type: 'exponential', delay: 2000 } },
      );

      this.logger.log(`Enqueued embedding job for document ${documentId} (${chunkRows.length} chunks)`);
    } catch (error) {
      this.logger.error(`Failed to process document ${documentId}`, error);
      await this.db
        .update(documents)
        .set({ status: 'failed' })
        .where(eq(documents.id, documentId));
      throw error;
    }
  }
}
