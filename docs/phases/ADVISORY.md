# ARRIVE ALIVE · Phase 9

This passenger-car demonstration uses uncalibrated assumptions. Every number below requires road safety engineering review and real-world validation. No result establishes a legal limit or a safe driving speed. Follow posted signs and make decisions based on actual conditions.

## Using the feature

Open **Road Safety → Road Conditions** while parked. Select manual reports or reset them. Changes apply immediately, including when the settings dialog closes. Each report expires independently after 30 minutes and is kept only in page memory. Unknown clears that field. The device clock supplies the report age and local display time. It supplies no evidence about darkness, visibility or weather.

Choose **Advisory demo** for seven isolated synthetic examples. They use a fixed example timestamp and never invoke the GPS, road provider or alert scheduler. Existing live monitoring, if enabled, runs independently. Choose **End demo** to hide the examples.

For live operation, enable alerts and allow GPS. The existing Overpass configuration and request budget apply. A production build needs a configured VITE_OVERPASS_URL. Phase 9 reads the existing cached matched way and adds no external calls. Select **Why this speed?** to see the factors and evidence. The mapped sign and red warnings continue to use the existing passenger-car restriction resolver.

## Rules P9.1

Configure the rules in src/features/advisory/model.ts. Only fresh, validated speed readings under five seconds old with high or moderate measurement confidence and a high-confidence matched road qualify. A recognized road classification is required but carries no penalty or bonus. A road change must pass the existing matcher. Unsupported tags are unknown. Impassable smoothness or unresolved restrictions suppress advice.

The four core fields are positive metric width, positive integer lane count, recognized surface and recognized smoothness. The completeness count describes field availability only. The model reports moderate confidence when all four fields, a usable mapped limit and high speed confidence are present. Other qualifying results have limited confidence. Neither category estimates the probability of safety.

* With a usable mapped limit, use that limit as the baseline. Require at least two core fields or one supported restrictive factor.
* With no mapped limit, require all four core fields and use a 45 km/h experimental reference. The mapped sign stays empty and mapped overspeed detection stays off.
* Multiply the baseline by the applicable factors below and round down once to whole km/h. Discard results below 1 km/h. There is no minimum floor. All multipliers are at most one.

| Evidence | Multiplier |
| --- | ---: |
| Mapped width under 4 m or width divided by lanes under 2.8 m | 0.80 once |
| Recognized unpaved surface | 0.75 |
| Smoothness bad through very_horrible | 0.75 |
| Recognized traffic calming on the matched way | 0.65 |
| Recognized junction on the matched way | 0.70 |
| Reported rain, otherwise reported wet road | 0.80 or 0.85 |
| Reported poor visibility, otherwise reported fog | 0.55 or 0.60 |

Dry, normal and clear reports never raise the baseline. One-way and bridge tags are shown for context. Width divided by lanes is a rough proxy because road width can include other space. The existing query only supplies way tags. It cannot establish proximity to separate junction or traffic-calming nodes. Roads can be incompletely mapped or out of date.

## Stability and warnings

A lower target applies immediately. A higher target must stay unchanged across fresh samples for five seconds on the same way and direction. The display identifies the temporary hold and shows the new calculation separately. A lost match, stale reading, hidden page or loss of sufficient evidence invalidates advice. No held speed transfers to a different road.

Above means validated raw speed exceeds the recommendation. Approaching includes equality and the preceding 5 km/h. Lower readings are below. The dial follows raw speed if smoothing would put it in another advisory band, preserving priority for mapped overspeed comparisons. Comparisons use unrounded values.

The Phase 8 scheduler prioritizes red mapped warnings, then above-advisory caution, then optional mapped approach messages. Advisory output uses a local English or Hindi voice and a single 120 ms pulse where available. The existing five-second re-entry cooldown and a 20-second reminder interval apply. Reminders require fresh samples. Device permissions, local voice availability, browser suspension and GPS quality can interrupt monitoring.

Run npm run test:advisory with the Vite development server running. Browser tests simulate roads, GPS, voice and vibration. They verify application behavior only.
