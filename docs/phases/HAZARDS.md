# Phases 14 and 14B · Local reports and Animal Crossing Assist

Open **Report Hazard → Assist** for monitoring, category visibility, map markers, spoken cautions and optional rural context. These preferences are stored locally. Global mute and vibration preferences still apply. **Synthetic scenarios** contains twelve hazard and nine animal scenarios. They use isolated in-memory geometry and a simulated clock. They never write reports, request GPS or play warnings. Existing live monitoring operates independently. The details button on the map expands the route evidence. The map displays only active forward matches, with up to eight report markers and five mapped point warnings.

JSON and GeoJSON share the version 1 schema. The GeoJSON envelope is a FeatureCollection with schemaVersion 1. Each Point stores longitude and latitude in that order. Its properties hold the remaining report fields including id. Feature IDs, if present, must agree with properties. Imported records remain unverified. Synthetic imports are rejected to keep demos separate.

## Animal Crossing Assist

The existing consented road request also queries up to 100 nearby geographic features. It uses the same area cache, throttle, timeout, request budget and provider. No separate animal lookup or report upload occurs. The bounded query can miss polygons enclosing the entire area, relations, signs mapped away from road nodes and features beyond the loaded segment. No external wildlife registry is bundled.

The engine recognises OSM [animal crossing hazards](https://wiki.openstreetmap.org/wiki/Tag:hazard%3Danimal_crossing) on matched ways and aligned road nodes. It distinguishes explicit signs, hazard nodes and sections. Directional signs must agree with travel when specified. Section distances describe the start of the matched section. No point is invented for an entire section. The sign code allowlist includes DE:142-10 and DE:142-20. Unknown country-specific codes alone do not trigger warnings.

The [land use](https://wiki.openstreetmap.org/wiki/Landuse) context uses forest, woodland, grassland, meadow, farmland, protected areas, village nodes and [wildlife structures](https://wiki.openstreetmap.org/wiki/Tag:man_made%3Dwildlife_crossing). A route sample inside a complete polygon or near the mapped feature can show informational context. Proximity assumptions are 40 m for features and 150 m for village centres. Neither triggers audio. Darkness, dawn, dusk, lighting and reported poor visibility affect caution wording only. Animal presence remains unknown.

The reusable assessRouteHazards and assessAnimals functions return evidence for matched forward spans. They do not score or rank routes. Repeated warnings are gated per route with a shared cooldown. Mapped speed warnings retain priority. Reports and animal evidence do not change independent numerical advisory calculations.

Open **Report Hazard**. Report only when safely parked or as a passenger. Driver changes require a valid high-confidence reading less than five seconds old with both raw and filtered speed zero. GPS cannot establish that a vehicle is safely parked. A passenger must explicitly attest they are not driving and confirm passenger mode. Closing the panel ends that mode.

Select a category and take a GPS snapshot or pick a point on the map. Check direction, severity and observation time. Submit opens a review step. Only confirmation commits the change. Under **Manage** you can edit, mark resolved or reconfirm a local observation, remove records, reset storage or exchange JSON files. Reconfirm only after a fresh observation. There is no identity system. Anyone using this browser profile has the same access to locally authored reports.

## Storage and exchange

IndexedDB database `arrive-alive-hazards` version 1 stores individual observations. Expired and resolved records remain available for review until removed. Clearing site data can remove all reports. Other tabs on this origin refresh through BroadcastChannel or when visible. There is no remote sync or upload of reports. Existing map, GPS and routing features retain their own data flows.

Use an export as the JSON template. The envelope has `schemaVersion: 1` and a nonempty `reports` array. See `src/features/hazards/model.ts` for exact field names and allowed values. Times are integer Unix milliseconds. Coordinates are decimal degrees, GPS accuracy is in metres and manual accuracy is null. Road IDs are numeric OSM way IDs. Forward and backward refer to the order of nodes in that way. Notes and road names are limited to 140 characters each. The data set is limited to 1,000 reports and import files to 2 MiB. Export contains precise report positions, observation times and notes. Review these before sharing and omit personal information.

A malformed batch or a repeated ID rejects the entire import. Imported observations are unverified, even if originally self-reported. Unsupported source and verification claims are rejected. Votes and extra fields are discarded. Synthetic records stay explicitly labelled and cannot trigger real warnings. No independently reviewed source or independent vote system is implemented. Potential duplicates are compared by category, compatible direction, identical way, observation time and category-specific distance. Saving retains separate observations. A group link is a review hint and adds no credibility.

## Prediction assumptions

Enable **Road Safety** and select a driving route. Road association at report time uses only already loaded nearby road geometry. Enable monitoring before creating a report if you need road matching. For production, the existing road monitoring service requires a configured VITE_OVERPASS_URL. Observations without a matched road or applicable direction remain informational. Set a known direction and reselect the location when local geometry is available to update a local record.

The route projection and forward road spans must agree with the reported way. Monitoring requires fresh forward progress, at least 8 km/h and a unique nearby way. Complex junctions, split ways, sparse geometry, stale GPS, unrecognised roads and ambiguous parallel roads can suppress warnings. The nearest relevant report is shown. The time estimate assumes current speed. Location confidence describes geometry only. Animals or pedestrians may have moved.

The category table in model.ts defines prototype expiry periods and duplicate distances. Expiry follows the observation time, never proximity or visits. Expiry and an empty list say nothing about whether a road is clear. The reportRules settings in predict.ts adjust the existing signage warning lead for geographic uncertainty and age. Higher severity, selected obstruction categories or exceeding an existing advisory use the longer lead. Reports never set speed limits or change the advisory. Alert priority, muting, local English or Hindi voice availability and vibration support follow the central alert manager.

Run `npm.cmd run dev` and then `npm.cmd run test:hazards` in a second terminal. Browser tests use installed Chrome with simulated GPS, roads, route, speech and vibration. They create no production fixtures.

