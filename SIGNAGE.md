# ARRIVE ALIVE · Phase 11

Select a route and enable Road Safety. Open **Road Safety → Digital signage** for monitoring status, voice, information and mapped reduction switches. The four preferences default on, subject to Road Safety consent and global alert controls. Only preferences persist. Signage monitoring can be disabled without stopping the other safety features. The shared road lookup still supplies road metadata.

Choose **Signage demo** for nine synthetic scenarios with independent speed and travel sliders. These examples exercise the same local classifier, route traversal and prioritization without GPS, network calls or alert delivery.

## Map evidence

The existing rounded 440 m grid lookup now returns highway ways with clipped geometry and tagged member nodes in one bounded Overpass query. See [Overpass QL](https://wiki.openstreetmap.org/wiki/Overpass_API/Overpass_QL). The ten-minute cache, eight-second minimum request interval, cancellation, failure backoff and development server budget of 12 requests per page still apply. Production requires a configured Overpass provider. No extra route or sign requests are made. Local lookup time is distinct from OSM edit time. Physical signs have not been inspected.

The parser uses [OSM sign direction conventions](https://wiki.openstreetmap.org/wiki/Key:traffic_sign). It accepts a deliberately limited vocabulary. Unsupported codes stay unknown.

| Evidence | Result |
| --- | --- |
| traffic_sign, traffic_sign:forward, traffic_sign:backward | Recognized names, optionally IN-prefixed, including stop, give_way, no_entry, no_left_turn, no_right_turn, maxspeed[40], warning names and bridge |
| highway=stop or give_way | Direction-qualified mapped control |
| highway=traffic_signals, crossing, mini_roundabout | Signals, pedestrian crossing or junction when supported |
| traffic_calming=bump, hump, table, cushion | Speed breaker |
| Other recognized traffic_calming values | General calming warning |
| railway=level_crossing, school_zone=yes | Railway crossing, school zone |
| junction=roundabout, circular, yes, jughandle | Junction |
| Recognized bridge types, narrow=yes | Bridge information, narrowing, or narrow bridge only with both attributes |
| Applicable maxspeed on consecutive ways | Upcoming mapped reduction only when the current limit is known and continuous to the boundary |

An explicit sharp bend near a Phase 10 bend is suppressed within 100 m to avoid announcing the same bend twice. Nearby schools never imply school zones. Unsupported national numeric codes, detached roadside nodes, turn restriction relations and unrecognised conditionals are outside this prototype. It cannot assess missing or obscured signs.

## Applicability and ranking

* Reuse the Phase 10 forward route projection, fresh speed, heading, ambiguity checks and confirmed OSM match. Even a route with too few vertices for curvature can supply a valid projection. Invalid or stale route progress suppresses signage.
* Index directed road edges by shared OSM node IDs, preserving gaps in clipped geometry. Follow only one compatible continuation. Compare road shape to the selected route at 6 m intervals, with a 5 m alignment tolerance and 32° bearing tolerance. Stop at forks without unique evidence. Nearby coordinates alone cannot connect ways. Do not synthesize a way entrance from a clipped endpoint.
* Signs need a matching direction tag, directional key or explicit unambiguous one-way direction. Shared nodes cannot establish regulatory applicability. Node features like speed breakers may apply in either direction. Match confidence labels reflect evidence type and route association, never physical verification.
* Inspect at most 650 m ahead, often much less because the query is bounded. Only the first confirmed transition away from the current mapped limit is eligible. Unknown, conditional or incompatible limits suppress that preview. The current limit and advisory continue to use their existing independent models.
* Compute along-route metres to each feature and divide by current m/s for arrival time. High priority includes stop, no entry, railway crossing and reductions of at least 20 km/h. Other warnings use caution priority. Bridges alone are informational and silent.
* Lead distance equals speed in m/s times 14 seconds for high priority, 9 for caution or 5 for informational preview, clamped to 45–420 m. Active high warnings rank first, followed by active cautions, previews and information. Within each group the nearest feature wins. Equal kinds within 12 m are merged. Only the first item gets a marker and up to four appear in the detail view. The marker hides when obstructed. Tap the telemetry row for evidence, approximate coordinates, distance and freshness.
* Mapped overspeed outranks urgent signage, urgent curve, curve caution, ordinary signage, condition advisory and optional mapped approach. One scheduler arbitrates voice and pulses. The signage gate remembers delivered feature identities per selected route and spaces ordinary warnings by five seconds. Spoken distances round to 25 m at or above 100 m and 10 m below. No zero distance is spoken.

These numbers are uncalibrated design assumptions. Lead distance cannot guarantee sufficient braking room. Incomplete topology, parallel alignments, stale map edits, GPS errors, provider limits and browser suspension can suppress or misplace warnings. Follow physical signage.

Original SVGs use the visual categories in the [Ministry of Road Transport and Highways circular](https://morth.gov.in/sites/default/files/circulars_document/SR-2017.10.24-Provision%20of%20traffic%20signs%20%28including%20Variable%20Message%20Signs%29%20and%20Pavement%20marking%20on%20National%20Highways%20and%20other%20roads%20improved%2C%20developed%20under%20Centrally%20Sponsored%20Schemes.pdf) and [Delhi Traffic Police chart](https://www.staging.parivahan.gov.in/delhitrafficpolice/sites/default/files/uploads/2021/LITERATURE/NEW-ROAD-SIGNS.pdf). No compliance certification is claimed.

Run npm run test:signage with the development server running. Fixtures use simulated GPS, synthetic sign observations, mocked browser outputs and the existing sparse recorded OSRM route for rejection testing. No field accuracy or live signage coverage was measured.
