// GET /api/health: is the database reachable, and what does it hold?
// The Panchayat portal shows this as its "Live · Neon Postgres" status chip.
import { db, json } from './_db.js'

export async function GET() {
  try {
    const [row] = await db().query(`select
      (select count(*) from roads)::int as roads,
      (select coalesce(round(sum(length_km)::numeric, 1), 0) from roads)::float as km,
      (select count(*) from hazards)::int as hazards,
      (select count(*) from crashes)::int as crashes,
      (select count(*) from facilities)::int as facilities,
      (select count(*) from villages)::int as villages,
      (select count(*) from ops)::int as live_events`) as Record<string, number>[]
    return json({ ok: true, database: 'neon-postgres', ...row })
  } catch (e) {
    return json({ ok: false, error: String(e) }, 503)
  }
}
