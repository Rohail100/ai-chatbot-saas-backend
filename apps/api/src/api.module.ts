import { Module } from '@nestjs/common';
import { DatabaseModule } from '@app/database';
import { ConfigModule } from '@app/config';
import { CommonModule } from '@app/common';
import { StorageModule } from '@app/storage';
import { QueueModule } from '@app/queue';
import { AiModule } from '@app/ai';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { OrganizationsModule } from './organizations/organizations.module';
import { ProjectsModule } from './projects/projects.module';
import { DocumentsModule } from './documents/documents.module';
import { ChatModule } from './chat/chat.module';
import { ConversationsModule } from './conversations/conversations.module';
import { WidgetModule } from './widget/widget.module';

@Module({
  imports: [
    DatabaseModule,
    ConfigModule.forRoot(),
    CommonModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    ProjectsModule,
    DocumentsModule,
    StorageModule,
    QueueModule,
    AiModule,
    ChatModule,
    ConversationsModule,
    WidgetModule,
  ],
})
export class ApiModule {}
