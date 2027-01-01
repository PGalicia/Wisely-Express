import { createRemoteJWKSet } from 'jose'
import { createApp } from './app.ts'
import { readConfig } from './config.ts'
import { loadData, saveData } from './data.ts'
import { createDb } from './db/client.ts'

// Only accept connections from this machine. Tailscale Funnel reaches the API through this address too.
const HOST = '127.0.0.1'

const settings = readConfig(process.env)
if (!settings.ok) {
  console.error(`Wisely API not started. Fix these settings in .env (see .env.example):\n- ${settings.problems.join('\n- ')}`)
  process.exit(1)
}
const { databaseUrl, port, allowedHosts, corsOrigins, auth } = settings.config

const { db, pool } = createDb(databaseUrl)
const app = createApp({
  store: { load: () => loadData(db), save: data => saveData(db, data) },
  auth: { issuer: auth.issuer, audience: auth.audience, ownerSub: auth.ownerSub, keys: createRemoteJWKSet(auth.jwksUrl) },
  allowedHosts,
  corsOrigins,
})

const server = app.listen(port, HOST, err => {
  if (err) {
    console.error(err)
    process.exit(1)
  }
  console.log(`Wisely API listening on http://${HOST}:${port} (tokens from ${auth.issuer})`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => void pool.end())
  })
}
