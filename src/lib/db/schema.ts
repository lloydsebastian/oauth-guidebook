import { integer, jsonb, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import type { OAuthGuide } from '@/lib/types';

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const generatedGuides = pgTable(
  'generated_guides',
  {
    sessionId: text('session_id').notNull(),
    slug: text('slug').notNull(),
    shareId: text('share_id').notNull(),
    data: jsonb('data').$type<OAuthGuide>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.slug] })]
);

export const mcpConnections = pgTable('mcp_connections', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  label: text('label').notNull().default('Primary Agent'),
  token: text('token').notNull().unique(),
  status: text('status').notNull().default('pending'), // 'pending' | 'connected' | 'revoked'
  clientName: text('client_name'),
  connectedAt: timestamp('connected_at', { withTimezone: true }),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  requestCount: integer('request_count').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});
