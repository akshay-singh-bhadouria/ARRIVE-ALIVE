# Single source of truth for the idea submission and the pitch deck.
# Build: see submission/src/build.py
TEAM = [("Akshay Singh Bhadouria", "Co-founder · product, engineering, data & field design"),
        ("Aditya Pratap Singh Tomar", "Co-founder · product, engineering, data & field design")]
TITLE = "ARRIVE ALIVE"
SUBTITLE = "Village-to-Highway Speed Safety Network"
TAGLINE = ("One shared road-risk picture links the Gram Panchayat that can fix a rural road, every driver on it, "
           "and the responders who save lives after a crash.")
THEME = "Theme 1 · Safer Speeds on Rural Roads and Highways"
SITE = "Pilot site: Nahra (Nanhwara), Gram Panchayat Gwari, Patan tehsil, Jabalpur, Madhya Pradesh"
VIDEO = "ADD GOOGLE DRIVE LINK"
REPO = "ADD GOOGLE DRIVE LINK (ZIP of repository)"

IDEA = [
  ("1. Theme", [
    "Safer Speeds on Rural Roads and Highways (Theme 1).",
    "Protects: drivers and riders on State Highway / Major District Road stretches passing through villages, and the pedestrians, schoolchildren, two-wheeler riders and cattle-owners who share them.",
  ]),
  ("2. Problem definition", [
    "On village stretches of state highways and on rural district roads, vehicles travel at highway speed through school gates, blind village junctions, pothole clusters, narrow culverts, unlit sections and cattle crossings that drivers cannot see in time. "
    "The Gram Panchayat that knows these dangers has no tool to record, prioritise, fix or broadcast them, and maps carry almost no hazard data for these roads. "
    "When a crash happens, trauma care is far outside the golden hour.",
  ]),
  ("3. Road users and place", [
    "Who: two-wheeler riders (largest share of deaths), pedestrians and schoolchildren at village crossings, tractor-trolley and auto users, and car/truck/bus drivers who over-speed through villages.",
    "Where: Nahra (Nanhwara) and four neighbouring villages of Gram Panchayat Gwari, Patan tehsil, Jabalpur (MP), on SH-21A (Jabalpur–Patan), MDR-3720 and Panchayat/PMGSY roads (≈38.7 km).",
    "When: evenings and nights (unlit stretches, cattle on road, 8 of 10 site crash records between 17:00 and 23:00), school opening and closing hours, and the monsoon (waterlogging, washed-out shoulders and potholes).",
  ]),
  ("4. Proposed solution", [
    "Vertical 1, Gram Panchayat Road Safety Desk: a web portal listing every road (kachcha/pucca, width, condition, lighting), its potholes and obstacles, sharp curves auto-detected from geometry with safe speed, school zones, junctions, crash history and speeding data. "
    "A transparent risk score ranks roads, and the desk produces a costed action plan ordered by safety per rupee and mapped to funding schemes. "
    "Work orders run Open → Assigned → In progress → Fixed. The desk also receives live alerts, broadcasts to drivers, and keeps a register of hospitals, ambulances and trained volunteers.",
    "Vertical 2, Driver alert app on any phone: voice (Hindi/English), vibration and screen alerts about 7 seconds before each pothole, sharp curve (with safe speed), school zone, junction, cattle area or blackspot, plus overspeed warnings against the zone limit. One-tap hazard reporting goes to the Panchayat, fixed hazards stop alerting, and Panchayat broadcasts arrive instantly.",
    "Vertical 3, Emergency golden-hour link: crash detection with a 10-second 'Are you OK?' cancel window, then automatic alerts to the 3 nearest trained village responders, a pre-alert to the nearest ambulance base, the nearest trauma centre with ETA, one-tap 108/112, location sharing, a golden-hour timer and bilingual first aid. The incident appears on the Panchayat desk and becomes blackspot evidence.",
  ]),
  ("5. Novelty", [
    "The first road-safety tool built for the Gram Panchayat, the government tier closest to rural roads, linked in both directions to every driver's phone. Today, navigation apps warn about speed cameras but know nothing about the pothole at the school gate, and Panchayats have no road-safety register at all.",
    "It closes the loop: drivers report → Panchayat fixes and broadcasts → alerts disappear when a hazard is fixed (no 'cry wolf') → crashes feed back as blackspots.",
    "It fills the data gap: OpenStreetMap has only 5 roads within 3 km of Gwari and no hazard, school or speed data. A one-day Panchayat phone survey plus crowd reports creates the hyper-local hazard layer that highway-centric systems lack.",
    "It generates safety-per-rupee action plans tied to funding sources a Sarpanch actually controls (Finance Commission grants, MGNREGA, PMGSY, PWD).",
    "Its golden-hour link alerts village first responders (ASHA worker, trained volunteer, tractor owner), not just a distant 108 base.",
  ]),
  ("6. Road safety impact", [
    "Target outcome (12-month pilot): reduce the 85th-percentile speed at the Gwari village stretch and school gate to the posted limit, halve the share of trips that speed, fix all severity-3 hazards within 30 days, get first aid at the scene within 10 minutes, and reduce fatal and grievous crashes on the pilot roads against matched control Panchayats.",
    "Why speed matters: international evidence (WHO, Managing Speed) shows that even a 5% cut in average speed can reduce fatal crashes by about 30%.",
    "How we measure: radar-gun speed surveys before and after at 3 sites, plus app telemetry (85th percentile, % over the limit); days from report to fix; count of open high-severity hazards; 108 and volunteer response times; and crash/fatality counts from police FIRs and MoRTH iRAD/e-DAR.",
    "Proof-of-concept result (simulation, honest): on an 8.7 km night drive over real Nahra road geometry, the app issued 27 timely alerts (7 curves, 13 hazards, 7 blackspots). A driver modelled to heed them spent 2 s over the limit against 412 s (76% of the trip) for one who ignored them. This shows the alerts arrive early enough to act on; real compliance must be measured in the pilot.",
  ]),
  ("7. Evidence", [
    "National (MoRTH 2024, as quoted in the hackathon brief): 70.8% of road deaths in rural areas, about 70% of crashes linked to over-speeding, National Highways 36.6% of deaths on about 31% of accidents, and severity of 36.3 deaths per 100 accidents (up from 21.6 in 2005).",
    "Site study (OpenStreetMap, Dec 2026): only 5 mapped roads within 3 km of Gwari, with no surface, hazard or speed-limit tags. SH-21A runs straight through Gwari with a school and a village junction directly on the highway. MDR-3720 has 7 sharp curves (radius 67–96 m, safe speed 35–40 km/h) against a 60 km/h limit, 5 of them without chevron signs.",
    "Emergency access: nearest 108 base CHC Patan ≈ 8.7 km (~16 min); nearest trauma centre (Jabalpur) ≈ 30 km (~48 min). Ambulance arrival plus transport is ~64 minutes, outside the golden hour, so village first responders matter.",
    "Site hazard, crash and speed records in the proof of concept are realistic demo values, labelled as such. The pilot replaces them with the Panchayat survey and police/iRAD data.",
  ]),
  ("8. Feasibility", [
    "Who deploys it: the Gram Panchayat (Sarpanch/Secretary run the desk), the district administration and District Road Safety Committee (hosting, onboarding), PWD/MPRDC/PMGSY units (repairs), police (enforcement at speeding hotspots), 108 and the Block Medical Officer (emergency roster). Drivers install nothing: it is a mobile web app shared by QR code at bus stands, schools and dhabas.",
    "Rough cost: 3-month pilot in GP Gwari ≈ ₹1.8 lakh (hosting, survey, training and kits for 10 first-aid volunteers, QR boards, before/after radar surveys). At scale ≈ ₹5,000/month hosting per district, near-zero cost per extra Panchayat, no driver hardware.",
    "Repairs and signs are funded through existing Panchayat, PWD and road-safety budgets. The desk's action plan for Nahra lists 30+ costed fixes, for example a school-zone kit for ₹48,000 or chevrons on MDR-3720's 5 unsigned curves for ₹75,000.",
    "Status: working proof of concept (React + MapLibre, real OSM data, automated end-to-end tests) built on a tested live-GPS speed-alert engine.",
  ]),
]

