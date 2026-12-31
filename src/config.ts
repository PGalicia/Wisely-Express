export interface Config {
  databaseUrl: string
  port: number
  corsOrigins: string[]
  auth: {
    /** Token issuer, https://<AUTH0_DOMAIN>/ */
    issuer: string
    /** Where Auth0 publishes its signing keys. */
    jwksUrl: URL
    audience: string
    /** The only user allowed to use the API (the `sub` claim of their tokens). */
    ownerSub: string
  }
}

type Env = Record<string, string | undefined>

/** Accepts "tenant.us.auth0.com" or "https://tenant.us.auth0.com/" and returns the host name. */
function parseDomain(raw: string): string | null {
  const s = raw.trim().replace(/^https:\/\//i, '').replace(/\/+$/, '')
  if (!s || /[\s/<>]/.test(s)) return null
  try {
    const u = new URL(`https://${s}`)
    return u.hostname.includes('.') && u.host === s.toLowerCase() ? u.host : null
  } catch {
    return null
  }
}

/** Reads the settings, or lists every one that is missing or invalid so the server can refuse to start. */
export function readConfig(env: Env): { ok: true; config: Config } | { ok: false; problems: string[] } {
  const problems: string[] = []
  const value = (name: string) => {
    const v = env[name]?.trim()
    if (!v) problems.push(`${name} is not set.`)
    return v ?? ''
  }

  const databaseUrl = value('DATABASE_URL')
  const rawDomain = value('AUTH0_DOMAIN')
  const audience = value('AUTH0_AUDIENCE')
  const ownerSub = value('OWNER_SUB')

  const domain = rawDomain ? parseDomain(rawDomain) : null
  if (rawDomain && !domain) problems.push('AUTH0_DOMAIN must be a host name like your-tenant.us.auth0.com.')
  if (ownerSub && /[<>\s]/.test(ownerSub)) problems.push('OWNER_SUB must be a user id like auth0|1234abcd.')

  const port = Number(env.PORT?.trim() || 5001)
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push('PORT must be a whole number from 1 to 65535.')

  if (problems.length > 0) return { ok: false, problems }
  const issuer = `https://${domain}/`
  return {
    ok: true,
    config: {
      databaseUrl,
      port,
      corsOrigins: (env.CORS_ORIGIN ?? '')
        .split(',')
        .map(origin => origin.trim())
        .filter(Boolean),
      auth: { issuer, jwksUrl: new URL('.well-known/jwks.json', issuer), audience, ownerSub },
    },
  }
}
