import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { toast } from '@/components/liquid-glass/glass-toast'
import { DEFAULT_ASB_SETTINGS, type AsbSettings, type LedgerEntry } from './asb'
import { DEFAULT_CATEGORIES, missingAutoEntries, type Category, type Transaction } from './budget'
import { setDisplayPrefs, type DateOrder } from './format'
import { callSheets, loadSheetsConfig, saveSheetsConfig, type SheetsConfig } from './sheets'

/**
 * App data. Google Sheets is the source of truth when connected; a copy is kept in
 * localStorage so the app opens instantly and works before you connect a sheet.
 */
export interface BudgetSettings {
  /** Day of the month your budget month starts (1–31). */
  startDay: number
  /** Show times as 13:05 (true) or 1:05 pm (false). */
  clock24: boolean
  /** Order of day, month and year when showing dates. */
  dateOrder: DateOrder
  /** Ids of hidden entries, comma-separated: shown greyed out in History, left out of every total. */
  hidden: string
  /** Colours you picked for categories, "id:#rrggbb" comma-separated (kept here, so the sheet needs no new column). */
  colors: string
}

export interface AppData {
  asbLedger: LedgerEntry[]
  asbSettings: AsbSettings
  transactions: Transaction[]
  categories: Category[]
  budget: BudgetSettings
}

type Status = 'local' | 'loading' | 'synced' | 'saving' | 'error'

interface Store {
  data: AppData
  status: Status
  sheets: SheetsConfig | null
  addAsbEntry: (entry: Omit<LedgerEntry, 'id'>) => Promise<void>
  removeAsbEntry: (id: string) => Promise<void>
  updateAsbSettings: (patch: Partial<AsbSettings>) => void
  addTransaction: (t: Omit<Transaction, 'id'> & { id?: string }) => Promise<void>
  removeTransaction: (id: string) => Promise<void>
  updateTransaction: (t: Transaction) => Promise<void>
  updateBudget: (patch: Partial<BudgetSettings>) => void
  /** Hidden entries (see BudgetSettings.hidden). */
  hiddenIds: Set<string>
  setHidden: (id: string, hidden: boolean) => void
  unhideAll: () => void
  saveCategory: (c: Category) => void
  removeCategory: (id: string) => Promise<void>
  connect: (cfg: SheetsConfig) => Promise<void>
  disconnect: () => void
  reload: () => Promise<void>
}

const CACHE = 'bbj.data'
const DEFAULT_BUDGET: BudgetSettings = { startDay: 1, clock24: true, dateOrder: 'dmy', hidden: '', colors: '' }
const EMPTY: AppData = { asbLedger: [], asbSettings: DEFAULT_ASB_SETTINGS, transactions: [], categories: DEFAULT_CATEGORIES, budget: DEFAULT_BUDGET }

function readCache(): AppData {
  try {
    const raw = localStorage.getItem(CACHE)
    if (!raw) return EMPTY
    const p = JSON.parse(raw) as Partial<AppData>
    return {
      asbLedger: p.asbLedger ?? [],
      asbSettings: { ...DEFAULT_ASB_SETTINGS, ...p.asbSettings },
      transactions: p.transactions ?? [],
      categories: p.categories?.length ? p.categories : DEFAULT_CATEGORIES,
      budget: { ...DEFAULT_BUDGET, ...p.budget },
    }
  } catch {
    return EMPTY
  }
}

export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

// ── Sheets rows ↔ app types (Sheets stores everything as cells) ────────────

const bool = (v: unknown) => v === true || v === 'TRUE' || v === 'true'

function typed<T extends object>(defaults: T, values: Record<string, unknown>, prefix: string): T {
  const out = { ...defaults }
  for (const key of Object.keys(out) as (keyof T & string)[]) {
    const raw = values[`${prefix}.${key}`]
    if (raw === undefined || raw === '') continue
    ;(out as Record<string, unknown>)[key] = typeof defaults[key] === 'boolean' ? bool(raw) : typeof defaults[key] === 'string' ? String(raw) : Number(raw)
  }
  return out
}

type Row = Record<string, unknown>
const str = (v: unknown) => (v === undefined || v === null ? '' : String(v))

/**
 * A date cell: "2026-12-09". If Sheets turned it into a date value it arrives as a UTC
 * timestamp ("2026-12-08T16:00:00.000Z"); read that back in Malaysia time (UTC+8).
 */
