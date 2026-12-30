import { asc, eq, sql } from 'drizzle-orm'
import type { Db } from './db/client.ts'
import { budget, items } from './db/schema.ts'
import { computeBudget, EMPTY_DATA, type Item, type Priority, type WishlistData } from './types.ts'

export async function loadData(db: Db): Promise<WishlistData> {
  // One snapshot for both reads, so a concurrent save cannot mix old and new data.
  return db.transaction(
    async tx => {
      const [b] = await tx.select().from(budget).where(eq(budget.id, 1))
      const rows = await tx.select().from(items).orderBy(asc(items.position))
      return {
        budget: b
          ? { amount: b.amount, percent: b.percent, value: computeBudget(b.amount, b.percent) }
          : { ...EMPTY_DATA.budget },
        items: rows.map(
          (r): Item => ({
            id: r.id,
            name: r.name,
            price: r.price,
            ...(r.link !== null && { link: r.link }),
            ...(r.description !== null && { description: r.description }),
            priority: r.priority as Priority,
            createdAt: r.createdAt.getTime(),
          }),
        ),
      }
    },
    { isolationLevel: 'repeatable read', accessMode: 'read only' },
  )
}

/** Replaces the budget and the whole item list. Input must already be validated. */
export async function saveData(db: Db, data: WishlistData): Promise<void> {
  const { amount, percent } = data.budget
  await db.transaction(async tx => {
    // Upserting the budget row first locks it, so concurrent saves run one after another.
    await tx
      .insert(budget)
      .values({ id: 1, amount, percent })
      .onConflictDoUpdate({ target: budget.id, set: { amount, percent, updatedAt: sql`now()` } })
    await tx.delete(items)
    if (data.items.length > 0) {
      await tx.insert(items).values(
        data.items.map((item, position) => ({
          id: item.id,
          position,
          name: item.name,
          price: item.price,
          link: item.link ?? null,
          description: item.description ?? null,
          priority: item.priority,
          createdAt: new Date(item.createdAt),
        })),
      )
    }
  })
}
