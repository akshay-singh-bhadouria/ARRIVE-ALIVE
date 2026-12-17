# Speed measurement

The speedometer consumes fixes from the existing location watcher. It keeps one
reference fix and the latest measurement in component memory. It makes no network
requests and writes no speed data to storage.

## Reading a measurement

Use `valid` before reading `filteredKmh`. The timestamp is the browser fix time
in milliseconds. A missing value is null. Only native zero establishes a stop.
The confidence field is a qualitative signal-quality classification, not a
statistical error bound. GPS accuracy describes position, not speed precision.

## Tuning

All defaults are in `speedConfig` in `measurement.ts`. These are engineering
heuristics for the prototype and have not been calibrated in a moving vehicle.

- Native speed in m/s is multiplied by 3.6. The native accuracy cutoff is 35 m.
- If native speed is missing or invalid, both positions need accuracy of 20 m
  or better. The Haversine distance must exceed both 4 m and the sum of their
  accuracy radii. Smaller movements can accumulate against the reference fix.
  This intentionally hides some slow movement. Straight displacement may
  underestimate speed around curves.
- The minimum estimation interval is 800 ms. At 5 seconds the speed expires.
  Repeated timestamps cannot advance the filter. Loss of signal, weak fixes,
  and implausible jumps break the estimate. The 300 km/h plausibility ceiling
  rejects corrupt samples independently of the 160 km/h display range.
- Each accepted sample moves the exponential average 55% toward the raw value,
  or 85% for changes of at least 8 km/h. Native zero takes effect immediately.
  A change of source or a stale interval starts a fresh average. No speed
  is extrapolated between samples.
- The digital display rounds the filtered reading. Positive values below
  1 km/h display as <1. Only the arc saturates at the configured scale maximum.

Run `npm run test:speed` with the project's Node 26 and Chrome installation.
The tests use deterministic samples and a simulated geolocation API. Browser
location can be inaccurate or suspended. Use the vehicle's instruments for driving.
