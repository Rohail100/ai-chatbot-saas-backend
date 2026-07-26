import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/database';
import { ConfigModule } from '@app/config';
import { CommonModule } from '@app/common';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { ProjectsModule } from './projects/projects.module';

@Module({
  imports: [
    DatabaseModule,
    ConfigModule,
    CommonModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    ProjectsModule,
  ],
})
export class ApiModule {}
