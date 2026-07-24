import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { INGESTION_QUEUE, EMBEDDING_QUEUE, RETRIEVAL_QUEUE } from './queue.types';

@Global()
@Module({
  imports: [
    BullModule.forRoot({
      connection: { url: process.env.REDIS_URL },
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
