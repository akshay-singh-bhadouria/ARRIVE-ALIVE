# ARRIVE ALIVE · Night Safety Assist N1

Enable Road Safety to see the night row in telemetry. Open it for input sources, local event times, available road tags and caution reasons. On short landscape screens use the sun or moon button in the speed panel. Change **Road Safety → Night Safety Assist** preferences while parked. The map button selects a persistent manual theme. To restore automatic switching, select Automatic in settings.

## Astronomical model

The browser computes geometric solar elevation from UTC time, east-positive longitude and latitude using the [NOAA fractional-year approximation](https://www.gml.noaa.gov/grad/solcalc/solareqns.PDF). It accounts for leap years and estimates declination and the equation of time. Local calendar midnight to next midnight defines the event window, including device timezone and daylight-saving changes. Half-hour brackets and bisection find crossings to within a second of the formula. This solver precision does not describe observational accuracy. No coordinates are sent to a solar service.

| Solar centre elevation | Estimate |
| --- | --- |
| At or above −0.833° | Daylight |
| −6° to below −0.833°, rising | Dawn |
| −6° to below −0.833°, falling | Dusk |
| Below −6° | Night |

Thresholds follow conventional [sunrise, sunset and civil twilight definitions](https://aa.usno.navy.mil/faq/RST_defs). Refraction varies. Terrain, obstructions, altitude and cloud cover are unmeasured. Missing crossings show a dash. Near-polar grazing events can fall between samples. Invalid coordinates, missing or weak fixes, dates outside 1900–2100 and expired GPS are unavailable. The app recomputes on GPS updates. No background execution is assumed.

Reference fixtures use Delhi at 28.61° N, 77.21° E and IST (+05:30). The tolerance is two minutes for these dates only.

| Published date | Civil dawn | Sunrise | Sunset | Civil dusk |
| --- | --- | --- | --- | --- |
| [21 June 2026](https://www.timeanddate.com/sun/india/delhi?month=6&year=2026) | 04:56 | 05:23 | 19:21 | 19:48 |
| [21 December 2026](https://www.timeanddate.com/sun/india/delhi?month=12&year=2026) | 06:43 | 07:09 | 17:28 | 17:54 |

The existing night appearance remains the default. Automatic switches to day at −0.333° and night at −1.333°. It retains its previous theme inside that band and on GPS loss, falling back to night on initial load. Theme never enters the assessment.

## Road evidence and assessment

The Phase 7/11 bounded Overpass lookup already returns highway way tags and highway=street_lamp member nodes. It also requests lit and lit:conditional nodes in the same grid. Only matched way tags classify road lighting. An attached lamp is listed as evidence only. Detached lamps, operating condition and continuous coverage cannot be established. See [OSM lighting tags](https://wiki.openstreetmap.org/wiki/Key:lit).

| Way evidence | Classification |
| --- | --- |
| lit=yes or lit=24/7 | Mapped lit |
| lit=no | Mapped unlit |
| lit=limited, lit=automatic or any lit:conditional | Conditional / limited |
| Missing or unsupported | Unknown |

Conditional tags take precedence. Schedules are not evaluated. Current lighting requires a fresh valid speed and high-confidence match. Forward lighting follows the Phase 10 route projection and the Phase 11 connected, direction-compatible edge walk, including its 650 m upper bound and much shorter typical cache coverage. Ambiguous branches terminate the walk. Only validated unlit spans receive dashed amber lines. Unknown roads remain neutral. Overlay visibility is independent of theme.

Manual visibility and weather come from Road Conditions and expire individually after 30 minutes. The app cannot sense real illumination, headlight range, rain, fog or actual visibility.

* Missing sun data or disabled monitoring gives monitoring unavailable. Daytime shows daylight monitoring. Twilight and night activate the same contextual rules.
* Without restrictive evidence, show night monitoring or lighting information unavailable. Unknown lighting alone produces no warning.
* Caution reasons include current unlit or limited lighting, a qualifying unlit transition, narrow or unpaved road evidence, reported rain, fog or poor visibility, a high-severity curve in its warning window, or an active supported crossing, junction, school, traffic-calming or narrowing feature.
* Elevate caution when a sharp bend begins on a verified route span tagged unlit, when a road constraint or upcoming hazard combines with adverse reports or mapped unlit exposure, or when unlit exposure combines with an adverse report. An upcoming transition does not establish that a particular curve lies on the unlit section.
* Completeness counts solar state, classified lighting, reported visibility and route coverage. Confidence is moderate with matched lighting and forward coverage, limited with partial evidence and unavailable without monitoring. These labels do not estimate crash probability.

## Advisory and alerts

No speed penalty is assigned to darkness or unlit roads. If an active sharp curve has an existing numeric estimate and there is adverse reported weather, poor visibility or mapped unlit curve evidence, show the minimum of that estimate, the Phase 9 advisory and any current usable limit. Both underlying recommendations must exist. Never multiply weather or curve factors again. Otherwise the night assessment is qualitative.

A change into at least 20 m of verified unlit geometry uses the existing caution lead of nine seconds of travel, clamped to 45–420 m. The shared scheduler prioritizes mapped overspeed, sign and curve warnings and existing advisory alerts over standalone lighting speech. Applicable curve and crossing messages incorporate context in one utterance. An unlit entry is announced once per way in the selected route session, with a two-minute cooldown across entries. Global mute, voice language, device support and vibration preferences still apply. Stale readings, lost matches, route changes or passed entries cancel obsolete output. Only four non-sensitive preferences persist. No lighting or travel history is stored.

These are uncalibrated prototype assumptions. No distance guarantees sufficient braking room. Engineering review and physical road testing are required. Use posted signs and observed conditions.

## Verification

Run npm run test:night with the Vite development server active. The **Night demo** uses ten isolated synthetic cases, an IST clock, speed, progress, lighting and visibility controls. It changes only its preview. Tests use simulated GPS, mock roads and device output. They do not establish real-world visibility or lighting detection accuracy.
