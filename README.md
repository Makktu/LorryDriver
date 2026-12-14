# Westway | Coventry Lorry Simulator

Open [dist/Westway.html](./dist/Westway.html) in a desktop browser with WebGL 2. Everything needed to play is embedded in that file. Keyboard and mouse in a landscape window give the best view. Audio starts with your first input.

## Coventry at 1:1

Press **M** and choose **Streets only** to inspect the street network and building footprints without the freight overlays. Use the mouse wheel or **+** and **−** to zoom, drag to pan and double-click or choose **Fit** to reset. The map is north-up. Hover over a street for its name and British National Grid coordinates and model height in metres above Ordnance Datum Newlyn (ODN). Choose **Show route** to see the depots and delivery preview again. Press **M** to drive.

## First run

You start in the left lane of St James Lane in a right-hand-drive rigid lorry. Follow the yellow satnav line and turn left into **St James Freight**. Bring the middle of the lorry to a stop in the yellow rectangle. The bay turns green when you are in position. Press **E**, wait for loading to finish, then follow the new route. Stop and press **E** at the other end to earn the fee. Impacts can reduce cargo condition and earnings.

Press **M** before collection to preview the haul in blue or choose **Next load offer**. The yellow route always leads to your current objective. Each delivery unlocks a fresh collection at the same yard. St James Freight and 27 other depots are always available. Six out of ten additional Willenhall yards are drawn each time you open or reload the game. Earnings and progress last for the session.

| Input | Action |
| --- | --- |
| W, A, S, D or arrow keys | Accelerate, steer and brake. Keep holding S or ↓ after stopping to reverse |
| Space / B | Service brake / toggle parking brake |
| E | Load or unload |
| C | Switch cab and follow cameras |
| Mouse in the cab | Move towards either edge to look out of the corresponding side window. Move back to the middle or press Q to face ahead |
| Drag | Look around horizontally and vertically in the cab or orbit the follow camera. Release to recentre |
| M / Esc | Route and load offers / pause and controls |
| Z / X | Left and right indicators |
| T | Skip 12 hours without changing the forecast or contract |
| G | Cycle through Auto, Rain, Fog, Overcast, Drizzle and Clear |
| J | Cycle through Auto, Off, Intermittent, Normal and Fast wipers |
| L / H | Cycle headlight modes / sound the horn |
| Click the clock | Choose a time, weather, wiper speed or headlight mode |
| F / V | Toggle cruise at current forward speed / toggle audio |
| R | Move to a nearby clear lane if stuck |

## Time and weather

A full 24 hours takes **five minutes of active play**. The clock starts at 08:30 and runs even when parked. Opening a menu, pausing or switching to a different tab stops it. To try a wet night straight away, press **T**, **G**, then **C** to sit in the cab. The clock menu offers dawn, noon, dusk and night presets. Selecting one resumes the drive.

The repeating test forecast brings sunny spells, passing showers, a longer spell of night rain and early morning fog. Time skips leave the forecast in place so you can try the same conditions in different light. Choosing a specific weather mode holds it until you select **Auto** again. Water accumulates on the glass, the wipers clear their swept arcs and wet roads take time to dry after a shower.

The headlights respond to darkness, rain and fog. The first press of **L** overrides the automatic choice. The clock menu lets you set the headlights and wipers independently of the weather. Traffic keeps its own automatic lights.

## Hills and payload

The display beside the clock shows your height and the gradient in the direction the cab faces. A positive percentage means uphill. The instrument cluster also shows the gradient when the low-grip warning is off. Press **M** to preview the elevation of the proposed haul in blue. Once loaded, the yellow graph follows the remaining route. Move over the profile to locate a climb or descent on the map. The arrows give cumulative ascent and descent in metres.

Try **Dunsmore Avenue** between the Stretton Avenue and St James Lane ends. The south-east run climbs, with a gradient around 5–6% on part of the road. Use **M → Next load offer** before loading to select the heaviest cargo, **Machine parts (9.7 t)**.

