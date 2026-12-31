/**
 * Number-pad arithmetic on whole-number strings at a scale (CONTRACT 7.1):
 * `"250000"` at scale 2 is 2,500.00. Nothing here touches a float or a BigInt
 * (the build targets ES2017), so amounts stay exact at any length.
 */

const trimZeros = (digits: string): string => digits.replace(/^0+(?=\d)/, '')

/** Compares two non-negative whole-number strings. O(length). */
export const compareWhole = (a: string, b: string): -1 | 0 | 1 => {
  const x = trimZeros(a)
  const y = trimZeros(b)
  if (x.length !== y.length) return x.length < y.length ? -1 : 1
  if (x === y) return 0
  return x < y ? -1 : 1
}

/**
 * What the person typed ("2500.5", "600") to a whole-number string at `scale`,
 * or null when it is not a number or has more decimals than `scale` allows.
 */
export const typedToScaled = (typed: string, scale: number): string | null => {
  if (!/^\d*\.?\d*$/.test(typed) || typed === '' || typed === '.') return null
  const [intPart = '', fracPart = ''] = typed.split('.')
  if (fracPart.length > scale) return null
  return trimZeros((intPart || '0') + fracPart.padEnd(scale, '0'))
}

/** The reverse, for showing a limit: "250000", 2 -> "2500"; "600", 3 -> "0.6". Trailing zeros of the fraction are dropped. */
export const scaledToTyped = (scaled: string, scale: number): string => {
  const digits = trimZeros(scaled)
  if (scale <= 0) return digits
  const padded = digits.padStart(scale + 1, '0')
  const cut = padded.length - scale
  const frac = padded.slice(cut).replace(/0+$/, '')
  return frac ? `${padded.slice(0, cut)}.${frac}` : padded.slice(0, cut)
}

/** Groups the integer part for reading: "1234567.5" -> "1,234,567.5". */
export const groupThousands = (typed: string): string => {
  const [intPart = '', frac] = typed.split('.')
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return frac === undefined ? grouped : `${grouped}.${frac}`
}

/**
 * One key press on the pad. `decimals` is how many places the current unit
 * allows (0 for grams and counts). Returns the same string when the key
 * can't apply: a second dot, a digit past the decimals, or a leading run of zeros.
 */
export const pressKey = (typed: string, key: string, decimals: number, maxIntDigits: number): string => {
  if (key === 'back') return typed.slice(0, -1)
  if (key === '.') {
    if (decimals === 0 || typed.includes('.')) return typed
    return (typed === '' ? '0' : typed) + '.'
  }
  if (!/^\d$/.test(key)) return typed
  const [intPart = '', frac] = typed.split('.')
  if (frac !== undefined) return frac.length >= decimals ? typed : typed + key
  if (intPart === '0') return key === '0' ? typed : key
  return intPart.length >= maxIntDigits ? typed : typed + key
}

export type RangeCheck = 'EMPTY' | 'LOW' | 'HIGH' | 'OK'

/** Where a scaled value sits against min and max (whole-number strings at the same scale). */
export const checkRange = (scaled: string | null, min: string, max: string): RangeCheck => {
  if (scaled === null) return 'EMPTY'
  if (compareWhole(scaled, min) < 0) return 'LOW'
  if (compareWhole(scaled, max) > 0) return 'HIGH'
  return 'OK'
}

/**
 * A phone's decimal keyboard can offer a comma for the decimal point. The
 * commas already in the field are our own grouping, so only a comma that was
 * just typed counts: it is read as a point. Dropping it instead would turn
 * "2,5" into 25. O(n).
 */
export const typedComma = (shown: string, raw: string): string => {
  if (raw.length !== shown.length + 1) return raw
  let at = 0
  while (at < shown.length && shown[at] === raw[at]) at++
  return raw[at] === ',' && raw.slice(at + 1) === shown.slice(at) ? `${raw.slice(0, at)}.${raw.slice(at + 1)}` : raw
}
