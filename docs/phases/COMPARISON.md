# Phase 15B · Route comparison

Find driving routes in Journey Planner. The existing OSRM request asks for two alternatives with full GeoJSON geometry and manoeuvres. A provider can return just one option. Production navigation uses only routes returned by OSRM. The first returned route stays selected until you explicitly select another route on the map, with a route card, through **Select route** or in **Compare details**. Modes change the suggestion only. Changes in reports, time allowances, departure and coverage cannot switch routes.

- **Fastest** suggests the minimum OSRM duration. An exact tie keeps provider order.
- **Safety-first** requires a single option to dominate every other candidate using the rule below.
- **Balanced** also checks the extra time over the fastest option. The default is 15 minutes. The user can adjust it and the browser remembers just that preference.
- If evidence is insufficient or conflicting, the time option is identified without a safety preference. Changing the departure or loading evidence refreshes the recommendation. Use the selection button to apply a changed suggestion. Manual map selection remains available.

## Reading the planner

Open **Compare details** to see alternatives as adjacent columns. On small screens scroll horizontally to see additional routes and vertically to see all measures. Route cards show total time, estimated arrival, distance, coverage and the main cautions. **Evidence & trade-offs** explains differences from each alternative.

An em dash marks unavailable evidence. A zero means no observations in the stated scope, or no distance assessed when it is a coverage measure. Numbers for mapped features apply only within matched sections. The road match percentage measures distance aligned with road geometry. Attribute coverage can be lower. Neither measure estimates safety. Active reports come from local IndexedDB, including unverified imports. Their overall reporting coverage is unknown. No community feed or official historical data is bundled. Historical records require an authorised reviewed dataset and covered ways. The table shows review metadata when available. Calculation and retrieval timestamps indicate when this browser obtained evidence. They cannot establish the age of each OSM edit.

## Interpretation

The comparison uses the full supplied geometry within processing limits. Dense geometry means gaps up to 35 m, following Phase 10. Uncertain sections, limited bend quality or sparse geometry exclude the curve counts from preference decisions. Closely spaced geometry still cannot establish the condition of a road. Sharp totals include hairpins. Group counts represent pairs.

Dominance compares absolute exposure and exposure per unit of route distance. A candidate must improve at least one absolute measure and be worse on no comparable total or rate. A larger total and a smaller rate conflict. Extra distance alone cannot turn identical counts into a preference. The measures are sharp and moderate bends, hairpins, groups, narrow distance, poor or unpaved distance, and unlit distance during estimated twilight or night. Related factors never accumulate points. Narrow comparison requires complete width and lane data. Poor-surface comparison requires complete recognised surface and smoothness data. Unlit comparison requires full explicit lighting coverage.

Unequal fractions of road, width, lane, surface, smoothness, speed-limit, lighting or reviewed historical coverage block dominance, allowing a rounding tolerance of one millionth. Mismatched curve usability, unavailable local storage and processing truncation also block it. Equally missing categories provide no advantage. Other complete categories can still support a preference. Different observed exposures with insufficient coverage require review. Equal percentages alone do not establish equivalent map quality.

Differences in matched reports, historical record counts, mapped animal warnings, crossing counts, narrowings, junctions, calming and speed transitions require manual review. They provide no winning votes. A reported closure blocks an automatic evidence preference. Only the existing reviewed historical registry can establish dataset coverage. Rural surroundings give context only. User-reported visibility and weather apply at departure while fresh. Neither a numerical crash likelihood nor a guaranteed safe route can be inferred.

Departure uses device local time. With no time selected the planner uses the current time, refreshed approximately each minute. Total OSRM time is apportioned by distance along the geometry. Solar phase is sampled at most 2 km apart and at matched section midpoints. Reports expiring by the estimated passage are excluded. Traffic, weather forecasts, operating streetlights and actual animal presence are unknown.

## Selected route overlay

Use **Map layers** to show or hide bends, poor or narrow roads, mapped unlit sections, signs, historical locations, reports and animal warnings. The preview uses only the selected candidate. Amber curves show supported moderate or sharp bends. Dashed lines mark matched unlit, poor or narrow roads, animal warning sections and reviewed historical lines. Section ends reflect the available geometry and may be clipped by sampling. Point reports, historical points and signs remain points. Broad rural surroundings have no inferred crossing marker or radius.

Co-located point labels share a marker. Up to 48 separated pins are displayed in the viewport. Zoom in to separate nearby features. The comparison still counts matching records that do not fit on screen. Layer controls affect the planning preview only. GPS tracking hands the map back to the existing live layers, forward-looking alerts and their own preferences. Planning never supplies a speed limit or substitutes for the live advisory. Estimated passage times cannot account for delays or actual light and weather.

## Data access and budgets

Geometry analysis runs locally. **Road evidence → Load road evidence** explicitly requests sample areas from the existing Overpass provider, which receives approximate positions and the IP address. No reports or travel preferences are sent. The production provider is configured by VITE_OVERPASS_URL. Existing live monitoring takes precedence. Overlapping alternatives reuse the same samples and area cache. A bounded sample is rarely enough to cover a long journey. The displayed match percentage describes route length aligned to a road, not completeness of its attributes.

- At most four deduplicated approximate 440 m boxes per action, using the existing 10-minute cache, 8-second minimum spacing, 18-second request timeout, backoff and 12-request public development quota shared with live monitoring per page. Overall deadline 60 seconds. Cancel stops further retrieval. Retry retains available cached areas.
- Decoded response caps of 16 MiB for OSRM and 2 MiB per Overpass request.
- Per candidate up to 400 km and 40,000 geometry points. Large gaps, invalid paths and geometry length differing by more than 5% from provider distance disable detailed assessment. Travel time and distance still use OSRM values.
- Up to 20 m per road sample. Match the midpoint and both ends within 4 m, reject competing nearby ways, check one-way travel and heading agreement within 20 degrees. Only matched sections are counted. The processing limits include 160 spans, two million midpoint vertex checks and eight million budgeted route projection checks per candidate. Truncation blocks a preference.
- See the [OpenStreetMap Overpass instance directory](https://wiki.openstreetmap.org/wiki/Overpass_API#Public_Overpass_API_instances) for public instance limitations. Provider failures leave geometry and time available.

## Isolated demonstration

Open **Journey Planner → Driving routes → Route demo**. No search, route, location permission or provider connection is required. Select a scenario, preference and departure. Balanced mode has its own temporary time allowance. Close the dialog to discard demo settings. The demo uses fixed synthetic summary values, a simulated clock starting at 06:00 IST on 15 January 2030, and a single illustrative solar calculation at the journey midpoint. It cannot supply route geometry to the map, change navigation, invoke GPS, save reports or write real preferences. Existing live navigation can continue separately.

1. Faster route with more sharp curves
2. Longer route with fewer comparable cautions
3. Nighttime lighting differences — try 22:00 and 10:00
4. Active animal report — try 06:00 and 06:05 to see expiry before passage
5. Mapped animal warning
6. Missing official historical dataset
7. Unequal road coverage
8. Conflicting evidence from curves and surface
9. Single route
10. Unavailable provider

## Validation

Run `npm.cmd run dev` and `npm.cmd run test:comparison` in separate terminals. Comparison tests use controlled fixtures. The routing regression replays recorded OSRM responses. Browser checks exercise the real map component with simulated network and GPS inputs. These tests do not establish live provider availability, accuracy of road data or real-world safety outcomes.

