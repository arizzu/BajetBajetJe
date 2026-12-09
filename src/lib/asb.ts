/**
 * ASB (Amanah Saham Bumiputera) projection.
 *
 * How ASB pays, as modelled here:
 * - Units are fixed at RM1, so balance = units.
 * - The yearly distribution (dividend + bonus) is paid on the AVERAGE OF THE MINIMUM MONTHLY
 *   BALANCES over the financial year (Jan–Dec): rate × (sum of 12 monthly minimums) / 12.
 * - It is credited at the start of January for the year before, as new units (reinvested) unless
 *   you take it out.
 * - A deposit made after the 1st of a month does not lift that month's minimum: it only counts
 *   from the next month. A deposit on the 1st counts for that month.
 * - The investment limit is RM300,000 per person (configurable here).
 */

export type LedgerType = 'deposit' | 'withdrawal' | 'dividend'

export interface LedgerEntry {
  id: string
  /** YYYY-MM-DD */
  date: string
  type: LedgerType
  amount: number
  note?: string
}

export interface AsbSettings {
  /** Planned deposit each month, RM. */
  monthly: number
  /** Expected yearly distribution (dividend + bonus), percent. */
  rate: number
  /** Full calendar years to project after the current one. */
  years: number
  /** Reinvest each year's dividend as new units (compounding). */
  reinvest: boolean
  /** Stop deposits once the balance reaches capAmount. */
  cap: boolean
  capAmount: number
  /** Monthly deposit lands on the 1st, so it counts for that month. */
  depositOnFirst: boolean
  /** Milestones */
  targetBalance: number
  targetIncome: number
}

export const DEFAULT_ASB_SETTINGS: AsbSettings = {
  monthly: 200,
  rate: 5.58,
  years: 10,
  reinvest: true,
  cap: true,
  capAmount: 300_000,
  depositOnFirst: false,
  targetBalance: 100_000,
  targetIncome: 500,
}

/** Past distributions, sen per unit (= % a year). Check myASNB for the official figures. */
export const ASB_HISTORY = [
  { year: 2020, distribution: 3.5, bonus: 1.5, total: 5.0 },
  { year: 2021, distribution: 4.25, bonus: 0.75, total: 5.0 },
  { year: 2022, distribution: 3.35, bonus: 1.75, total: 5.1 },
  { year: 2023, distribution: 4.25, bonus: 1.0, total: 5.25 },
  { year: 2024, distribution: 5.5, bonus: 0.25, total: 5.75 },
  { year: 2025, distribution: 5.2, bonus: 0.55, total: 5.75 },
] as const

const avg = (xs: readonly number[]) => Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100
const totals = ASB_HISTORY.map((h) => h.total)

export const RATE_PRESETS = [
  { id: 'last', label: `${totals[totals.length - 1]}%`, rate: totals[totals.length - 1], caption: `Last paid (${ASB_HISTORY[ASB_HISTORY.length - 1].year})` },
  { id: 'avg3', label: `${avg(totals.slice(-3))}%`, rate: avg(totals.slice(-3)), caption: '3-year average' },
  { id: 'avg6', label: `${avg(totals)}%`, rate: avg(totals), caption: `${totals.length}-year average` },
  { id: 'safe', label: '4.5%', rate: 4.5, caption: 'Cautious' },
] as const

const sign = (e: LedgerEntry) => (e.type === 'withdrawal' ? -e.amount : e.amount)
const ymd = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

export function ledgerBalance(entries: LedgerEntry[]) {
  return entries.reduce((sum, e) => sum + sign(e), 0)
}

/** Sum of deposits minus withdrawals: the money you put in yourself. */
export function ledgerPrincipal(entries: LedgerEntry[]) {
  return entries.reduce((sum, e) => sum + (e.type === 'dividend' ? 0 : sign(e)), 0)
}

export function ledgerDividends(entries: LedgerEntry[]) {
  return entries.reduce((sum, e) => sum + (e.type === 'dividend' ? e.amount : 0), 0)
}

/**
 * The minimum balance of one calendar month from the ledger, counting entries up to `until`
 * (YYYY-MM-DD, inclusive). Entries on the 1st count for that month (they are in the opening).
 */
