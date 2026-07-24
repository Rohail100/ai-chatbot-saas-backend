import { Global, Module } from '@nestjs/common';
import { EmbeddingService } from './embedding.service';
import { ChatService } from './chat.service';

@Global()
@Module({
  providers: [EmbeddingService, ChatService],
  exports: [EmbeddingService, ChatService],
})
export class AiModule {}
