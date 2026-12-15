import NumberFlow from '@number-flow/react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon, ArrowDown01Icon, Delete02Icon, PencilEdit02Icon } from '@hugeicons/core-free-icons'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { useKept } from '@/lib/useKept'

import { AddTransactionDialog } from '@/components/AddTransaction'
import { Calendar } from '@/components/Calendar'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { Switch } from '@/components/Toggle'
import { createConfirm, createDialogController, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { PageHeader, Panel, SPRING } from '@/components/ui'
import { isoDate, money, MYR_FORMAT, prettyDate, prettyTime } from '@/lib/format'
import { applyFilter, buildItems, groupByDay, totalsOf, type DateMode, type HistoryFilter, type HistoryItem, type ItemKind } from '@/lib/history'
import { useStore } from '@/lib/store'
import { catColor, type Transaction } from '@/lib/budget'

const PAGE = 10

const KINDS: { kind: ItemKind; label: string; color: string }[] = [
  { kind: 'expense', label: 'Expenses', color: '#e76624' },
  { kind: 'saving', label: 'Savings', color: '#0aac23' },
  { kind: 'income', label: 'Income', color: '#64d2ff' },
  { kind: 'asb', label: 'ASB', color: '#338ced' },
]

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
function dayHeading(date: string) {
  const today = isoDate()
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (date === today) return 'Today'
  if (date === isoDate(y)) return 'Yesterday'
  const [yy, mm, dd] = date.split('-').map(Number)
  return `${WEEKDAY[new Date(yy, mm - 1, dd).getDay()]}, ${prettyDate(date)}`
}

/** "9 Dec 2026 – 15 Dec 2026, 12:00–14:00" */
function describe(f: HistoryFilter) {
  if (f.mode === 'all') return 'All time'
  if (!f.from) return f.mode === 'date' ? 'Pick a date' : 'Pick the first day (showing all until then)'
  let dates = prettyDate(f.from)
  if (f.mode === 'range') dates = f.to ? `${prettyDate(f.from < f.to ? f.from : f.to)} – ${prettyDate(f.from < f.to ? f.to : f.from)}` : `${prettyDate(f.from)} – pick an end date`
  return f.wholeDay ? `${dates}, whole day` : `${dates}, ${prettyTime(f.timeFrom)}–${prettyTime(f.timeTo)}${f.mode === 'range' ? ' each day' : ''}`
}

export function HistoryPage() {
  const { data, removeTransaction, removeAsbEntry, hiddenIds } = useStore()
  // Filter and how many are shown are kept when you visit another page and come back (until a refresh).
  const [filter, setFilter] = useKept<HistoryFilter>('history.filter', { mode: 'all', from: null, to: null, wholeDay: true, timeFrom: '00:00', timeTo: '23:59', kinds: ['expense', 'saving', 'income', 'asb'], catsOff: [] })
  const [shown, setShown] = useKept('history.shown', PAGE)
  const [catsOpen, setCatsOpen] = useKept('history.catsOpen', false)
  const [addDialog] = useState(() => createDialogController())
  const [editDialog] = useState(() => createDialogController())
  const [editing, setEditing] = useState<Transaction | null>(null)
  const [confirm] = useState(() => createConfirm())

  const set = (patch: Partial<HistoryFilter>) => setFilter((f) => ({ ...f, ...patch }))
  // A new filter starts again from the first ten.
  const firstFilter = useRef(filter)
  useEffect(() => {
    if (filter !== firstFilter.current) setShown(PAGE)
  }, [filter, setShown])

  const catsOff = filter.catsOff ?? []
  // Categories of the kinds switched on, in your own order.
  const cats = data.categories.filter((c) => filter.kinds.includes(c.kind))
  const offCount = cats.filter((c) => catsOff.includes(c.id)).length
  const all = useMemo(() => buildItems(data.transactions, data.categories, data.asbLedger, hiddenIds), [data.transactions, data.categories, data.asbLedger, hiddenIds])
  const marked = useMemo(() => new Set(all.map((i) => i.date)), [all])
  const matches = useMemo(() => applyFilter(all, filter), [all, filter])
  const totals = totalsOf(matches)
  const page = matches.slice(0, shown)
  const groups = groupByDay(page)

  const setMode = (mode: DateMode) => {
    if (mode === 'date') set({ mode, from: filter.from ?? isoDate(), to: null })
    else if (mode === 'range') set({ mode, from: null, to: null })
    else set({ mode })
  }

  const remove = async (it: { id: string; source: HistoryItem['source'] }) => {
    if (!(await confirm())) return
    await (it.source === 'asb' ? removeAsbEntry(it.id) : removeTransaction(it.id))
    toast('Deleted')
  }

  const edit = (it: HistoryItem) => {
    const t = data.transactions.find((x) => x.id === it.id)
    if (!t) return
    setEditing(t)
    void editDialog.open()
  }

  return (
    <>
      <PageHeader
        title="History"
        subtitle="Every expense, saving and ASB entry"
        action={
          <GlassButton material="tinted" className="bg-ios-blue text-white" icon={<HugeiconsIcon icon={Add01Icon} />} iconPosition="start" onClick={() => void addDialog.open()}>
            Add
          </GlassButton>
        }
      />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
        {/* ── Filters ── */}
        <Panel className="lg:sticky lg:top-5">
          <GlassTabs
            aria-label="Dates"
            value={filter.mode}
            onValueChange={(v: string) => setMode(v as DateMode)}
            options={[
              { value: 'all', label: 'All time' },
              { value: 'date', label: 'Date' },
              { value: 'range', label: 'Range' },
            ]}
          />

          <AnimatePresence initial={false}>
            {filter.mode !== 'all' && (
              <motion.div key="when" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="overflow-hidden">
                <div className="pt-4">
                  <Calendar mode={filter.mode === 'range' ? 'range' : 'date'} from={filter.from} to={filter.to} onChange={(from, to) => set({ from, to })} marked={marked} />
                  {filter.mode === 'range' && (
                    <p className="mt-1 text-center text-xs text-ios-label2">{!filter.from ? 'Tap the first day' : !filter.to ? 'Now tap the last day' : 'Tap any day to start a new range'}</p>
                  )}
                  <div className="mt-4 border-t border-white/8 pt-4 [&>div]:w-full [&>div]:justify-between">
                    <Switch label="Whole day" description={filter.wholeDay ? 'Any time of day' : 'Only between two times'} checked={filter.wholeDay} onChange={(wholeDay: boolean) => set({ wholeDay })} labelSide="left" color="#30d158" />
                  </div>
                  <AnimatePresence initial={false}>
                    {!filter.wholeDay && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="overflow-hidden">
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 pt-3">
                          <label className="flex min-w-0 flex-col gap-1.5">
                            <span className="px-1 text-[13px] font-medium text-ios-label2">From</span>
                            <GlassInput material="tinted" className="w-full bg-ios-raised" type="time" value={filter.timeFrom} clearable={false} onValueChange={(v: string) => v && set({ timeFrom: v })} />
                          </label>
                          <label className="flex min-w-0 flex-col gap-1.5">
                            <span className="px-1 text-[13px] font-medium text-ios-label2">To</span>
                            <GlassInput material="tinted" className="w-full bg-ios-raised" type="time" value={filter.timeTo} clearable={false} onValueChange={(v: string) => v && set({ timeTo: v })} />
                          </label>
                        </div>
                        {filter.mode === 'range' && <p className="mt-2 px-1 text-xs text-ios-label2">Applies to every day in the range. ASB entries have no time, so they're hidden.</p>}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* What to show */}
          <div className="mt-4 flex flex-wrap gap-2 border-t border-white/8 pt-4" role="group" aria-label="Show">
            {KINDS.map(({ kind, label, color }) => {
              const on = filter.kinds.includes(kind)
              return <FilterChip key={kind} on={on} label={label} color={color} onClick={() => set({ kinds: on ? filter.kinds.filter((k) => k !== kind) : [...filter.kinds, kind] })} />
            })}
          </div>

          {/* Each category of the kinds shown */}
          {cats.length > 0 && (
            <div className="mt-4 border-t border-white/8 pt-4">
              <div className="flex h-6 items-center justify-between px-1">
                <button type="button" aria-expanded={catsOpen} onClick={() => setCatsOpen((o) => !o)} className="flex cursor-pointer items-center gap-1 text-xs font-medium text-ios-label2">
                  Categories
                  {offCount > 0 && <span className="opacity-70">· {offCount} hidden</span>}
                  <motion.span initial={false} animate={{ rotate: catsOpen ? 180 : 0 }} transition={SPRING} className="flex">
                    <HugeiconsIcon icon={ArrowDown01Icon} className="size-3.5" />
                  </motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {offCount > 0 && (
                    <motion.button key="all" type="button" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={SPRING} onClick={() => set({ catsOff: [] })} className="cursor-pointer text-xs font-medium text-ios-blue">
                      Show all
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
              <AnimatePresence initial={false}>
                {catsOpen && (
                  <motion.div key="cats" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="overflow-hidden">
                    <div className="flex flex-wrap gap-2 pt-2" role="group" aria-label="Categories">
                      {cats.map((c) => {
                        const on = !catsOff.includes(c.id)
                        return <FilterChip key={c.id} on={on} label={c.name} color={catColor(c)} onClick={() => set({ catsOff: on ? [...catsOff, c.id] : catsOff.filter((id) => id !== c.id) })} />
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </Panel>

        {/* ── Results ── */}
        <div className="grid min-w-0 grid-cols-1 gap-3">
          <Panel>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.p key={describe(filter)} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={SPRING} className="text-[15px] font-semibold">
                {describe(filter)}
              </motion.p>
            </AnimatePresence>
            <p className="text-[13px] text-ios-label2">
              <NumberFlow value={matches.length} /> {matches.length === 1 ? 'entry' : 'entries'}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Spent" value={totals.spent} />
              <Stat label="Saved" value={totals.saved} className="text-ios-green" />
              <Stat label="Income" value={totals.income} className="text-[#64d2ff]" />
              <Stat label="ASB in" value={totals.asb} className="text-series-1" />
            </div>
          </Panel>

          {matches.length === 0 ? (
            <Panel>
              <p className="text-sm text-ios-label2">
                {all.length === 0 ? 'Nothing recorded yet. Press Add to put in your first expense.' : 'Nothing matches these dates and filters.'}
              </p>
            </Panel>
          ) : (
            <Panel className="!py-2">
              <AnimatePresence initial={false}>
                {groups.map((g) => (
                  <motion.section key={g.date} layout="position" transition={SPRING} className="border-b border-white/6 py-2 last:border-0">
                    <div className="flex items-baseline justify-between px-1 pt-1 pb-1">
                      <h3 className="text-[13px] font-semibold text-ios-label2">{dayHeading(g.date)}</h3>
                      {g.spent > 0 && <span className="text-xs text-ios-label2 tnum">Spent {money(g.spent)}</span>}
                    </div>
                    <ul>
                      <AnimatePresence initial={false}>
                        {g.items.map((it) => (
                          <motion.li
                            key={it.id}
                            layout="position"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={SPRING}
                            className="overflow-hidden"
                          >
                            <div className="group flex items-center gap-3 py-2">
                              {/* A hidden entry is greyed out (its pencil stays clear, to bring it back). */}
                              <span className={`size-2.5 shrink-0 rounded-full transition-opacity ${it.hidden ? 'opacity-35' : ''}`} style={{ background: it.color }} />
                              <div className={`min-w-0 flex-1 transition-opacity ${it.hidden ? 'opacity-45' : ''}`}>
                                <p className="truncate text-[15px]">{it.title}</p>
                                <p className="truncate text-xs text-ios-label2">
                                  {it.hidden && 'Hidden · '}
                                  {it.subtitle}
                                  {it.time && ` · ${prettyTime(it.time)}`}
                                </p>
                              </div>
                              <span className={`text-[15px] font-semibold tnum transition-opacity ${it.hidden ? 'line-through opacity-45' : ''} ${it.kind === 'saving' ? 'text-ios-green' : it.kind === 'income' ? 'text-[#64d2ff]' : it.kind === 'asb' ? 'text-series-1' : ''}`}>
                                {it.sign}
                                {money(it.amount)}
                              </span>
                              {it.source === 'transaction' && (
                                <button
                                  type="button"
                                  aria-label={`Edit ${it.title}, ${money(it.amount)}`}
                                  onClick={() => edit(it)}
                                  className="grid size-8 cursor-pointer place-items-center rounded-full text-ios-label2 transition-colors hover:bg-white/8 hover:text-white"
                                >
                                  <HugeiconsIcon icon={PencilEdit02Icon} className="size-4" />
                                </button>
                              )}
                              {/* Entries have Delete in their edit dialog; ASB entries have none, so theirs stays here. */}
                              {it.source === 'asb' && (
                                <button
                                  type="button"
                                  aria-label={`Delete ${it.title}, ${money(it.amount)}`}
                                  onClick={() => void remove(it)}
                                  className="grid size-8 cursor-pointer place-items-center rounded-full text-ios-label2 transition-colors hover:bg-white/8 hover:text-ios-red"
                                >
                                  <HugeiconsIcon icon={Delete02Icon} className="size-4" />
                                </button>
                              )}
                            </div>
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  </motion.section>
                ))}
              </AnimatePresence>
            </Panel>
          )}

          {matches.length > 0 && (
            <div className="flex flex-col items-center gap-2 pt-1">
              <p className="text-xs text-ios-label2 tnum">
                Showing {Math.min(shown, matches.length)} of {matches.length}
              </p>
              {shown < matches.length && (
                <GlassButton material="tinted" className="bg-ios-panel text-white" onClick={() => setShown((n) => n + PAGE)}>
                  Load {Math.min(PAGE, matches.length - shown)} more
                </GlassButton>
              )}
            </div>
          )}
        </div>
      </div>

      <AddTransactionDialog controller={addDialog} />
      <AddTransactionDialog controller={editDialog} entry={editing} onDelete={(t) => void remove({ id: t.id, source: 'transaction' })} />
      <GlassDialog alert controller={confirm.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Delete this entry?</GlassDialogTitle>
          <GlassDialogDescription>It is removed from your Google Sheet too.</GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose variant="destructive" value="confirm">
              Delete
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </>
  )
}

function Stat({ label, value, className = '' }: { label: string; value: number; className?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-ios-label2">{label}</p>
      <p className={`truncate text-[17px] font-semibold tnum ${className}`}>
        <NumberFlow value={value} format={MYR_FORMAT} locales="en-MY" />
      </p>
    </div>
  )
}

function FilterChip({ on, label, color, onClick }: { on: boolean; label: string; color: string; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      aria-pressed={on}
      whileTap={{ scale: 0.92 }}
      initial={false}
      animate={{ backgroundColor: on ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.04)', opacity: on ? 1 : 0.55 }}
      transition={SPRING}
      onClick={onClick}
      className="flex h-9 cursor-pointer items-center gap-2 rounded-full px-3.5 text-[14px] font-medium"
    >
      <span className="size-2 rounded-full" style={{ background: color }} />
      {label}
    </motion.button>
  )
}
