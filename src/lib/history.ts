/**
 * History: every expense, saving and ASB entry in one timeline, with the filters the
 * History page offers: all time, one date, or a range of dates, each either for the
 * whole day or only between two times of day.
 */
import type { LedgerEntry } from './asb'
import { catColor, type Category, type Transaction } from './budget'

export type ItemKind = 'expense' | 'saving' | 'income' | 'asb'

export interface HistoryItem {
  id: string
  source: 'transaction' | 'asb'
  kind: ItemKind
  /** The transaction's category; null for ASB entries. */
  categoryId: string | null
  date: string
  /** HH:mm, or null for ASB entries (they carry a date only). */
  time: string | null
  title: string
  subtitle: string
  amount: number
  /** Money in (+) or out (−) of your pocket is not the point here: sign is for display only. */
  sign: '+' | '−' | ''
  color: string
  /** Hidden: shown greyed out, left out of every total. */
  hidden: boolean
}

const ASB_LABEL = { deposit: 'ASB deposit', withdrawal: 'ASB withdrawal', dividend: 'ASB dividend' } as const

export function buildItems(transactions: Transaction[], categories: Category[], ledger: LedgerEntry[], hiddenIds: Set<string> = new Set()): HistoryItem[] {
  const cats = new Map(categories.map((c) => [c.id, c]))
  const items: HistoryItem[] = transactions.map((t) => {
    const c = cats.get(t.categoryId)
    return {
      id: t.id,
      source: 'transaction',
      kind: c?.kind ?? 'expense',
      categoryId: t.categoryId,
      date: t.date,
      time: t.time,
      title: t.note || c?.name || 'Unknown category',
      subtitle: (c?.name ?? 'Deleted category') + (t.months && t.months > 1 ? ` · covers ${t.months} months` : ''),
      amount: t.amount,
      sign: c?.kind === 'income' ? '+' : '',
      color: c ? catColor(c) : '#8e8e93',
      hidden: hiddenIds.has(t.id),
    }
  })
  for (const e of ledger) {
    items.push({
      id: e.id,
      source: 'asb',
      kind: 'asb',
      categoryId: null,
      date: e.date,
      time: null,
      title: e.note || ASB_LABEL[e.type],
      subtitle: ASB_LABEL[e.type],
      amount: e.amount,
      sign: e.type === 'withdrawal' ? '−' : '+',
      color: '#338ced',
      hidden: false,
    })
  }
  // Newest first; within a day, later times first, date-only entries last.
  return items.sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? '').localeCompare(a.time ?? ''))
}

export type DateMode = 'all' | 'date' | 'range'

export interface HistoryFilter {
  mode: DateMode
  /** YYYY-MM-DD: the date (mode 'date') or the range start (mode 'range'). */
  from: string | null
  /** YYYY-MM-DD: the range end (mode 'range'). */
  to: string | null
  wholeDay: boolean
  /** HH:mm, inclusive, applied to every day in the selection. */
  timeFrom: string
  timeTo: string
  kinds: ItemKind[]
  /** Categories switched off (so a category added later shows by default). */
  catsOff: string[]
}

export function applyFilter(items: HistoryItem[], f: HistoryFilter): HistoryItem[] {
  let start: string | null = null
  let end: string | null = null
  if (f.mode === 'date' && f.from) start = end = f.from
  if (f.mode === 'range' && f.from) {
    start = f.from
    end = f.to ?? f.from
    if (end < start) [start, end] = [end, start]
  }
  // A window that crosses midnight (22:00 → 02:00) is allowed.
  const overnight = f.timeFrom > f.timeTo
  return items.filter((it) => {
    if (!f.kinds.includes(it.kind)) return false
    if (it.categoryId && f.catsOff?.includes(it.categoryId)) return false
    if (start && (it.date < start || it.date > end!)) return false
    if (!f.wholeDay && f.mode !== 'all') {
      if (!it.time) return false // date-only entries have no time to match
      const inside = overnight ? it.time >= f.timeFrom || it.time <= f.timeTo : it.time >= f.timeFrom && it.time <= f.timeTo
      if (!inside) return false
    }
    return true
  })
}

export function totalsOf(items: HistoryItem[]) {
  let spent = 0
  let saved = 0
  let asb = 0
  let income = 0
  for (const it of items) {
    if (it.hidden) continue
    if (it.kind === 'expense') spent += it.amount
    else if (it.kind === 'saving') saved += it.amount
    else if (it.kind === 'income') income += it.amount
    else asb += it.sign === '−' ? -it.amount : it.amount
  }
  return { spent, saved, income, asb }
}

/** Group a page of items by date for the list, keeping order. */
export function groupByDay(items: HistoryItem[]) {
  const groups: { date: string; items: HistoryItem[]; spent: number }[] = []
  for (const it of items) {
    let g = groups[groups.length - 1]
    if (!g || g.date !== it.date) {
      g = { date: it.date, items: [], spent: 0 }
      groups.push(g)
    }
    g.items.push(it)
    if (it.kind === 'expense' && !it.hidden) g.spent += it.amount
  }
  return groups
}
