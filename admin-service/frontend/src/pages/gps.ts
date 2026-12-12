export const GPS_INTERVAL_MS = 15_000

export type GPSLocation = {
  shipper_user_id: number
  latitude: number
  longitude: number
  recorded_at: string
  received_at: string
}

// Go timestamps can contain nanoseconds. Date.parse alone drops submillisecond
// ordering, so retain that remainder when comparing a socket event and snapshot.
function timestamp(value: string): bigint | undefined {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(value)) return undefined
  const milliseconds = Date.parse(value)
  if (!Number.isFinite(milliseconds)) return undefined
  const fraction = value.match(/\.(\d+)(?:Z|[+-]\d\d:\d\d)$/)?.[1] || ''
  return BigInt(milliseconds) * 1_000_000n + BigInt(fraction.padEnd(9, '0').slice(3, 9))
}

export function mergeLocations<T extends GPSLocation>(current: T[], incoming: T[]): T[] {
  const merged = new Map<number, T>()
  for (const item of [...current, ...incoming]) {
    const time = timestamp(item.recorded_at)
    if (!Number.isInteger(item.shipper_user_id) || item.shipper_user_id <= 0 || time === undefined ||
      !Number.isFinite(item.latitude) || Math.abs(item.latitude) > 90 ||
      !Number.isFinite(item.longitude) || Math.abs(item.longitude) > 180) continue
    const prior = merged.get(item.shipper_user_id)
    if (!prior || time > timestamp(prior.recorded_at)!) merged.set(item.shipper_user_id, { ...prior, ...item })
  }
  return [...merged.values()].sort((a, b) => {
    const left = timestamp(a.recorded_at)!
    const right = timestamp(b.recorded_at)!
    return right > left ? 1 : right < left ? -1 : a.shipper_user_id - b.shipper_user_id
  })
}

export function createGPSGate() {
  let inFlight = false
  let lastAttempt = Number.NEGATIVE_INFINITY
  return {
    start(now: number) {
      if (inFlight || now - lastAttempt < GPS_INTERVAL_MS) return false
      inFlight = true
      lastAttempt = now
      return true
    },
    finish() { inFlight = false }
  }
}

export function removeLocation<T extends GPSLocation>(current: T[], shipperUserId: number): T[] {
  return current.filter(location => location.shipper_user_id !== shipperUserId)
}

export function reconcileLocationSnapshot<T extends GPSLocation>(current: T[], snapshot: T[]): T[] {
  const sharing = new Set(snapshot.map(location => location.shipper_user_id))
  return mergeLocations(current.filter(location => sharing.has(location.shipper_user_id)), snapshot)
}

export function shouldAutoShareGPS(deliveringCount: number, manualSharing: boolean): boolean {
  return deliveringCount > 0 || manualSharing
}
