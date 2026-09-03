import { Module } from '@nestjs/common';
import { ConfigModule, workerConfigValidationSchema } from '@app/config';
import { DatabaseModule } from '@app/database';
import { QueueModule } from '@app/queue';
import { EmbeddingService } from '@app/ai';
import { StorageModule } from '@app/storage';
import { CommonModule } from '@app/common';
import { IngestionProcessor } from './ingestion.processor';
import { EmbeddingProcessor } from './embedding.processor';
import { RetrievalProcessor } from './retrieval.processor';
import {
  IngestionStatusListener,
  EmbeddingStatusListener,
} from './document-status.listener';

@Module({
  imports: [
    ConfigModule.forRoot({ validationSchema: workerConfigValidationSchema }),
    DatabaseModule,
    QueueModule,
    StorageModule,
    CommonModule,
  ],
  providers: [
    EmbeddingService,
    IngestionProcessor,
    EmbeddingProcessor,
    RetrievalProcessor,
    IngestionStatusListener,
    EmbeddingStatusListener,
  ],
})
export class WorkerModule {}
