import { Module } from '@nestjs/common';
import { ConversationsController } from './conversations.controller';
import { ChatModule } from '../chat/chat.module';
import { OrganizationsModule } from '../organizations/organizations.module';

@Module({
  imports: [ChatModule, OrganizationsModule],
  controllers: [ConversationsController],
})
export class ConversationsModule {}
