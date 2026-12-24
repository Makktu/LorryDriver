# Westway | Coventry & Warwickshire Lorry Simulator

Open [dist/Westway.html](./dist/Westway.html) in a desktop browser with WebGL 2. Everything needed to play is embedded in that file. Keyboard and mouse in a landscape window give the best view. Audio starts with your first input.

## Coventry and Warwickshire at 1:1

You can drive from Willenhall to Rugby, Leamington Spa, Nuneaton, Bedworth and Hinckley on the same continuous map. Choose your first delivery on the St James Freight job board or select **Drive empty** to look for work elsewhere.

Press **M** and choose **Streets only** to inspect the street network and building footprints without the freight overlays. Use the mouse wheel or **+** and **−** to zoom, drag to pan and double-click or choose **Fit** to reset. The map is north-up. Hover over a street for its name and British National Grid coordinates and model height in metres above Ordnance Datum Newlyn (ODN). Choose **Show route** to see the depots and delivery preview again. Press **M** to drive.

### St James Lane, Willenhall

Follow St James Lane from London Road past St Anne’s, the school gates and the shops near Bridgecote. At Willenhall Lane, the iron truss carries the footway alongside the road over the railway. The buildings follow the game’s mapped footprints. Individual frontages, dates of shop signs and bridge dimensions are approximate.

