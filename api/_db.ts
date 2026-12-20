// Shared Neon Postgres client for the Vercel functions. Files starting with
// "_" are not exposed as routes. The connection string is injected by the
// Vercel ↔ Neon Marketplace integration (DATABASE_URL).
import { neon } from '@neondatabase/serverless'

let client: ReturnType<typeof neon> | null = null
export function db() {
  const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
  if (!url) throw new Error('DATABASE_URL is not set')
  client ??= neon(url)
  return client
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