function sheetDate(v: unknown) {
  const s = str(v)
  if (!s.includes('T')) return s.slice(0, 10)
  const t = Date.parse(s)
  return Number.isNaN(t) ? s.slice(0, 10) : new Date(t + 8 * 3600_000).toISOString().slice(0, 10)
}

/**
 * A time cell: "13:05". If Sheets turned it into a time value it arrives as a timestamp on
 * 30 Dec 1899, counted from midnight in the sheet's 1899 local time (UTC+6:55:25).
 */
function sheetTime(v: unknown) {
  const s = str(v)
  if (!s.includes('T')) {
    // "8:00" (as Sheets shows it) → "08:00", so times sort and filter correctly.
    const m = /^(\d{1,2}):(\d{2})/.exec(s)
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '00:00'
  }
  const t = Date.parse(s)
  if (Number.isNaN(t)) return '00:00'
  const day = 86_400_000
  const mins = Math.round((((t + (6 * 3600 + 55 * 60 + 25) * 1000) % day) + day) % day / 60_000) % 1440
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
}

const ledgerFromSheet = (rows: Row[]): LedgerEntry[] =>
  rows.filter((r) => r.id).map((r) => ({ id: str(r.id), date: sheetDate(r.date), type: str(r.type) as LedgerEntry['type'], amount: Number(r.amount) || 0, note: str(r.note) || undefined }))

const transactionsFromSheet = (rows: Row[]): Transaction[] =>
  rows.filter((r) => r.id).map((r) => ({ id: str(r.id), date: sheetDate(r.date), time: sheetTime(r.time), categoryId: str(r.category), amount: Number(r.amount) || 0, note: str(r.note) || undefined, months: Number(r.months) > 1 ? Number(r.months) : undefined }))

const categoriesFromSheet = (rows: Row[]): Category[] =>
  rows.filter((r) => r.id).map((r) => ({
    id: str(r.id),
    name: str(r.name),
    kind: r.kind === 'saving' || r.kind === 'income' ? r.kind : 'expense',
    fixed: Number(r.fixed) || 0,
    slot: Number(r.slot) || 0,
    auto: bool(r.auto),
    autoSince: sheetDate(r.autoSince) || undefined,
    day: Number(r.day) || undefined,
  }))

const categoryToRow = (c: Category) => ({ id: c.id, name: c.name, kind: c.kind, fixed: c.fixed, slot: c.slot, auto: !!c.auto, autoSince: c.autoSince ?? '', day: c.day ?? '' })

const transactionToRow = (t: Transaction) => ({ id: t.id, date: t.date, time: t.time, category: t.categoryId, amount: t.amount, note: t.note ?? '', months: t.months ?? '' })

// ── Provider ───────────────────────────────────────────────────────────────

const StoreContext = createContext<Store | null>(null)

