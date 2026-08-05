import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import {
  INGESTION_QUEUE,
  EMBEDDING_QUEUE,
  RETRIEVAL_QUEUE,
} from './queue.types';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        connection: { url: config.getOrThrow<string>('REDIS_URL') },
      }),
    }),
    BullModule.registerQueue(
      { name: INGESTION_QUEUE },
      { name: EMBEDDING_QUEUE },
      { name: RETRIEVAL_QUEUE },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
