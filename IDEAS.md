# Ideas

Possible additions for the future.

## Pedestrians at push-button crossings

Standalone traffic lights now behave as push-button pedestrian crossings
(pelican, puffin, toucan or untagged). They rest on green and go red now and
then when the button is "pressed" (see `crossingState` in `src/rules.js`). At
the moment nobody actually crosses during the red phase.

- Spawn pedestrians at signal crossings who wait at the kerb, press the button
  and walk across on red. Base this on the zebra crossers in `src/people.js`.
- Trigger the red phase when a pedestrian actually arrives, not only on the
  random schedule.
- Add the right road markings: studs across the carriageway instead of
  zebra stripes, plus dropped kerbs and tactile paving.
- Pelicans: pedestrians still crossing during flashing amber should make
  traffic give way.
