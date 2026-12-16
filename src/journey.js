// Use the same active simulation seconds as the express clock.
export function driveTime(timing, weather, weight = 0, artic = false) {
  if (!timing) return 0
  const visibility = Math.max((weather?.rain ?? 0) * 0.18, (weather?.fog ?? 0) * 0.32)
  const load = Math.min(weight / 200, 0.15) + (artic ? 0.03 : 0)
  return Math.ceil(timing.moving * (1 + visibility + load) + timing.waiting)
}

// Allow for positioning and handling at both ends, including trailer work.
export const handlingTime = (artic, loaded = false) => (artic ? (loaded ? 120 : 195) : loaded ? 15 : 30)

export function duration(seconds) {
  const s = Math.max(0, Math.ceil(seconds))
  const m = Math.floor(s / 60)
  return m ? m + 'm ' + String(s % 60).padStart(2, '0') + 's' : s + 's'
}
export function margin(seconds) {
  return duration(Math.abs(seconds)) + (seconds < 0 ? ' short' : ' spare')
}
