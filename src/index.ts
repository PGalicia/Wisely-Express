import { createApp } from './app.ts'
import { createDb } from './db/client.ts'

// No auth yet: only accept connections from this machine.
const HOST = '127.0.0.1'
const PORT = Number(process.env.PORT ?? 5001)

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env and fill it in.')
  process.exit(1)
}

const { db, pool } = createDb(databaseUrl)
const app = createApp({
  db,
  allowedHosts: [`127.0.0.1:${PORT}`, `localhost:${PORT}`],
  corsOrigins: (process.env.CORS_ORIGIN ?? '')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean),
})

const server = app.listen(PORT, HOST, err => {
  if (err) {
    console.error(err)
    process.exit(1)
  }
  console.log(`Wisely API listening on http://${HOST}:${PORT}`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => void pool.end())
  })
}
