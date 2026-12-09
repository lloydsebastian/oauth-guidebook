import { jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import type { OAuthGuide } from '@/lib/types';

export const generatedGuides = pgTable('generated_guides', {
  slug: text('slug').primaryKey(),
  data: jsonb('data').$type<OAuthGuide>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
