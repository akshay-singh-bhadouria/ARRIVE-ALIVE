# ARRIVE ALIVE: Village-to-Highway Speed Safety Network

**Road Safety Hackathon 2027 (IIT Madras) · Theme 1: Safer Speeds on Rural Roads and Highways**
Pilot site: **Nahra (Nanhwara), Gram Panchayat Gwari, Patan tehsil, Jabalpur, Madhya Pradesh**
Team: **Akshay Singh Bhadouria** and **Aditya Pratap Singh Tomar**

> One shared road-risk picture links the people who can fix a rural road (the **Gram Panchayat**), the people driving on it (**every phone**), and the people who save lives after a crash (**108, hospitals and village first responders**).

| Deliverable | Link |
|---|---|
| **Live app** | **https://arrive-alive-six.vercel.app** (Panchayat desk: [`#/panchayat`](https://arrive-alive-six.vercel.app/#/panchayat) · Driver app: [`#/drive`](https://arrive-alive-six.vercel.app/#/drive)) |
| Source code | https://github.com/akshay-singh-bhadouria/ARRIVE-ALIVE |
| Pitch deck (15 slides) | [`submission/ArriveAlive_PitchDeck.pdf`](submission/ArriveAlive_PitchDeck.pdf) · [`.pptx`](submission/ArriveAlive_PitchDeck.pptx) |
| Idea submission | [`submission/ArriveAlive_IdeaSubmission.pdf`](submission/ArriveAlive_IdeaSubmission.pdf) · [`.docx`](submission/ArriveAlive_IdeaSubmission.docx) |

---

## 1. Theme and problem

**Theme:** Safer Speeds on Rural Roads and Highways.

**Problem.** On village stretches of state highways and on rural district roads, drivers travel at highway speed through school gates, blind village junctions, pothole clusters, unlit sections and cattle crossings they cannot see in time. The Gram Panchayat that knows these dangers has **no tool to record, prioritise or broadcast them**, and maps hold almost no hazard data for these roads. When a crash happens, help is far away: from Nahra the nearest trauma care is ~48 min by road.

Official figures for 2024, as quoted in the hackathon brief: rural areas had **70.8 %** of road deaths, **over-speeding** was linked to about **70 %** of crashes, and National Highways carried **36.6 %** of deaths on about **31 %** of accidents. Crash severity rose to **36.3 deaths per 100 accidents** (21.6 in 2005).

At the pilot site, OpenStreetMap has **only 5 roads mapped within 3 km** of Gwari, with no surface, hazard, school or speed-limit information. That gap is what Vertical 1 fills.

## 2. Solution overview

Three verticals share **one data layer**:

