import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/database';
import { ConfigModule } from '@app/config';
import { CommonModule } from '@app/common';
import { StorageModule } from '@app/storage';
import { QueueModule } from '@app/queue';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { ProjectsModule } from './projects/projects.module';
import { DocumentsModule } from './documents/documents.module';

@Module({
  imports: [
    DatabaseModule,
    ConfigModule,
    CommonModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    ProjectsModule,
    DocumentsModule,
    StorageModule,
    QueueModule,
  ],
})
export class ApiModule {}
