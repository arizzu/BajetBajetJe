import NumberFlow from '@number-flow/react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon, Coins01Icon, Delete02Icon, MoneyReceive01Icon, MoneySend01Icon, Target02Icon } from '@hugeicons/core-free-icons'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'

import { useKept } from '@/lib/useKept'

import { GlassButton, GlassTabs } from '@/components/liquid-glass'
import { Switch } from '@/components/Toggle'
import {
  createConfirm,
  createDialogController,
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { ProjectionChart } from '@/components/ProjectionChart'
import { NumberField, PageHeader, Panel, PanelTitle, Row, SPRING, SyncBadge } from '@/components/ui'
import { WhenFields } from '@/components/WhenFields'
import { ASB_HISTORY, ledgerDividends, ledgerPrincipal, project, RATE_PRESETS, type LedgerEntry, type LedgerType } from '@/lib/asb'
import { isoDate, money, monthName, MYR_FORMAT, MYR_FORMAT0, parseAmount, prettyDate } from '@/lib/format'
import { useStore } from '@/lib/store'

const YEAR_OPTIONS = [5, 10, 20, 30]

export function InvestmentPage() {
  const { data, updateAsbSettings: set } = useStore()
  const s = data.asbSettings
  const ledger = data.asbLedger

  const p = useMemo(() => project(ledger, s), [ledger, s])
  const thisYear = p.rows[0]
  const presetId = RATE_PRESETS.find((r) => r.rate === s.rate)?.id ?? 'custom'

  return (
    <>
      <PageHeader title="ASB" subtitle="Amanah Saham Bumiputera" action={<SyncBadge />} />

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] lg:items-start">
        {/* ── Left: where you are, and the plan ─────────────────────────────── */}
        <div className="grid min-w-0 grid-cols-1 gap-3">
          <Panel>
            <p className="text-[13px] font-medium text-ios-label2">Balance now</p>
            <p className="mt-1 text-[40px] leading-none font-bold tracking-tight tnum">
              <NumberFlow value={p.balanceNow} format={MYR_FORMAT} locales="en-MY" />
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <MiniStat label="You put in" value={ledgerPrincipal(ledger)} />
              <MiniStat label="Dividends so far" value={ledgerDividends(ledger)} />
            </div>
            <div className="mt-4 rounded-2xl bg-ios-raised p-3.5">
              <p className="text-[13px] text-ios-label2">
                {thisYear.year} dividend, credited about 1 Jan {thisYear.year + 1}
              </p>
              <p className="mt-0.5 text-2xl font-semibold text-series-2 tnum">
                ≈ <NumberFlow value={thisYear.dividend} format={MYR_FORMAT} locales="en-MY" />
              </p>
              <p className="mt-1 text-xs text-ios-label2">At {s.rate}% on your average minimum monthly balance this year.</p>
            </div>
          </Panel>

          <Panel>
            <PanelTitle>Your plan</PanelTitle>
            <div className="grid gap-4">
              <NumberField label="Deposit every month" prefix="RM" value={s.monthly} onChange={(monthly) => set({ monthly })} />

              <div className="flex flex-col gap-1.5">
                <span className="px-1 text-[13px] font-medium text-ios-label2">Expected yearly return (dividend + bonus)</span>
                <div className="-mx-1 overflow-x-auto px-1 pb-1">
                  <GlassTabs
                    aria-label="Expected return"
                    size="sm"
                    value={presetId}
                    onValueChange={(id: string) => {
                      const preset = RATE_PRESETS.find((r) => r.id === id)
                      if (preset) set({ rate: preset.rate })
                    }}
                    options={[
                      ...RATE_PRESETS.map((r) => ({ value: r.id, label: r.label })),
                      { value: 'custom', label: 'Custom' },
                    ]}
                  />
                </div>
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.p
                    key={presetId}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={SPRING}
                    className="px-1 text-xs text-ios-label2"
                  >
                    {RATE_PRESETS.find((r) => r.id === presetId)?.caption ?? 'Your own rate'}
                  </motion.p>
                </AnimatePresence>
                <AnimatePresence initial={false}>
                  {presetId === 'custom' && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={SPRING} className="overflow-hidden">
                      <div className="pt-2">
                        <NumberField label="Custom rate" suffix="%" decimals value={s.rate} onChange={(rate) => set({ rate: Math.min(rate, 20) })} />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="px-1 text-[13px] font-medium text-ios-label2">Look ahead</span>
                <GlassTabs
                  aria-label="Years to project"
                  value={String(s.years)}
                  onValueChange={(v: string) => set({ years: Number(v) })}
                  options={YEAR_OPTIONS.map((y) => ({ value: String(y), label: `${y} yrs` }))}
                />
              </div>

              <div className="grid gap-4 border-t border-white/8 pt-4 [&>div]:w-full [&>div]:justify-between">
                <Switch label="Reinvest dividends" description="Each year's dividend becomes new units" checked={s.reinvest} onChange={(reinvest: boolean) => set({ reinvest })} labelSide="left" color="#30d158" />
                <Switch label="Stop at RM300k limit" description="Deposits stop at the ASB maximum" checked={s.cap} onChange={(cap: boolean) => set({ cap })} labelSide="left" color="#30d158" />
                <Switch label="I deposit on the 1st" description="Otherwise a deposit counts from next month" checked={s.depositOnFirst} onChange={(depositOnFirst: boolean) => set({ depositOnFirst })} labelSide="left" color="#30d158" />
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelTitle>Goals</PanelTitle>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <NumberField label="Reach a balance of" prefix="RM" value={s.targetBalance} onChange={(targetBalance) => set({ targetBalance })} />
              <NumberField label="Dividend per month of" prefix="RM" value={s.targetIncome} onChange={(targetIncome) => set({ targetIncome })} />
            </div>
          </Panel>
        </div>

        {/* ── Right: the projection ──────────────────────────────────────────── */}
        <div className="grid min-w-0 grid-cols-1 gap-3">
          <Panel>
            <p className="text-[13px] font-medium text-ios-label2">By 1 Jan {p.final.year + 1} you could have</p>
            <p className="mt-1 text-[44px] leading-none font-bold tracking-tight tnum sm:text-[52px]">
              <NumberFlow value={s.reinvest ? p.final.balance : p.final.principal} format={MYR_FORMAT0} locales="en-MY" />
            </p>
            {!s.reinvest && (
              <p className="mt-1 text-sm text-ios-label2">
                plus <NumberFlow value={p.final.earned} format={MYR_FORMAT0} locales="en-MY" /> paid out to you
              </p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MiniStat label="You put in" value={p.final.principal} round />
              <MiniStat label="Dividends earned" value={p.final.earned} round accent />
              <MiniStat label={`Dividend for ${p.final.year}`} value={p.final.dividend} round />
              <MiniStat label="That's per month" value={p.final.monthlyIncome} round />
            </div>
            <div className="mt-5">
              <ProjectionChart rows={p.rows} />
            </div>
          </Panel>

          <Milestones p={p} targetBalance={s.targetBalance} targetIncome={s.targetIncome} />
          <Ledger entries={ledger} />
          <YearTable p={p} />
          <HistoryTable />
        </div>
      </div>
    </>
  )
}

function MiniStat({ label, value, round, accent }: { label: string; value: number; round?: boolean; accent?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-xs text-ios-label2">{label}</p>
      <p className={`mt-0.5 truncate text-[17px] font-semibold tnum ${accent ? 'text-series-2' : 'text-white'}`}>
        <NumberFlow value={value} format={round ? MYR_FORMAT0 : MYR_FORMAT} locales="en-MY" />
      </p>
    </div>
  )
}

function Milestones({ p, targetBalance, targetIncome }: { p: ReturnType<typeof project>; targetBalance: number; targetIncome: number }) {
  const items = [
    {
      icon: Target02Icon,
      title: `Balance of ${money(targetBalance).replace('.00', '')}`,
      when: p.balanceMilestone ? `${monthName(p.balanceMilestone.month)} ${p.balanceMilestone.year}` : 'Not within this plan',
      reached: !!p.balanceMilestone,
    },
    {
      icon: Coins01Icon,
      title: `${money(targetIncome).replace('.00', '')} a month from dividends`,
      when: p.incomeMilestone ? `${p.incomeMilestone.year} dividend (paid Jan ${p.incomeMilestone.year + 1})` : 'Not within this plan',
      reached: !!p.incomeMilestone,
    },
  ]
  return (
    <Panel>
      <PanelTitle>When you get there</PanelTitle>
      <ul className="grid gap-2">
        {items.map((it) => (
          <li key={it.icon === Target02Icon ? 'b' : 'i'} className="flex items-center gap-3 rounded-2xl bg-ios-raised p-3">
            <span className={`grid size-10 shrink-0 place-items-center rounded-full ${it.reached ? 'bg-ios-green/15 text-ios-green' : 'bg-white/8 text-ios-label2'}`}>
              <HugeiconsIcon icon={it.icon} className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{it.title}</p>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.p key={it.when} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={SPRING} className="text-[13px] text-ios-label2">
                  {it.when}
                </motion.p>
              </AnimatePresence>
            </div>
          </li>
        ))}
        {p.capReached && (
          <li className="px-1 pt-1 text-xs text-ios-label2">
            Deposits stop at the limit from {monthName(p.capReached.month)} {p.capReached.year}; dividends keep growing it after that.
          </li>
        )}
      </ul>
    </Panel>
  )
}

const TYPE_META: Record<LedgerType, { label: string; icon: typeof Add01Icon; tone: string; sign: string }> = {
  deposit: { label: 'Deposit', icon: MoneyReceive01Icon, tone: 'text-series-1 bg-series-1/15', sign: '+' },
  dividend: { label: 'Dividend', icon: Coins01Icon, tone: 'text-series-2 bg-series-2/15', sign: '+' },
  withdrawal: { label: 'Withdrawal', icon: MoneySend01Icon, tone: 'text-ios-red bg-ios-red/15', sign: '−' },
}

function Ledger({ entries }: { entries: LedgerEntry[] }) {
  const { addAsbEntry, removeAsbEntry } = useStore()
  const [dialog] = useState(() => createDialogController())
  const [confirm] = useState(() => createConfirm())
  const [type, setType] = useState<LedgerType>('deposit')
  const [showAll, setShowAll] = useKept('invest.showAll', false)
  const sorted = useMemo(() => [...entries].sort((a, b) => b.date.localeCompare(a.date)), [entries])
  const shown = showAll ? sorted : sorted.slice(0, 6)

  const remove = async (e: LedgerEntry) => {
    if (await confirm()) {
      await removeAsbEntry(e.id)
      toast('Entry deleted')
    }
  }

  return (
    <Panel>
      <PanelTitle
        action={
          <GlassButton size="sm" material="tinted" className="bg-ios-blue text-white" icon={<HugeiconsIcon icon={Add01Icon} />} iconPosition="start" onClick={() => void dialog.open()}>
            Add
          </GlassButton>
        }
      >
        Deposits & dividends
      </PanelTitle>

      {sorted.length === 0 ? (
        <p className="rounded-2xl bg-ios-raised p-4 text-sm text-ios-label2">
          Nothing yet. Add your current ASB balance as a deposit (dated today, or when you put it in), then each deposit and dividend as it happens. Past dividends make this year's estimate exact.
        </p>
      ) : (
        <ul className="divide-y divide-white/6">
          <AnimatePresence initial={false}>
            {shown.map((e) => {
              const meta = TYPE_META[e.type]
              return (
                <motion.li
                  key={e.id}
                  layout
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={SPRING}
                  className="overflow-hidden"
                >
                  <div className="flex items-center gap-3 py-2.5">
                    <span className={`grid size-9 shrink-0 place-items-center rounded-full ${meta.tone}`}>
                      <HugeiconsIcon icon={meta.icon} className="size-[18px]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px]">{e.note || meta.label}</p>
                      <p className="text-xs text-ios-label2">{prettyDate(e.date)}</p>
                    </div>
                    <span className="text-[15px] font-semibold tnum">
                      {meta.sign}
                      {money(e.amount)}
                    </span>
                    <button
                      type="button"
                      aria-label={`Delete ${meta.label.toLowerCase()} of ${money(e.amount)}`}
                      onClick={() => void remove(e)}
                      className="grid size-8 cursor-pointer place-items-center rounded-full text-ios-label2 transition-colors hover:bg-white/8 hover:text-ios-red"
                    >
                      <HugeiconsIcon icon={Delete02Icon} className="size-4" />
                    </button>
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}
      {sorted.length > 6 && (
        <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 w-full cursor-pointer rounded-xl py-2 text-sm font-medium text-ios-blue hover:bg-white/5">
          {showAll ? 'Show less' : `Show all ${sorted.length}`}
        </button>
      )}

      <GlassDialog controller={dialog} onOpenChange={(open: boolean) => open && setType('deposit')}>
        <GlassDialogContent>
          <GlassDialogTitle>Add to ASB</GlassDialogTitle>
          <GlassDialogDescription>Record a deposit, a withdrawal, or a dividend you received.</GlassDialogDescription>
          <form
            method="dialog"
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3"
            onSubmit={(ev) => {
              const f = new FormData(ev.currentTarget)
              const amount = parseAmount(String(f.get('amount')))
              if (amount <= 0) return
              void addAsbEntry({ type, amount, date: String(f.get('date')) || isoDate(), note: String(f.get('note') || '').trim() || undefined }).then(() =>
                toast.success(`${TYPE_META[type].label} of ${money(amount)} added`),
              )
            }}
          >
            {/* The fields scroll while the calendar makes them taller than the screen; the buttons stay. */}
            <div className="dialog-fields -mx-2 -my-1 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 px-2 py-1">
              <GlassTabs
                aria-label="Type"
                value={type}
                onValueChange={(v: string) => setType(v as LedgerType)}
                options={(Object.keys(TYPE_META) as LedgerType[]).map((t) => ({ value: t, label: TYPE_META[t].label }))}
              />
              <GlassInput name="amount" aria-label="Amount" required inputMode="decimal" pattern="[0-9.,]+" placeholder="Amount" start={<span className="opacity-60">RM</span>} material="tinted" className="w-full bg-ios-raised" clearLabel="Clear amount" />
              <WhenFields defaultDate={isoDate()} withTime={false} />
              <GlassInput name="note" aria-label="Note" placeholder="Note (optional)" material="tinted" className="w-full bg-ios-raised" clearLabel="Clear note" />
            </div>
            <GlassDialogFooter>
              <GlassDialogClose>Cancel</GlassDialogClose>
              <GlassDialogClose type="submit" variant="solid">
                Add
              </GlassDialogClose>
            </GlassDialogFooter>
          </form>
        </GlassDialogContent>
      </GlassDialog>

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
    </Panel>
  )
}

function YearTable({ p }: { p: ReturnType<typeof project> }) {
  return (
    <Panel>
      <PanelTitle>Year by year</PanelTitle>
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[480px] text-right text-[13px] tnum">
          <thead className="text-ios-label2">
            <tr className="border-b border-white/8">
              <th className="py-2 text-left font-medium">Year</th>
              <th className="py-2 font-medium">Deposits</th>
              <th className="py-2 font-medium">Dividend</th>
              <th className="py-2 font-medium">Per month</th>
              <th className="py-2 font-medium">Balance 1 Jan</th>
            </tr>
          </thead>
          <tbody>
            {p.rows.map((r) => (
              <tr key={r.year} className="border-b border-white/5 last:border-0">
                <td className="py-2 text-left font-medium">
                  {r.year}
                  {r.current && <span className="ml-1.5 rounded-full bg-ios-blue/20 px-1.5 py-0.5 text-[10px] text-ios-blue">now</span>}
                </td>
                <td className="py-2">{money(r.deposits)}</td>
                <td className="py-2 text-series-2">{money(r.dividend)}</td>
                <td className="py-2 text-ios-label2">{money(r.monthlyIncome)}</td>
                <td className="py-2 font-semibold">{money(r.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  )
}

function HistoryTable() {
  return (
    <Panel>
      <PanelTitle>Past ASB distributions</PanelTitle>
      <div className="divide-y divide-white/6">
        {[...ASB_HISTORY].reverse().map((h) => (
          <Row key={h.year} label={h.year} sub={`${h.distribution} dividend + ${h.bonus} bonus`} value={`${h.total.toFixed(2)}%`} />
        ))}
      </div>
      <p className="mt-2 text-xs text-ios-label2">Sen per unit, which works out to % a year. Check the official figures on myASNB.</p>
    </Panel>
  )
}
