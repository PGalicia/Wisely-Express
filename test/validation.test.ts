import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EMPTY_DATA } from '../src/types.ts'
import { parseWishlistData } from '../src/validation.ts'

const item = {
  id: 'a1b2',
  name: 'Dune: Imperium board game',
  price: 5999,
  link: 'https://example.com/dune',
  description: 'Buy at local board game shop',
  priority: 3,
  createdAt: 1767225600000,
}
const valid = { budget: { amount: 10000, percent: 37, value: 3700 }, items: [item] }

const issuesFor = (input: unknown) => {
  const r = parseWishlistData(input)
  assert.equal(r.ok, false, 'expected the input to be rejected')
  return r.ok ? [] : r.issues.map(i => i.path)
}

test('accepts valid data and the empty state', () => {
  assert.deepEqual(parseWishlistData(valid), { ok: true, data: valid })
  assert.deepEqual(parseWishlistData(EMPTY_DATA), { ok: true, data: EMPTY_DATA })
  const { link, description, ...bare } = item
  assert.equal(parseWishlistData({ ...valid, items: [bare] }).ok, true)
})

test('money must be integer cents', () => {
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, price: 59.99 }] }), ['items.0.price'])
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, price: 0 }] }), ['items.0.price'])
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, price: '5999' }] }), ['items.0.price'])
  assert.deepEqual(issuesFor({ ...valid, budget: { amount: -1, percent: 100, value: -1 } }), ['budget.amount', 'budget.value'])
})

test('budget value must match amount × percent', () => {
  assert.deepEqual(issuesFor({ ...valid, budget: { amount: 10000, percent: 37, value: 3701 } }), ['budget.value'])
  assert.deepEqual(issuesFor({ ...valid, budget: { amount: 10000, percent: 0, value: 0 } }), ['budget.percent'])
  // Rounds like the frontend: 333 × 50% = 166.5 → 167
  assert.equal(parseWishlistData({ ...valid, budget: { amount: 333, percent: 50, value: 167 } }).ok, true)
})

test('item fields follow the frontend rules', () => {
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, name: 'Lamp' }] }), ['items.0.name'])
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, name: ' Padded name' }] }), ['items.0.name'])
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, description: 'x'.repeat(101) }] }), ['items.0.description'])
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, link: 'javascript:alert(1)' }] }), ['items.0.link'])
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, priority: 6 }] }), ['items.0.priority'])
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, createdAt: -5 }] }), ['items.0.createdAt'])
})

test('rejects duplicate ids, unknown fields and wrong shapes', () => {
  assert.deepEqual(issuesFor({ ...valid, items: [item, { ...item }] }), ['items.1.id'])
  assert.deepEqual(issuesFor({ ...valid, items: [{ ...item, itemName: 'old field' }] }), ['items.0'])
  assert.deepEqual(issuesFor({ budget: valid.budget }), ['items'])
  assert.deepEqual(issuesFor(null), [''])
})
