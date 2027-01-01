import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { request } from 'node:http'
import type { AddressInfo } from 'node:net'
import { after, before, describe, test } from 'node:test'
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose'
import { createApp } from '../src/app.ts'
import { EMPTY_DATA } from '../src/types.ts'

const FUNNEL = 'wisely.tail1234.ts.net'
const ISSUER = 'https://wisely-test.us.auth0.com/'
const AUDIENCE = 'https://wisely-api'
const OWNER = 'auth0|owner123'

/** GET /data with a chosen Host header (fetch won't let a script set one). */
function getWithHost(port: number, host: string, token?: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: '127.0.0.1', port, path: '/data', headers: { Host: host, ...(token && { Authorization: `Bearer ${token}` }) } },
      res => {
        let body = ''
        res.setEncoding('utf8').on('data', chunk => (body += chunk)).on('end', () => resolve({ status: res.statusCode ?? 0, body }))
      },
    )
    req.on('error', reject).end()
  })
}

describe('Host check with ALLOWED_HOSTS', () => {
  let port = 0
  let token = ''
  let close: () => void

  before(async () => {
    const { publicKey, privateKey } = await generateKeyPair('RS256')
    const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), kid: 'k', alg: 'RS256' }] })
    token = await new SignJWT({ sub: OWNER })
      .setProtectedHeader({ alg: 'RS256', kid: 'k' })
      .setIssuer(ISSUER).setAudience(AUDIENCE).setExpirationTime('5m')
      .sign(privateKey)

    const allowedHosts = [FUNNEL]
    const app = createApp({
      store: { load: async () => EMPTY_DATA, save: async () => {} },
      auth: { issuer: ISSUER, audience: AUDIENCE, ownerSub: OWNER, keys },
      allowedHosts,
    })
    const server = app.listen(0, '127.0.0.1')
    await new Promise(r => server.once('listening', r))
    port = (server.address() as AddressInfo).port
    allowedHosts.push(`127.0.0.1:${port}`, `localhost:${port}`)
    close = () => server.close()
  })
  after(() => close())

  test('the Funnel name gets through, with or without a port, in any case', async () => {
    for (const host of [FUNNEL, `${FUNNEL}:443`, FUNNEL.toUpperCase()]) {
      const res = await getWithHost(port, host)
      assert.equal(res.status, 401, `${host} should reach the token check`)
    }
  })

  test('the owner gets their data through the Funnel name', async () => {
    const res = await getWithHost(port, FUNNEL, token)
    assert.equal(res.status, 200)
    assert.deepEqual(JSON.parse(res.body), EMPTY_DATA)
  })

  test('localhost still works', async () => {
    assert.equal((await getWithHost(port, `127.0.0.1:${port}`)).status, 401)
    assert.equal((await getWithHost(port, `localhost:${port}`)).status, 401)
  })

  test('other hosts get 421, even with a valid token', async () => {
    for (const host of ['evil.example.com', `${FUNNEL}.evil.example.com`, `other.tail1234.ts.net`, `127.0.0.1:${port + 1}`, '127.0.0.1']) {
      const res = await getWithHost(port, host, token)
      assert.equal(res.status, 421, `${JSON.stringify(host)} should be refused`)
    }
  })
})

test('the real server reads ALLOWED_HOSTS and still listens on 127.0.0.1 only', async () => {
  const port = 20000 + Math.floor(Math.random() * 30000)
  const child = spawn(process.execPath, ['src/index.ts'], {
    env: {
      PATH: process.env.PATH,
      // Never connected to: the Host and token checks answer before the database is used.
      DATABASE_URL: 'postgres://wisely_app:x@127.0.0.1:1/wisely',
      AUTH0_DOMAIN: 'wisely-test.us.auth0.com',
      AUTH0_AUDIENCE: AUDIENCE,
      OWNER_SUB: OWNER,
      PORT: String(port),
      ALLOWED_HOSTS: `https://${FUNNEL}/, api.example.org`,
    },
  })
  try {
    const line = await new Promise<string>((resolve, reject) => {
      let out = ''
      child.stdout.setEncoding('utf8').on('data', chunk => {
        out += chunk
        if (out.includes('listening')) resolve(out)
      })
      child.once('exit', code => reject(new Error(`server exited with ${code}`)))
      setTimeout(() => reject(new Error('server did not start')), 10_000)
    })
    assert.match(line, new RegExp(`http://127\\.0\\.0\\.1:${port}`))
    assert.equal((await getWithHost(port, FUNNEL)).status, 401)
    assert.equal((await getWithHost(port, 'api.example.org')).status, 401)
    assert.equal((await getWithHost(port, 'evil.example.com')).status, 421)
  } finally {
    child.kill()
  }
})
