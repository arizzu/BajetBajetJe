import { useCallback, useState, type SetStateAction } from 'react'

/** Values kept while the app stays open: gone on a refresh, as they are only in memory. */
const kept = new Map<string, unknown>()

/**
 * useState that a page gets back when you leave it and return (Pie or Bars, the History filter…),
 * until the app is refreshed. `key` must be unique across the app.
 */
export function useKept<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    if (kept.has(key)) return kept.get(key) as T
    return typeof initial === 'function' ? (initial as () => T)() : initial
  })
  const set = useCallback(
    (next: SetStateAction<T>) =>
      setValue((prev) => {
        const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
        kept.set(key, v)
        return v
      }),
    [key],
  )
  return [value, set] as const
}
