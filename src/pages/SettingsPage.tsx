import NumberFlow from '@number-flow/react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon, ArrowRight01Icon, GoogleSheetIcon, Link02Icon, MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

import { CategoryDialog } from '@/components/CategoryDialog'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupText, GlassTabs } from '@/components/liquid-glass'
import { createConfirm, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { Switch } from '@/components/Toggle'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { PageHeader, Panel, PanelTitle, SPRING, SyncBadge } from '@/components/ui'
import { nextSlot, periodFor, catColor, type Category, type CategoryKind } from '@/lib/budget'
import { isoDate, money, prettyDate, prettyTime } from '@/lib/format'
import { newId, useStore } from '@/lib/store'
import { dayLabel } from '@/lib/format'
import { firefoxAndroid, liteGlassOn, setLiteGlass } from '@/lib/liteGlass'
import scriptSource from '../../apps-script/Code.gs?raw'

export function SettingsPage() {
  const { data, removeCategory } = useStore()
  const [editing, setEditing] = useState<{ category: Category; isNew: boolean } | null>(null)
  const [confirm] = useState(() => createConfirm())
  const [deleting, setDeleting] = useState<{ name: string; count: number } | null>(null)

  const startNew = (kind: CategoryKind) =>
    setEditing({ isNew: true, category: { id: `c-${newId().slice(0, 8)}`, name: '', kind, fixed: 0, slot: nextSlot(data.categories) } })

  const askDelete = async (c: Category) => {
    const count = data.transactions.filter((t) => t.categoryId === c.id).length
    setDeleting({ name: c.name, count })
    if (await confirm()) {
      await removeCategory(c.id)
      toast(`${c.name} deleted`)
    }
  }

  return (
    <>
      <PageHeader title="Settings" action={<SyncBadge />} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:items-start">
        <div className="grid min-w-0 grid-cols-1 gap-3">
          <StartDay />
          <CategoryList kind="expense" title="Expense categories" onEdit={(category) => setEditing({ category, isNew: false })} onAdd={() => startNew('expense')} />
          <CategoryList kind="saving" title="Savings categories" onEdit={(category) => setEditing({ category, isNew: false })} onAdd={() => startNew('saving')} />
          <CategoryList kind="income" title="Income" onEdit={(category) => setEditing({ category, isNew: false })} onAdd={() => startNew('income')} />
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3">
          <DisplayPrefs />
          <HiddenEntries />
          <SheetsConnection />
        </div>
      </div>

      <CategoryDialog category={editing?.category ?? null} isNew={!!editing?.isNew} onClose={() => setEditing(null)} onDelete={(c) => void askDelete(c)} />

      <GlassDialog alert controller={confirm.controller}>
        <GlassDialogContent>
          <GlassDialogTitle>Delete “{deleting?.name}”?</GlassDialogTitle>
          <GlassDialogDescription>
            {deleting?.count
              ? `Its ${deleting.count} ${deleting.count === 1 ? 'entry stays' : 'entries stay'} in History, listed as “Deleted category”.`
              : 'It has no entries.'}
          </GlassDialogDescription>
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

/** The day each budget month starts, e.g. payday. */
/** How dates and times are written across the app. */
function DisplayPrefs() {
  const { data, updateBudget } = useStore()
  const today = isoDate()
  const sample = '13:05'
  return (
    <Panel>
      <PanelTitle>Display</PanelTitle>
      <div className="grid gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[15px]">Time</p>
            <p className="text-xs text-ios-label2 tnum">e.g. {prettyTime(sample, data.budget.clock24)}</p>
          </div>
          <GlassTabs
            aria-label="Time format"
            value={data.budget.clock24 ? '24' : '12'}
            onValueChange={(v: string) => updateBudget({ clock24: v === '24' })}
            options={[
              { value: '24', label: '24-hour' },
              { value: '12', label: '12-hour' },
            ]}
          />
        </div>
        <div>
          <p className="mb-2 text-[15px]">Date format</p>
          {/* Four formats wrap two by two on a phone; the highlight springs between them. */}
          <div role="radiogroup" aria-label="Date format" className="grid grid-cols-2 gap-1 rounded-2xl bg-ios-raised p-1 sm:grid-cols-4">
            {(['dmy', 'ddmmyyyy', 'mdy', 'ymd'] as const).map((o) => {
              const on = data.budget.dateOrder === o
              return (
                <motion.button
                  key={o}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => updateBudget({ dateOrder: o })}
                  whileTap={{ scale: 0.95 }}
                  transition={SPRING}
                  className={`relative h-9 cursor-pointer rounded-xl text-[14px] font-medium tnum ${on ? 'text-white' : 'text-white/60'}`}
                >
                  {on && <motion.span layoutId="date-format-on" transition={SPRING} className="absolute inset-0 rounded-xl bg-[#48484a]" />}
                  <span className="relative">{prettyDate(today, o)}</span>
                </motion.button>
              )
            })}
          </div>
        </div>
      </div>
      {/* Lite glass: per device, and the app reloads to apply it. */}
      <div className="mt-4 border-t border-white/8 pt-4 [&>div]:w-full [&>div]:justify-between">
        <Switch
          label="Lite glass"
          description={
            firefoxAndroid
              ? 'Always on in Firefox for Android, which cannot draw the bending glass properly.'
              : 'Flat glass instead of the bending effect: smoother on slower phones. On by default on Android. Only this device; the app reloads.'
          }
          checked={liteGlassOn()}
          disabled={firefoxAndroid}
          onChange={(on: boolean) => setLiteGlass(on)}
          labelSide="left"
          color="#30d158"
        />
      </div>
    </Panel>
  )
}

/** Entries hidden from History's totals and Home: how many, and a way to bring them all back. */
function HiddenEntries() {
  const { data, hiddenIds, unhideAll } = useStore()
  const count = data.transactions.filter((t) => hiddenIds.has(t.id)).length
  return (
    <Panel>
      <PanelTitle>Hidden entries</PanelTitle>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-[15px]">
          <NumberFlow value={count} /> {count === 1 ? 'entry' : 'entries'} hidden
        </p>
        <GlassButton
          size="sm"
          material="tinted"
          className="bg-ios-raised text-ios-blue"
          disabled={count === 0}
          onClick={() => {
            unhideAll()
            toast(`${count} ${count === 1 ? 'entry' : 'entries'} back in your totals`)
          }}
        >
          Unhide all
        </GlassButton>
      </div>
      <p className="mt-3 text-xs text-ios-label2">Hide an entry from its pencil in History. It stays there, greyed out, but no total or chart counts it.</p>
    </Panel>
  )
}

function StartDay() {
  const { data, updateBudget } = useStore()
  const day = data.budget.startDay
  const period = periodFor(day)
  const change = (d: number) => updateBudget({ startDay: Math.min(31, Math.max(1, d)) })
  return (
    <Panel>
      <PanelTitle>Start of month</PanelTitle>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[15px]">Budget month starts on day</p>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.p key={period.start} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={SPRING} className="text-xs text-ios-label2">
              This month: {period.label}
            </motion.p>
          </AnimatePresence>
        </div>
        <GlassButtonGroup aria-label="Start day" className="bg-ios-raised text-white">
          <GlassButtonGroupItem aria-label="Earlier day" disabled={day <= 1} onClick={() => change(day - 1)}>
            <HugeiconsIcon icon={MinusSignIcon} />
          </GlassButtonGroupItem>
          <GlassButtonGroupText className="w-10 text-center text-[17px] font-semibold tnum">
            <NumberFlow value={day} />
          </GlassButtonGroupText>
          <GlassButtonGroupItem aria-label="Later day" disabled={day >= 31} onClick={() => change(day + 1)}>
            <HugeiconsIcon icon={PlusSignIcon} />
          </GlassButtonGroupItem>
        </GlassButtonGroup>
      </div>
      <p className="mt-3 text-xs text-ios-label2">Set it to your payday, e.g. 25 makes a month run 25th to 24th. In shorter months, a day like 31 uses the last day.</p>
    </Panel>
  )
}

function CategoryList({ kind, title, onEdit, onAdd }: { kind: CategoryKind; title: string; onEdit: (c: Category) => void; onAdd: () => void }) {
  const { data } = useStore()
  const list = data.categories.filter((c) => c.kind === kind)
  const total = list.reduce((s, c) => s + (c.fixed || 0), 0)
  return (
    <Panel>
      <PanelTitle
        action={
          <GlassButton size="sm" material="tinted" className="bg-ios-blue text-white" icon={<HugeiconsIcon icon={Add01Icon} />} iconPosition="start" onClick={onAdd}>
            Add
          </GlassButton>
        }
      >
        {title}
      </PanelTitle>
      {list.length === 0 ? (
        <p className="text-sm text-ios-label2">None yet.</p>
      ) : (
        <ul className="divide-y divide-white/6">
          <AnimatePresence initial={false}>
            {list.map((c) => (
              <motion.li key={c.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={SPRING} className="overflow-hidden">
                <motion.button
                  type="button"
                  onClick={() => onEdit(c)}
                  whileTap={{ scale: 0.98 }}
                  transition={SPRING}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl py-2.5 text-left hover:bg-white/[0.03]"
                >
                  <span className="size-3 shrink-0 rounded-[4px]" style={{ background: catColor(c) }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{c.name}</span>
                    <span className="block text-xs text-ios-label2">
                      {c.fixed ? `${money(c.fixed)} a month` : 'No monthly amount'}
                      {c.kind === 'income' && c.day ? ` · arrives ${dayLabel(c.day)}` : ''}
                      {c.auto && c.fixed > 0 && ' · recorded automatically'}
                    </span>
                  </span>
                  <HugeiconsIcon icon={ArrowRight01Icon} className="size-4 text-ios-label2" />
                </motion.button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {total > 0 && (
        <p className="mt-2 flex justify-between border-t border-white/8 pt-3 text-sm">
          <span className="text-ios-label2">{kind === 'income' ? 'Expected each month' : 'Planned each month'}</span>
          <span className="font-semibold tnum">{money(total)}</span>
        </p>
      )}
    </Panel>
  )
}

const DRAFT_TOKEN = 'bbj.sheets.draftToken'

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(`${what} copied`)
  } catch {
    toast.error(`Could not copy the ${what.toLowerCase()}`)
  }
}

/** A long random secret, made in this browser. */
function makeToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 40)
}

/** The one-time setup on Google's side, as a checklist with the pieces ready to paste. */
function SetupSteps({ token, onToken }: { token: string; onToken: (t: string) => void }) {
  const steps: { title: string; body: string; action?: React.ReactNode }[] = [
    {
      title: 'Make a sheet',
      body: 'Create a blank Google Sheet, then open Extensions → Apps Script.',
      action: (
        <GlassButton size="sm" material="tinted" className="bg-ios-raised text-white" onClick={() => window.open('https://sheets.new', '_blank', 'noopener')}>
          Open
        </GlassButton>
      ),
    },
    {
      title: 'Paste the script',
      body: 'Replace everything in Code.gs with the script, then save.',
      action: (
        <GlassButton size="sm" material="tinted" className="bg-ios-raised text-white" onClick={() => copy(scriptSource, 'Script')}>
          Copy script
        </GlassButton>
      ),
    },
    {
      title: 'Add your token',
      body: 'Project Settings → Script properties → add property TOKEN with this value. It also goes in the Token field below.',
      action: (
        <GlassButton
          size="sm"
          material="tinted"
          className="bg-ios-raised text-white"
          onClick={() => {
            const t = token || makeToken()
            onToken(t)
            return copy(t, 'Token')
          }}
        >
          {token ? 'Copy token' : 'Generate'}
        </GlassButton>
      ),
    },
    {
      title: 'Deploy',
      body: 'Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone. Allow access, then copy the URL ending in /exec into the field below.',
    },
  ]
  return (
    <ol className="mb-4 grid gap-2">
      {steps.map((s, i) => (
        <li key={s.title} className="flex items-start gap-3 rounded-2xl bg-ios-raised/60 p-3">
          <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ios-blue/20 text-xs font-semibold text-ios-blue tnum">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium">{s.title}</p>
            <p className="text-xs text-ios-label2">{s.body}</p>
          </div>
          {s.action && <div className="shrink-0 self-center">{s.action}</div>}
        </li>
      ))}
    </ol>
  )
}

function SheetsConnection() {
  const { sheets, connect, disconnect, reload, status } = useStore()
  const [url, setUrl] = useState(sheets?.url ?? '')
  // A generated token is kept as a draft, so a reload during setup doesn't lose it.
  const [token, setTokenState] = useState(sheets?.token ?? localStorage.getItem(DRAFT_TOKEN) ?? '')
  const setToken = (t: string) => {
    setTokenState(t)
    localStorage.setItem(DRAFT_TOKEN, t)
  }

  const save = async () => {
    try {
      await connect({ url: url.trim(), token: token.trim() })
      localStorage.removeItem(DRAFT_TOKEN)
      toast.success('Connected to Google Sheets')
    } catch (err) {
      toast.error('Could not connect', { description: err instanceof Error ? err.message : String(err) })
    }
  }

  return (
    <Panel>
      <PanelTitle>
        <span className="inline-flex items-center gap-2">
          <HugeiconsIcon icon={GoogleSheetIcon} className="size-5 text-ios-green" /> Google Sheets
        </span>
      </PanelTitle>
      <p className="mb-4 text-sm text-ios-label2">
        {sheets ? 'Your data is read from and saved to your Google Sheet.' : 'Until you connect a sheet, data is kept on this device only.'}
      </p>
      {!sheets && <SetupSteps token={token} onToken={setToken} />}
      <div className="grid gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="px-1 text-[13px] font-medium text-ios-label2">Web app URL</span>
          <GlassInput
            material="tinted"
            className="w-full bg-ios-raised"
            type="url"
            placeholder="https://script.google.com/macros/s/…/exec"
            value={url}
            onValueChange={(v: string) => setUrl(v)}
            start={<HugeiconsIcon icon={Link02Icon} />}
            clearLabel="Clear URL"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="px-1 text-[13px] font-medium text-ios-label2">Token</span>
          <GlassInput
            material="tinted"
            className="w-full bg-ios-raised"
            type="password"
            autoComplete="off"
            placeholder="The TOKEN you set in the script"
            value={token}
            onValueChange={(v: string) => setToken(v)}
            clearLabel="Clear token"
          />
        </label>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {sheets && (
            <>
              <GlassButton material="tinted" className="bg-ios-raised text-white" onClick={disconnect}>
                Disconnect
              </GlassButton>
              <GlassButton material="tinted" className="bg-ios-raised text-white" onClick={() => reload()} disabled={status === 'loading'}>
                Reload
              </GlassButton>
            </>
          )}
          <GlassButton material="tinted" className="bg-ios-blue text-white" disabled={!url.trim() || !token.trim()} onClick={save}>
            {sheets ? 'Save' : 'Connect'}
          </GlassButton>
        </div>
      </div>
    </Panel>
  )
}