| Vertical | Who uses it | What it does |
|---|---|---|
| **1 · Gram Panchayat Road Safety Desk** (`#/panchayat`) | Gram Sachiv / Sarpanch, PWD sub-engineer, police | Lists every road in the Panchayat (kachcha/pucca, width, condition, lighting), with potholes, obstacles, sharp curves (auto-detected from geometry, with safe speed), school zones, junctions, crash history and speeding data. A transparent **risk score (0–100)** ranks roads, and the desk generates a **costed action plan ranked by safety per rupee**, mapped to funding schemes (15th FC grants, MGNREGA, PMGSY, PWD). Each hazard moves through *Open → Assigned → Work in progress → Fixed*. The desk receives **live alerts** from drivers and citizens, overspeeding hotspots and emergencies, can **broadcast messages** to every driver on a road, and holds an **emergency-readiness** register of hospitals, ambulances and trained volunteers. |
| **2 · Driver alert app** (`#/drive` demo, `#/` live GPS) | Every driver, two-wheeler rider, bus/truck driver | Gives voice (English/Hindi), vibration and on-screen alerts **~7 s before** each pothole, sharp curve (with safe speed), school zone, junction, cattle area or blackspot, plus **overspeed warnings** against the zone limit (80 → 50 village → 25 school). Riders report a hazard with one tap; the report reaches the Panchayat. Hazards the Panchayat has fixed **stop alerting**, and Panchayat broadcasts appear instantly. |
| **3 · Emergency golden-hour link** (SOS button + crash detection) | Crash victims, bystanders, 108, hospitals, village volunteers | Detects a crash from a sudden deceleration, then runs a 10 s "Are you OK?" countdown. It sends the location and road to the Panchayat desk, alerts the **3 nearest trained village responders**, pre-alerts the nearest ambulance base and shows the nearest trauma centre with ETA. It also offers one-tap **108/112** calls and location sharing, shows a **golden-hour timer** and gives bilingual first aid (don't remove the helmet, press on bleeding, recovery position). It notes Good Samaritan protection under Section 134A of the MV Act. |

The loop: **drivers report → Panchayat fixes and broadcasts → drivers get fewer, more accurate alerts → crashes feed back as blackspots.**

## 3. How it works

```
 ┌──────────────── Shared road-risk data (src/data) ───────────────┐
 │  Roads (OSM geometry + Panchayat survey) · hazards · curves     │
 │  speed zones · crashes · facilities · responders · broadcasts   │
 └───────┬──────────────────────┬──────────────────────┬───────────┘
         │                      │                      │
  Panchayat desk          Driver app engine       Emergency flow
  risk score, plan,      position-on-road →       crash detect →
  workflow, broadcast    look-ahead alerts,       nearest help,
                         overspeed, reports       responders, 108
```

- **Frontend:** React 19 + TypeScript + Vite, MapLibre GL (OpenStreetMap vector tiles). It is a mobile web app that runs in any Android phone browser with no install.
- **Data build** (`scripts/build-nahra-data.mjs`): reads the real OSM extracts in `data/osm/` (SH-21A way 192297090, MDR-3720 way 1058949129, and the tertiary, unclassified and track roads near Gwari, 25 villages and 8 health facilities) and adds a clearly labelled **demo survey layer**. It then:
  - **detects sharp curves** from geometry (heading change over ±35 m windows, radius = chord/angle) with safe speed `v = √(127·R·(e+f))`, e+f = 0.15 (IRC-style superelevation-friction formula);
  - computes road lengths, the drive route and speed zones, and projects every hazard, curve and crash onto the route chainage;
  - writes `src/data/nahra.generated.ts`.
- **Risk index** (`src/data/risk.ts`), out of 100: speeding 30 (share of trips over the limit + 85th-percentile excess), crash history 25 (fatal ×10, grievous ×5, minor ×2), open hazards 20 (severity × 2.5), unsigned sharp curves 10, surface/lighting/condition 10, vulnerable-user exposure 5. Bands: ≥55 Critical, ≥38 High, ≥20 Moderate. Resolving a hazard lowers the score immediately.
- **Action plan:** each hazard type maps to a countermeasure with an indicative cost, funding source and crash-modification factor (CMF). Priority = (1 − CMF) × road risk ÷ cost in lakh ₹.
- **Driver alert engine** (`src/village/DriveDemo.tsx`): the look-ahead distance is `max(140 m, 7 s × v + v²/5)`, and each hazard, curve or blackspot is announced once. The zone limit is the **lowest** of the overlapping zones. Overspeed alerts repeat every 6 s while over the limit and are logged to the Panchayat once per zone. In the demo, the position advances along the real road geometry at the simulated speed; the live version (`#/`, Navigate) uses phone GPS with map-matching, OSM speed limits, curve prediction, night and signage logic and local voice alerts.
- **Live sync and database:** every action (report, status change, overspeed event, SOS, broadcast) is a small JSON event. `src/data/store.ts` applies it on the device at once and posts it to `/api/ops` (a Vercel function), which appends it to the `ops` table in **Neon Postgres** inside a locked transaction, so events get a strict order. Every device polls `/api/ops?after=<seq>` every 2 s and replays new events through the same pure reducer (`src/data/reducer.ts`), so the phone and the Panchayat laptop always reach the same state. Measured on the live deployment between two separate browsers: phone report → desk 1.8 s, desk broadcast → phone 1.3 s, crash → desk 2.3 s. The reference data (roads, curves, hazards, crashes, facilities, villages, responders) is also loaded into Postgres tables by `npm run db:setup`, with a `road_risk_inputs` view. Without the API (plain `npm run dev`, or no network) the store falls back to `localStorage` and syncs between tabs, so the demo also runs offline.
- **Emergency** (`src/village/Emergency.tsx`): finds the nearest facility with an ambulance, the nearest trauma-capable facility and the nearest 3 responders (road distance ≈ 1.3 × straight line, 42 km/h average + 4 min dispatch), then creates an incident visible on the Panchayat desk.

## 4. Setup and run

**Quickest:** open the live app, https://arrive-alive-six.vercel.app, on a phone (`#/drive`) and a laptop (`#/panchayat`). They share one database.

**Locally:** requires **Node.js 20+** (tested on Node 26) and npm. Windows, macOS or Linux.

```bash
npm install
npm run dev          # opens http://localhost:5173
```

Open these views:

| URL | View |
|---|---|
| `http://localhost:5173/#/panchayat` | Gram Panchayat Road Safety Desk |
| `http://localhost:5173/#/drive` | Driver alert app, Nahra drive simulation |
| `http://localhost:5173/#/` | Live GPS navigation with road safety (existing engine) |
| **SOS** button (any page) | Emergency golden-hour flow |

**Best demo:** open `#/panchayat` and `#/drive` in two browser windows side by side, then:

1. Press **Start drive**. Alerts fire for curves, potholes, the culvert, cattle, blackspots, the school zone and overspeeding, and overspeed events appear in the portal's **Alerts** tab.
2. Tap **Pothole** or **Cattle** in the phone; the report appears in the portal feed.
3. In the portal, open **MDR-3720 → Series of potholes → Assign → Start work → Mark fixed**. Reset the drive and run it again: the driver now sees *"Pothole repaired"* instead of a warning, and the road's risk score falls.
4. In the portal, **Broadcast** a message on a road; it appears and is spoken in the driver app.
5. Press **Simulate crash** → countdown → **Send help now**. The emergency screen opens and the portal shows a red live-incident banner.
6. Untick **Driver responds to alerts** and rerun to compare against a driver who ignores alerts.

Other commands:

```bash
npm run build          # typecheck + production build into dist/
npm run preview        # serve the production build
npm run data:nahra     # regenerate src/data/nahra.generated.ts from data/osm/*.json
npm run test:village   # end-to-end test of all three verticals (needs `npm run dev -- --host 127.0.0.1`)
node tests/cloud-sync.mjs   # two-device sync test against the live deployment (or pass a URL)
npm run test:speed     # …and the other existing test:* suites (see package.json)
```

`npm run dev` runs the app without the API, in offline mode (data kept in the browser). The Panchayat desk shows which mode it is in: **"Live · Neon Postgres"** or **"Offline demo · this browser only"**.

**With the database (your own deployment):**

```bash
npx vercel link                                   # create/link a Vercel project
npx vercel install neon                           # Neon Postgres via Vercel Marketplace (sets DATABASE_URL)
npx vercel env pull .env.local
npm run db:setup                                  # create tables + load the Nahra dataset
npx vercel deploy --prod                          # static app + /api functions
npx vercel dev                                    # or run app + API locally
```

Optional configuration for the live Navigate view is in `.env.example` (OSRM routing and Overpass endpoints).

## 5. Data and components

| Data | Source | Real or demo |
|---|---|---|
| Road geometry, class and ref (SH-21A, MDR-3720, PMGSY/tertiary, unclassified, track) | OpenStreetMap via Overpass API (`data/osm/roads-gwari-3km.json`) | **Real** |
| Villages around Gwari (25) and health facility names, locations and phones (8) | OpenStreetMap (`data/osm/places-facilities.json`) | **Real** (verify phones before use) |
| Sharp curves and safe speeds | Computed from OSM geometry | **Derived** |
| 3 village roads (Nahra approach, Nahra–MDR kachcha, Nahra–Khaira gravel), Nahra centre point | Drawn for the demo; Nanhwara is not in OSM | **Demo** (location approximate) |
| Hazards (22), crashes (10), speed telemetry, responder roster, facility capabilities | Written to be realistic for the site | **Demo**, labelled in the data and the UI |
| National statistics | MoRTH 2024 figures as quoted in the hackathon brief | Cited |

**Software components (all open source):**

| Component | Licence |
|---|---|
| React, Vite, TypeScript, Tailwind | MIT / Apache-2.0 |
| MapLibre GL JS | BSD-3 |
| Lucide icons | ISC |
| DM Sans font | OFL |
| Playwright (tests) | Apache-2.0 |
| `@neondatabase/serverless` (Postgres driver) | MIT |
| Hosting and database | Vercel (app + functions), Neon Postgres (free tier) |
| Map data | © OpenStreetMap contributors (ODbL) |
| Vector tiles | vector.openstreetmap.org |
| Routing (Navigate view) | OSRM / routing.openstreetmap.de |

No hardware is needed: drivers use their existing Android phone. An optional ₹1,500–2,500 dashboard phone holder improves GPS and makes the screen visible.

## 6. Results

### Tests (all automated, run on Windows 11, Chrome, Node 26)

| Suite | What it checks | Result |
|---|---|---|
| `tests/village-ui.mjs` | All 3 verticals end to end: full drive ×3, report → portal, fix → alert suppressed, broadcast → driver, crash → incident on portal, header SOS | **Pass (7/7 checks)** |
| `tests/cloud-sync.mjs` | Live deployment, 3 separate browsers sharing no storage: phone report → desk, desk broadcast → phone, crash → desk, late-joining device replays state, reset | **Pass** (1.3–2.3 s per hop) |
| `npm run test:layout` | Header/map/panel layout at 9 viewports, 320 px to 1440 px | **Pass** |
| Existing engine suites: `speed, safety, alerts, curves, signage, night, blackspots, hazards, comparison, advisory, map, location, search, routing` | Live-GPS engine (unit + browser tests with simulated GPS, roads, speech) | See [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md) |

### Simulated drive: 8.7 km, MDR-3720 → SH-21A → Nahra, at night

| Measure | Driver ignores alerts | Driver heeds alerts |
|---|---|---|
| Alerts issued (curves 7, hazards 13, blackspots 7) | 27 | 27 |
| Max speed | 94 km/h | 73 km/h (in 80 zone) |
| Time over the limit | 412 s (76 % of trip) | 2 s (≈0 %) |
| Fixed pothole (after the Panchayat marked it resolved) | "Repaired" notice, no alarm | "Repaired" notice, no alarm |

**Read this honestly:** the second column is a **modelled** driver who complies fully with every alert. It shows that the alerts arrive **early enough** to slow down (look-ahead ≥ 7 s) and that the loop works end to end. It is **not** evidence of real-world compliance. Field trials of in-vehicle speed alerts (Intelligent Speed Assistance) report much smaller but meaningful reductions in speeding; ETSC estimates ISA can cut collisions by about 30 % and deaths by about 20 %. The pilot (below) is designed to measure the real effect.

### Where it fails or is not yet validated

- **GPS:** phone speed is unreliable under tree cover, in poor-signal areas and on a weak fix; the live engine suppresses alerts when confidence is low, so warnings can be **missed**. Phones need a dashboard mount.
- **Night and rain:** the alerts work the same way, but dynamic hazards (cattle, waterlogging) change faster than reports. Reports expire, and an empty map does **not** mean the road is clear.
- **Rural roads:** curve detection depends on OSM geometry quality. SH-21A has vertices ~500 m apart, so its curves are under-detected (0 found). Unmapped village roads need a Panchayat survey.
- **Crash detection** is **simulated** in the demo. A real accelerometer trigger gives false positives (a dropped phone), so the 10 s cancel window is essential. It cannot detect a crash if the phone is off or destroyed.
- **Voice:** Hindi alerts need a Hindi TTS voice on the device; the app falls back to text and vibration.
- **Risk score and costs** are a prioritisation heuristic with indicative costs and international CMFs. They are **not** a validated crash-prediction model for Indian rural roads.
- **Data:** hazards, crashes, telemetry, responders and facility capabilities at the pilot site are **demo values**. Facility phone numbers come from OSM and must be verified.
- **Sync:** polling every 2 s, not push; a phone in the background does not get broadcasts until it is opened. The demo API has **no login**, so anyone with the link can add events or reset the demo data. Production needs Panchayat accounts, push notifications and offline queuing for low-connectivity villages.

## 7. Demo and pitch links

- Live app: https://arrive-alive-six.vercel.app
- Source code: https://github.com/akshay-singh-bhadouria/ARRIVE-ALIVE
- Pitch deck: [`submission/ArriveAlive_PitchDeck.pdf`](submission/ArriveAlive_PitchDeck.pdf) (editable: [`.pptx`](submission/ArriveAlive_PitchDeck.pptx))
- Idea submission: [`submission/ArriveAlive_IdeaSubmission.pdf`](submission/ArriveAlive_IdeaSubmission.pdf) (editable: [`.docx`](submission/ArriveAlive_IdeaSubmission.docx))

## 8. Team

| Member | Role |
|---|---|
| **Akshay Singh Bhadouria** | Co-founder: product, engineering, data and field design, across all three verticals |
| **Aditya Pratap Singh Tomar** | Co-founder: product, engineering, data and field design, across all three verticals |

Both members worked on everything together, from problem research and the Nahra site study to the live-GPS engine, the Panchayat desk, the alert engine, the emergency flow, the database, testing and the pitch.

---

## Deployment, cost and pilot

**Who deploys it:** the Gram Panchayat (desk), the district administration / District Road Safety Committee (hosting and onboarding), PWD/MPRDC/PMGSY units (repairs), police (enforcement on speeding hotspots), and 108 / the Block Medical Officer (emergency roster).

**Pilot (3 months, GP Gwari: Nahra + 4 villages, SH-21A and MDR-3720), about ₹1.8 lakh:**

| Item | Indicative cost |
|---|---|
| Cloud hosting (Vercel + Neon Postgres + push notifications) | ~₹15,000 |
| Road survey by the Panchayat secretary and Rozgar Sahayak with phone (2 days) | ~₹10,000 |
| First-aid / BTLS training for 10 volunteers + kits | ~₹40,000 |
| QR "install the app" boards at bus stands, schools and dhabas (20) | ~₹20,000 |
| Before/after speed surveys (radar gun, 3 sites × 2) | ~₹25,000 |
| Contingency, travel, data | ~₹70,000 |

Repairs and signs (school-zone kit, chevrons, junction treatment, solar lights) are funded from existing Panchayat, PWD and road-safety budgets via the generated action plan.

**At scale:** about ₹5,000/month hosting per district, near-zero cost per extra Panchayat (the survey uses existing staff), and no hardware for drivers.

**How we measure impact:**
- 85th-percentile speed at the Gwari village stretch and school gate (radar survey + app telemetry), before and after.
- Share of trips over the limit.
- Median days from report to fix.
- Number of open high-severity hazards.
- 108 response time and time to first aid.
- 12-month crash and fatality counts (iRAD/e-DAR, police FIRs) against matched control GPs.

**Scaling:** the data build works for any Panchayat from OSM plus a phone survey. The Panchayat desk maps onto e-Gram Swaraj / LGD codes, and crash data can sync with MoRTH iRAD. The alert engine is road-agnostic and can be white-labelled for state transport and 108 apps.

## Rebuilding the submission documents

The idea submission and pitch deck are generated from `submission/src/content.py`:

```bash
node submission/src/screenshots.mjs          # fresh screenshots from the live app → submission/src/img/
pip install python-pptx python-docx
python submission/src/build.py               # → .pptx, .docx and HTML
node submission/src/pdf.mjs                  # → PDFs via Chrome
```

A 2-minute demo video shot list is in [`docs/DEMO_VIDEO_SCRIPT.md`](docs/DEMO_VIDEO_SCRIPT.md).

## Repository map

```
src/village/          Panchayat desk, driver alert demo, emergency flow, map component
src/data/             Generated Nahra dataset, event reducer, synced store, risk + action planner
api/                  Vercel functions: /api/ops (event log), /api/health (database status)
src/features/         Live-GPS engine (speed, mapped limits, advisory, curves, signage, night,
                      blackspots, hazard reports, route comparison, voice alerts)
scripts/              Data build, database setup (db-setup.mjs), Vite launcher
data/osm/             Raw OpenStreetMap extracts used by the data build
tests/                Unit + browser tests (node --test, Playwright)
docs/phases/          Design notes for each engine phase
submission/           Idea submission and pitch deck (PDF/DOCX/PPTX)
```

## Credits

Map data © OpenStreetMap contributors (ODbL). Statistics: Ministry of Road Transport & Highways (2024 figures as quoted in the Road Safety Hackathon 2027 brief). Countermeasure effects: indicative values from the FHWA CMF Clearinghouse / iRAP toolkit. Curve speed formula: IRC-style superelevation-friction relation. All code is original work by the team, apart from the open-source libraries listed above.
