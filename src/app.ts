import cors from 'cors'
import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import { loadData, saveData } from './data.ts'
import type { Db } from './db/client.ts'
import { parseWishlistData } from './validation.ts'

export interface AppOptions {
  db: Db
  /** Host header values to accept, e.g. "127.0.0.1:5001". Blocks DNS-rebinding attacks while there is no auth. */
  allowedHosts: string[]
  /** Browser origins allowed to call the API (the frontend). CORS stays off when empty. */
  corsOrigins?: string[]
}

export function createApp({ db, allowedHosts, corsOrigins = [] }: AppOptions) {
  const app = express()
  app.disable('x-powered-by')

  const checkHost: RequestHandler = (req, res, next) => {
    if (allowedHosts.includes(req.headers.host ?? '')) return next()
    res.status(421).json({ error: 'Unrecognized Host header' })
  }
  app.use(checkHost)

  if (corsOrigins.length > 0) app.use(cors({ origin: corsOrigins, methods: ['GET', 'PUT'] }))

  app.get('/data', async (_req, res) => {
    res.set('Cache-Control', 'no-store').json(await loadData(db))
  })

  // Requiring JSON also means a cross-site <form> cannot send a PUT without a CORS preflight.
  app.put('/data', express.json({ limit: '1mb' }), async (req, res) => {
    if (!req.is('application/json')) {
      res.status(415).json({ error: 'Send the body as application/json' })
      return
    }
    const parsed = parseWishlistData(req.body)
    if (!parsed.ok) {
      res.status(400).json({ error: 'Invalid wishlist data', issues: parsed.issues })
      return
    }
    await saveData(db, parsed.data)
    res.set('Cache-Control', 'no-store').json(parsed.data)
  })

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed') return void res.status(400).json({ error: 'The body is not valid JSON' })
    if (err?.type === 'entity.too.large') return void res.status(413).json({ error: 'The body is too large' })
    console.error(err)
    res.status(500).json({ error: 'Something went wrong' })
  }
  app.use(onError)

  return app
}
