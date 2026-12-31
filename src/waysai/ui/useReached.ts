import { useEffect, useState } from 'react'

/** The longest a browser timer can wait. */
const MAX_DELAY = 2 ** 31 - 1

/** True once the clock has passed `at` (ms); draws again when it does. Null is never reached. */
export const useReached = (at: number | null): boolean => {
  const [, draw] = useState(0)
  useEffect(() => {
    if (at === null) return undefined
    const left = at - Date.now()
    if (left <= 0) return undefined
    const timer = setTimeout(() => draw((n) => n + 1), Math.min(left, MAX_DELAY))
    return () => clearTimeout(timer)
  }, [at])
  return at !== null && Date.now() >= at
}
