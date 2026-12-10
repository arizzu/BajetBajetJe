import NumberFlow from '@number-flow/react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, ChartIncreaseIcon } from '@hugeicons/core-free-icons'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'

import { useKept } from '@/lib/useKept'

import { AddTransactionDialog } from '@/components/AddTransaction'
import { CategoryBars, DonutChart, SliceList, TrendChart, type Slice, type TrendPoint } from '@/components/BudgetCharts'
import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { createDialogController } from '@/components/liquid-glass/glass-dialog'
import { GlassDateReel } from '@/components/liquid-glass/glass-date-reel'
import { PageHeader, Panel, PanelTitle, SPRING, SyncBadge } from '@/components/ui'
import { ledgerBalance } from '@/lib/asb'
import { moneyLeft, periodFor, slotColor, summary, totalsByCategory } from '@/lib/budget'
import { money, MYR_FORMAT, prettyDate, prettyTime } from '@/lib/format'
import { useStore } from '@/lib/store'

type View = 'pie' | 'bars'
type Kind = 'expense' | 'all'

export function HomePage() {
  const { data, hiddenIds } = useStore()
  // Kept when you visit another page and come back (until a refresh).
  const [offset, setOffset] = useKept('home.offset', 0)
  const [view, setView] = useKept<View>('home.view', 'pie')
  const [kind, setKind] = useKept<Kind>('home.kind', 'expense')
  const [addDialog] = useState(() => createDialogController())
  // The month wheel under the pill; `wheel` counts openings, so each starts at the month shown.
  const [picking, setPicking] = useState(false)
  const [wheel, setWheel] = useState(0)

  // Hidden entries count nowhere on Home.
  const entries = useMemo(() => data.transactions.filter((t) => !hiddenIds.has(t.id)), [data.transactions, hiddenIds])
  const period = useMemo(() => periodFor(data.budget.startDay, offset), [data.budget.startDay, offset])
  const thisMonth = periodFor(data.budget.startDay, 0).month
  // A budget month picked on the wheel by the calendar month it is named after: never one still to come.
  const jumpTo = (ym: string) => {
    const diff = (Number(ym.slice(0, 4)) - Number(thisMonth.slice(0, 4))) * 12 + Number(ym.slice(5, 7)) - Number(thisMonth.slice(5, 7))
    setOffset(Math.min(0, diff))
  }
  const totals = useMemo(() => totalsByCategory(entries, data.categories, data.budget.startDay, period), [entries, data.categories, data.budget.startDay, period])
  const sum = summary(totals)
  const left = moneyLeft(entries, data.categories, data.budget.startDay, period, sum.spent, sum.saved)
  // How far through the budget month today is (shown for the current month only).
  const elapsed = offset === 0 ? (Date.now() - new Date(`${period.start}T00:00:00`).getTime()) / (new Date(`${period.end}T24:00:00`).getTime() - new Date(`${period.start}T00:00:00`).getTime()) : null

  const slices: Slice[] = totals
    .filter((t) => t.category.kind === 'expense' || (kind === 'all' && t.category.kind === 'saving'))
    .map((t) => ({ id: t.category.id, name: t.category.name, color: slotColor(t.category.slot), value: t.total, limit: t.category.fixed || undefined }))

  // The six budget months up to the one shown.
  const trend: TrendPoint[] = useMemo(() => {
    const saving = data.categories.find((c) => c.kind === 'saving')
    return Array.from({ length: 6 }, (_, i) => {
      const p = periodFor(data.budget.startDay, offset - 5 + i)
      const t = totalsByCategory(entries, data.categories, data.budget.startDay, p)
      return {
        label: p.short,
        expenses: t.filter((x) => x.category.kind === 'expense').map((x) => ({ id: x.category.id, color: slotColor(x.category.slot), value: x.total })),
        saved: t.filter((x) => x.category.kind === 'saving').reduce((s, x) => s + x.total, 0),
        savedColor: saving ? slotColor(saving.slot) : '#0aac23',
      }
    })
  }, [entries, data.categories, data.budget.startDay, offset])

  const recent = useMemo(
    () =>
      entries
        .filter((t) => t.date >= period.start && t.date <= period.end)
        .sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
        .slice(0, 5),
    [entries, period],
  )
  const catById = new Map(data.categories.map((c) => [c.id, c]))

  return (
    <>
      <PageHeader
        title="BajetBajetJe"
        subtitle={<SyncBadge />}
        action={
          <GlassButton material="tinted" className="bg-ios-blue text-white" icon={<HugeiconsIcon icon={Add01Icon} />} iconPosition="start" onClick={() => void addDialog.open()}>
            Add
          </GlassButton>
        }
      />

      {/* The budget month, and stepping through past ones. */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <GlassButton material="tinted" className="w-10 !px-0 bg-ios-panel text-white" aria-label="Previous month" icon={<HugeiconsIcon icon={ArrowLeft01Icon} />} onClick={() => {
            setOffset((o) => o - 1)
            setWheel((n) => n + 1)
          }} />
        {/* The iOS date pill: tap it for a month and year wheel. */}
        <div className="flex min-w-0 flex-1 flex-col items-center">
          <motion.button
            type="button"
            aria-label={`${period.label}, ${picking ? 'close the month picker' : 'pick a month'}`}
            aria-expanded={picking}
            onClick={() => {
              if (!picking) setWheel((n) => n + 1)
              setPicking((p) => !p)
            }}
            whileTap={{ scale: 0.95 }}
            transition={SPRING}
            className={`flex h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-full px-4 transition-colors ${picking ? 'bg-ios-blue/20 text-ios-blue' : 'bg-white/10 hover:bg-white/14'}`}
          >
            <span className="relative h-6 min-w-0 overflow-hidden">
              <span className="invisible block truncate text-[17px] font-semibold">{period.label}</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={period.start} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={SPRING} className="absolute inset-0 truncate text-center text-[17px] font-semibold">
                  {period.label}
                </motion.span>
              </AnimatePresence>
            </span>
            <motion.span initial={false} animate={{ rotate: picking ? 180 : 0 }} transition={SPRING} className="grid shrink-0 place-items-center">
              <HugeiconsIcon icon={ArrowDown01Icon} className="size-4" />
            </motion.span>
          </motion.button>
          {data.budget.startDay !== 1 && <span className="mt-0.5 text-[11px] text-ios-label2">Budget month starts on day {data.budget.startDay}</span>}
        </div>
        <GlassButton material="tinted" className="w-10 !px-0 bg-ios-panel text-white" aria-label="Next month" icon={<HugeiconsIcon icon={ArrowRight01Icon} />} disabled={offset >= 0} onClick={() => {
            setOffset((o) => Math.min(0, o + 1))
            setWheel((n) => n + 1)
          }} />
      </div>
      <AnimatePresence initial={false}>
        {picking && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="overflow-hidden">
            <Panel className="mb-3 flex flex-col items-center gap-2">
              <p className="text-xs text-ios-label2">Each budget month is named after the month it mostly covers.</p>
              {/* The kit's date wheel with its day reel hidden: month and year only. */}
              <GlassDateReel
                key={wheel}
                mode="date"
                intro={false}
                locale="en-GB"
                min="2000-01-01"
                max={`${thisMonth}-28`}
                aria-label="Budget month"
                defaultValue={`${period.month}-01`}
                onValueChange={(v: string | null) => v && jumpTo(v.slice(0, 7))}
                className="[&_[data-reel=day]]:hidden"
              />
              {offset !== 0 && (
                <GlassButton
                  material="tinted"
                  className="bg-ios-raised text-ios-blue"
                  onClick={() => {
                    setOffset(0)
                    setWheel((n) => n + 1)
                  }}
                >
                  This month
                </GlassButton>
              )}
            </Panel>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
        <div className="grid min-w-0 grid-cols-1 gap-3">
          {left.income > 0 && <LeftToSpend {...left} spent={sum.spent} saved={sum.saved} elapsed={elapsed} />}

          {/* Spent and saved this month */}
          <div className="grid grid-cols-2 gap-3">
            <Total label="Spent" value={sum.spent} planned={sum.plannedSpend} />
            <Total label="Saved" value={sum.saved} planned={sum.plannedSave} accent />
          </div>

          <Panel>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <GlassTabs
                aria-label="Chart"
                value={view}
                onValueChange={(v: string) => setView(v as View)}
                options={[
                  { value: 'pie', label: 'Pie' },
                  { value: 'bars', label: 'Bars' },
                ]}
              />
              <GlassTabs
                aria-label="Show"
                value={kind}
                onValueChange={(v: string) => setKind(v as Kind)}
                options={[
                  { value: 'expense', label: 'Expenses' },
                  { value: 'all', label: '+ Savings' },
                ]}
              />
            </div>
            {/* Switching chart type only fades; the chart's own springs do the moving. */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={view} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
                {view === 'pie' ? (
                  <div className="grid items-center gap-5 md:grid-cols-[auto_minmax(0,1fr)] lg:grid-cols-1 xl:grid-cols-[auto_minmax(0,1fr)]">
                    <DonutChart slices={slices} caption={kind === 'all' ? 'Spent + saved' : 'Spent'} />
                    <SliceList slices={slices} />
                  </div>
                ) : (
                  <CategoryBars slices={slices} />
                )}
              </motion.div>
            </AnimatePresence>
            {sum.spent === 0 && sum.saved === 0 && (
              <p className="mt-4 rounded-2xl bg-ios-raised p-3.5 text-sm text-ios-label2">Nothing recorded for {period.label} yet. Press Add to put in your first expense.</p>
            )}
          </Panel>
        </div>

        <div className="grid min-w-0 grid-cols-1 gap-3">
          <Panel>
            <PanelTitle>Last 6 months</PanelTitle>
            <p className="mb-1.5 text-xs text-ios-label2">Each month: spending stacked by category, savings beside it.</p>
            <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ios-label2">
              {data.categories.filter((c) => c.kind !== 'income').map((c) => (
                <span key={c.id} className="inline-flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm" style={{ background: slotColor(c.slot) }} />
                  {c.name}
                </span>
              ))}
            </div>
            <TrendChart points={trend} />
          </Panel>

          <Panel>
            <PanelTitle action={<a href="#/history" className="text-sm font-medium text-ios-blue">See all</a>}>Recent</PanelTitle>
            {recent.length === 0 ? (
              <p className="text-sm text-ios-label2">No transactions this month.</p>
            ) : (
              <ul className="divide-y divide-white/6">
                <AnimatePresence initial={false}>
                  {recent.map((t) => {
                    const c = catById.get(t.categoryId)
                    return (
                      <motion.li key={t.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={SPRING} className="overflow-hidden">
                        <div className="flex items-center gap-3 py-2.5">
                          <span className="size-2.5 shrink-0 rounded-full" style={{ background: c ? slotColor(c.slot) : '#8e8e93' }} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px]">{t.note || c?.name || 'Unknown'}</p>
                            <p className="text-xs text-ios-label2">
                              {c?.name} · {prettyDate(t.date)}, {prettyTime(t.time)}
                            </p>
                          </div>
                          <span className={`text-[15px] font-semibold tnum ${c?.kind === 'saving' ? 'text-ios-green' : c?.kind === 'income' ? 'text-[#64d2ff]' : ''}`}>
                            {c?.kind === 'income' && '+'}
                            {money(t.amount)}
                          </span>
                        </div>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
            )}
          </Panel>

          <Panel>
            <a href="#/investment" className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-full bg-series-1/15 text-series-1">
                <HugeiconsIcon icon={ChartIncreaseIcon} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-ios-label2">ASB balance</p>
                <p className="text-xl font-semibold tnum">
                  <NumberFlow value={ledgerBalance(data.asbLedger)} format={MYR_FORMAT} locales="en-MY" />
                </p>
              </div>
              <HugeiconsIcon icon={ArrowRight01Icon} className="size-5 text-ios-label2" />
            </a>
          </Panel>
        </div>
      </div>

      <AddTransactionDialog controller={addDialog} />
    </>
  )
}

function LeftToSpend({ income, received, pending, left, spent, saved, elapsed }: { income: number; received: number; pending: number; left: number; spent: number; saved: number; elapsed: number | null }) {
  const used = income > 0 ? (spent + saved) / income : 0
  const spentW = income > 0 ? Math.min(100, (spent / income) * 100) : 0
  const savedW = income > 0 ? Math.min(100 - spentW, (saved / income) * 100) : 0
  const ahead = elapsed !== null && used > elapsed + 0.05
  return (
    <Panel>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-ios-label2">Left to spend</p>
          <p className={`mt-1 truncate text-[34px] leading-tight font-bold tracking-tight tnum ${left < 0 ? 'text-ios-red' : ''}`}>
            <NumberFlow value={left} format={MYR_FORMAT} locales="en-MY" />
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[13px] text-ios-label2">Income</p>
          <p className="text-[17px] font-semibold tnum">
            <NumberFlow value={income} format={MYR_FORMAT} locales="en-MY" />
          </p>
        </div>
      </div>

      {/* Spent and saved as shares of the month's income; the tick is how far through the month today is. */}
      <div className="relative mt-3">
        <div className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-white/8">
          <motion.div className="h-full rounded-full bg-white/75" initial={false} animate={{ width: `${spentW}%` }} transition={SPRING} />
          <motion.div className="h-full rounded-full bg-ios-green" initial={false} animate={{ width: `${savedW}%` }} transition={SPRING} />
        </div>
        {elapsed !== null && (
          <motion.span aria-hidden className="absolute -top-1 h-4 w-0.5 rounded-full bg-ios-blue" initial={false} animate={{ left: `${Math.min(100, elapsed * 100)}%` }} transition={SPRING} />
        )}
      </div>

      <div className="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-0.5 text-xs text-ios-label2 tnum">
        <span>
          <span className="mr-1 inline-block size-2 rounded-full bg-white/75" />
          Spent {money(spent)}
          <span className="mr-1 ml-3 inline-block size-2 rounded-full bg-ios-green" />
          Saved {money(saved)}
        </span>
        {elapsed !== null && (
          <span className={ahead ? 'text-ios-red' : ''}>
            {Math.round(used * 100)}% used · {Math.round(elapsed * 100)}% of the month gone
          </span>
        )}
      </div>
      {pending > 0 && (
        <p className="mt-2 text-xs text-ios-label2 tnum">
          Includes {money(pending)} still to come{received > 0 ? ` (${money(received)} received)` : ''}.
        </p>
      )}
    </Panel>
  )
}

function Total({ label, value, planned, accent }: { label: string; value: number; planned: number; accent?: boolean }) {
  return (
    <Panel className="!p-4">
      <p className="text-[13px] font-medium text-ios-label2">{label}</p>
      <p className={`mt-1 truncate text-[26px] leading-tight font-bold tracking-tight tnum ${accent ? 'text-ios-green' : ''}`}>
        <NumberFlow value={value} format={MYR_FORMAT} locales="en-MY" />
      </p>
      {planned > 0 && (
        <>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/8">
            <motion.div className={`h-full rounded-full ${accent ? 'bg-ios-green' : value > planned ? 'bg-ios-red' : 'bg-white/70'}`} initial={false} animate={{ width: `${Math.min(100, (value / planned) * 100)}%` }} transition={SPRING} />
          </div>
          <p className="mt-1 text-xs text-ios-label2 tnum">of {money(planned)} planned</p>
        </>
      )}
    </Panel>
  )
}
