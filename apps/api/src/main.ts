import { NestFactory } from '@nestjs/core';
import { ApiModule } from './api.module';

async function bootstrap() {
  const app = await NestFactory.create(ApiModule);
  const port = process.env.API_PORT ? parseInt(process.env.API_PORT, 10) : 3000;
  await app.listen(port);
}
bootstrap();