The simulated rigid weighs 8.3 tonnes empty and up to 18 tonnes loaded. The engine has a low-speed torque limit and 180 kW net wheel power cap. Gravity acts along the gradient between the axles. A heavy load leaves less power per tonne to climb and reduces the effect of engine braking downhill. Watch the speed on a descent even with cruise set. The gearbox holds a lower gear under load and the engine note and fuel use respond to demand. Automatic hill hold keeps a stationary lorry still until you drive or reverse. The parking brake remains available with **B**.

These controlled runs use the same straight portion of Dunsmore Avenue in each direction. The braking figures start when the brakes are applied, with no reaction time. The simulator simplifies engine, tyre and brake behaviour.

| In-game payload | Speed after 4 s uphill, dry start | Wet stop uphill from 30 mph | Wet stop downhill from 30 mph |
| --- | ---: | ---: | ---: |
| Empty | 16.6 mph | 16.4 m | 20.6 m |
| Machine parts (9.7 t) | 10.3 mph | 23.6 m | 32.8 m |

## Wet-weather handling

Grip follows the amount of water on the road. On wet tarmac the lorry pulls away more slowly and needs more room to stop, especially with heavy cargo on board. Braking and turning share the available grip, so a hard turn under braking can take the lorry wide. An amber **Low grip** warning appears on the instrument panel or follow camera display during hard wet braking or pronounced understeer. Grip recovers gradually after rain.

Traffic slows for rain and fog, takes bends more gently and leaves more room behind vehicles. Switching from rain to clear skies restores visibility immediately while the road is still wet.

For a comparison, try **Space** from 30 mph on the opening straight in clear weather, then repeat after several seconds of heavy rain. The table gives a level-road baseline from brake application to rest, excluding reaction time. The opening straight has a slight gradient so the results there will vary.

| In-game payload | Dry | Fully wet |
| --- | ---: | ---: |
| Empty | 11.1 m | 18.0 m |
| Palletised goods (6.4 t) | 12.7 m | 23.6 m |
| Machine parts (9.7 t) | 13.5 m | 27.2 m |

## Sharing the road

Look both ways before pulling out of a yard. Vehicles follow the left lane, indicate, slow for bends and give way at junctions. Watch for motorcycles as well as cars, estates, vans, lorries and buses. The upper mirrors show traffic behind the lorry. The lower panes cover a wider area close to the vehicle.

Pedestrians walk on pavements and cross at zebra crossings. Striking one immediately cancels the contract, forfeits its fee and deducts £250 from the session balance, which can go negative. Press Enter or click **Start a new job** to recover to a clear lane and get another collection. The penalty remains on the balance.

## Scope

The 13.75 × 12 km frame contains the Coventry administrative boundary. One Three.js unit represents one metre. The connected network has 13,779 sections covering 1,049.6 km including both directions of divided roads. There are 141,025 building outlines. Press **M → Fit** for the whole city. Zoom in for individual buildings.

**Try the Ring Road.** Corporation Street Stores is one of the first two offers from St James Freight. Keresley Freight gives an 11.2 km cross-city trip through the Ring Road. Dispatch gives an 80% preference to destinations at least 5 km away in a straight line when both pools are available. Shorter journeys remain selectable. The fee and displayed distance use the routed journey. In a seeded run of 120 automatic jobs the mean was 8.02 km.

