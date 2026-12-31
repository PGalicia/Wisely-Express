import assert from 'node:assert/strict'
import type { AddressInfo } from 'node:net'
import { after, before, describe, test } from 'node:test'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, UnsecuredJWT, type JWTPayload } from 'jose'
import { createApp } from '../src/app.ts'
import { EMPTY_DATA, type WishlistData } from '../src/types.ts'

const ISSUER = 'https://wisely-test.us.auth0.com/'
const AUDIENCE = 'https://wisely-api'
const OWNER = 'auth0|owner123'
const ORIGIN = 'http://127.0.0.1:3104'

const saved: WishlistData = {
  budget: { amount: 10000, percent: 50, value: 5000 },
  items: [{ id: 'a1', name: 'Board game', price: 5999, priority: 3, createdAt: 1767225600000 }],
}

let baseUrl = ''
let stored: WishlistData = EMPTY_DATA
let keysBroken = false
let sign: (claims?: JWTPayload, opts?: { issuer?: string; audience?: string; expiresIn?: string | number }) => Promise<string>
let signWithOtherKey: () => Promise<string>
let close: () => void

before(async () => {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const other = await generateKeyPair('RS256')
  const jwk = { ...(await exportJWK(publicKey)), kid: 'test-key', alg: 'RS256' }
  const localKeys = createLocalJWKSet({ keys: [jwk] })

  sign = (claims = { sub: OWNER }, opts = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(opts.issuer ?? ISSUER)
      .setAudience(opts.audience ?? AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(opts.expiresIn ?? '5m')
      .sign(privateKey)
  signWithOtherKey = () =>
    new SignJWT({ sub: OWNER })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(ISSUER).setAudience(AUDIENCE).setExpirationTime('5m')
      .sign(other.privateKey)

  const allowedHosts: string[] = []
  const app = createApp({
    store: { load: async () => stored, save: async d => void (stored = d) },
    auth: {
      issuer: ISSUER,
      audience: AUDIENCE,
      ownerSub: OWNER,
      keys: (header, token) => {
        if (keysBroken) throw new TypeError('fetch failed')
        return localKeys(header, token)
      },
    },
    allowedHosts,
    corsOrigins: [ORIGIN],
  })
  const server = app.listen(0, '127.0.0.1')
  await new Promise(r => server.once('listening', r))
  const { port } = server.address() as AddressInfo
  allowedHosts.push(`127.0.0.1:${port}`)
  baseUrl = `http://127.0.0.1:${port}`
  close = () => server.close()
})
after(() => close())

const get = (token?: string, headers: Record<string, string> = {}) =>
  fetch(`${baseUrl}/data`, { headers: { ...(token && { Authorization: `Bearer ${token}` }), ...headers } })
const put = (token: string | undefined, body: unknown) =>
  fetch(`${baseUrl}/data`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  })

describe('401: missing or invalid token', () => {
  test('no Authorization header', async () => {
    const res = await get()
    assert.equal(res.status, 401)
    assert.equal(res.headers.get('www-authenticate'), 'Bearer realm="wisely"')
  })

  test('PUT without a token is refused and saves nothing', async () => {
    stored = EMPTY_DATA
    const res = await put(undefined, saved)
    assert.equal(res.status, 401)
    assert.deepEqual(stored, EMPTY_DATA)
  })

  const invalid: [string, () => Promise<string | Record<string, string>>][] = [
    ['not a JWT', async () => 'not-a-token'],
    ['a different auth scheme', async () => ({ Authorization: `Basic ${btoa('user:pass')}` })],
    ['signed with another key', () => signWithOtherKey()],
    ['wrong issuer', () => sign(undefined, { issuer: 'https://evil.example/' })],
    ['wrong audience', () => sign(undefined, { audience: 'https://other-api' })],
    ['expired', () => sign(undefined, { expiresIn: Math.floor(Date.now() / 1000) - 60 })],
    ['HS256 instead of RS256', () =>
      new SignJWT({ sub: OWNER }).setProtectedHeader({ alg: 'HS256' }).setIssuer(ISSUER).setAudience(AUDIENCE)
        .setExpirationTime('5m').sign(new TextEncoder().encode('a-shared-secret-that-is-long-enough!'))],
    ['unsigned (alg: none)', async () =>
      new UnsecuredJWT({ sub: OWNER }).setIssuer(ISSUER).setAudience(AUDIENCE).setExpirationTime('5m').encode()],
  ]
  for (const [name, make] of invalid) {
    test(name, async () => {
      const t = await make()
      const res = typeof t === 'string' ? await get(t) : await get(undefined, t)
      assert.equal(res.status, 401)
      assert.match(res.headers.get('www-authenticate') ?? '', /^Bearer realm="wisely", error="invalid_token"$/)
      assert.ok((await res.json()).error)
    })
  }
})

describe('403: valid token for someone else', () => {
  test('another user', async () => {
    const res = await get(await sign({ sub: 'auth0|someone-else' }))
    assert.equal(res.status, 403)
    assert.match((await res.json()).error, /isn’t allowed/)
  })
  test('no sub claim', async () => {
    assert.equal((await get(await sign({}))).status, 403)
  })
  test('PUT from another user saves nothing', async () => {
    stored = EMPTY_DATA
    assert.equal((await put(await sign({ sub: 'auth0|someone-else' }), saved)).status, 403)
    assert.deepEqual(stored, EMPTY_DATA)
  })
})

describe('200: the owner', () => {
  test('GET returns the list', async () => {
    stored = saved
    const res = await get(await sign())
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), saved)
  })
  test('PUT saves the list', async () => {
    stored = EMPTY_DATA
    const res = await put(await sign(), saved)
    assert.equal(res.status, 200)
    assert.deepEqual(stored, saved)
  })
  test('validation still applies after auth', async () => {
    assert.equal((await put(await sign(), { budget: saved.budget })).status, 400)
  })
})

describe('around auth', () => {
  test('CORS preflight allows the Authorization header without a token', async () => {
    const res = await fetch(`${baseUrl}/data`, {
      method: 'OPTIONS',
      headers: { Origin: ORIGIN, 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'authorization,content-type' },
    })
    assert.equal(res.status, 204)
    assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN)
    assert.match(res.headers.get('access-control-allow-headers') ?? '', /Authorization/)
  })
  test('503, not 401, when Auth0’s keys can’t be fetched', async t => {
    t.mock.method(console, 'error', () => {})
    keysBroken = true
    try {
      assert.equal((await get(await sign())).status, 503)
    } finally {
      keysBroken = false
    }
  })
})
