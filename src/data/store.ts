// Shared store for the three verticals (Panchayat portal, driver alerts,
// emergency link).
//
// Every action becomes an Op (see reducer.ts). When the app is served with its
// API (Vercel + Neon Postgres), ops are written to the `ops` table and every
// device polls for new ones, so a driver's phone and the Panchayat laptop see
// the same live data. Without the API (plain `npm run dev`, or offline), the
// store falls back to this browser's localStorage and syncs between tabs.
import { useSyncExternalStore } from 'react'
import { apply, initialState, type Incident, type Op, type ReportInput, type SpeedEvent, type State } from './reducer'
import type { Status } from './types'

export type { Incident, SpeedEvent, Notice, Broadcast, State } from './reducer'
export { statusLabel, hazardMeta, label, roadName } from './reducer'

export type SyncInfo = { mode: 'connecting' | 'cloud' | 'local'; lastSync: number | null; pending: number }

const KEY = 'arrive-alive-nahra-v2'
const API = '/api/ops'
const POLL_MS = 2000

type Saved = { version: 2; state: State }
function loadLocal(): State {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) { const s = JSON.parse(raw) as Saved; if (s.version === 2 && Array.isArray(s.state?.hazards)) return s.state }
  } catch { /* storage unavailable */ }
  return initialState()
}

// Confirmed = ops the server has accepted, in server order. Pending = ops made
// on this device that the server has not echoed back yet (shown optimistically).
let confirmed = typeof localStorage === 'undefined' ? initialState() : loadLocal()
let lastSeq = 0
let pending: (Op & { sent?: boolean })[] = []
let state = confirmed
let sync: SyncInfo = { mode: 'connecting', lastSync: null, pending: 0 }

const listeners = new Set<() => void>()
const syncListeners = new Set<() => void>()
function recompute() {
  state = pending.reduce(apply, confirmed)
  listeners.forEach(l => l())
}
function setSync(patch: Partial<SyncInfo>) {
  sync = { ...sync, ...patch, pending: pending.length }
  syncListeners.forEach(l => l())
}
function saveLocal() {
  try { localStorage.setItem(KEY, JSON.stringify({ version: 2, state: confirmed } satisfies Saved)) } catch { /* quota / private mode */ }
}

export function useStore() {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => state)
}
export function useSync() {
  return useSyncExternalStore(cb => { syncListeners.add(cb); return () => syncListeners.delete(cb) }, () => sync)
}
export const getState = () => state

function dispatch(op: Op) {
  if (sync.mode === 'cloud' || sync.mode === 'connecting') {
    pending.push(op)
    recompute()
    setSync({})
    void flush()
  } else {
    confirmed = apply(confirmed, op)
    saveLocal()
    recompute()
  }
}

// ---- Cloud sync -------------------------------------------------------------

let flushing = false
async function flush() {
  if (sync.mode !== 'cloud' || flushing) return
  const batch = pending.filter(p => !p.sent)
  if (!batch.length) return
  flushing = true
  try {
    const res = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ops: batch.map(p => ({ ...p, sent: undefined })) }) })
    if (res.ok) batch.forEach(p => { p.sent = true })
  } catch { /* offline: retried on the next poll */ }
  flushing = false
  void poll()
}

let polling = false
async function poll(): Promise<boolean> {
  if (polling) return true
  polling = true
  try {
    let more = true
    while (more) {
      const res = await fetch(`${API}?after=${lastSeq}`, { headers: { accept: 'application/json' }, cache: 'no-store' })
      if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) return false
      const body = await res.json() as { ops: { seq: number; op: Op }[]; more: boolean }
      if (!Array.isArray(body.ops)) return false
      for (const { seq, op } of body.ops) {
        confirmed = apply(confirmed, op)
        lastSeq = Math.max(lastSeq, seq)
        pending = pending.filter(p => p.id !== op.id)
      }
      more = body.more
    }
    setSync({ mode: 'cloud', lastSync: Date.now() })
    recompute()
    return true
  } catch {
    return false
  } finally {
    polling = false
  }
}

async function start() {
  // Probe the API once. If it is not there (vite dev, static hosting, offline)
  // stay on this browser's storage.
  confirmed = initialState()
  const ok = await poll()
  if (!ok) {
    confirmed = loadLocal()
    // Ops made while probing are applied locally.
    for (const op of pending) confirmed = apply(confirmed, op)
    pending = []
    saveLocal()
    recompute()
    setSync({ mode: 'local' })
    window.addEventListener('storage', e => { if (e.key === KEY) { confirmed = loadLocal(); recompute() } })
    return
  }
  void flush()
  const tick = () => { if (document.visibilityState === 'visible') { void flush(); void poll() } }
  setInterval(tick, POLL_MS)
  document.addEventListener('visibilitychange', tick)
}
if (typeof window !== 'undefined') void start()

// ---- Actions ----------------------------------------------------------------

const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const op = <K extends Op['kind']>(prefix: string, body: Omit<Extract<Op, { kind: K }>, 'id' | 't'>) =>
  ({ id: uid(prefix), t: Date.now(), ...body }) as Op

export const actions = {
  reset() { dispatch(op<'reset'>('R', { kind: 'reset' })) },
  setStatus(id: string, status: Status, assignee?: string) { dispatch(op<'status'>('O', { kind: 'status', hazard: id, status, assignee })) },
  report(input: ReportInput) {
    const o = op<'report'>('H', { kind: 'report', input })
    dispatch(o)
    return o.id
  },
  speeding(event: Omit<SpeedEvent, 'id' | 'time'>) { dispatch(op<'speeding'>('S', { kind: 'speeding', event })) },
  incident(incident: Omit<Incident, 'id' | 'time' | 'status'>) {
    const o = op<'incident'>('E', { kind: 'incident', incident })
    dispatch(o)
    return o.id
  },
  updateIncident(id: string, status: Incident['status']) { dispatch(op<'incident-status'>('U', { kind: 'incident-status', incident: id, status })) },
  broadcast(text: string, textHi: string, roadId: string | null) { dispatch(op<'broadcast'>('B', { kind: 'broadcast', text, textHi, roadId })) },
  markRead() { dispatch(op<'read'>('M', { kind: 'read' })) },
}
