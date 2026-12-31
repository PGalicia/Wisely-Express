import type { RequestHandler, Response } from 'express'
import { errors, jwtVerify, type JWTVerifyGetKey } from 'jose'

export interface AuthOptions {
  issuer: string
  audience: string
  ownerSub: string
  /** Signing keys: Auth0's JWKS in production, a local key set in tests. */
  keys: JWTVerifyGetKey
}

const REALM = 'wisely'

function unauthorized(res: Response, error: string, invalid: boolean) {
  res
    .status(401)
    .set('WWW-Authenticate', invalid ? `Bearer realm="${REALM}", error="invalid_token"` : `Bearer realm="${REALM}"`)
    .json({ error })
}

/** Problems fetching or reading Auth0's keys are not the token's fault. */
const isKeySetFailure = (e: unknown) =>
  !(e instanceof errors.JOSEError) || e instanceof errors.JWKSTimeout || e instanceof errors.JWKSInvalid

/**
 * Lets a request through only with a valid Auth0 access token (RS256, right issuer and
 * audience, not expired) that belongs to the owner.
 */
export function requireOwner({ issuer, audience, ownerSub, keys }: AuthOptions): RequestHandler {
  return async (req, res, next) => {
    const match = /^Bearer\s+([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(req.headers.authorization ?? '')
    if (!match) return unauthorized(res, 'Sign in to use this API: send an access token as "Authorization: Bearer <token>".', !!req.headers.authorization)

    let sub: string | undefined
    try {
      const { payload } = await jwtVerify(match[1], keys, { issuer, audience, algorithms: ['RS256'], clockTolerance: 5 })
      sub = payload.sub
    } catch (e) {
      if (isKeySetFailure(e)) {
        console.error('Could not check the access token against Auth0’s signing keys:', e)
        res.status(503).json({ error: 'Sign-in can’t be checked right now. Try again shortly.' })
        return
      }
      return unauthorized(res, e instanceof errors.JWTExpired ? 'Your sign-in has expired.' : 'Your sign-in is not valid.', true)
    }

    if (sub !== ownerSub) {
      res.status(403).json({ error: 'This account isn’t allowed to use this Wisely server.' })
      return
    }
    next()
  }
}