Both A4053 carriageways run through all nine junctions, including the J1 roundabout. Signs and the satnav show exit numbers. The mapped laps measure 3.69 and 3.56 km. See [Coventry City Council’s Ring Road history](https://www.coventry.gov.uk/local-history-heritage/40-facts-coventry-ring-road). [Landmark models](./src/landmarks.js) use shared meshes and materials. The heights of St Michael’s, Holy Trinity and Christchurch spires follow [the council’s history of the city](https://www.coventry.gov.uk/downloads/file/25004/the_historical_development_of_coventry). Decorative details and other heights are approximate.

The district uses real horizontal distances and elevations without vertical exaggeration. The terrain is smoothed for driving. Road widths, pavements, signs, crossings, façade details, roofs, lighting, trees and the Westway fleet are stylised. Thirty-eight fictional depot sites overlay open spaces. Their footprints were checked against buildings, woodland and each other. Some tight residential closes have limited lorry clearance. Where mapped streets run beneath buildings, the lower walls follow the edges of the passage and the upper storeys span the street. Passage heights are estimates. **R** recovers a stuck vehicle to a clear lane.

The importer keeps streets reachable in both directions from St James Lane, including one-way links, roundabouts and selected main roads. It includes trunk roads and their links. It omits motorways, roads that leave the area, private drives, footpaths, service roads and disconnected streets. Satnav respects one-way directions. Turn restrictions, verified legal limits, live signal plans and vehicle height restrictions are outside this prototype. Buildings use closed way outlines and four landmark multipolygon exteriors. Courtyards are approximate. This is a simulation map with approximate local access, unsuitable for navigating a real lorry.

The lorry uses a rear-axle steering model, speed-sensitive steering, automatic gears, cargo-dependent braking and acceleration, and simplified collision volumes. Traffic follows smoothed lanes and checks for occupied space through turns. Junction priority and pedestrian behaviour are simplified. Traffic can queue behind a blocked lane. The right-hand-drive cab is a separate 3D scene with paired live mirror views, a rotating wheel, illuminated instruments and an inset satnav. Engine harmonics, air release, the reversing alarm, horn and loading effects use Web Audio. Graphics and sounds are generated locally.

## Junctions, speeds and handling

The [traffic control extract](./src/rules.json) uses the same OpenStreetMap snapshot and ODbL licence as the road graph. The snapshot has speed tags on 3,242 road sections, 819 matching signal or signalised crossing nodes, 67 zebra nodes and 43 mini-roundabout nodes. A single junction can use several nodes. Missing limits use matching same-street tags where possible, then urban defaults of 30 mph, 20 on living streets or 40 on trunk roads and the Ring Road. Signs show the road limit. The cab and HUD show the effective lorry limit using [UK goods vehicle limits](https://www.gov.uk/speed-limits), with one-way carriageways used as a proxy for dual carriageways on faster routes.

The simulator groups nearby signals by position and level. It estimates the approach phases with a 48-second cycle in driving time, independent of the accelerated sky clock. Red and red with amber hold traffic. Amber allows a vehicle committed to the junction to clear it. The simulation uses [UK traffic signal conventions](https://www.gov.uk/guidance/the-highway-code/light-signals-controlling-traffic) and [road marking conventions](https://www.gov.uk/guidance/the-highway-code/road-markings). Stop bars, lane lines, give-way triangles, crossing zigzags and arrows are generated from the available node, lane and road geometry data. Controller timings, lane widths and individual painted positions are approximate. Vehicles consider circulating traffic from the right and slow before entering lower speed zones. Complex turn filters and lane-by-lane signal programmes are not modelled.

Tap steering for fine corrections. Hold to wind on more lock, and begin unwinding before the exit. Steering takes longer at speed. Cornering competes with braking for grip, and sustained excessive steering at speed causes tyre scrub, understeer and a load-shift warning. With cargo aboard a load shift damages the goods and reduces payment. Road speed alone does not determine a safe corner speed.

## Map data and rebuilding

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The adapted database is split between [the road graph](./src/coventry.json) and [the individual tiles](./public/coventry) and is also available via **M → Map data** in both builds. Source snapshot dated 13 December 2026 from [Geofabrik West Midlands](https://download.geofabrik.de/europe/united-kingdom/england/west-midlands.html). The app uses the included data offline.

The import converts WGS84 coordinates to EPSG:27700. The local origin is 426000 E, 285750 N. X increases eastward and Z increases southward. Each road record includes the OSM way ID, name, estimated full width, two junction keys, polyline and one-way flag. Building records contain way ID, type, levels, name and ring. Green space records contain name, woodland flag and ring. Named anchors in the importer alias selected OSM node IDs for the simulator. Data refreshes may change those IDs and require retesting yard and traffic positions.

To refresh from a downloaded West Midlands PBF, run these commands from the project root with Python 3.13. The game itself needs no Python dependencies.

```sh
mkdir -p .checks
python3 -m venv .checks/map-tools
.checks/map-tools/bin/python -m pip install osmium==4.4.0 pyproj==3.8.0 shapely==2.2.0 rasterio scipy
.checks/map-tools/bin/python scripts/import_map.py .checks/west-midlands.osm.pbf
.checks/map-tools/bin/python scripts/import_terrain.py --map .checks/coventry.json --tile-dir .checks/region-tiles
node scripts/pack.js
.checks/map-tools/bin/python scripts/rules.py .checks/west-midlands.osm.pbf
node scripts/profiles.js
.checks/map-tools/bin/python scripts/structures.py .checks/west-midlands.osm.pbf
npm test
npm run build
```

## Ground data and extending coverage

[Environment Agency LIDAR Composite Digital Terrain Model, 1 m](https://environment.data.gov.uk/dataset/13787b9a-26a4-4775-8523-806d13af58fc). © Environment Agency copyright and/or database right 2022. All rights reserved. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

The build includes [2,850 combined tiles](./public/coventry) with a margin beyond the roads. The importer requests bare-earth GeoTIFFs from the agency’s coverage service. It checks the projection, grid spacing and data coverage, smooths the input with a Gaussian filter (5 m standard deviation), and samples every 5 m. Each 250 m square starts at its south-west British National Grid corner. Rows run south to north. The 53 × 53 samples include both endpoints and one extra sample per side for cubic interpolation. Each payload stores base64-encoded little-endian unsigned 16-bit offsets from the tile minimum, in centimetres. Storage precision does not imply survey accuracy.

The terrain importer uses curl and reads the bounds of the imported map. Append `--resume` to the terrain command to reuse completed blocks after an interrupted download with identical parameters. Alternatively, pass `--raster /path/to/ground.tif` for a local 1 m EPSG:27700 raster covering the tiles and 26 m of additional margin. The packer needs the existing 250 m tile alignment. Update the import bounds, PBF filter and named gameplay anchors before extending the region.

## Streaming

The [streamer](./src/stream.js) requests independent gzip files from the hosted build, with up to six requests in flight. The single-file edition embeds the same compressed archive, so the whole download is required up front. Both editions decode only the nearby driving tiles. The routing graph stays resident, with a spatial index for nearest roads and up to twelve cached destination trees. The full map loads its own 2D outlines and 10 m survey profile grid on demand. Choosing **Map data** assembles the complete OSM-derived database explicitly.

Scenery starts building within 385 m of a tile, with a one-tile data margin for neighbouring features. The construction loop yields between tasks and aims for 3 ms of work per frame. A single task can exceed this. Tiles beyond 475 m are released, including collision cells, pedestrians, lamps, draw instances and tile-owned GPU resources. If a tile within 170 m is missing, driving waits for it. Failed requests retry. The traffic pool reuses distant vehicles on local routes. These limits bound the driving scene while the graph, full-map overlay and portable archive still grow with coverage.

Run `node scripts/traverse.js` for a scene and eviction test on the Willenhall–Keresley round trip. Run `node scripts/stream-browser.js` with the same browser settings as the browser test below to replay the route in steps of up to 37 cm and render sampled checkpoints. These tests move along the route directly and do not measure full-frame driving speed.

[Terrain](./src/terrain.js) reduces excessive crossfall from roadside banks on a sparse 2 m grid, retaining the centreline shape. The fictional depot pads are level and blend into the road at their gates. [Surface meshes](./src/surfaces.js), vehicle attitude, cameras, lights and pedestrians share this height field. Buildings have level roofs with extended foundations. The wet reflection uses a local tangent plane. The road builder first limits abrupt drops into bare-earth depressions, then adds the local road profile on elevated surfaces.

## Bridges and traffic

The [structure builder](./scripts/structures.py) compares the mapped layers at 82 crossings within the imported driving network. It samples the packed terrain at intervals of at most three metres and fits the upper surface above the lower one. Heights propagate along connected roads, including slip roads, and taper back to ground. Profiles use the section order in the matching road graph. Regenerate [structures.json](./src/structures.json) whenever the graph or terrain changes. This file includes derived OpenStreetMap road classes and building passages, under the same ODbL terms as the map.

The lorry and traffic sample the selected surface at the axles. Navigation, recovery, lighting, collision and the chase camera account for the deck offset. Supports and railings are procedural. The lower road at a tunnel crossing follows the ground model and the upper road is raised. These heights, grades and spans are estimates for driving. The model covers road-over-road crossings, excluding independent railway bridges and tunnels without an intersecting drivable road.

[Traffic demand](./src/flow.js) varies with the simulated clock, road class, available road length and distance from the city centre. Morning and evening peaks are centred around 08:15 and 17:15. All connected road sections are eligible for journeys, including short links and dead ends. The game samples traffic within a moving neighbourhood and recycles vehicles outside the view. Density is tuned for gameplay and bounded by a shared vehicle pool. It does not use live or historical traffic counts.

Run `node scripts/clearance.js` to sample both lanes of the Ring Road and selected passages against the streamed collision grid at one-metre intervals. The automated tests also check every stacked crossing, grade continuity, load behaviour, separate traffic levels and route generation across the network.

## Design references

- [SCS Software on route guidance](https://blog.scssoft.com/2026/02/the-new-route-advisor-why-and-how-its.html) informed the separation between at-a-glance driving information and the full job map.
- [SCS Software on truck physics](https://blog.scssoft.com/2026/01/158-update-physics-collisions-changes.html) informed throttle response, the relationship between engine speed and load, and feedback on impact.
- [SCS Software on cabin audio](https://blog.scssoft.com/2020/05/euro-truck-simulator-2-137-release.html) informed the quieter, filtered cab mix.
- [SCS Software on traffic, cargo handling and air brakes](https://blog.scssoft.com/2014/07/111-is-available-now.html) informed the driving aids and sound cues.

## Development

Use a recent Node.js release compatible with Vite 8. Run `npm ci` if dependencies are absent.

- `npm run dev` starts Vite.
- `npm test` checks metric scale on St James Lane, landmark geometry, yard clearance, network connectivity, all yard pairs, left-side recovery, load handling, braking, reversing and a timed drive into the first bay. It also checks junction clearance, vehicle spacing, pedestrian crossings and contract cancellation. Terrain tests cover tile edges, reloading, grade, uphill acceleration, downhill wet braking, depot ramps, cruise and hill hold. Weather tests cover the five-minute cycle, repeating forecast, automatic lights, wiper parking, wet braking and cornering, drying roads and changes in traffic speed and spacing.
- `npm run test:browser` uses Playwright Core with the development server running. Set `CHROMIUM_PATH` to a Chromium executable if it is outside the default Playwright cache, and `SIM_URL` if Vite uses a port other than 5173. The script advances the simulation deterministically through pickup, then positions the vehicle at the destination to check unloading, payout and the next job. It tests the district map, its zoom controls, the coordinate readout, both head turns, recentring, night rain, fog, clock presets, pause behaviour, a staged pedestrian collision and the resulting penalty. Screenshots go to `.checks/`.
- `npm run build` produces the regular website and the portable HTML file with embedded third-party notices.

The road graph and routing are in `src/map.js`, vehicle dynamics and dispatch in `src/sim.js`, the district, footprint meshes and vehicle models in `src/world.js`, `src/buildings.js` and `src/vehicles.js`, road users in `src/traffic.js` and `src/people.js`, and the 3D cab in `src/cab.js`. Cameras and the main loop live in `src/main.js`.

The test clock and forecast live in `src/climate.js`. Lighting and the wet-road reflection pass are in `src/lighting.js` and `src/road.js`. Rainfall and windscreen droplets are in `src/rain.js`. The closest street and vehicle lights cast dynamic light, while more distant ones use glows and pools of light. The main view uses a reduced-resolution reflection of the scene. Mirror views omit this extra pass.
