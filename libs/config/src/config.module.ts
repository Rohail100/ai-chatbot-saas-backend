import { Global, Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule } from '@nestjs/config';
import {
  type ConfigValidationFn,
  configValidationSchema,
} from './config.schema';

@Global()
@Module({})
export class ConfigModule {
  static forRoot(options?: { validationSchema?: ConfigValidationFn }) {
    const validate = options?.validationSchema ?? configValidationSchema;
    return {
      module: ConfigModule,
      imports: [
        NestConfigModule.forRoot({
          isGlobal: true,
          envFilePath: '.env',
          validate,
        }),
      ],
    };
  }
}
