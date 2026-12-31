import { z } from 'zod'
import { computeBudget, type WishlistData } from './types.ts'

// Limits shared with the frontend (Wisely-Next src/lib/validation.ts).
export const NAME_MIN = 5
export const DESCRIPTION_MAX = 100
// Limits of the API's own, so one request cannot store unbounded data.
export const NAME_MAX = 200
export const LINK_MAX = 2048
export const ID_MAX = 100
export const ITEMS_MAX = 1000
/** $100 billion. Keeps amount × percent well inside Number.MAX_SAFE_INTEGER. */
export const CENTS_MAX = 10_000_000_000_000
/** The largest time a JavaScript Date can hold. */
const TIME_MAX = 8.64e15

const cents = z.int().min(0).max(CENTS_MAX)

/** An http(s) address with a dotted host name, like the frontend's normalizeLink accepts. */
function isWebAddress(s: string) {
  try {
    const u = new URL(s)
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.includes('.') && !/\s/.test(s)
  } catch {
    return false
  }
}

const itemSchema = z.strictObject({
  id: z.string().min(1).max(ID_MAX),
  name: z
    .string()
    .refine(s => s === s.trim(), 'Must not start or end with spaces')
    .refine(s => s.length >= NAME_MIN, `Must be at least ${NAME_MIN} characters`)
    .refine(s => s.length <= NAME_MAX, `Must be at most ${NAME_MAX} characters`),
  price: z.int().min(1, 'Must be more than 0 cents').max(CENTS_MAX),
  link: z.string().max(LINK_MAX).refine(isWebAddress, 'Must be an http or https web address').optional(),
  description: z.string().max(DESCRIPTION_MAX).optional(),
  priority: z.literal([1, 2, 3, 4, 5], 'Must be a whole number from 1 to 5'),
  createdAt: z.int().min(0).max(TIME_MAX),
})

const budgetSchema = z
  .strictObject({
    amount: cents,
    percent: z.int().min(1).max(100),
    value: cents,
  })
  .refine(b => b.value === computeBudget(b.amount, b.percent), {
    message: 'Must equal amount × percent / 100, rounded to the nearest cent',
    path: ['value'],
  })

export const wishlistDataSchema = z
  .strictObject({
    budget: budgetSchema,
    items: z.array(itemSchema).max(ITEMS_MAX),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>()
    data.items.forEach((item, i) => {
      if (seen.has(item.id)) ctx.addIssue({ code: 'custom', message: 'Duplicate item id', path: ['items', i, 'id'] })
      seen.add(item.id)
    })
  }) satisfies z.ZodType<WishlistData>

export type ValidationIssue = { path: string; message: string }

export function parseWishlistData(
  input: unknown,
): { ok: true; data: WishlistData } | { ok: false; issues: ValidationIssue[] } {
  const result = wishlistDataSchema.safeParse(input)
  if (result.success) return { ok: true, data: result.data }
  return {
    ok: false,
    issues: result.error.issues.map(i => ({ path: i.path.join('.'), message: i.message })),
  }
}
