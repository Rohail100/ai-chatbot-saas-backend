import { Module } from '@nestjs/common';
import { ConfigModule } from '@app/config';
import { DatabaseModule } from '@app/database';
import { QueueModule } from '@app/queue';
import { AiModule } from '@app/ai';
import { StorageModule } from '@app/storage';
import { IngestionProcessor } from './ingestion.processor';
import { EmbeddingProcessor } from './embedding.processor';

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    QueueModule,
    AiModule,
    StorageModule,
  ],
  providers: [IngestionProcessor, EmbeddingProcessor],
})
export class WorkerModule {}
