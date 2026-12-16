import { handlingTime } from './journey.js'

// Listings rotate independently of a driver's fixed collection deadline.
export function expressUntil(job, yard) {
  if (job.bookings[yard.i] > job.clock) return job.bookings[yard.i]
  const offset = (yard.i * 137) % 900
  const round = Math.floor((job.clock + offset) / 900)
  if ((yard.i * 7 + round * 3) % 5 !== 2) return 0
  const until = (round + 1) * 900 - offset
  return job.claimed[yard.i] === until ? 0 : until
}
export const premium = (pay) => Math.round(pay * 2.5)
export const bookingTime = (seconds) => seconds + Math.max(45, Math.ceil(seconds * 0.15))
export const allowance = (seconds, artic) =>
  seconds + handlingTime(artic) + Math.max(45, Math.ceil(seconds * 0.12))

// Consume the listing when its approach clock starts. Even if the trip takes
// longer than the listing rotation, the driver keeps the quoted opportunity.
export function startBooking(job, yard, seconds) {
  const slot = expressUntil(job, yard)
  if (!slot || job.bookings[yard.i] > job.clock) return
  job.claimed[yard.i] = slot
  job.bookings[yard.i] = job.clock + bookingTime(seconds)
}
export function countdown(seconds) {
  const s = Math.max(0, Math.ceil(seconds))
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
