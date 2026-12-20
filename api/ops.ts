// Live event log shared by the driver app, the Panchayat portal and the
// emergency screen.
//
//   GET  /api/ops?after=<seq>   ops with seq > after, in order (max 1000 per page)
//   POST /api/ops  {ops:[...]}  append ops; a "reset" op clears the log first
//
// Each op is a small JSON action (report a pothole, change a hazard's status,
// overspeed event, SOS, broadcast...). Clients replay them through the same
// pure reducer (src/data/reducer.ts), so every device reaches the same state.
import { db, json } from './_db.js'

const KINDS = new Set(['reset', 'status', 'report', 'speeding', 'incident', 'incident-status', 'broadcast', 'read'])
const PAGE = 1000

type Op = { id: string; t: number; kind: string; [k: string]: unknown }

function valid(o: unknown): o is Op {
  if (!o || typeof o !== 'object') return false
  const op = o as Op
  return typeof op.id === 'string' && /^[A-Za-z0-9]{4,40}$/.test(op.id) && typeof op.t === 'number' &&
    KINDS.has(op.kind) && JSON.stringify(op).length <= 4000
}

export async function GET(request: Request) {
  const after = Math.max(0, Number(new URL(request.url).searchParams.get('after')) || 0)
  try {
    const rows = await db().query('select seq::int as seq, op from ops where seq > $1 order by seq limit $2', [after, PAGE]) as { seq: number; op: Op }[]
    return json({ ops: rows, more: rows.length === PAGE })
  } catch (e) {
    return json({ error: 'database unavailable', detail: String(e) }, 503)
  }
}

export async function POST(request: Request) {
  let body: { ops?: unknown }
  try { body = await request.json() } catch { return json({ error: 'invalid JSON' }, 400) }
  const ops = Array.isArray(body.ops) ? body.ops : []
  if (!ops.length || ops.length > 50 || !ops.every(valid)) return json({ error: 'expected {ops:[...]} with 1–50 valid ops' }, 400)
  const sql = db()
  // One transaction, with the table locked, so seq numbers commit in order and
  // a polling client can never skip over a late-committing lower seq.
  const queries = [sql.query('lock table ops in exclusive mode')]
  for (const op of ops) {
    if (op.kind === 'reset') queries.push(sql.query('delete from ops'))
    queries.push(sql.query('insert into ops (op_id, kind, op) values ($1, $2, $3) on conflict (op_id) do nothing', [op.id, op.kind, JSON.stringify(op)]))
  }
  try {
    await sql.transaction(queries)
    return json({ ok: true, accepted: ops.length })
  } catch (e) {
    return json({ error: 'database unavailable', detail: String(e) }, 503)
  }
}
