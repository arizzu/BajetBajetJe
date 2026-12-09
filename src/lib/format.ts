const rm = new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const rm0 = new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 })

/** RM 1,234.56 */
export const money = (n: number) => rm.format(n)
/** RM 1,235 */
export const money0 = (n: number) => rm0.format(n)
/** RM 120k, RM 1.2M: for chart axes. */
export function moneyShort(n: number) {
  if (Math.abs(n) >= 1_000_000) return `RM${+(n / 1_000_000).toFixed(1)}M`
  if (Math.abs(n) >= 1_000) return `RM${+(n / 1_000).toFixed(0)}k`
  return `RM${Math.round(n)}`
}

/** NumberFlow format for ringgit with cents. */
export const MYR_FORMAT = { style: 'currency', currency: 'MYR', currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 2 } as const
export const MYR_FORMAT0 = { style: 'currency', currency: 'MYR', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 } as const

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthName = (m: number) => MONTHS[m]

// ── Display preferences (Settings → Display). Set by the data store whenever they change. ──

export type DateOrder = 'dmy' | 'mdy' | 'ymd' | 'ddmmyyyy'
const prefs: { clock24: boolean; dateOrder: DateOrder } = { clock24: true, dateOrder: 'dmy' }
export function setDisplayPrefs(p: { clock24: boolean; dateOrder: DateOrder }) {
  prefs.clock24 = p.clock24
  prefs.dateOrder = p.dateOrder
}

/** 2026-12-09 → "9 Dec 2026", "Dec 9, 2026", "2026-12-09" or "09/12/2026", following the date format setting. */
export function prettyDate(iso: string, order: DateOrder = prefs.dateOrder) {
  const [y, m, d] = iso.split('-').map(Number)
  if (order === 'mdy') return `${MONTHS[m - 1]} ${d}, ${y}`
  if (order === 'ymd') return iso.slice(0, 10)
  if (order === 'ddmmyyyy') return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`
  return `${d} ${MONTHS[m - 1]} ${y}`
}

/** "13:05" → "13:05", or "1:05 pm" with the 12-hour clock. */
export function prettyTime(hhmm: string, clock24: boolean = prefs.clock24) {
  if (clock24) return hhmm
  const [h, m] = hhmm.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

/** Local date as YYYY-MM-DD (not UTC, so it never shifts a day in Malaysia). */
export function isoDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Parse a typed amount: accepts "1,200.50", "RM 300". */
export function parseAmount(text: string) {
  const n = Number(String(text).replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) ? n : 0
}

/** "on the 27th", or "on the last day" for 31. */
export function dayLabel(day: number) {
  if (day >= 31) return 'on the last day'
  const suffix = day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'
  return `on the ${day}${suffix}`
}
