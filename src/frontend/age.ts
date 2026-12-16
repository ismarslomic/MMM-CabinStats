/** How long ago something happened, in the largest whole unit. `now` is anything under a minute. */
export type Age = { unit: 'now' | 'minute' | 'hour' | 'day'; count: number }

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

/**
 * The age of a Unix timestamp in milliseconds at `now`, as the largest whole unit: `4 minutes`, `1 hour`, `3 days`.
 * Under a minute, and a timestamp in the future (a clock that is slightly off), is `now`.
 */
export function ageSince(timestamp: number, now: number): Age {
  const elapsed = now - timestamp
  if (elapsed >= day) return { unit: 'day', count: Math.floor(elapsed / day) }
  if (elapsed >= hour) return { unit: 'hour', count: Math.floor(elapsed / hour) }
  if (elapsed >= minute) return { unit: 'minute', count: Math.floor(elapsed / minute) }
  return { unit: 'now', count: 0 }
}
