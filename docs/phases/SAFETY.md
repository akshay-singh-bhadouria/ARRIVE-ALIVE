# Mapped road alerts

This is a passenger-car demonstration for development tests. It does not
verify legal limits, posted signs, actual vehicle class, weather, time-dependent
rules, or temporary restrictions. Do not rely on it for driving decisions.

## Provider and privacy

Road Safety requires explicit activation. Live GPS and the speedometer can
operate without it. Turning off road alerts leaves GPS running. Stopping GPS
clears the road cache and disables monitoring.

The default Vite development endpoint is [Private.coffee Overpass](https://overpass.private.coffee/).
Its terms require efficient, non-disruptive use, privacy and OSM attribution.
It is unsuitable for critical uses. Only use it for limited non-critical tests.
Production builds require a suitable CORS-enabled self-hosted Overpass endpoint.
Set VITE_OVERPASS_URL in .env.local before building and restart Vite for development.
Replace the RoadProvider implementation in useRoadSafety.ts for a different API.

Only a rounded area is submitted by the road provider. It sends a POST with a
0.004 degree square centred on a 0.002 degree grid. The server can infer approximate
location and observe IP metadata. This lookup does not include exact coordinates,
route, heading or speed. Map tiles, searches and routing retain their own policies.

The in-memory cache holds 16 areas for up to 10 minutes. It shares in-flight
requests for an area, cancels obsolete requests, spaces starts by 8 seconds,
times out at 18 seconds and backs off from 30 seconds up to 8 minutes after
failures. Server Retry-After can extend that delay. The development demo stops
after 12 requests per page. Hidden tabs, stale fixes and poor GPS pause queries.
A bounding box can miss long rural ways whose nodes lie outside it.

## Interpretation

The matcher projects the fix onto nearby OSM way segments. It rejects accuracy
radii over 20 m. Heading is used from 8 km/h, with an angular gate and one-way
checks. The previous match and the selected route provide small score adjustments.
Closely competing roads stay unconfirmed. Switching ways needs two fixes.
Confidence describes geometric fit only. GPS cannot identify elevation reliably,
especially on flyovers, and missing service roads can cause false matches.
A translucent cyan segment shows the match at zoom 12 or higher.

Only explicit numeric values are accepted, including km/h, kph, mph and knots.
Directional limits require direction evidence if they differ. Passenger-car,
motor-vehicle and vehicle tags are considered. Unresolved conditional, lane or
conflicting restrictions suppress comparisons. No limits are inferred from
road class, OSRM durations or generic regional rules.

warningConfig in warning.ts sets the 5 km/h approach band and 10 km/h significant
excess. Any validated raw excess triggers immediately. A falling reading within
2 km/h below the limit can retain an existing alert while the filtered speed
still exceeds the limit. Other severity transitions use a 2 km/h release band.
These are display stability settings, never permission to exceed a limit.
The comparison speed is shown on the dial. Stale, lost or unreliable data clears
the alert. The hook returns a structured event without persisting or transmitting it.

Run npm run test:safety against a running development server. Tests intercept
all road and tile requests and supply synthetic GPS fixes and road metadata.
