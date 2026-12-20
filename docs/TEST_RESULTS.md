# Test results

Run on 20 Dec 2026 · Windows 11 · Chrome (Playwright, `channel: 'chrome'`) · Node 26.13 · dev server `npm run dev -- --host 127.0.0.1`.

Unit tests use `node --test`. Browser tests drive the real app with **simulated** GPS, road data, speech and vibration. They verify application behaviour, not real-world accuracy.

| Suite | Unit tests | Browser test | Result |
|---|---|---|---|
| `test:village` (new): all 3 verticals end to end | – | 7 checks: drive ×3, report → portal, fix → alert suppressed, broadcast → driver, crash → incident, header SOS | **Pass** |
| `test:layout` | – | 9 viewports, 320 × 568 to 1440 × 900 | **Pass** |
| `test:speed` | 6 | speed states, dial, layouts, expiry, recovery | **Pass** |
| `test:safety` | 10 | disclosure, warning states, limits, layouts | **Pass** |
| `test:alerts` | 5 | scheduler, voice and vibration fallbacks | **Pass** |
| `test:curves` | 7 | synthetic demo, OSRM steps, projection, warning priority | **Pass** |
| `test:signage` | 7 | priority, provenance, speech, reversal | **Pass** |
| `test:night` | 9 | solar model, themes, lighting layer, warnings | **Pass** |
| `test:blackspots` | 7 | import, priority, GPS loss, five layouts | **Pass** on rerun* |
| `test:hazards` | 11 | reports, IndexedDB lifecycle, speech, map selection | **Pass** |
| `test:comparison` | 9 | route comparison, preferences, cache | **Pass** |
| `test:advisory` | 8 | advisory speed rules, demo isolation | **Pass** |
| `test:map` | – | themes, pan/zoom, offline tiles, retry | **Pass** |
| `test:location` | – | tracking, late callbacks, cleanup | **Pass** |
| `test:search` | – | GPS source, rural search, mobile layouts | **Pass** |
| `test:routing` | – | single route, cancellation, offline, rate limits | **Pass** |

\* `blackspots-ui` failed once while all 15 suites ran back to back on one machine (a layout probe ran before the map overlay had rendered), then passed when rerun alone. We report it as **flaky under load**.

## Simulated drive (from `test:village`)

8.7 km night route over the real OSM geometry of MDR-3720 → SH-21A → Nahra village road, at 8× simulated time.

| Measure | Driver ignores alerts | Driver heeds alerts |
|---|---|---|
| Alerts issued | 27 (7 curves, 13 hazards, 7 blackspots) | 27 |
| Max speed | 94 km/h | 73 km/h |
| Time over the zone limit | 412 s (76 %) | 2 s (≈ 0 %) |
| Portal live-feed events generated | 25 | – |
| After the Panchayat fixed the MDR pothole series | – | "repaired" notice, alert suppressed |

The heeding driver is a model that obeys every alert. This demonstrates timing and the end-to-end loop, not human compliance.

## Not tested

Real moving-vehicle GPS accuracy, real accelerometer crash detection, Hindi TTS availability across Android devices, and multi-user sync over a network. These are planned for the pilot.

## Live database sync (`tests/cloud-sync.mjs`, 20 Dec 2026)

Run against the production deployment https://arrive-alive-six.vercel.app (Vercel functions in sin1, Neon Postgres free tier in Singapore) from the team's laptop. Three separate browser contexts that share no storage, so every update had to travel through `/api/ops` and the database.

| Hop | Time until visible on the other device |
|---|---|
| Phone one-tap report → Panchayat live feed | 1.8 s |
| Panchayat broadcast → phone alert log | 1.3 s |
| Phone crash detection → Panchayat emergency banner | 2.3 s |
| Panchayat "Reset demo data" → third device | 4.1 s |

A third device opened after the crash replayed the full state from the database, including the active emergency. Result: **pass**. Latency is dominated by the 2 s polling interval.
