import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { readConfig } from '../src/config.ts'

const full = {
  DATABASE_URL: 'postgres://wisely_app:x@127.0.0.1:5432/wisely',
  AUTH0_DOMAIN: 'wisely-test.us.auth0.com',
  AUTH0_AUDIENCE: 'https://wisely-api',
  OWNER_SUB: 'auth0|owner123',
}

test('reads a complete configuration', () => {
  const r = readConfig({ ...full, CORS_ORIGIN: 'http://127.0.0.1:3104, http://localhost:3104' })
  assert.ok(r.ok)
  assert.equal(r.config.auth.issuer, 'https://wisely-test.us.auth0.com/')
  assert.equal(r.config.auth.jwksUrl.href, 'https://wisely-test.us.auth0.com/.well-known/jwks.json')
  assert.equal(r.config.port, 5001)
  assert.deepEqual(r.config.corsOrigins, ['http://127.0.0.1:3104', 'http://localhost:3104'])
})

test('accepts the domain written as a URL', () => {
  const r = readConfig({ ...full, AUTH0_DOMAIN: 'https://wisely-test.us.auth0.com/' })
  assert.ok(r.ok && r.config.auth.issuer === 'https://wisely-test.us.auth0.com/')
})

test('lists every missing auth setting', () => {
  for (const name of ['AUTH0_DOMAIN', 'AUTH0_AUDIENCE', 'OWNER_SUB', 'DATABASE_URL'] as const) {
    const r = readConfig({ ...full, [name]: '  ' })
    assert.ok(!r.ok)
    assert.deepEqual(r.problems, [`${name} is not set.`])
  }
  const none = readConfig({})
  assert.ok(!none.ok && none.problems.length === 4)
})

test('rejects placeholders and malformed values', () => {
  const r = readConfig({ ...full, AUTH0_DOMAIN: '<your domain>', OWNER_SUB: '<owner>', PORT: 'abc' })
  assert.ok(!r.ok)
  assert.equal(r.problems.length, 3)
})

test('the server refuses to start without auth settings', () => {
  const { AUTH0_DOMAIN, ...withoutDomain } = full
  const run = spawnSync(process.execPath, ['src/index.ts'], {
    env: { PATH: process.env.PATH, ...withoutDomain },
    encoding: 'utf8',
    timeout: 10_000,
  })
  assert.equal(run.status, 1)
  assert.match(run.stderr, /AUTH0_DOMAIN is not set/)
})
