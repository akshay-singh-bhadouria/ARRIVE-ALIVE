# Historical accident blackspots · Phase 13

**No verified live dataset is bundled.** The review on 16 December 2026 found historical documentation for Jabalpur but no dataset with confirmed reuse rights, precise geometry and direction suitable for this release. There are zero imported government records, including in Madhya Pradesh. The app never interprets missing coverage as evidence of a safer route.

Open **Road Safety → Accident blackspots**. The file picker validates a local file in memory. Clear file or reload to discard it. Monitoring, overlay, local voice and rectified visibility preferences persist. No location history, file contents or record IDs are saved. Opening a source link manually visits the publisher in a separate tab.

## Evidence and licensing review

* **Ministry of Road Transport and Highways.** [Madhya Pradesh list, PDF page 1](https://morth.gov.in/sites/default/files/Madhya_Pradesh.pdf#page=1) lists 25 historical entries. Rows 2–6 group Jabalpur locations under the then-used NH 7 designation. The location column allows chainage but these rows supply names, no verified kilometre endpoints or coordinates. Fatality totals for groups cannot be allocated to a named sublocation. The standalone page gives no reliable publication date, period or completed remediation status. [The Ministry's 8 October 2015 memorandum, page 1 and Annexure I, page 27](https://www.morth.gov.in/sites/default/files/circulars_document/12-Sanction_approval_of_permanent_long_term_remedial_measures_for_removal_of_identified_road_accident.pdf#page=27) identifies a 2011–2013 fatality series and includes corresponding grouped historical locations. A priority for remediation does not establish completion. No applicable dataset redistribution permission was confirmed. These documents are linked for review only.
* **Definitions.** The [28 October 2015 national-highway protocol reproduced in the 9 November 2020 Ministry guidance, page 4](https://morth.gov.in/sites/default/files/comprehensive_compendium_circular/5100.20-9.11.2020%20Guidelines%20SOP%20for%20monitorig.pdf#page=4) used approximately 500 m of highway and a three-calendar-year total of at least five crashes involving death or grievous injury, or at least ten deaths. This is historical context for that protocol. The importer never applies this threshold to other publications, creates 500 m sections, or derives designations from counts.
* **NHAI.** The [16 June 2023 release](https://nhai.gov.in/nhai/sites/default/files/2023-06/Press_Release-Rectification_of_Accident_Spots.pdf) concerns short-term measures nationally. [Indore project documents, PDF page 45](https://nhai.gov.in/nhai/sites/default/files/2020/VOL1_0.pdf#page=45) concern works on an MP corridor. A project extent does not identify each historical section or prove rectification. No suitable open geospatial register, reporting period or licence for redistribution was established.
* **Open Government Data India.** The [road accident catalogue](https://data.gov.in/catalog/road-accidents-india-classified-according-various-parameters) covers aggregate classifications. The [NIC compendium, page 16](https://www.data.gov.in/sites/default/files/Compendium_Data_Driven_Decision_Making_NIC.pdf#page=16) describes blackspot management. Neither supplied a validated, reusable Jabalpur road-level export with designation, coordinates and status in this review. No resource-specific licence was assumed.
* **Madhya Pradesh Police and state authorities.** The [Jabalpur Police inspection note](https://jabalpur.mppolice.gov.in/एक्सिडेंट-की-घटनाओं-में-क/) identifies a locality and inspection activity. Its body and footer dates differ, its footer reserves rights, and no precise geometry, comparable reporting period or verified completion is provided. Searches of [MPRDC](https://www.mprdc.gov.in/) and MP government road sources did not establish a qualifying CSV, JSON or GeoJSON publication. Publication dates, definitions and licences for unavailable exports remain unknown.

No PDF records were redistributed, geocoded or used as a driving fixture. Public readability alone was insufficient for inclusion. This was a targeted search and does not establish that no other data exists.

## Local data contract

Accept UTF-8 CSV with headers, JSON arrays or a GeoJSON FeatureCollection. Limit files to 5 MiB and 20,000 rows. Names are case sensitive. Use a quoted JSON geometry cell in CSV or separate longitude and latitude. CSV supports quoted commas, newlines and doubled quotes. GeoJSON uses feature properties, geometry and optional feature ID. Point arrays are longitude then latitude. Leave unknown fields blank or null.

| Fields | Requirements |
| --- | --- |
| id, name, road, state, district, authority, sourceUrl, version | Required nonempty strings. Use the original HTTPS publication URL. IDs are unique within the file. |
| designation | official, cluster, rectified or unverified. Synthetic is reserved for the separate demonstration. |
| period, published, verifiedOn, page | Historical reporting label, ISO YYYY-MM-DD publication and review dates, positive PDF page. Independent manifest review controls effective verification. |
| accidents, fatalities, injuries | Optional non-negative integer counts. Missing counts display a dash. |
| chainage, lengthM | Optional original chainage text and documented positive section length in metres. |
| geometry or longitude and latitude | Optional WGS84 Point or LineString. No village centroids, inferred chainage or circular zones. LineStrings require 2–2,000 valid vertices. |
| accuracy, accuracyM | verified, approximate or unknown, and documented positive uncertainty in metres. |
| wayId, direction | Independently verified positive OSM way ID and forward, backward, both or unknown relative to the mapped way. |
| rectification | rectified, partial, unrectified or unknown. Rectified designations need corresponding evidence. |

Blank CSV template

~~~csv
id,name,road,state,district,authority,sourceUrl,version,period,published,verifiedOn,page,designation,chainage,lengthM,accidents,fatalities,injuries,accuracy,accuracyM,wayId,direction,rectification,longitude,latitude
~~~

A successful parse establishes structure only. The parser retains an unverified claim separately, rejects invalid rows, repeated IDs and matching source/period/road/direction/geometry duplicates, and reports the first ten errors plus totals. Descriptive records remain inspectable. A file cannot approve itself.

### Reviewing a future release

A maintainer must check the publisher, definition, actual period, licensing and attribution terms, source pages, designation, remediation, section endpoints, carriageway and OSM way alignment. Retain the evidence with the release. Add a Review entry in src/features/blackspots/sources.ts for the exact reviewed file bytes, including SHA-256 hex, authority, sourceUrl, version, license, definition, verifiedOn and explicitly covered OSM way IDs. Rebuild after review. An empty registry is intentional. This is a local trust list, not an automatic verification service. A hash verifies file identity only. Any byte change or unavailable Web Crypto leaves ordinary imports unverified. Re-review before updating the digest. No credentials or remote service are involved.

## Route and warnings

The assessRoute function in src/features/blackspots/engine.ts returns ordered hits with the record, route entrance, exit, geographic confidence and coverage limitation. It evaluates only supplied, direction-confirmed connected spans. Coverage is partial even when one way is covered. There is no route score. Records are indexed by reviewed way ID. Route projections are cached per geometry and record in weak maps.

* A warning requires verified geometry with documented uncertainty at most 10 m, applicable direction and a matching connected OSM way. The existing Phase 10 GPS match and Phase 11 traversal reject weak, reversed, ambiguous and off-route observations. Current implementation supports a single verified way binding per record. Omit unsupported multi-way boundaries until independently documented.
* Vertices must project within 5 m of the selected route. Competing stations over 15 m apart are rejected. Section vertices must progress monotonically. Lengths must agree within 5 m or 5%, whichever is larger, and 5 m samples must follow the route within 5 m. Unresolved intersections or changed geometry can cause missed detections.
* The bounded scan looks up to 650 m ahead, often less. Subtract route progress from entrance distance. Divide remaining metres by current m/s for an approximate arrival time. Point records have no inside interval. Sections use their supplied geometry only. Passage can show for 30 m while the associated span remains available.
* Validated speed must be at least 8 km/h and less than five seconds old. The existing lead model uses 14 seconds for official records and 9 for documented clusters, clamped to 45–420 m. All timing and distance assumptions are uncalibrated. They cannot guarantee stopping distance. Position loss clears the display and cancels obsolete alerts.
* Mapped overspeed, curves, signage and existing advisory alerts have higher priority. A related active feature within 40 m of the entrance or section suppresses a duplicate historical announcement. The shared scheduler respects local English/Hindi voice, vibration and mute controls. The gate remembers delivered IDs in memory for the selected route and dataset, with 30 seconds between entries. Rectified records default hidden and are neutral and silent if displayed.
* Historical evidence alone produces no numeric speed. Only independently supported advisory and active curve values can appear, capped by a usable mapped limit. Counts never estimate current crash probability. Check reporting, publication and verification dates, as there is no automatic remediation feed.

## Demo and tests

Choose **Blackspot demo** to exercise ten labelled examples on a fictional linear track. Sliders control speed and travel. Blue diamonds are synthetic markers. Combined cases supply simulated overlap or darkness context, independent of live monitoring. No real location, accident count, map or device alerts are attached to these scenarios.

Run npm run test:blackspots with the development server active. Browser tests use a mocked tab-only review registry, simulated GPS and device outputs, and synthetic geometry. Production contains no approved test digest. No physical driving, government record precision or current roadway conditions have been validated.
