// Mirrors src/lib/types.ts in PGalicia/Wisely-Next.

/** Money is stored in integer cents to avoid floating-point drift. */
export type Cents = number

export type Priority = 1 | 2 | 3 | 4 | 5

export interface Item {
  id: string
  name: string
  price: Cents
  link?: string
  description?: string
  priority: Priority
  /** Milliseconds since the Unix epoch. */
  createdAt: number
}

export interface Budget {
  /** The amount the user entered. */
  amount: Cents
  /** Share of the amount to spend, 1–100. */
  percent: number
  /** amount × percent, rounded to cents. This is the money that gets allocated. */
  value: Cents
}

export interface WishlistData {
  budget: Budget
  items: Item[]
}

/** What a new database returns: no items and a zero budget. Matches the frontend's first-visit state. */
export const EMPTY_DATA: WishlistData = { budget: { amount: 0, percent: 100, value: 0 }, items: [] }

/** Same formula as computeBudget in Wisely-Next's src/lib/money.ts. */
export function computeBudget(amount: Cents, percent: number): Cents {
  return Math.round((amount * percent) / 100)
}
