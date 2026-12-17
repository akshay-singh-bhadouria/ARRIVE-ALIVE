# ARRIVE ALIVE · Phase 10

Select a route and enable Road Safety. Prediction starts after two fresh, forward-moving samples on a confirmed road. Tap the row under the advisory for geometry details. Open **Road Safety → Curve demo · Synthetic** to explore eight fixtures. The travel and speed sliders move a simulated vehicle and change the prediction locally. Live GPS and device alerts remain independent.

## Inputs and exclusions

The existing explicit OSRM driving request keeps GeoJSON and full overview. It now includes steps to exclude manoeuvres, multi-arm intersections and roundabout or rotary geometry. Only the location metadata is retained. See the [OSRM route and step definitions](https://project-osrm.org/docs/v5.24.0/api/). This adds response size without adding routing calls. A selected route expires for prediction after four hours. Recalculate manually to refresh it.

The same cached Overpass geometry used for the mapped limit supplies the second road match. This requires a configured road provider in production. No curve data, condition reports or progress are sent to a new service. Without a route the system does not guess which road will be taken at a fork.

## Geometric model

All thresholds in geometryRules and predictionRules are configurable, uncalibrated hackathon assumptions. They have no engineering certification.

1. Accumulate Haversine distance, skipping near duplicates under 0.5 m. Reject invalid points, discontinuities over 5 km, antimeridian jumps, paths over 5,000 km and paths without enough vertices or length.
2. Sample every 10 m. Measure signed bearing changes across adjoining 15 m chords, wrapping north through zero. Combine contiguous same-sign changes of at least 1.25° and weight each by 10/15 to compensate for overlap.
3. Require at least 18° accumulated change and 30 m of support. Verify at least three original turns above 0.75° in that direction. Reject gaps above 35 m, individual changes above 48° or 60% of the total, and opposing change above 25%. Exclude candidates around indexed junctions and manoeuvres with an 18 m buffer. Invalid candidates may produce an uncertain geometry state. No interpolation can recover missing original detail.
4. Trim the smoothing window to supported vertices. Estimate mean absolute curvature as absolute total turn in radians divided by supported arc length. Radius is its reciprocal. The tightest local radius can be smaller. Map highlighting follows original vertices.
5. At most 85 m radius is sharp and high severity. Up to 200 m is moderate. Wider curves are gentle and low severity. At least 140° within 200 m radius is a high-severity hairpin. Curves separated by at most 100 m are grouped as consecutive or S-shaped according to sign. The nearest unpassed bend determines the forecast. These are geometric categories only.

Dense candidates require five supporting turns and gaps no larger than 20 m. Confidence is moderate at best. Limited geometry supports a visual caution without a numeric estimate. Missing tags, simplified polylines and unmarked junctions can cause misses or false positives. The selected route may differ from the road actually driven.

## Progress and warning model

Project each fix onto finite route segments in a local metric frame. Add the projected fraction of the segment to cumulative distance. Require validated speed at least 8 km/h, age under 5 s, accuracy within 10 m, heading error within 32°, a high-confidence directed OSM match and agreement with its segment within 4 m and 25°. Maximum lateral deviation is the smaller of 8 m and reported accuracy plus 2 m. Reject competing projections over 22 m apart along the route when their offsets differ by no more than accuracy plus 2 m. Reject reverse progress and implausible jumps. GPS bias and coincident roads can still defeat these checks.

* Preview the first qualifying bend within 750 m. Entrance distance is the remaining path length to the first supported vertex. Divide by current speed in m/s for a constant-speed arrival estimate.
* Lead distance in metres is speed in m/s multiplied by 6, 10 or 14 seconds for low, moderate or high severity. Add three seconds once for any active wet, rain, fog or poor visibility report, and three when above the available advisory. Clamp to 65–550 m. These distances cannot guarantee adequate reaction or braking room.
* Within the lead window show caution. High severity becomes urgent within seven seconds or above the curve advisory. At entry cancel advance speech. Retain geometry until the exit, then indicate passage for 35 m unless another bend is upcoming. A clear scan only means no qualifying curve was identified.
* Estimate km/h as 3.6 × √(1.6 × 0.8 × radius in metres). The 1.6 m/s² lateral acceleration and 20% radius reduction are arbitrary prototype assumptions. Take the minimum of this result, the available Phase 9 recommendation and mapped limit, then round down. Suppress estimates for unclear restrictions. No extra road or weather multipliers apply. The current-road advisory remains separate from the upcoming curve estimate.
* Mapped overspeed has priority over urgent curve, curve caution, condition advisory and mapped approach. One scheduler manages speech, escalation, vibration, mute and cooldown. Voice distance rounds to 25 m increments at 100 m and beyond, otherwise 10 m. No zero distance is spoken.

Road banking, friction, tyres, visibility and vehicle stability are unmeasured. A browser may suspend GPS or output. Physical road surveys, varied hardware trials and road safety engineering review are required before operational use. Follow posted signs.

Run npm run test:curves with the Vite server on localhost. The tests use synthetic fixes and geometry, mocked providers and device output, and the existing downsampled OSRM fixture. They do not establish real-world detection accuracy.