export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData>(readCache)
  const [sheets, setSheets] = useState<SheetsConfig | null>(loadSheetsConfig)
  const [status, setStatus] = useState<Status>(sheets ? 'loading' : 'local')

  useEffect(() => {
    localStorage.setItem(CACHE, JSON.stringify(data))
  }, [data])

  const fail = useCallback((err: unknown) => {
    setStatus('error')
    toast.error('Could not reach Google Sheets', { description: err instanceof Error ? err.message : String(err) })
  }, [])

  const pull = useCallback(async (cfg: SheetsConfig) => {
    setStatus('loading')
    const res = await callSheets<{ asbLedger: Row[]; transactions?: Row[]; categories?: Row[]; settings: Row }>(cfg, 'getAll')
    let categories = categoriesFromSheet(res.categories ?? [])
    if (categories.length === 0) {
      // A new sheet: write the default categories into it.
      categories = DEFAULT_CATEGORIES
      for (const c of categories) await callSheets(cfg, 'append', { sheet: 'Categories', row: categoryToRow(c) })
    }
    setData({
      asbLedger: ledgerFromSheet(res.asbLedger),
      asbSettings: typed(DEFAULT_ASB_SETTINGS, res.settings, 'asb'),
      transactions: transactionsFromSheet(res.transactions ?? []),
      categories,
      budget: typed(DEFAULT_BUDGET, res.settings, 'budget'),
    })
    setStatus('synced')
  }, [])

  useEffect(() => {
    if (sheets) pull(sheets).catch(fail)
  }, [sheets, pull, fail])

  /** Run a write against Sheets (if connected) after the local change is already shown. */
  const write = useCallback(
    async (action: string, payload: Record<string, unknown>) => {
      if (!sheets) return
      setStatus('saving')
      try {
        await callSheets(sheets, action, payload)
        setStatus('synced')
      } catch (err) {
        fail(err)
        throw err
      }
    },
    [sheets, fail],
  )

  /** Add a row to a list: shown at once, rolled back if Sheets refuses. */
  const addTo = useCallback(
    async <K extends 'asbLedger' | 'transactions'>(key: K, sheet: string, item: AppData[K][number], row: Row) => {
      setData((d) => ({ ...d, [key]: [...d[key], item] }))
      try {
        await write('append', { sheet, row })
      } catch {
        setData((d) => ({ ...d, [key]: (d[key] as { id: string }[]).filter((e) => e.id !== item.id) }))
      }
    },
    [write],
  )

  const removeFrom = useCallback(
    async (key: 'asbLedger' | 'transactions', sheet: string, id: string) => {
      let removed: { id: string } | undefined
      setData((d) => {
        removed = (d[key] as { id: string }[]).find((e) => e.id === id)
        return { ...d, [key]: (d[key] as { id: string }[]).filter((e) => e.id !== id) }
      })
      try {
        await write('remove', { sheet, id })
      } catch {
        if (removed) setData((d) => ({ ...d, [key]: [...d[key], removed] }))
      }
    },
    [write],
  )

  const addAsbEntry = useCallback(
    (entry: Omit<LedgerEntry, 'id'>) => {
      const full = { ...entry, id: newId() }
      return addTo('asbLedger', 'ASB', full, { ...full, note: full.note ?? '' })
    },
    [addTo],
  )
  const removeAsbEntry = useCallback((id: string) => removeFrom('asbLedger', 'ASB', id), [removeFrom])

  const addTransaction = useCallback(
    (t: Omit<Transaction, 'id'> & { id?: string }) => {
      const full = { ...t, id: t.id ?? newId() }
      return addTo('transactions', 'Transactions', full, transactionToRow(full))
    },
    [addTo],
  )
  const removeTransaction = useCallback((id: string) => removeFrom('transactions', 'Transactions', id), [removeFrom])

  /** Change an entry in place (same id, so an automatic monthly entry is never added again): shown at once, rolled back if Sheets refuses. */
  const updateTransaction = useCallback(
    async (t: Transaction) => {
      let before: Transaction | undefined
      setData((d) => {
        before = d.transactions.find((x) => x.id === t.id)
        return { ...d, transactions: d.transactions.map((x) => (x.id === t.id ? t : x)) }
      })
      try {
        await write('update', { sheet: 'Transactions', row: transactionToRow(t) })
      } catch {
        if (before) {
          const old = before
          setData((d) => ({ ...d, transactions: d.transactions.map((x) => (x.id === old.id ? old : x)) }))
        }
      }
    },
    [write],
  )

  // Settings change as you type: save them to the sheet once you pause.
  const pending = useRef<Record<string, unknown>>({})
  const timer = useRef<number | undefined>(undefined)
  const queueSettings = useCallback(
    (prefix: string, patch: object) => {
      if (!sheets) return
      for (const [k, v] of Object.entries(patch)) pending.current[`${prefix}.${k}`] = v
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        const values = pending.current
        pending.current = {}
        write('setSettings', { values }).catch(() => {})
      }, 900)
    },
    [sheets, write],
  )

  const updateAsbSettings = useCallback(
    (patch: Partial<AsbSettings>) => {
      setData((d) => ({ ...d, asbSettings: { ...d.asbSettings, ...patch } }))
      queueSettings('asb', patch)
    },
    [queueSettings],
  )

  const updateBudget = useCallback(
    (patch: Partial<BudgetSettings>) => {
      setData((d) => ({ ...d, budget: { ...d.budget, ...patch } }))
      queueSettings('budget', patch)
    },
    [queueSettings],
  )

  const hiddenIds = useMemo(() => new Set(data.budget.hidden.split(',').filter(Boolean)), [data.budget.hidden])
  const setHidden = useCallback(
    (id: string, hide: boolean) => {
      const next = new Set(hiddenIds)
      if (hide) next.add(id)
      else next.delete(id)
      // Ids of entries since deleted are dropped on the way.
      const live = new Set(data.transactions.map((t) => t.id))
      updateBudget({ hidden: [...next].filter((x) => live.has(x)).join(',') })
    },
    [hiddenIds, data.transactions, updateBudget],
  )
  const unhideAll = useCallback(() => updateBudget({ hidden: '' }), [updateBudget])

  // Categories: shown at once; saved to the sheet once you stop typing (per category).
  const catTimers = useRef(new Map<string, number>())
  const colorMap = useMemo(() => new Map(data.budget.colors.split(',').filter(Boolean).map((p) => [p.slice(0, p.lastIndexOf(':')), p.slice(p.lastIndexOf(':') + 1)] as const)), [data.budget.colors])
  const saveCategory = useCallback(
    (withColor: Category) => {
      const { color, ...c } = withColor
      if ((color || '') !== (colorMap.get(c.id) || '')) {
        const next = new Map(colorMap)
        if (color) next.set(c.id, color)
        else next.delete(c.id)
        const live = new Set([...data.categories.map((x) => x.id), c.id])
        updateBudget({ colors: [...next].filter(([id]) => live.has(id)).map(([id, col]) => `${id}:${col}`).join(',') })
      }
      setData((d) => {
        const exists = d.categories.some((x) => x.id === c.id)
        return { ...d, categories: exists ? d.categories.map((x) => (x.id === c.id ? c : x)) : [...d.categories, c] }
      })
      if (!sheets) return
      clearTimeout(catTimers.current.get(c.id))
      catTimers.current.set(
        c.id,
        window.setTimeout(() => {
          catTimers.current.delete(c.id)
          write('update', { sheet: 'Categories', row: categoryToRow(c) }).catch(() => {})
        }, 700),
      )
    },
    [sheets, write, colorMap, data.categories, updateBudget],
  )

  const removeCategory = useCallback(
    async (id: string) => {
      clearTimeout(catTimers.current.get(id))
      setData((d) => ({ ...d, categories: d.categories.filter((c) => c.id !== id) }))
      await write('remove', { sheet: 'Categories', id }).catch(() => {})
    },
    [write],
  )

  // Monthly amounts set to record automatically: add any that are due (once; their ids are fixed).
  const autoAdded = useRef(new Set<string>())
  useEffect(() => {
    if (status === 'loading') return
    for (const t of missingAutoEntries(data.categories, data.transactions, data.budget.startDay)) {
      if (autoAdded.current.has(t.id)) continue
      autoAdded.current.add(t.id)
      void addTransaction(t)
    }
  }, [data.categories, data.transactions, data.budget.startDay, status, addTransaction])

  const connect = useCallback(async (cfg: SheetsConfig) => {
    // Check it answers before keeping it.
    await callSheets(cfg, 'ping')
    saveSheetsConfig(cfg)
    setSheets(cfg)
  }, [])

  const disconnect = useCallback(() => {
    saveSheetsConfig(null)
    setSheets(null)
    setStatus('local')
  }, [])

  const reload = useCallback(async () => {
    if (sheets) await pull(sheets).catch(fail)
  }, [sheets, pull, fail])

  // Formatting helpers read these; set before this render reaches the pages.
  setDisplayPrefs(data.budget)

  // Categories carry the colour you picked for them.
  const shown = useMemo<AppData>(
    () => (colorMap.size ? { ...data, categories: data.categories.map((c) => (colorMap.has(c.id) ? { ...c, color: colorMap.get(c.id) } : c)) } : data),
    [data, colorMap],
  )
  const value = useMemo<Store>(
    () => ({ data: shown, status, sheets, addAsbEntry, removeAsbEntry, updateAsbSettings, addTransaction, removeTransaction, updateTransaction, updateBudget, hiddenIds, setHidden, unhideAll, saveCategory, removeCategory, connect, disconnect, reload }),
    [shown, status, sheets, addAsbEntry, removeAsbEntry, updateAsbSettings, addTransaction, removeTransaction, updateTransaction, updateBudget, hiddenIds, setHidden, unhideAll, saveCategory, removeCategory, connect, disconnect, reload],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside <DataProvider>')
  return store
}
