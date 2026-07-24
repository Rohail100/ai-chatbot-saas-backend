import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/database';

@Module({
  imports: [DatabaseModule],
  controllers: [],
  providers: [],
})
export class ApiModule {}
