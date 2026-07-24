import { relations } from 'drizzle-orm';
import { organizations } from './organizations';
import { users } from './users';
import { organizationUsers } from './organization_users';
import { projects } from './projects';
import { apiKeys } from './api_keys';
import { widgets } from './widgets';
import { documents } from './documents';
import { chunks } from './chunks';
import { conversations } from './conversations';
import { messages } from './messages';

export const organizationsRelations = relations(organizations, ({ many }) => ({
  organizationUsers: many(organizationUsers),
  projects: many(projects),
  apiKeys: many(apiKeys),
  widgets: many(widgets),
  documents: many(documents),
  chunks: many(chunks),
  conversations: many(conversations),
}));

export const usersRelations = relations(users, ({ many }) => ({
  organizationUsers: many(organizationUsers),
}));

export const organizationUsersRelations = relations(organizationUsers, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationUsers.organization_id],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [organizationUsers.user_id],
    references: [users.id],
  }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [projects.organization_id],
    references: [organizations.id],
  }),
  apiKeys: many(apiKeys),
  widgets: many(widgets),
  documents: many(documents),
  conversations: many(conversations),
}));

export const apiKeysRelations = relations(apiKeys, ({ one }) => ({
  organization: one(organizations, {
    fields: [apiKeys.organization_id],
    references: [organizations.id],
  }),
  project: one(projects, {
    fields: [apiKeys.project_id],
    references: [projects.id],
  }),
}));

export const widgetsRelations = relations(widgets, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [widgets.organization_id],
    references: [organizations.id],
  }),
  project: one(projects, {
    fields: [widgets.project_id],
    references: [projects.id],
  }),
  conversations: many(conversations),
}));

export const documentsRelations = relations(documents, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [documents.organization_id],
    references: [organizations.id],
  }),
  project: one(projects, {
    fields: [documents.project_id],
    references: [projects.id],
  }),
  chunks: many(chunks),
}));

export const chunksRelations = relations(chunks, ({ one }) => ({
  document: one(documents, {
    fields: [chunks.document_id],
    references: [documents.id],
  }),
  organization: one(organizations, {
    fields: [chunks.organization_id],
    references: [organizations.id],
  }),
}));

export const conversationsRelations = relations(conversations, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [conversations.organization_id],
    references: [organizations.id],
  }),
  project: one(projects, {
    fields: [conversations.project_id],
    references: [projects.id],
  }),
  widget: one(widgets, {
    fields: [conversations.widget_id],
    references: [widgets.id],
  }),
  messages: many(messages),
}));

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversation_id],
    references: [conversations.id],
  }),
}));