export function monthMinimum(sorted: LedgerEntry[], y: number, m: number, until?: string) {
  const second = ymd(y, m, 2)
  const next = m === 11 ? ymd(y + 1, 0, 1) : ymd(y, m + 1, 1)
  let opening = 0
  const during: LedgerEntry[] = []
  for (const e of sorted) {
    if (until && e.date > until) break
    if (e.date < second) opening += sign(e)
    else if (e.date < next) during.push(e)
  }
  let min = opening
  let running = opening
  for (const e of during) {
    running += sign(e)
    min = Math.min(min, running)
  }
  return Math.max(0, min)
}

export interface YearRow {
  year: number
  /** True for the year we are in: part ledger, part projection. */
  current: boolean
  deposits: number
  /** Distribution for this year, credited at the start of January next year. */
  dividend: number
  /** Balance after the dividend is credited (1 Jan next year) if reinvested. */
  balance: number
  /** Money you put in, cumulative (deposits − withdrawals). */
  principal: number
  /** Dividends earned, cumulative (reinvested or paid out). */
  earned: number
  /** This year's dividend spread over 12 months. */
  monthlyIncome: number
}

export interface Projection {
  rows: YearRow[]
  balanceNow: number
  /** First month the balance reaches the target, or null. */
  balanceMilestone: { year: number; month: number } | null
  /** First year whose dividend / 12 reaches the target, or null. */
  incomeMilestone: { year: number } | null
  /** Month the deposits stop because the limit is reached, or null. */
  capReached: { year: number; month: number } | null
  final: YearRow
}

export function project(entries: LedgerEntry[], s: AsbSettings, today = new Date()): Projection {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date))
  const y0 = today.getFullYear()
  const m0 = today.getMonth()
  const todayIso = ymd(y0, m0, today.getDate())
  const rate = Math.max(0, s.rate) / 100

  let balance = ledgerBalance(sorted)
  let principal = ledgerPrincipal(sorted)
  let earned = ledgerDividends(sorted)
  const balanceNow = balance

  const rows: YearRow[] = []
  let balanceMilestone: Projection['balanceMilestone'] = balance >= s.targetBalance && s.targetBalance > 0 ? { year: y0, month: m0 } : null
  let incomeMilestone: Projection['incomeMilestone'] = null
  let capReached: Projection['capReached'] = null

  for (let year = y0; year <= y0 + Math.max(0, s.years); year++) {
    let sumMin = 0
    let deposits = 0
    for (let m = 0; m < 12; m++) {
      let min: number
      if (year === y0 && m <= m0) {
        // Past and current month: what the ledger says.
        min = monthMinimum(sorted, year, m, todayIso)
      } else {
        let deposit = Math.max(0, s.monthly)
        if (s.cap) deposit = Math.max(0, Math.min(deposit, s.capAmount - balance))
        if (s.cap && !capReached && s.monthly > 0 && deposit < s.monthly) capReached = { year, month: m }
        if (s.depositOnFirst) {
          balance += deposit
          min = balance
        } else {
          min = balance
          balance += deposit
        }
        deposits += deposit
        principal += deposit
        if (!balanceMilestone && s.targetBalance > 0 && balance >= s.targetBalance) balanceMilestone = { year, month: m }
      }
      sumMin += min
    }
    // Deposits already made this year (from the ledger) count in the year's figure too.
    if (year === y0) {
      deposits += sorted
        .filter((e) => e.date.startsWith(`${y0}-`) && e.type !== 'dividend')
        .reduce((sum, e) => sum + sign(e), 0)
    }
    const dividend = (rate * sumMin) / 12
    earned += dividend
    if (s.reinvest) {
      balance += dividend
      // Credited in January of the next year.
      if (!balanceMilestone && s.targetBalance > 0 && balance >= s.targetBalance) balanceMilestone = { year: year + 1, month: 0 }
    }
    if (!incomeMilestone && s.targetIncome > 0 && dividend / 12 >= s.targetIncome) incomeMilestone = { year }
    rows.push({ year, current: year === y0, deposits, dividend, balance, principal, earned, monthlyIncome: dividend / 12 })
  }

  return { rows, balanceNow, balanceMilestone, incomeMilestone, capReached, final: rows[rows.length - 1] }
}
