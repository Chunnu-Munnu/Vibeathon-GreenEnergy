export function formatTimestamp(timestamp) {
  if (!timestamp) return '-'
  return new Date(timestamp * 1000).toLocaleString()
}

export function formatTime(timestamp) {
  if (!timestamp) return '-'
  return new Date(timestamp * 1000).toLocaleTimeString()
}

export function formatPower(watts) {
  if (typeof watts !== 'number') return '-'
  const uW = watts * 1_000_000
  if (watts >= 1) return `${watts.toFixed(2)} W`
  if (uW >= 1000) return `${(uW / 1000).toFixed(3)} mW`
  return `${uW.toFixed(1)} uW`
}

export function formatCurrent(amps) {
  if (typeof amps !== 'number') return '-'
  const uA = amps * 1_000_000
  if (uA >= 1000) return `${(uA / 1000).toFixed(2)} mA`
  return `${uA.toFixed(1)} uA`
}
