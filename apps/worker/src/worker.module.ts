import { Module } from '@nestjs/common';
import { ConfigModule } from '@app/config';

@Module({
  imports: [ConfigModule],
  controllers: [],
  providers: [],
})
export class WorkerModule {}
