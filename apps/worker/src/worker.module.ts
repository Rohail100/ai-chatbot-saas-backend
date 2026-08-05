import { Module } from '@nestjs/common';
import { ConfigModule } from '@app/config';
import { DatabaseModule } from '@app/database';
import { QueueModule } from '@app/queue';
import { AiModule } from '@app/ai';
import { StorageModule } from '@app/storage';
import { IngestionProcessor } from './ingestion.processor';
import { EmbeddingProcessor } from './embedding.processor';
import { RetrievalProcessor } from './retrieval.processor';
import {
  IngestionStatusListener,
  EmbeddingStatusListener,
} from './document-status.listener';

@Module({
  imports: [ConfigModule, DatabaseModule, QueueModule, AiModule, StorageModule],
  providers: [
    IngestionProcessor,
    EmbeddingProcessor,
    RetrievalProcessor,
    IngestionStatusListener,
    EmbeddingStatusListener,
  ],
})
export class WorkerModule {}
