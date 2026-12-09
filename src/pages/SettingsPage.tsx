import NumberFlow from '@number-flow/react'
import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon, ArrowRight01Icon, GoogleSheetIcon, Link02Icon, MinusSignIcon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

import { CategoryDialog } from '@/components/CategoryDialog'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupText } from '@/components/liquid-glass'
import { createConfirm, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { PageHeader, Panel, PanelTitle, SPRING, SyncBadge } from '@/components/ui'
import { nextSlot, periodFor, slotColor, type Category, type CategoryKind } from '@/lib/budget'
import { money } from '@/lib/format'
import { newId, useStore } from '@/lib/store'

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
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3">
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
                  <span className="size-3 shrink-0 rounded-[4px]" style={{ background: slotColor(c.slot) }} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px]">{c.name}</span>
                    <span className="block text-xs text-ios-label2">
                      {c.fixed ? `${money(c.fixed)} a month` : 'No monthly amount'}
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
          <span className="text-ios-label2">Planned each month</span>
          <span className="font-semibold tnum">{money(total)}</span>
        </p>
      )}
    </Panel>
  )
}

function SheetsConnection() {
  const { sheets, connect, disconnect, reload, status } = useStore()
  const [url, setUrl] = useState(sheets?.url ?? '')
  const [token, setToken] = useState(sheets?.token ?? '')

  const save = async () => {
    try {
      await connect({ url: url.trim(), token: token.trim() })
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
        {sheets
          ? 'Your data is read from and saved to your Google Sheet.'
          : 'Until you connect a sheet, data is kept on this device only. Set up the Apps Script from the README, then paste its web app URL and your token here.'}
      </p>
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
