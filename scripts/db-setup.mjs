// Create the Postgres schema and load the Nahra demo dataset into it.
//
//   npm run db:setup            (reads DATABASE_URL from the env or .env.local)
//
// Reference tables (roads, curves, hazards, crashes, facilities, villages,
// responders) hold the same survey data the app bundles in
// src/data/nahra.generated.ts. The `ops` table is the live event log written
// by /api/ops. Safe to re-run: reference tables are reloaded, ops are kept
// unless you pass --reset-live.
import { readFileSync, existsSync } from 'node:fs'
import { neon } from '@neondatabase/serverless'

if (!process.env.DATABASE_URL && existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, '')
  }
}
const url = process.env.DATABASE_URL ?? process.env.POSTGRES_URL
if (!url) { console.error('DATABASE_URL is not set (run `vercel env pull .env.local` first)'); process.exit(1) }
const sql = neon(url)

const src = readFileSync('src/data/nahra.generated.ts', 'utf8')
const D = JSON.parse(src.slice(src.indexOf('= {') + 2).trim())

const schema = `
create table if not exists roads (
  id text primary key, osm_id bigint, source text not null, name text not null, name_hi text, ref text,
  category text, owner text, surface text not null, surface_detail text, width_m real, lanes int,
  speed_limit int, lit_share real, condition int, length_km real, avg_speed real, p85_speed real,
  overspeed_share real, trips_30d int, users text, last_inspected text, geometry jsonb not null);
create table if not exists curves (
  id text primary key, road_id text not null references roads(id) on delete cascade, km real, lng double precision,
  lat double precision, angle_deg real, radius_m real, safe_speed int, signed boolean);
create table if not exists hazards (
  id text primary key, road_id text not null references roads(id) on delete cascade, km real, lng double precision,
  lat double precision, type text not null, severity int, status text not null, reported_by text, reported_at timestamptz,
  note text, note_hi text, confirmations int, count int, depth_cm real, area_m2 real, source text);
create table if not exists crashes (
  id text primary key, road_id text not null references roads(id) on delete cascade, km real, lng double precision,
  lat double precision, date date, severity text, killed int, injured int, vehicle text, cause text, source text);
create table if not exists facilities (
  id text primary key, osm_id bigint, name text not null, phone text, lng double precision, lat double precision,
  road_km real, eta_min int, kind text, level text, trauma boolean, beds int, ambulance boolean, capability_source text);
create table if not exists villages (name text primary key, lng double precision, lat double precision, source text, home boolean);
create table if not exists responders (id text primary key, role text, place text, lng double precision, lat double precision, phone text, kit text);
create table if not exists ops (
  seq bigserial primary key, op_id text unique not null, kind text not null, op jsonb not null,
  created_at timestamptz not null default now());
create index if not exists ops_kind on ops(kind);
create or replace view road_risk_inputs as
  select r.id, r.name, r.surface, r.length_km, r.speed_limit, r.p85_speed, r.overspeed_share,
    (select count(*) from curves c where c.road_id = r.id) as curves,
    (select count(*) from curves c where c.road_id = r.id and not c.signed) as unsigned_curves,
    (select count(*) from hazards h where h.road_id = r.id and h.status <> 'resolved') as open_hazards,
    (select count(*) from crashes k where k.road_id = r.id) as crashes,
    (select coalesce(sum(k.killed), 0) from crashes k where k.road_id = r.id) as killed
  from roads r;`

for (const stmt of schema.split(';').map(s => s.trim()).filter(Boolean)) await sql.query(stmt)

const t = []
t.push(sql.query('truncate roads, curves, hazards, crashes, facilities, villages, responders cascade'))
for (const r of D.roads) {
  t.push(sql.query(`insert into roads values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)`,
    [r.id, r.osmId, r.source, r.name, r.nameHi, r.ref, r.category, r.owner, r.surface, r.surfaceDetail, r.widthM, r.lanes,
      r.speedLimit, r.litShare, r.condition, r.lengthKm, r.telemetry.avgSpeed, r.telemetry.p85, r.telemetry.overspeedShare,
      r.telemetry.trips30d, r.users, r.lastInspected, JSON.stringify(r.geometry)]))
  for (const c of r.curves) t.push(sql.query('insert into curves values ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [`${r.id}-${c.id}`, r.id, c.km, c.at[0], c.at[1], c.angle, c.radiusM, c.advisory, c.signed]))
}
for (const h of D.hazards) t.push(sql.query('insert into hazards values ($1,$2,$3,$4,$5,$6,$7,$8,$9,to_timestamp($10/1000.0),$11,$12,$13,$14,$15,$16,$17)',
  [h.id, h.roadId, h.km, h.at[0], h.at[1], h.type, h.severity, h.status, h.reportedBy, h.reportedAt, h.note, h.noteHi, h.confirmations, h.count, h.depthCm, h.areaM2, h.source]))
for (const c of D.crashes) t.push(sql.query('insert into crashes values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',
  [c.id, c.roadId, c.km, c.at[0], c.at[1], c.date, c.severity, c.killed, c.injured, c.vehicle, c.cause, c.source]))
for (const f of D.facilities) t.push(sql.query('insert into facilities values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)',
  [f.id, f.osmId, f.name, f.phone, f.at[0], f.at[1], f.roadKm, f.etaMin, f.kind, f.level, f.trauma, f.beds, f.ambulance, f.capabilitySource]))
for (const v of D.villages) t.push(sql.query('insert into villages values ($1,$2,$3,$4,$5) on conflict (name) do nothing', [v.name, v.at[0], v.at[1], v.source, !!v.home]))
for (const p of D.responders) t.push(sql.query('insert into responders values ($1,$2,$3,$4,$5,$6,$7)', [p.id, p.role, p.place, p.at[0], p.at[1], p.phone, p.kit]))
if (process.argv.includes('--reset-live')) t.push(sql.query('delete from ops'))
await sql.transaction(t)

const counts = await sql.query(`select (select count(*) from roads) roads, (select count(*) from curves) curves, (select count(*) from hazards) hazards,
  (select count(*) from crashes) crashes, (select count(*) from facilities) facilities, (select count(*) from villages) villages,
  (select count(*) from responders) responders, (select count(*) from ops) live_events`)
console.log('Database ready:', counts[0])
