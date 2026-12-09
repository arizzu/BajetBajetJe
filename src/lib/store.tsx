import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { toast } from '@/components/liquid-glass/glass-toast'
import { DEFAULT_ASB_SETTINGS, type AsbSettings, type LedgerEntry } from './asb'
import { callSheets, loadSheetsConfig, saveSheetsConfig, type SheetsConfig } from './sheets'

/**
 * App data. Google Sheets is the source of truth when connected; a copy is kept in
 * localStorage so the app opens instantly and works before you connect a sheet.
 */
export interface AppData {
  asbLedger: LedgerEntry[]
  asbSettings: AsbSettings
}

type Status = 'local' | 'loading' | 'synced' | 'saving' | 'error'

interface Store {
  data: AppData
  status: Status
  sheets: SheetsConfig | null
  addAsbEntry: (entry: Omit<LedgerEntry, 'id'>) => Promise<void>
  removeAsbEntry: (id: string) => Promise<void>
  updateAsbSettings: (patch: Partial<AsbSettings>) => void
  connect: (cfg: SheetsConfig) => Promise<void>
  disconnect: () => void
  reload: () => Promise<void>
}

const CACHE = 'bbj.data'
const EMPTY: AppData = { asbLedger: [], asbSettings: DEFAULT_ASB_SETTINGS }

function readCache(): AppData {
  try {
    const raw = localStorage.getItem(CACHE)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as Partial<AppData>
    return { asbLedger: parsed.asbLedger ?? [], asbSettings: { ...DEFAULT_ASB_SETTINGS, ...parsed.asbSettings } }
  } catch {
    return EMPTY
  }
}

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

/** Sheets stores everything as cells: bring numbers and booleans back to their types. */
function settingsFromSheet(values: Record<string, unknown>): AsbSettings {
  const out = { ...DEFAULT_ASB_SETTINGS }
  for (const key of Object.keys(out) as (keyof AsbSettings)[]) {
    const raw = values[`asb.${key}`]
    if (raw === undefined || raw === '') continue
    const def = DEFAULT_ASB_SETTINGS[key]
    ;(out as Record<string, unknown>)[key] = typeof def === 'boolean' ? raw === true || raw === 'TRUE' || raw === 'true' : Number(raw)
  }
  return out
}

function ledgerFromSheet(rows: Record<string, unknown>[]): LedgerEntry[] {
  return rows
    .filter((r) => r.id)
    .map((r) => ({
      id: String(r.id),
      date: String(r.date).slice(0, 10),
      type: String(r.type) as LedgerEntry['type'],
      amount: Number(r.amount) || 0,
      note: r.note ? String(r.note) : undefined,
    }))
}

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
    const res = await callSheets<{ asbLedger: Record<string, unknown>[]; settings: Record<string, unknown> }>(cfg, 'getAll')
    setData({ asbLedger: ledgerFromSheet(res.asbLedger), asbSettings: settingsFromSheet(res.settings) })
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

  const addAsbEntry = useCallback(
    async (entry: Omit<LedgerEntry, 'id'>) => {
      const full = { ...entry, id: newId() }
      setData((d) => ({ ...d, asbLedger: [...d.asbLedger, full] }))
      try {
        await write('append', { sheet: 'ASB', row: { ...full, note: full.note ?? '' } })
      } catch {
        setData((d) => ({ ...d, asbLedger: d.asbLedger.filter((e) => e.id !== full.id) }))
      }
    },
    [write],
  )

  const removeAsbEntry = useCallback(
    async (id: string) => {
      let removed: LedgerEntry | undefined
      setData((d) => {
        removed = d.asbLedger.find((e) => e.id === id)
        return { ...d, asbLedger: d.asbLedger.filter((e) => e.id !== id) }
      })
      try {
        await write('remove', { sheet: 'ASB', id })
      } catch {
        if (removed) setData((d) => ({ ...d, asbLedger: [...d.asbLedger, removed!] }))
      }
    },
    [write],
  )

  // Settings change as you type: save them to the sheet once you pause.
  const pending = useRef<Record<string, unknown>>({})
  const timer = useRef<number | undefined>(undefined)
  const updateAsbSettings = useCallback(
    (patch: Partial<AsbSettings>) => {
      setData((d) => ({ ...d, asbSettings: { ...d.asbSettings, ...patch } }))
      if (!sheets) return
      for (const [k, v] of Object.entries(patch)) pending.current[`asb.${k}`] = v
      clearTimeout(timer.current)
      timer.current = window.setTimeout(() => {
        const values = pending.current
        pending.current = {}
        write('setSettings', { values }).catch(() => {})
      }, 900)
    },
    [sheets, write],
  )

  const connect = useCallback(
    async (cfg: SheetsConfig) => {
      // Check it answers before keeping it.
      await callSheets(cfg, 'ping')
      saveSheetsConfig(cfg)
      setSheets(cfg)
    },
    [],
  )

  const disconnect = useCallback(() => {
    saveSheetsConfig(null)
    setSheets(null)
    setStatus('local')
  }, [])

  const reload = useCallback(async () => {
    if (sheets) await pull(sheets).catch(fail)
  }, [sheets, pull, fail])

  const value = useMemo<Store>(
    () => ({ data, status, sheets, addAsbEntry, removeAsbEntry, updateAsbSettings, connect, disconnect, reload }),
    [data, status, sheets, addAsbEntry, removeAsbEntry, updateAsbSettings, connect, disconnect, reload],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore must be used inside <DataProvider>')
  return store
}
