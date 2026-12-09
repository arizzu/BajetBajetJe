/**
 * Budget model: categories (expenses and savings), transactions, and the budget month,
 * which starts on your chosen day (e.g. payday the 25th → 25 Nov – 24 Dec).
 */

export type CategoryKind = 'expense' | 'saving'

export interface Category {
  id: string
  name: string
  kind: CategoryKind
  /** Optional fixed/default amount each month, RM. 0 = none. */
  fixed: number
  /** Colour slot 0–7. Stays with the category, so colours never repaint when others change. */
  slot: number
  /** Record `fixed` automatically on the first day of each budget month. */
  auto?: boolean
  /** YYYY-MM-DD: the first budget month auto-recording covers (never backfills earlier). */
  autoSince?: string
}

export interface Transaction {
  id: string
  /** YYYY-MM-DD */
  date: string
  /** HH:mm (24h) */
  time: string
  categoryId: string
  amount: number
  note?: string
}

/** The validated categorical palette for the dark panel surface (#1c1c1e), in fixed order. */
export const SLOT_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'] as const
export const OTHER_COLOR = '#8e8e93'
export const slotColor = (slot: number) => SLOT_COLORS[slot] ?? OTHER_COLOR

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'hostel', name: 'Hostel', kind: 'expense', fixed: 0, slot: 0 },
  { id: 'food', name: 'Food', kind: 'expense', fixed: 0, slot: 1 },
  { id: 'entertainment', name: 'Entertainment', kind: 'expense', fixed: 0, slot: 2 },
  { id: 'transport', name: 'Transport', kind: 'expense', fixed: 0, slot: 3 },
  { id: 'education', name: 'Education', kind: 'expense', fixed: 0, slot: 4 },
  { id: 'savings', name: 'Savings', kind: 'saving', fixed: 0, slot: 5 },
]

// ── Budget months ────────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate()

export interface Period {
  /** YYYY-MM-DD, inclusive */
  start: string
  /** YYYY-MM-DD, inclusive */
  end: string
  /** "Dec 2026", or "25 Nov – 24 Dec" when the month does not start on the 1st */
  label: string
  short: string
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Start of the budget month that begins in calendar month (y, m). A start day past the month's end uses its last day. */
function startIn(y: number, m: number, startDay: number) {
  return new Date(y, m, Math.min(Math.max(1, startDay), daysIn(y, m)))
}

/**
 * The budget month `offset` months from the one holding `today`.
 * Named after the calendar month it mostly covers: a 25th start → "25 Nov – 24 Dec" is December's budget.
 */
export function periodFor(startDay: number, offset = 0, today = new Date()): Period {
  let y = today.getFullYear()
  let m = today.getMonth()
  if (today < startIn(y, m, startDay)) m -= 1
  m += offset
  y += Math.floor(m / 12)
  m = ((m % 12) + 12) % 12
  const start = startIn(y, m, startDay)
  const next = startIn(m === 11 ? y + 1 : y, (m + 1) % 12, startDay)
  const end = new Date(next.getFullYear(), next.getMonth(), next.getDate() - 1)
  // Which calendar month does it mostly cover?
  const named = start.getDate() > 15 ? next : start
  const name = `${MONTHS[named.getMonth()]} ${named.getFullYear()}`
  const label = start.getDate() === 1 ? name : `${start.getDate()} ${MONTHS[start.getMonth()]} – ${end.getDate()} ${MONTHS[end.getMonth()]}`
  return { start: iso(start), end: iso(end), label, short: MONTHS[named.getMonth()] }
}

export const inPeriod = (t: Transaction, p: Period) => t.date >= p.start && t.date <= p.end

// ── Totals ──────────────────────────────────────────────────────────────────

export interface CategoryTotal {
  category: Category
  total: number
  count: number
}

/** Totals per category over a period, in the categories' own order (never re-sorted by size, so colours keep their place). */
export function totalsByCategory(transactions: Transaction[], categories: Category[], p: Period): CategoryTotal[] {
  const sums = new Map<string, { total: number; count: number }>()
  for (const t of transactions) {
    if (!inPeriod(t, p)) continue
    const s = sums.get(t.categoryId) ?? { total: 0, count: 0 }
    s.total += t.amount
    s.count += 1
    sums.set(t.categoryId, s)
  }
  return categories.map((category) => ({ category, ...(sums.get(category.id) ?? { total: 0, count: 0 }) }))
}

export function summary(totals: CategoryTotal[]) {
  const spent = totals.filter((t) => t.category.kind === 'expense').reduce((s, t) => s + t.total, 0)
  const saved = totals.filter((t) => t.category.kind === 'saving').reduce((s, t) => s + t.total, 0)
  const plannedSpend = totals.filter((t) => t.category.kind === 'expense').reduce((s, t) => s + (t.category.fixed || 0), 0)
  const plannedSave = totals.filter((t) => t.category.kind === 'saving').reduce((s, t) => s + (t.category.fixed || 0), 0)
  return { spent, saved, plannedSpend, plannedSave }
}

/** The next free colour slot for a new category. */
export function nextSlot(categories: Category[]) {
  const used = new Set(categories.map((c) => c.slot))
  for (let i = 0; i < SLOT_COLORS.length; i++) if (!used.has(i)) return i
  return SLOT_COLORS.length // past eight: grey "other"
}

export function nowTime(d = new Date()) {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** Id of the automatic entry for one category in one budget month: the same everywhere, so it is never added twice. */
export const autoId = (categoryId: string, periodStart: string) => `auto-${categoryId}-${periodStart}`

/**
 * Automatic monthly entries that should exist but don't: for each category set to record
 * automatically, one per budget month from `autoSince` up to the current month.
 */
export function missingAutoEntries(categories: Category[], transactions: Transaction[], startDay: number, today = new Date()): Transaction[] {
  const have = new Set(transactions.map((t) => t.id))
  const out: Transaction[] = []
  for (const c of categories) {
    if (!c.auto || !(c.fixed > 0) || !c.autoSince) continue
    for (let offset = 0; offset > -120; offset--) {
      const p = periodFor(startDay, offset, today)
      if (p.end < c.autoSince) break
      const id = autoId(c.id, p.start)
      if (!have.has(id)) out.push({ id, date: p.start, time: '00:00', categoryId: c.id, amount: c.fixed, note: `${c.name} (monthly)` })
    }
  }
  return out
}
