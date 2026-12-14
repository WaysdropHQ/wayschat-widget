/** `Object.fromEntries` for the ES2018 library this package builds against. O(n). */
export const fromPairs = <V,>(pairs: readonly (readonly [string, V])[]): Record<string, V> => {
  const out: Record<string, V> = {}
  for (const [k, v] of pairs) out[k] = v
  return out
}
