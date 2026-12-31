import { existsSync } from 'node:fs'
import { defineConfig } from 'drizzle-kit'

if (existsSync('.env')) process.loadEnvFile('.env')

// Migrations run as the admin role (wisely_admin), which owns the schema.
// The app itself connects with DATABASE_URL (wisely_app), which can only read and write rows.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.ADMIN_DATABASE_URL ?? '' },
  strict: true,
  verbose: true,
})
