import { pgTable, uuid, text, integer, timestamp } from 'drizzle-orm/pg-core';
import { vector } from 'drizzle-orm/pg-core';
import { documents } from './documents';
import { organizations } from './organizations';

export const chunks = pgTable('chunks', {
  id: uuid('id').defaultRandom().primaryKey(),
  document_id: uuid('document_id')
    .notNull()
    .references(() => documents.id, { onDelete: 'cascade' }),
  organization_id: uuid('organization_id')
    .notNull()
    .references(() => organizations.id, { onDelete: 'cascade' }),
  content: text('content').notNull(),
  embedding: vector('embedding', { dimensions: 384 }),
  idx: integer('idx').notNull(),
  created_at: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});