SLIDES = [
  {"kind": "title", "title": "ARRIVE ALIVE", "subtitle": SUBTITLE,
   "hook": "India's first road-safety desk for Gram Panchayats, wired to every driver's phone and to the golden hour.",
   "meta": [THEME, SITE, "Akshay Singh Bhadouria · Aditya Pratap Singh Tomar"]},
  {"kind": "compare", "title": "Novelty: what is new and why it matters",
   "left_title": "Today", "right_title": "With Arrive Alive",
   "rows": [
     ("Panchayats have no road-safety register or tool", "A Road Safety Desk for every Gram Panchayat: roads, hazards, curves, crashes, costed fixes"),
     ("Map apps warn about cameras, not the pothole at the school gate", "Hyper-local alerts ~7 s ahead: potholes, curves with safe speed, school zones, cattle, blackspots"),
     ("Rural roads are unmapped (5 roads in OSM within 3 km of Gwari)", "One-day Panchayat phone survey + crowd reports + curves computed from geometry"),
     ("Reports go nowhere; fixed hazards keep 'warning'", "Closed loop: report → assign → fix → alert disappears → risk score drops"),
     ("After a crash: wait for a distant 108", "Crash detection → 3 nearest village responders + ambulance pre-alert + trauma ETA"),
   ]},
  {"kind": "problem", "title": "The problem: highway speeds through villages",
   "stats": [("70.8%", "of road deaths are in rural areas"), ("~70%", "of crashes linked to over-speeding"), ("36.3", "deaths per 100 crashes (21.6 in 2005)"), ("~64 min", "ambulance + transport to trauma care from Nahra")],
   "bullets": [
     "SH-21A runs straight through Gwari: school gate and blind village junction directly on an 80 km/h highway.",
     "MDR-3720: 7 sharp curves (R 67–96 m, safe 35–40 km/h) on a 60 km/h road, a narrow culvert with no reflectors, pothole series.",
     "Unlit stretches, cattle after sunset, monsoon waterlogging on kachcha roads.",
     "The Gram Panchayat knows all this but has nowhere to record, prioritise or broadcast it.",
   ], "source": "National: MoRTH 2024 figures quoted in hackathon brief. Site: OpenStreetMap analysis, Dec 2026."},
  {"kind": "loop", "title": "The solution: three verticals, one shared road-risk layer",
   "cards": [
     ("1 · Panchayat Desk", "Gram Sachiv / Sarpanch, PWD, police", "Road inventory (kachcha/pucca), hazards, curves, crashes, speeding hotspots → risk score → costed action plan → work orders → broadcasts"),
     ("2 · Driver Alerts", "Every driver & rider, on any phone", "Hindi/English voice + vibration ~7 s before hazards & curves, overspeed vs zone limit, one-tap reports"),
     ("3 · Golden Hour", "Victims, bystanders, 108, hospitals, volunteers", "Crash detect → cancel window → nearest responders, ambulance pre-alert, trauma ETA, first aid, 108/112"),
   ],
   "loop": "Drivers report → Panchayat fixes & broadcasts → fewer, truer alerts → crashes feed back as blackspots"},
  {"kind": "shot", "title": "Vertical 1: Gram Panchayat Road Safety Desk", "image": "portal-overview.png", "image2": "portal-road.png",
   "bullets": ["8 roads · 38.7 km · 21 open hazards · 28 sharp curves", "Transparent risk score (speeding, crashes, hazards, curves, surface, schools)", "Action plan ranked by safety per rupee, with funding source", "Open → Assigned → In progress → Fixed; broadcast to drivers"]},
  {"kind": "shot", "title": "Vertical 2: driver alerts on any phone", "image": "drive-alert.png",
   "bullets": ["Real OSM geometry: MDR-3720 → SH-21A → Nahra (8.7 km)", "27 alerts: 7 curves with safe speed, 13 hazards, 7 blackspots", "Overspeed vs zone limit: 80 → 50 village → 25 school", "Hindi/English voice, vibration, one-tap reports", "Fixed hazard → 'repaired', no false alarm"]},
  {"kind": "shot", "title": "Vertical 3: emergency golden-hour link", "image": "emergency.png",
   "bullets": ["Crash detected (deceleration) → 10 s 'Are you OK?'", "Auto-alerts 3 nearest village responders", "Pre-alert to nearest 108 base, trauma ETA", "Golden-hour timer, bilingual first aid, Good Samaritan protection", "Incident appears live on the Panchayat desk"]},
  {"kind": "results", "title": "Current stage: working proof of concept",
   "left": [("Built", "Panchayat desk, driver alert app, emergency flow, plus the live-GPS engine (speed, mapped limits, advisory speed, curves, signage, night, blackspots, reports)"),
            ("Data", "Real OSM roads, villages and facilities around Gwari; demo survey, crash and telemetry layer (labelled)"),
            ("Tests", "Automated end-to-end test of all three verticals (7/7 pass) + 14 engine suites; layout tested at 9 screen sizes")],
   "table": [("Simulated night drive, 8.7 km", "Ignores alerts", "Heeds alerts"), ("Max speed", "94 km/h", "73 km/h"), ("Time over limit", "412 s (76%)", "2 s (≈0%)"), ("Alerts issued", "27", "27")],
   "fails": "Where it fails: weak GPS under tree cover → alerts suppressed; crash detection simulated (false positives from dropped phones); Hindi voice needs a device TTS voice; risk weights and costs are indicative, not validated; site hazard/crash data are demo values."},
  {"kind": "impact", "title": "Road safety impact, feasibility and scale",
   "cols": [
     ("Impact & measurement", ["85th-percentile speed at village stretch and school gate → posted limit (radar before/after + telemetry)", "Halve the share of speeding trips", "All severity-3 hazards fixed ≤ 30 days", "First aid on scene ≤ 10 min", "Fatal and grievous crashes vs control GPs (FIR, iRAD)"]),
     ("Who deploys · cost", ["Gram Panchayat runs the desk; District Road Safety Committee hosts", "PWD/PMGSY repair · police enforce · 108/BMO roster", "Pilot, GP Gwari, 3 months ≈ ₹1.8 lakh", "Scale ≈ ₹5,000/month per district; no driver hardware", "Fixes funded by FC grants, MGNREGA, PMGSY, PWD"]),
     ("Scalability", ["Data build works for any GP: OSM + one-day phone survey", "Maps to LGD / e-Gram Swaraj codes; crash sync with iRAD", "Road-agnostic alert engine; white-label for state transport and 108 apps", "Hindi/English now; add regional languages via TTS"]),
   ]},
  {"kind": "team", "title": "Team and roadmap",
   "team": TEAM,
   "team_note": "Both members worked on everything together: research, Nahra site study, engine, portal, alerts, emergency flow, tests and pitch.",
   "roadmap": [("Jan–Mar 2027", "Pilot with GP Gwari: survey, volunteer training, QR onboarding, before/after radar surveys"),
               ("Apr–Jun 2027", "Backend (PostGIS + push), offline-first app, real accelerometer crash detection, iRAD link"),
               ("Jul–Dec 2027", "Extend to Patan block (all GPs); district dashboard; regional languages")],
   "support": "Support needed: introduction to Jabalpur district administration and the District Road Safety Committee, PWD/MPRDC data access, and 108 (EMRI) integration.",
   "links": [("Demo video", VIDEO), ("Repository", REPO)]},
]
