import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/database';
import { ConfigModule } from '@app/config';

@Module({
  imports: [DatabaseModule, ConfigModule],
  controllers: [],
  providers: [],
})
export class ApiModule {}
