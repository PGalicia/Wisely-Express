import { sql } from 'drizzle-orm'
import { bigint, check, integer, pgTable, smallint, text, timestamp } from 'drizzle-orm/pg-core'

/** Money columns hold integer cents. */
const cents = (name: string) => bigint(name, { mode: 'number' })

/** A single row (id = 1) holding the user's budget. Its value is derived from amount and percent. */
export const budget = pgTable(
  'budget',
  {
    id: smallint('id').primaryKey().default(1),
    amount: cents('amount').notNull(),
    percent: smallint('percent').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  t => [
    check('budget_single_row', sql`${t.id} = 1`),
    check('budget_amount_nonnegative', sql`${t.amount} >= 0`),
    check('budget_percent_range', sql`${t.percent} between 1 and 100`),
  ],
)

export const items = pgTable(
  'items',
  {
    id: text('id').primaryKey(),
    /** Order of the item in the last PUT, so GET returns the list as it was saved. */
    position: integer('position').notNull(),
    name: text('name').notNull(),
    price: cents('price').notNull(),
    link: text('link'),
    description: text('description'),
    priority: smallint('priority').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull(),
  },
  t => [
    check('items_price_positive', sql`${t.price} > 0`),
    check('items_priority_range', sql`${t.priority} between 1 and 5`),
  ],
)
