import { motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

import { GlassTabs } from '@/components/liquid-glass'
import { Switch } from '@/components/Toggle'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { periodFor, SLOT_COLORS, type Category, type CategoryKind } from '@/lib/budget'
import { dayLabel, parseAmount } from '@/lib/format'
import { useStore } from '@/lib/store'
import { SPRING } from './ui'

/**
 * Create or edit a category: name, expense or saving, an optional amount each month (which can
 * also be recorded automatically), and its colour. `category` null = closed; a draft with a new
 * id = create.
 */
export function CategoryDialog({
  category,
  isNew,
  onClose,
  onDelete,
}: {
  category: Category | null
  isNew: boolean
  onClose: () => void
  onDelete: (c: Category) => void
}) {
  const { data, saveCategory } = useStore()
  const [draft, setDraft] = useState<Category | null>(category)
  const [amountText, setAmountText] = useState('')
  const [dayText, setDayText] = useState('')
  // Set by the Delete button; acted on once this dialog has closed.
  const wantsDelete = useRef(false)
  useEffect(() => {
    if (category) {
      setDraft(category)
      setAmountText(category.fixed ? String(category.fixed) : '')
      setDayText(category.day ? String(category.day) : '')
    }
  }, [category])

  const taken = new Set(data.categories.filter((c) => c.id !== draft?.id).map((c) => c.slot))
  const set = (patch: Partial<Category>) => setDraft((d) => (d ? { ...d, ...patch } : d))
  const income = draft?.kind === 'income'
  const day = Math.min(31, Math.max(0, Math.round(Number(dayText) || 0))) || undefined
  const autoText = !(parseAmount(amountText) > 0)
    ? 'Set an amount first'
    : income
      ? `Adds it ${day ? dayLabel(day) : `on day ${data.budget.startDay}`} of each month, once that day comes`
      : `Adds it on day ${data.budget.startDay} of every budget month`

  return (
    <GlassDialog
      open={!!category}
      onOpenChange={(open: boolean) => {
        if (open || !draft) return
        const target = draft
        const del = wantsDelete.current
        wantsDelete.current = false
        onClose()
        // Ask after this pane has gone, so the two dialogs never overlap.
        if (del) window.setTimeout(() => onDelete(target), 220)
      }}
    >
      <GlassDialogContent>
        <GlassDialogTitle>{isNew ? 'New Category' : 'Edit Category'}</GlassDialogTitle>
        <GlassDialogDescription>
          {income ? 'The amount you expect each month. Home counts it towards what you have left to spend until that month has an entry for it. A different month? Edit or add its entry in History.' : 'The amount each month is optional. Home compares your spending with it.'}
        </GlassDialogDescription>
        {draft && (
          <form
            method="dialog"
            className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3"
            onSubmit={() => {
              const name = draft.name.trim()
              if (!name) return
              const fixed = parseAmount(amountText)
              const auto = !!draft.auto && fixed > 0
              // Recording starts with the current budget month, never earlier.
              const autoSince = auto ? (draft.auto && category?.auto && category.autoSince ? category.autoSince : periodFor(data.budget.startDay).start) : undefined
              saveCategory({ ...draft, name, fixed, auto, autoSince, day: income ? day : undefined })
            }}
          >
            <GlassInput aria-label="Name" required placeholder="Name, e.g. Phone bill" value={draft.name} onValueChange={(v: string) => set({ name: v })} material="tinted" className="w-full bg-ios-raised" clearLabel="Clear name" />
            <GlassTabs
              aria-label="Type"
              value={draft.kind}
              onValueChange={(v: string) => set({ kind: v as CategoryKind })}
              options={[
                { value: 'expense', label: 'Expense' },
                { value: 'saving', label: 'Saving' },
                { value: 'income', label: 'Income' },
              ]}
            />
            <GlassInput
              aria-label="Amount each month"
              inputMode="decimal"
              placeholder="Amount each month (optional)"
              start={<span className="opacity-60">RM</span>}
              value={amountText}
              onValueChange={(v: string) => setAmountText(v.replace(/[^0-9.]/g, ''))}
              material="tinted" className="w-full bg-ios-raised"
              clearLabel="Clear amount"
            />
            {income && (
              <GlassInput
                aria-label="Day it arrives"
                inputMode="numeric"
                placeholder="Day it arrives, 1–31 (31 = last day)"
                start={<span className="opacity-60">Day</span>}
                value={dayText}
                onValueChange={(v: string) => setDayText(v.replace(/[^0-9]/g, '').slice(0, 2))}
                material="tinted" className="w-full bg-ios-raised"
                clearLabel="Clear day"
              />
            )}
            <div className="[&>div]:w-full [&>div]:justify-between">
              <Switch
                label="Record automatically"
                description={autoText}
                checked={!!draft.auto && parseAmount(amountText) > 0}
                disabled={!(parseAmount(amountText) > 0)}
                onChange={(auto: boolean) => set({ auto })}
                labelSide="left"
                color="#30d158"
              />
            </div>

            <div>
              <p className="mb-2 text-[13px] font-medium opacity-70">Colour</p>
              <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2.5">
                {SLOT_COLORS.map((color, slot) => {
                  const on = draft.slot === slot
                  const used = taken.has(slot)
                  return (
                    <motion.button
                      key={color}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={`Colour ${slot + 1}${used ? ', used by another category' : ''}`}
                      disabled={used}
                      onClick={() => set({ slot })}
                      whileTap={{ scale: 0.85 }}
                      animate={{ scale: on ? 1.15 : 1 }}
                      transition={SPRING}
                      className="relative size-8 cursor-pointer rounded-full disabled:cursor-not-allowed disabled:opacity-25"
                      style={{ background: color }}
                    >
                      {on && <motion.span layoutId="swatch-ring" transition={SPRING} className="absolute -inset-1 rounded-full border-2 border-white" />}
                    </motion.button>
                  )
                })}
              </div>
            </div>

            <GlassDialogFooter stack={!isNew}>
              <GlassDialogClose>Cancel</GlassDialogClose>
              {!isNew && (
                <GlassDialogClose variant="destructive" value="delete" onClick={() => (wantsDelete.current = true)}>
                  Delete Category
                </GlassDialogClose>
              )}
              <GlassDialogClose type="submit" variant="solid">
                {isNew ? 'Add' : 'Save'}
              </GlassDialogClose>
            </GlassDialogFooter>
          </form>
        )}
      </GlassDialogContent>
    </GlassDialog>
  )
}
