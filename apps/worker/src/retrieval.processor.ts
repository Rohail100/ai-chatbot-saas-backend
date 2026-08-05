import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Job } from 'bullmq';
import { eq, and, isNotNull, sql } from 'drizzle-orm';
import { DRIZZLE, type DrizzleDb } from '@app/database';
import { chunks, documents } from '@app/database/schema';
import { EmbeddingService } from '@app/ai';
import {
  RETRIEVAL_QUEUE,
  type RetrievalJobData,
  type RetrievalResult,
} from '@app/queue';

@Processor(RETRIEVAL_QUEUE)
export class RetrievalProcessor extends WorkerHost {
  private readonly logger = new Logger(RetrievalProcessor.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: DrizzleDb,
    private readonly embedder: EmbeddingService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  async process(job: Job<RetrievalJobData>): Promise<RetrievalResult> {
    const { query, organizationId, projectId } = job.data;
    const topK = Number(this.config.get('RETRIEVAL_TOP_K', '5'));
    const t0 = performance.now();

    this.logger.log(`Retrieval for project ${projectId}`);

    const embedding = await this.embedder.generateEmbedding(query);
    const vectorStr = `[${embedding.join(',')}]`;

    const rows = await this.db
      .select({ content: chunks.content, filename: documents.filename })
      .from(chunks)
      .innerJoin(documents, eq(documents.id, chunks.document_id))
      .where(
        and(
          eq(documents.organization_id, organizationId),
          eq(documents.project_id, projectId),
          eq(documents.status, 'ready'),
          isNotNull(chunks.embedding),
        ),
      )
      .orderBy(sql`${chunks.embedding} <-> ${vectorStr}::vector`)
      .limit(topK);

    const sources = rows.map((r) => ({
      content: r.content,
      filename: r.filename,
    }));
    const context = sources.map((s) => s.content).join('\n\n');

    this.logger.log(
      `Retrieval done in ${Math.round(performance.now() - t0)}ms (${sources.length} sources)`,
    );

    return { context, sources };
  }
}
