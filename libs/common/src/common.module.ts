import { Global, Module } from '@nestjs/common';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { ApiKeyGuard } from './guards/api-key.guard';
import { CryptoService } from './crypto.service';

@Global()
@Module({
  providers: [JwtAuthGuard, ApiKeyGuard, CryptoService],
  exports: [JwtAuthGuard, ApiKeyGuard, CryptoService],
})
export class CommonModule {}
