import { jsonb, pgTable, serial, timestamp, varchar } from 'drizzle-orm/pg-core';
import { usersTable } from './auth';

export const playerProfilesTable = pgTable('player_profiles', {
  userId: varchar('user_id')
    .primaryKey()
    .references(() => usersTable.id, { onDelete: 'cascade' }),
  profile: jsonb('profile').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const matchRecordsTable = pgTable('match_records', {
  id: serial('id').primaryKey(),
  userId: varchar('user_id')
    .notNull()
    .references(() => usersTable.id, { onDelete: 'cascade' }),
  mode: varchar('mode').notNull(),
  ruleId: varchar('rule_id').notNull(),
  winner: varchar('winner').notNull(),
  score: varchar('score').notNull(),
  stats: jsonb('stats').notNull(),
  rewards: jsonb('rewards').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});