Street references include [the footbridge](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.38858,-1.45155&heading=149), [St Anne’s](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.38499,-1.46492&heading=321), [the shop forecourt](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=52.38773,-1.45491&heading=339) and Geograph photographs by [Mike Faherty](https://www.geograph.org.uk/photo/2169649), [David Stowell](https://www.geograph.org.uk/photo/34685), [Robin Stott](https://www.geograph.org.uk/photo/5247690) and Nigel Mykura at [the crossing](https://www.geograph.org.uk/photo/7518981) and [Bridgecote](https://www.geograph.org.uk/photo/7518983). Models and signage are generated locally.

### Remembrance Road, Willenhall

Drive from St James Lane towards Robin Hood Road to see the brick terraces, Hagard Community Centre and shopping parade. The buildings use the mapped footprints. The shop mix, signs, individual house details and elevations hidden from the street are interpretations.

Visual references include the Cooke Rudling photographs of [the Betty Ennis Hub](https://cookerudling.com/commercial/1-remembrance-road-willenhall-coventry-cv3-3dp/), [the mini market](https://cookerudling.com/commercial/2-remembrance-road-willenhall-coventry-cv3-3dp/), [Unit 3](https://cookerudling.com/commercial/unit-3-remembrance-road-willenhall-coventry-cv3-3dp/) and [Unit 5](https://cookerudling.com/commercial/5-remembrance-road-willenhall-coventry-cv3-3dp/), plus [Yopa’s residential street view](https://www.yopa.co.uk/properties/details/481040). The game draws the shop signs and window displays locally. No reference photographs are bundled.

## Driving career

**New Game** starts on Day 1 with £0. **Load Game** opens the browser slot or imports a JSON file. Use **Esc → Main menu** to look at the controls or switch games. Resume returns to your current drive.

Delivery pay after damage, diesel, roadside fuel callouts, pedestrian penalties and police fines all affect one running balance. You can go into debt and work it off. Midnight resets only the daily net. Press **Esc** to see that figure, your career totals and the last ticket. Older saves retain cash and job count, with new accounting starting on import.

Marked patrols flash their blue lights when they witness an offence. Their view depends on distance, direction, weather, buildings, tall vehicles and bridge levels. The fictional fines are £95 for speeding, £180 for crossing a red light, £225 for going the wrong way on a motorway, £250 for hitting a closed railway barrier, and £275 for a vehicle collision. Each adds 2% of your positive balance, rounded down to whole pounds. Continuous speeding is charged once until you drive legally for two seconds.

## Career banking

Press **O** or open **Esc → Finances & bank loans**. The dealership and workshops also link to banking. Starting borrowing capacity is £18,000, growing by £1,000 for each £1,250 of completed delivery revenue up to £150,000, rounded down. Up to three loans can run at once. All interest rates are fictional game-day rates.

| Loan | Advance | Term | Daily interest rate |
| --- | ---: | ---: | ---: |
| Workshop | £2,500 | 6 days | 1.8% |
| Regional upgrade | £15,000 | 10 days | 1.35% |
| Fleet expansion | £35,000 | 14 days | 1.1% |
| Artic finance | £75,000 | 18 days | 0.95% |

Loans credit the cash account immediately. At each midnight the bank charges interest on the outstanding principal and collects the daily instalment. You can use spare cash for extra repayments without a fee. Mandatory repayments can take the balance below zero, and the previous day's overdrawn closing balance incurs 0.5% daily interest. The statement shows today's cash flow, career totals and recent closing balances. Loans, repayments and statements are included in manual saves. The developer **T** time skip also processes any midnight crossed.

## Vehicle condition and servicing

Impacts damage the lorry even when driving empty. Damage follows closing speed and the angle of contact. A direct 5 mph bump costs 1 condition point, a 30 mph impact costs 18 and a 56 mph impact costs 49. Hitting a car doing 51 mph in the same direction at 56 mph counts as a 5 mph bump. A direct head-on collision adds the two speeds. Glancing scrapes do less damage and let the lorry slide along a clear surface. Steeper hits scrub off more speed. A direct shunt transfers momentum to the vehicle ahead. A stationary obstacle stops a square impact. Sustained rubbing counts as one contact. A single impact can take at most 49 points, leaving a pristine lorry just roadworthy. Loaded cargo takes the same impact damage up to its existing 75% cumulative cap.

The collision response uses the lorry’s current mass, including cargo and any coupled trailer. Approximate traffic masses range from 0.32 tonnes for a motorbike and rider to 15 tonnes for a bus. A struck vehicle can slide forwards or backwards along its route, with sideways displacement limited to 1.25 metres from its lane path. A hard shunt can push the next vehicle in a queue. Drivers brake and regain control more slowly on wet roads.

Engine power, maximum speed, steering response and braking progressively deteriorate. The LORRY gauge and cab instruments show condition. At 62% condition or below, a flashing gauge warns that one more hard impact could end the job. At 60% or below, each passing police patrol that sees the unsafe vehicle can issue a £300 fine plus the usual balance surcharge.

At **50% condition or below**, any active contract is cancelled with no payout. Dispatch takes back the trailer. Even when driving empty, you incur a £1,500 unroadworthiness fine plus 2% of any positive balance, and recovery costs £850 plus £75 per started kilometre. The recovery notice shows the lost pay separately from the charges. After 3.5 seconds the lorry is automatically taken to the nearest workshop. Choose repair or repair and service before leaving. Bank finance is available, and repairs are allowed in debt. Release the parking brake with **B** to drive away empty.

Press **I** to route to the nearest HGV workshop, or choose a workshop from the regional map. Workshops have blue service bays beside the loading bays at 23 freight depots across the region. Stop in the marked bay and press **I** to open repair and routine service quotes. Repairs restore collision damage. Routine service clears wear from mileage, with a gameplay service interval of 150 km. Both are billed even if they take your balance below zero. Condition and service mileage are saved with the vehicle, and damaged lorries have lower trade-in credit.

## Lorry dealership

Open **Esc → Lorry dealership** to compare all five lorries. Stop with an empty body, finish any refuelling and leave space at both ends. Select **Trade in**, review the new balance and confirm. The dealership charges or refunds the difference immediately and applies the parking brake. Press **B** after resuming. Your route stays the same and the collection changes to a load in the new weight class. Save manually to keep the upgrade.

| Lorry | Axles | Length | Wheel power | Payload | Freight premium | List price |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| City 180 | 2 | 8.2 m | 180 kW | 9.7 t | — | £18,000 |
| Regional 280 | 3 | 9.4 m | 280 kW | 15.5 t | 45% | £24,000 |
| Atlas 380 | 4 | 10.6 m | 380 kW | 20 t | 90% | £48,000 |

Any model can be exchanged for any other model. The City earns £12,000 in trade-in credit, so you can go straight to the Meridian for £76,000 or the Titan for £130,000. Premiums apply to the distance and payload payout before damage deductions. Older saves start with the City.

## Articulated haulage

The **Meridian 440** takes up to 25 tonnes with a 135% freight premium. The **Titan 520** takes up to 29 tonnes with a 180% premium. Both are 16.4 m six-axle combinations with a 13.6 m box trailer. Stop clear of the pickup bay to trade. Your new tractor starts at your position and the trailer waits in the marked collection bay.

1. Drive to the pickup and point the tractor out of the yard. Use **Y** to toggle overhead view. Hold **Shift** at manoeuvring speed for creep mode, then use **S** to back the fifth wheel under the kingpin. Use **B** to release the parking brake if it is set.
2. Stop within 0.58 m of the pin, with less than 0.36 m lateral error and about 12° of articulation or less. Press **U** to couple, then **E** to load. The landing legs retract automatically.
3. Allow for the trailer cutting inside corners. In reverse, small steering inputs build angle. Straighten the tractor as the trailer turns. Pull forward if the jackknife warning appears.
4. Reverse into the destination bay facing the exit. Align the trailer with the door to within about 7°, with the centre and rear within 1.05 m of the centreline and less than 1 m of depth error. The bay turns green. Stop, press **U** to lower the legs and release, then **E** to unload before driving away. Release is available only at the active bay.
5. After payment, choose another load and couple again, or select **Drive empty** to leave the trailer in the bay. The next depot supplies a trailer when you book. Keep the bay clear when accepting an artic job. Manual saves preserve the trailer pose and coupling.

## Developer saves

Press **Esc** to open **Developer · Save game**. Saving and loading are manual. Save before closing the game to keep your career. A new game leaves the browser slot intact until you manually replace it.

- **Save in browser** replaces the single local slot for this browser and site. Clearing site data removes it.
- **Download JSON** exports the current drive to a dated file and leaves the local slot alone. Use this for backups or to move a drive to another computer.
- **Load** offers the browser slot or a JSON file from a compatible build. Loading from the pause menu stays paused until you resume. Loading from the title screen starts driving immediately. Importing a file does not overwrite the browser slot.

The save includes the depot layout, offers, empty driving and any depot waypoint, current job and cargo, balance, lorry condition, service mileage and fuel, camera mode, weather, time, diesel or workshop detour, motorway incidents and railway timings. Surrounding traffic and pedestrians repopulate. Use JSON if the browser denies local storage or when switching between the hosted and standalone versions.

## Developer depot starts

Press **Esc**, choose a town and depot under **Developer · Starting depot**, then click **Start here**. The picker defaults to the nearest available depot. You start parked in the selected bay facing the road. Press **E** to load for the closest other depot in town by straight-line distance, or **K** to change the offer first. Starting here replaces any current job without paying a fee or adding mileage. Earnings, fuel, time and weather carry over.

## Exploring the town centres

Press **M** and zoom into a town centre to see gold building symbols and labels. The satnav also shows the symbols at local scale. The Streets only layer hides these markers. Clocks follow game time, including manual time skips. The [regional models](./src/heritage.js) use the streamed OpenStreetMap outlines. The towers, façades, material palettes, gardens and paved areas are stylised interpretations. Some sites are set back from drivable roads.

| Town | Landmarks and architectural references |
| --- | --- |
| Rugby | [St Andrew’s two towers](https://www.standrewrugby.org.uk/about-us), [Jubilee Clock Tower](https://www.ourwarwickshire.org.uk/content/article/rugbys-jubilee-clock-tower), [Rugby School Chapel](https://historicengland.org.uk/listing/the-list/list-entry/1183714) |
| Royal Leamington Spa | [Town Hall](https://www.warwickdc.gov.uk/info/20801/projects/1951/leamington_spa_town_hall_creative_hub_development), [Royal Pump Rooms](https://historicengland.org.uk/listing/the-list/list-entry/1381439), [All Saints’ Church](https://historicengland.org.uk/listing/the-list/list-entry/1381145) |
| Nuneaton | [Town Hall on Coton Road](https://www.nuneatonandbedworth.gov.uk/downloads/file/701/nuneaton-town-centre-conservation-area-appraisal-and-management-plan-supplementary-planning-document-2022-), [Museum and Art Gallery in Riversley Park](https://www.nuneatonandbedworth.gov.uk/museum-art-gallery/nuneaton-museum-art-gallery), [St Nicolas](https://historicengland.org.uk/listing/the-list/list-entry/1299514) |
| Bedworth | [Nicholas Chamberlaine Almshouses](https://historicengland.org.uk/local/locations/nuneaton-and-bedworth), [All Saints](https://www.nuneatonandbedworth.gov.uk/downloads/file/681/bedworth-conservation-area-appraisal-and-management-plan-supplementary-planning-document-2022-) |
| Hinckley | [St Mary’s](https://www.hinckleypastpresent.org/stmaryschurch.html), [Hinckley and District Museum on Lower Bond Street](https://www.hinckleydistrictmuseum.org.uk/about.php) |

## Countryside

Try Smeaton Lane near the Oxford Canal for a road bridge, narrowboats and the electrified railway. On **M**, follow the Avon through Rugby or the Grand Union Canal through Leamington Spa. The satnav also shows the major waterways and railways.

The rural layer uses OpenStreetMap land use, hedges, agricultural buildings, water and railway geometry from Warwickshire and Leicestershire (13 December 2026) and the West Midlands (14 December 2026). Large farmland outlines are split along mapped hedges first, then subdivided for visual variety. Crop types, some boundaries, verge fencing, gates, bales, silos and boats are illustrative. Channel widths and rail elevations are estimates where needed. Water follows the available terrain mesh, so individual locks and engineered water levels are approximate.

Run the countryside import after packing the map. It adds optional `rural` records to existing 250 m tiles using local metre coordinates and writes simplified regional lines to `overview.bin`. The terrain shader shares one field and water mask per affected tile. Scenery uses the normal streaming and disposal cycle.

## Trains and level crossings

Passenger units and container trains follow connected tracks from the regional extracts. Try Blackhorse Road (Hawkesbury Lane crossing), Coundon Road or Wheelwright Lane. The industrial spur at Wheelwright Lane carries freight. The other two crossings have two tracks. Crosses on the local map turn red while the road is closed. Amber lights and a warning sound precede flashing reds and lowering barriers. AI drivers leave room beyond the rails, and the train waits if a vehicle is caught inside. Wait for the barriers to rise and the reds to go out.

The services use a repeating simulation schedule independent of the accelerated daylight clock. Routes, train formations and timings are illustrative. The trains do not call at stations or simulate a full signalling network. Only nearby sections are animated, with four shared instance batches. Run `node scripts/traverse.js --regional --trains` for the regional streaming and crossing CPU checks.

## Diesel

The simulated usable tank holds 100 litres. Fuel use varies with distance, demand, load, climbing and idling. The fuel display is green above 25 L, yellow down to 10 L and flashing red at 10 L or less. Click the gauge or press **N** to route to a nearby station. The satnav compares road distances for up to four local candidates. Press **N** again to cancel the detour.

Look for the green pump symbols on the local map and green canopies beside the road. Stop under the canopy and press **P** to apply the parking brake and start filling. Press **P** again to stop early or wait for a full tank. The job route returns when filling starts. Press **B** to release the brake. Diesel is charged to the session balance at a fictional £1.55/L rounded to the nearest pound per fill. If the tank runs dry the engine loses power. Stop and press **P** away from a pump for 15 L of roadside assistance at £80.

The 81 forecourts are placed near OpenStreetMap fuel records with clearance for the simulated rigid. The layouts and roadside positions are adapted for access, and do not indicate real HGV facilities. The importer joins rail ways and estimates left-hand running on paired tracks. Rebuild the service data and forecourts after updating the countryside tiles.

## First run

You start in the left lane of St James Lane in a right-hand-drive rigid lorry. Follow the yellow satnav line and turn left into **St James Freight**. Bring the middle of the lorry to a stop in the yellow rectangle. The bay turns green when you are in position. Press **E**, wait for loading to finish, then follow the new route. Stop and press **E** at the other end to earn the fee. Impacts can reduce cargo condition and earnings.

Press **K** before loading to change your booking. Press **M** to preview the haul in blue. Yellow marks the current objective. After delivery, the new yard’s board opens with your payment.

Choose **Drive empty** to leave without a contract. On **M**, click a depot pin to compare its jobs. Use the wheel to zoom into crowded areas. **Back to map** keeps your view and **Route to depot** sets a waypoint when driving empty. Stop inside and press **E** or **K** to see its offers. Travelling empty earns no delivery fee and still uses diesel.

Orange rings mark **express** offers. While driving empty, first viewing the board or setting a depot route starts its booking timer. You get the estimated empty drive plus 15% (at least 45 extra seconds). Reopening the board or changing waypoints won’t reset it. Stop at the depot and accept before the countdown expires. The second timer starts on acceptance and covers the estimated loaded drive, handling and a further 12% of drive time (at least 45 extra seconds). Weather, traffic and diversions affect each estimate when its timer starts. On-time deliveries pay **2.5×** the standard rate before damage deductions. If you miss the deadline, finish the run for standard pay. Timers use minutes and seconds of active simulation, pause in menus and resume from saves. The time-of-day shortcut does not advance them.

The board estimates the empty drive to the depot separately from the loaded drive on each card. Express margins compare the approach against the booking window and the loaded drive plus handling against the delivery limit. The allowance for loading and unloading is 30 seconds for a rigid and 3 minutes 15 seconds for an artic, split between 75 seconds for coupling and loading and 2 minutes for reversing, dropping and unloading. The satnav shows approximate driving time remaining in active minutes and seconds. It uses route speeds, junctions, motorway delays, load, current weather and the simulated traffic forecast at the expected time each road is reached. Slow traffic and queues observed nearby add time for the affected direction. Remote job previews anticipate the arrival and loading time at the collection depot. Job cards show the estimated traffic allowance, and express timers include it alongside the existing handling and contingency time. Unexpected queues and time spent manoeuvring can change the outcome.

For upgrade testing, **Esc → Developer → +£100,000** adds cash per click without affecting delivery earnings or net income for the day. Save manually to keep the balance.

| Input | Action |
| --- | --- |
| W, A, S, D or arrow keys | Accelerate, steer and brake. Keep holding S or ↓ after stopping to reverse |
| Space / B | Service brake / toggle parking brake |
| E | Load or unload |
| N | Route to diesel or return to job |
| P | Start or stop refuelling, or request roadside diesel when empty |
| I | Route to workshop or use the service bay |
| O | Finances and bank loans |
| C | Switch cab and follow cameras |
| Mouse in the cab | Move towards either edge to look out of the corresponding side window. Move back to the middle or press Q to face ahead |
| Drag | Look around horizontally and vertically in the cab or orbit the follow camera. Release to recentre |
| K | Open the job board before loading or when stopped in a yard |
| M / Esc | Route map and depot waypoints / pause and controls |
| Z / X | Left and right indicators |
| T | Skip 12 hours without changing the forecast or contract |
| G | Cycle through Auto, Rain, Fog, Overcast, Drizzle and Clear |
| J | Cycle through Auto, Off, Intermittent, Normal and Fast wipers |
| L / H | Cycle headlight modes / sound the horn |
| Click the clock | Choose a time, weather, motorway conditions, wiper speed or headlight mode |
| F / V | Toggle cruise at current forward speed / toggle audio |
| R | Move to a nearby clear lane if stuck |

## Time and weather

Time runs at **3× in towns and yards** and **15× on open roads and motorways**. One game day takes 96 minutes of continuous open-road play or eight hours entirely in town. This uses approximate town boundaries and follows the [UK time scales reported for ETS2](https://forum.scssoft.com/viewtopic.php?p=780984) and the [SCS approach to pacing](https://blog.scssoft.com/2016/06/the-rescale.html). The roads remain at 1:1 scale. The clock starts at 08:30 and runs even when parked. Opening a menu, pausing or switching to a different tab stops it. To try a wet night straight away, press **T**, **G**, then **C** to sit in the cab. The clock menu offers dawn, noon, dusk and night presets. Selecting one resumes the drive.

The repeating forecast brings sunny spells, passing showers, a longer spell of night rain and early morning fog. Time skips leave the forecast in place so you can try the same conditions in different light. Choosing a specific weather mode holds it until you select **Auto** again. Water accumulates on the glass, the wipers clear their swept arcs and wet roads take time to dry after a shower.

The headlights respond to darkness, rain and fog. The first press of **L** overrides the automatic choice. The clock menu lets you set the headlights and wipers independently of the weather. Traffic keeps its own automatic lights.

## Hills and payload

The display beside the clock shows your height and the gradient in the direction the cab faces. A positive percentage means uphill. The instrument cluster also shows the gradient when the low-grip warning is off. Press **M** to preview the elevation of the proposed haul in blue. Once loaded, the yellow graph follows the remaining route. Move over the profile to locate a climb or descent on the map. The arrows give cumulative ascent and descent in metres.

Try **Dunsmore Avenue** between the Stretton Avenue and St James Lane ends. The south-east run climbs, with a gradient around 5–6% on part of the road. Use **K** before loading to select the heaviest cargo, **Machine parts (9.7 t)**.

The starting City 180 weighs 8.3 tonnes empty and up to 18 tonnes loaded. The engine has a low-speed torque limit and 180 kW net wheel power cap. Gravity acts along the gradient between the axles. A heavy load leaves less power per tonne to climb and reduces the effect of engine braking downhill. Watch the speed on a descent even with cruise set. The gearbox holds a lower gear under load and the engine note and fuel use respond to demand. Automatic hill hold keeps a stationary lorry still until you drive or reverse. The parking brake remains available with **B**.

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

## Local buses

Inside Coventry’s OpenStreetMap boundary (relation 162370), buses use the grey and blue electric double-decker. Hinckley and Burbage use turquoise single-deckers within the 3.8 km Hinckley area. Other locations, including Kenilworth, use cream, blue and orange single-deckers. The artwork is a stylised interpretation of the supplied photos.

The route index matches 42 service patterns to 4,199 OSM way IDs. A bus favours mapped corridors when entering traffic. Its destination display uses the local road and travel direction, with nearby service choices for unmatched streets. The displays stay stable through individual turns. These are ambient vehicles following the traffic simulation, with approximate destinations and no timetabled stops.

Try St James Lane for Willenhall services, Foleshill Road towards Bedworth, or the roads around Kenilworth for the 11 and X17. Reference material includes [National Express Coventry](https://nxbus.co.uk/coventry/tickets-prices/coventry-city-centre-hop), [Stagecoach Midlands](https://www.stagecoachbus.com/promos-and-offers/midlands/west-midlands-bus-alliance), [Warwickshire bus maps](https://www.warwickshire.gov.uk/busroutemaps) and Arriva’s [7](https://www.arrivabus.co.uk/services/AMD_HK_7), [158](https://www.arrivabus.co.uk/services/AMD_HK_158) and [X6](https://www.arrivabus.co.uk/services/AMD_HK_X6). Older mapped patterns and local variants may differ from current services.

## Sharing the road

Look both ways before pulling out of a yard. Vehicles follow the left lane, indicate, slow for bends and give way at junctions. Watch for motorcycles as well as cars, estates, vans, lorries and buses. The upper mirrors show traffic behind the lorry. The lower panes cover a wider area close to the vehicle.

Pedestrians walk on pavements and cross at zebra crossings. Striking one immediately cancels the contract, forfeits its fee and deducts £250 from the session balance, which can go negative. Press Enter or click **Start a new job** to recover to a clear lane and get another collection. The penalty remains on the balance.

## Scope

The 30 × 36 km frame uses one Three.js unit per metre. The connected network has 47,937 sections covering 3,852.8 km including both directions of divided roads, plus 290,130 building outlines. Press **M → Fit** for the whole region. Zoom in for individual buildings. The frame extends past the source county boundaries in places, so roads and buildings stop at the edges of the available data.

Rugby, Leamington Spa, Nuneaton and Bedworth have five depots each. Hinckley has two. Each yard advertises one to five jobs, sorted by road distance. Local runs are under 5 km, medium runs are 5 to under 14 km, and longer runs are 14 km or more. The starter pays £70 plus £190 per routed kilometre and £7 per tonne, rounded to the nearest pound. Higher-tier lorries earn a multiplier. Offers remain stable between deliveries.

## Motorways

Use **K** at Binley Exchange for the M6 run to Rugby Brownsover, or at St James Freight for the M69 run to Hinckley Rugby Road. Both are ordinary paid contracts.

The connected sections include the M6 from Rugby J1 through Ansty J2 to Exhall J3, the M69 from the A46 past the M6 to Hinckley J1 and short sections of the M40 and M45. There are 61.7 km of motorway carriageways counting both directions and 12.1 km of links. Where a motorway continues outside the returnable network the simulator directs all traffic off at the last usable exit. Place names on signs can refer to destinations beyond the map.

OSM ways provide the carriageways, links, direction, available lane counts and layers. Junction numbers use mapped nodes and local overrides. Blue boards, legends, gantries, countdowns, barriers, lane widths and merge tapers are generated approximations. The satnav estimates driving time from road class, signed limits, the lorry’s cruising speed and the game's simulated traffic density and nearby queues. It observes one-way directions, announces exits and uses actual distance for mileage.

Traffic favours continuing on the main carriageway. It checks for gaps at merges, leaves room for faster vehicles when overtaking and moves back left when clear. The simulated rigid has a 56 mph power limiter. The HUD shows the applicable speed limit and warns about the restricted outer lane on motorways with three or more lanes. See [Highway Code motorway guidance](https://www.gov.uk/guidance/the-highway-code/motorways-253-to-273). Lane decisions are simplified, especially at closely spaced exits.

### Motorway conditions

Click the clock and choose **Auto**, **Roadworks**, **Incident** or **Normal traffic**. Auto generates temporary restrictions on selected carriageways of the M6, M69, M45 and M40. New events start away from the player. They last around four to ten minutes of unpaused driving. Manual scenarios keep lane 1 closed at eligible sites until you change modes. Normal traffic clears all events.

Watch for amber arrows, red speed roundels and a red X over a closed lane. Roadworks step down from 60 to 50 mph, incidents from 50 to 40 mph. Heavy rain or fog takes another 10 mph off these limits. Traffic brakes, looks for a gap and merges before the closure. The signs are modelled on [UK motorway signals](https://www.gov.uk/government/publications/know-your-traffic-signs/motorway-signs-signals-and-road-markings).

Press **M** to see amber roadworks and red incidents. The satnav compares reduced running speeds and estimated queue delays (10 seconds for works and 150 for incidents) with alternative routes. A diversion leaves your agreed fee unchanged. Try the Binley to Rugby offer in Incident mode, then switch to Normal traffic and compare the route.

Run `node scripts/traverse.js --motorways` to exercise streaming on the M6 and M69 and `node scripts/clearance.js --motorways` to check static obstacle clearance at one-metre intervals along every motorway and slip lane.

Both A4053 carriageways run through all nine junctions, including the J1 roundabout. Signs and the satnav show exit numbers. The mapped laps measure 3.69 and 3.56 km. See [Coventry City Council’s Ring Road history](https://www.coventry.gov.uk/local-history-heritage/40-facts-coventry-ring-road). [Landmark models](./src/landmarks.js) use shared meshes and materials. The heights of St Michael’s, Holy Trinity and Christchurch spires follow [the council’s history of the city](https://www.coventry.gov.uk/downloads/file/25004/the_historical_development_of_coventry). Decorative details and other heights are approximate.

The district uses real horizontal distances and elevations without vertical exaggeration. The terrain is smoothed for driving. Road widths, pavements, signs, crossings, façade details, roofs, lighting, trees and the Westway fleet are stylised. Sixty fictional depot sites overlay open spaces. Their footprints were checked against buildings, woodland and each other. Some tight residential closes have limited lorry clearance. Where mapped streets run beneath buildings, the lower walls follow the edges of the passage and the upper storeys span the street. Passage heights are estimates. **R** recovers a stuck vehicle to a clear lane.

The importer keeps streets reachable in both directions from St James Lane, including one-way links, roundabouts and selected main roads. It includes trunk roads and their links. It omits roads that leave the area, private drives, footpaths, service roads and disconnected streets. Satnav respects one-way directions. Turn restrictions, verified legal limits, live signal plans and vehicle height restrictions are outside this prototype. Buildings use closed way outlines and four landmark multipolygon exteriors. Courtyards are approximate. This is a simulation map with approximate local access, unsuitable for navigating a real lorry.

The lorry uses a rear-axle steering model, speed-sensitive steering, automatic gears, cargo-dependent braking and acceleration, and simplified collision volumes. Traffic follows smoothed lanes and checks for occupied space through turns. Junction priority and pedestrian behaviour are simplified. Traffic can queue behind a blocked lane. The right-hand-drive cab is a separate 3D scene with paired live mirror views, a rotating wheel, illuminated instruments and an inset satnav. Engine harmonics, air release, the reversing alarm, horn and loading effects use Web Audio. Graphics and sounds are generated locally.

## Junctions, speeds and handling

The [traffic control extract](./src/rules.json) uses the same OpenStreetMap snapshot and ODbL licence as the road graph. The snapshot has speed tags on 19,105 road sections, 2,071 matching signal or signalised crossing nodes, 109 zebra nodes and 153 mini-roundabout nodes. A single junction can use several nodes. Missing limits use matching same-street tags where possible, then urban defaults of 30 mph, 20 on living streets or 40 on trunk roads and the Ring Road. Signs show the road limit. The cab and HUD show the effective lorry limit using [UK goods vehicle limits](https://www.gov.uk/speed-limits), with one-way carriageways used as a proxy for dual carriageways on faster routes.

The simulator groups signals by position and level, then matches approach heads to connected junction arms. Short median links share one phase plan. Drivers check the planned exit for a queue before entering on green. It estimates the approach phases with a 48-second cycle in driving time, independent of the accelerated sky clock. Red and red with amber hold traffic. Amber allows a vehicle committed to the junction to clear it. The simulation uses [UK traffic signal conventions](https://www.gov.uk/guidance/the-highway-code/light-signals-controlling-traffic) and [road marking conventions](https://www.gov.uk/guidance/the-highway-code/road-markings). Stop bars, lane lines, give-way triangles, crossing zigzags and arrows are generated from the available node, lane and road geometry data. Controller timings, lane widths and individual painted positions are approximate. Vehicles consider circulating traffic from the right and slow before entering lower speed zones. Complex turn filters and lane-by-lane signal programmes are not modelled.

Roundabout driving follows [Highway Code rules 185–188](https://www.gov.uk/guidance/the-highway-code/using-the-road-159-to-203#rule185). Drivers plan a clockwise path to an exit, follow mapped lane arrows where available and otherwise infer a lane from the road width and turn. They indicate left for the first left, stay quiet on approach for intermediate exits and indicate right on approach for right turns. They indicate left after passing the exit before their own. The simulation estimates lane transitions and give-way positions from the road geometry. It checks for circulating traffic, holds approaching vehicles back from crowded merges and spaces vehicles through converging lanes. At mini-roundabouts the lead vehicle with a clear right gets priority. If every approach is waiting for another, the earliest arrival goes first.

Run `node scripts/roundabouts.js` to queue mixed traffic on the mapped approaches and check that vehicles leave without overlapping. Set `SEED=1983` to vary the destinations. The test skips arms shorter than 12 metres and sites with fewer than two test vehicles. The player is outside the test area and each vehicle retires after clearing its exit.

Tap steering for fine corrections. Hold to wind on more lock, and begin unwinding before the exit. Steering takes longer at speed. Cornering competes with braking for grip, and sustained excessive steering at speed causes tyre scrub, understeer and a load-shift warning. With cargo aboard a load shift damages the goods and reduces payment. Road speed alone does not determine a safe corner speed.

## Map data and rebuilding

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). The adapted database is split between [the road graph](./src/coventry.json) and [the individual tiles](./public/coventry) and is also available via **M → Map data** in both builds. Source snapshot dated 13 December 2026 from [Geofabrik West Midlands](https://download.geofabrik.de/europe/united-kingdom/england/west-midlands.html), [Geofabrik Warwickshire](https://download.geofabrik.de/europe/united-kingdom/england/warwickshire.html) and [Geofabrik Leicestershire](https://download.geofabrik.de/europe/united-kingdom/england/leicestershire.html). The app uses the included data offline.

The import converts WGS84 coordinates to EPSG:27700. The local origin is 426000 E, 297000 N. X increases eastward and Z increases southward. Each road record includes the OSM way ID, name, estimated full width, two junction keys, polyline and one-way flag. Building records contain way ID, type, levels, name and ring. Green space records contain name, woodland flag and ring. Named anchors in the importer alias selected OSM node IDs for the simulator. Data refreshes may change those IDs and require retesting yard and traffic positions.

To refresh from the West Midlands, Warwickshire and Leicestershire PBFs and the OS Terrain 50 ASCII Grid archive, run these commands from the project root with Python 3.13. The game itself needs no Python dependencies.

```sh
mkdir -p .checks
python3 -m venv .checks/map-tools
.checks/map-tools/bin/python -m pip install osmium==4.4.0 pyproj==3.8.0 shapely==2.2.0 rasterio scipy
.checks/map-tools/bin/python scripts/import_map.py .checks/west-midlands.osm.pbf .checks/warwickshire.pbf .checks/leics.pbf
.checks/map-tools/bin/python scripts/import_terrain.py --map scripts/coventry-lidar.json --tile-dir .checks/region-tiles
.checks/map-tools/bin/python scripts/regional_terrain.py .checks/terrain50.zip
node scripts/pack.js
.checks/map-tools/bin/python scripts/countryside.py .checks/warwickshire.pbf .checks/leics.pbf .checks/west-midlands.osm.pbf
.checks/map-tools/bin/python scripts/services.py .checks/warwickshire.pbf .checks/leics.pbf .checks/west-midlands.osm.pbf
node scripts/forecourts.js
.checks/map-tools/bin/python scripts/buses.py .checks/west-midlands.osm.pbf .checks/warwickshire.pbf .checks/leics.pbf
.checks/map-tools/bin/python scripts/rules.py .checks/west-midlands.osm.pbf .checks/warwickshire.pbf .checks/leics.pbf
node scripts/profiles.js
.checks/map-tools/bin/python scripts/structures.py .checks/west-midlands.osm.pbf .checks/warwickshire.pbf .checks/leics.pbf
node scripts/rail-decks.js
node scripts/rail-levels.js
node scripts/rail-joints.js
npm test
npm run build
```

## Ground data and extending coverage

[Environment Agency LIDAR Composite Digital Terrain Model, 1 m](https://environment.data.gov.uk/dataset/13787b9a-26a4-4775-8523-806d13af58fc). © Environment Agency copyright and/or database right 2022. All rights reserved. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

The build includes [17,812 combined tiles](./public/coventry). The wider region uses [OS Terrain 50](https://www.ordnancesurvey.co.uk/products/os-terrain-50) from the GB ASCII Grid archive (May 2026). Contains OS data © Crown copyright and database right 2026. This dataset is available under the Open Government Licence v3.0. The regional importer converts 50 m cell centres to shared grid corners, with 8 × 8 samples per tile including the interpolation margin. The outermost Coventry tiles carry both surveys for a smooth 225 m transition. The coarser survey cannot reproduce every short hill or embankment.

For the 2,850 Coventry tiles the LiDAR importer requests bare-earth GeoTIFFs from the agency’s coverage service. It checks the projection, grid spacing and data coverage, smooths the input with a Gaussian filter (5 m standard deviation), and samples every 5 m. Each 250 m square starts at its south-west British National Grid corner. Rows run south to north. The 53 × 53 samples include both endpoints and one extra sample per side for cubic interpolation. Each payload stores base64-encoded little-endian unsigned 16-bit offsets from the tile minimum, in centimetres. Storage precision does not imply survey accuracy.

The terrain importer uses curl and reads the bounds of the imported map. Append `--resume` to the terrain command to reuse completed blocks after an interrupted download with identical parameters. Alternatively, pass `--raster /path/to/ground.tif` for a local 1 m EPSG:27700 raster covering the tiles and 26 m of additional margin. The packer needs the existing 250 m tile alignment. Update the import bounds, PBF filter and named gameplay anchors before extending the region.

## Streaming

The [streamer](./src/stream.js) requests independent gzip files from the hosted build, with up to six requests in flight. The single-file edition embeds the same compressed archive, so the whole download is required up front. Both editions decode only the nearby driving tiles. The routing graph stays resident, with a spatial index for nearest roads and up to twelve cached destination trees. The full map loads its own 2D outlines and 25 m survey profile grid on demand. Choosing **Map data** assembles the complete OSM-derived database explicitly.

Scenery starts building within 385 m of a tile, with a one-tile data margin for neighbouring features. The construction loop yields between tasks and aims for 3 ms of work per frame. A single task can exceed this. Tiles beyond 475 m are released, including collision cells, pedestrians, lamps, draw instances and tile-owned GPU resources. If a tile within 170 m is missing, driving waits for it. Failed requests retry. The traffic pool reuses distant vehicles on local routes. These limits bound the driving scene while the graph, full-map overlay and portable archive still grow with coverage.

Run `node scripts/traverse.js --regional` to stream a five-stop loop through all four new towns and back to the start. Run `node scripts/traverse.js` for a scene and eviction test on the Willenhall–Keresley round trip. Run `node scripts/stream-browser.js` with the same browser settings as the browser test below to replay the route in steps of up to 37 cm and render sampled checkpoints. These tests move along the route directly and do not measure full-frame driving speed.

For performance checks, run `node --expose-gc scripts/performance.js` to measure regional route generation, traffic update times and retained memory. With Vite running, `node scripts/perf-browser.js` samples WebGL rendering and resident GPU resource counts in dry and rainy conditions through six towns and back to the starting depot. Its frame timings measure a software-rendered workload.

[Terrain](./src/terrain.js) reduces excessive crossfall from roadside banks on a sparse 2 m grid, retaining the centreline shape. The fictional depot pads are level and blend into the road at their gates. [Surface meshes](./src/surfaces.js), vehicle attitude, cameras, lights and pedestrians share this height field. Buildings have level roofs with extended foundations. The wet reflection uses a local tangent plane. The road builder first limits abrupt drops into bare-earth depressions, then adds the local road profile on elevated surfaces.

## Bridges and traffic

The [structure builder](./scripts/structures.py) compares the mapped layers at 200 crossings within the imported driving network. It samples the packed terrain at intervals of at most three metres and fits the upper surface above the lower one. Heights propagate along connected roads, including slip roads, and taper back to ground. Profiles use the section order in the matching road graph. Regenerate [structures.json](./src/structures.json) whenever the graph or terrain changes. This file includes derived OpenStreetMap road classes and building passages, under the same ODbL terms as the map.

The [rail bridge builder](./scripts/rail-decks.js) intersects the road network with streamed railway geometry. Mapped barrier crossings remain at grade. Tagged rail bridges and adjacent tracks go above the road. Other tracks pass below a road deck, including both carriageways of the A45 Kenpas Highway. These clearances are estimated for the simulation. Road decks over the railway take their clearance from the surveyed track bed beneath, not from the ground correction that already carries the carriageway across.

The [rail level builder](./scripts/rail-levels.js) engineers a vertical profile for each service line every 5 m, written to [rail-levels.json](./src/rail-levels.json). It starts from the median surveyed ground across the formation, spans the LiDAR holes under rail bridges, smooths the result and targets a maximum gradient of 2.5%, with eased ramps of up to 6% where clearance constraints conflict. It keeps 6.2 m of headroom over roads beneath and 6.6 m of cover under road decks, and meets level crossings at road height. Trains and track use this level, and the grass opens into a cutting wherever the formation is below the ground, including beneath road bridges. Each bogie follows its own line by distance. After regenerating the profiles, run [the joint builder](./scripts/rail-joints.js) to smooth the static track joins across tile boundaries, including switches and sidings.

The lorry and traffic sample the selected surface at the axles. Navigation, recovery, lighting, collision and the chase camera account for the deck offset. Supports and railings are procedural. The lower road at a tunnel crossing follows the ground model and the upper road is raised. These heights, grades and spans are estimates for driving. The model covers road-over-road crossings, excluding independent railway bridges and tunnels without an intersecting drivable road.

[Traffic demand](./src/flow.js) varies with the simulated clock, road class, available road length and distance from town centres. Morning and evening peaks are centred around 08:15 and 17:15. All connected road sections are eligible for journeys, including short links and dead ends. The game samples traffic within a moving neighbourhood and recycles vehicles outside the view. Density is tuned for gameplay and bounded by a shared vehicle pool. It does not use live or historical traffic counts.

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

The game clock and forecast live in `src/climate.js`. Lighting and the wet-road reflection pass are in `src/lighting.js` and `src/road.js`. Rainfall and windscreen droplets are in `src/rain.js`. The world-aligned grid in `src/streetlights.js` lists the fixed streetlights within range of each surface. It is rebuilt as scenery streams, with lamp positions and power independent of the player. Vehicle lights use a small dynamic spotlight budget, glows and pools of light. The main view uses a reduced-resolution reflection of the scene. Mirror views omit this extra pass.
