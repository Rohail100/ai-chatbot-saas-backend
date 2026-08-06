import { Global, Module } from '@nestjs/common';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { ApiKeyGuard } from './guards/api-key.guard';
import { CryptoService } from './crypto.service';
import { RedisPubSubService } from './redis-pub-sub.service';

@Global()
@Module({
  providers: [JwtAuthGuard, ApiKeyGuard, CryptoService, RedisPubSubService],
  exports: [JwtAuthGuard, ApiKeyGuard, CryptoService, RedisPubSubService],
})
export class CommonModule {}
