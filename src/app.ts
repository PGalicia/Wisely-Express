import cors from 'cors'
import express, { type ErrorRequestHandler, type RequestHandler } from 'express'
import { requireOwner, type AuthOptions } from './auth.ts'
import type { WishlistData } from './types.ts'
import { parseWishlistData } from './validation.ts'

/** Where the wishlist is kept: Postgres in production, memory in tests. */
export interface WishlistStore {
  load(): Promise<WishlistData>
  save(data: WishlistData): Promise<void>
}

export interface AppOptions {
  store: WishlistStore
  auth: AuthOptions
  /**
   * Host header values to accept, e.g. "127.0.0.1:5001". An entry without a port, like a Tailscale Funnel
   * name, matches that name on any port. Blocks DNS-rebinding attacks on this local server.
   */
  allowedHosts: string[]
  /** Browser origins allowed to call the API (the frontend). CORS stays off when empty. */
  corsOrigins?: string[]
}

export function createApp({ store, auth, allowedHosts, corsOrigins = [] }: AppOptions) {
  const app = express()
  app.disable('x-powered-by')

  const hostAllowed = (header: string) => {
    const host = header.toLowerCase()
    const allowed = allowedHosts.map(h => h.toLowerCase())
    return allowed.includes(host) || allowed.includes(host.replace(/:\d+$/, ''))
  }
  const checkHost: RequestHandler = (req, res, next) => {
    if (hostAllowed(req.headers.host ?? '')) return next()
    res.status(421).json({ error: 'Unrecognized Host header' })
  }
  app.use(checkHost)

  if (corsOrigins.length > 0) {
    app.use(
      cors({
        origin: corsOrigins,
        methods: ['GET', 'PUT'],
        allowedHeaders: ['Authorization', 'Content-Type'],
        exposedHeaders: ['WWW-Authenticate'],
        maxAge: 600,
      }),
    )
  }

  // Every /data request needs the owner's access token. CORS preflights are answered above, before this.
  app.use('/data', requireOwner(auth))

  app.get('/data', async (_req, res) => {
    res.set('Cache-Control', 'no-store').json(await store.load())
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
    await store.save(parsed.data)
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
