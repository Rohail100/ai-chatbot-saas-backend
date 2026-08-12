import {
  pgTable,
  uuid,
  text,
  jsonb,
  timestamp,
  unique,
} from 'drizzle-orm/pg-core';
import { organizations } from './organizations';
import { DEFAULT_WIDGET_CONFIG, type WidgetConfig } from './widget-config';

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organization_id: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    widget: jsonb('widget')
      .$type<WidgetConfig>()
      .default(DEFAULT_WIDGET_CONFIG),
    created_at: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [unique().on(table.organization_id, table.slug)],
);
