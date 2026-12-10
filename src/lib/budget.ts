/**
 * Budget model: categories (expenses, savings and income), transactions, and the budget month,
 * which starts on your chosen day (e.g. payday the 25th → 25 Nov – 24 Dec).
 */

export type CategoryKind = 'expense' | 'saving' | 'income'

export interface Category {
  id: string
  name: string
  kind: CategoryKind
  /** Optional fixed/default amount each month, RM. 0 = none. */
  fixed: number
  /** Colour slot 0–7. Stays with the category, so colours never repaint when others change. */
  slot: number
  /** A colour of your own (#rrggbb), used instead of the slot's. */
  color?: string
  /** Record `fixed` automatically on the first day of each budget month. */
  auto?: boolean
  /** YYYY-MM-DD: the first budget month auto-recording covers (never backfills earlier). */
  autoSince?: string
  /** Income only: the day of the month it usually arrives (31 = the last day). Auto entries land on it. */
  day?: number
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
  /** A lump sum that covers this many budget months (a semester's hostel fee, a 6-month allowance), counted evenly from the month of its date. */
  months?: number
}

/** The validated categorical palette for the dark panel surface (#1c1c1e), in fixed order. */
export const SLOT_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'] as const
export const OTHER_COLOR = '#8e8e93'
export const slotColor = (slot: number) => SLOT_COLORS[slot] ?? OTHER_COLOR
/** A category's colour: its own if you picked one, else its slot's. */
export const catColor = (c: Pick<Category, 'slot' | 'color'>) => c.color || slotColor(c.slot)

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
  /** YYYY-MM: the calendar month it is named after (mostly covers). */
  month: string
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
  // (A month starting on another day carries its year too, unless it is this year's.)
  const year = named.getFullYear() === today.getFullYear() ? '' : ` ${end.getFullYear()}`
  const label = start.getDate() === 1 ? name : `${start.getDate()} ${MONTHS[start.getMonth()]} – ${end.getDate()} ${MONTHS[end.getMonth()]}${year}`
  return { start: iso(start), end: iso(end), label, short: MONTHS[named.getMonth()], month: iso(named).slice(0, 7) }
}

export const inPeriod = (t: Transaction, p: Period) => t.date >= p.start && t.date <= p.end

/** How many budget months after `from` the month `to` is (both are a Period's start). */
function monthsBetween(from: string, to: string) {
  return (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7))
}

/** How much of a transaction counts in budget month `p`: all of it, or an equal share when it covers several months. */
export function shareIn(t: Transaction, startDay: number, p: Period) {
  const n = Math.max(1, Math.round(t.months || 1))
  if (n === 1) return inPeriod(t, p) ? t.amount : 0
  if (t.date > p.end) return 0
  const k = monthsBetween(periodFor(startDay, 0, new Date(`${t.date}T12:00:00`)).start, p.start)
  return k >= 0 && k < n ? t.amount / n : 0
}

/**
 * Income counted in a budget month, per income category. A lump sum covering several months
 * (`months`) adds an equal share to each, starting with the month it arrived in.
 */
export function incomeByCategory(transactions: Transaction[], categories: Category[], startDay: number, p: Period) {
  const out = new Map<string, number>(categories.filter((c) => c.kind === 'income').map((c) => [c.id, 0]))
  for (const t of transactions) {
    if (!out.has(t.categoryId)) continue
    out.set(t.categoryId, out.get(t.categoryId)! + shareIn(t, startDay, p))
  }
  return out
}

/**
 * The month's money: income received, plus what is still expected, and what is left after
 * spending and saving. An income source with an amount each month counts that amount as still
 * to come only until the month has an entry for it: once one is recorded (more or less than
 * usual), that is the month's income from it.
 */
export function moneyLeft(transactions: Transaction[], categories: Category[], startDay: number, p: Period, spent: number, saved: number) {
  const byCat = incomeByCategory(transactions, categories, startDay, p)
  const recorded = new Set(transactions.filter((t) => byCat.has(t.categoryId) && shareIn(t, startDay, p) > 0).map((t) => t.categoryId))
  let received = 0
  let pending = 0
  for (const c of categories) {
    if (c.kind !== 'income') continue
    received += byCat.get(c.id) ?? 0
    if (!recorded.has(c.id)) pending += c.fixed || 0
  }
  const income = received + pending
  return { received, pending, income, left: income - spent - saved }
}

// ── Totals ──────────────────────────────────────────────────────────────────

export interface CategoryTotal {
  category: Category
  total: number
  count: number
}

/** Totals per category over a period, in the categories' own order (never re-sorted by size, so colours keep their place). */
export function totalsByCategory(transactions: Transaction[], categories: Category[], startDay: number, p: Period): CategoryTotal[] {
  const sums = new Map<string, { total: number; count: number }>()
  for (const t of transactions) {
    const share = shareIn(t, startDay, p)
    if (!share) continue
    const s = sums.get(t.categoryId) ?? { total: 0, count: 0 }
    s.total += share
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
  const plannedIncome = totals.filter((t) => t.category.kind === 'income').reduce((s, t) => s + (t.category.fixed || 0), 0)
  return { spent, saved, plannedSpend, plannedSave, plannedIncome }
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

/** The date an income with arrival `day` lands on inside budget month `p`, or the period start for others. */
export function arrivalIn(p: Period, day?: number) {
  if (!day) return p.start
  // The budget month spans at most two calendar months: take the one where that day falls inside it.
  for (const ym of [p.start.slice(0, 7), p.end.slice(0, 7)]) {
    const y = Number(ym.slice(0, 4))
    const m = Number(ym.slice(5, 7)) - 1
    const d = `${ym}-${pad(Math.min(day, daysIn(y, m)))}`
    if (d >= p.start && d <= p.end) return d
  }
  return p.end
}

/**
 * Automatic monthly entries that should exist but don't: for each category set to record
 * automatically, one per budget month from `autoSince` up to the current month. Income lands
 * on its arrival day, and only once that day has come.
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
      const date = c.kind === 'income' ? arrivalIn(p, c.day) : p.start
      // Not before it arrives, and never before recording was turned on (a changed start day can move it earlier).
      if (date > iso(today) || date < c.autoSince) continue
      if (!have.has(id)) out.push({ id, date, time: '00:00', categoryId: c.id, amount: c.fixed, note: `${c.name} (monthly)` })
    }
  }
  return out
}
