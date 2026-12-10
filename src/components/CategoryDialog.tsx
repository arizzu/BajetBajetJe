import { HugeiconsIcon } from '@hugeicons/react'
import { Add01Icon } from '@hugeicons/core-free-icons'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

import { GlassTabs } from '@/components/liquid-glass'
import { Switch } from '@/components/Toggle'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { catColor, periodFor, SLOT_COLORS, type Category, type CategoryKind } from '@/lib/budget'
import { dayLabel, parseAmount } from '@/lib/format'
import { useStore } from '@/lib/store'
import { ColorWheel } from './ColorWheel'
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
  const [wheelOpen, setWheelOpen] = useState(false)
  // Set by the Delete button; acted on once this dialog has closed.
  const wantsDelete = useRef(false)
  const wheelRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (category) {
      setDraft(category)
      setAmountText(category.fixed ? String(category.fixed) : '')
      setDayText(category.day ? String(category.day) : '')
      setWheelOpen(false)
    }
  }, [category])

  // A slot is taken by another category that shows it (one with a colour of its own leaves it free).
  const taken = new Set(data.categories.filter((c) => c.id !== draft?.id && !c.color).map((c) => c.slot))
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
            {/* The fields scroll while the colour wheel makes them taller than the screen; the buttons stay. */}
            <div className="dialog-fields -mx-2 -my-1 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 px-2 py-1" style={{ '--fields-room': isNew ? '19rem' : '23rem' } as React.CSSProperties} data-picker-open={wheelOpen ? '' : undefined}>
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
                  const on = !draft.color && draft.slot === slot
                  const used = taken.has(slot)
                  return (
                    <motion.button
                      key={color}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={`Colour ${slot + 1}${used ? ', used by another category' : ''}`}
                      disabled={used}
                      onClick={() => {
                        set({ slot, color: undefined })
                        setWheelOpen(false)
                      }}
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
                {/* Any colour: a + until you pick one, then that colour. */}
                <motion.button
                  type="button"
                  role="radio"
                  aria-checked={!!draft.color}
                  aria-label={draft.color ? `Your colour ${draft.color}, change it` : 'Pick any colour'}
                  aria-expanded={wheelOpen}
                  onClick={() => {
                    if (!draft.color) set({ color: catColor(draft) })
                    setWheelOpen((o) => !o)
                  }}
                  whileTap={{ scale: 0.85 }}
                  animate={{ scale: draft.color ? 1.15 : 1 }}
                  transition={SPRING}
                  className={`relative grid size-8 cursor-pointer place-items-center rounded-full ${draft.color ? '' : 'border-2 border-dashed border-white/35 text-white/70'}`}
                  style={draft.color ? { background: draft.color } : { background: 'conic-gradient(from 0deg, rgba(255,0,0,.35), rgba(255,255,0,.35), rgba(0,255,0,.35), rgba(0,255,255,.35), rgba(0,0,255,.35), rgba(255,0,255,.35), rgba(255,0,0,.35))' }}
                >
                  {draft.color ? (
                    <motion.span layoutId="swatch-ring" transition={SPRING} className="absolute -inset-1 rounded-full border-2 border-white" />
                  ) : (
                    <HugeiconsIcon icon={Add01Icon} className="size-4" />
                  )}
                </motion.button>
              </div>
              <AnimatePresence initial={false}>
                {wheelOpen && draft.color && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={SPRING}
                    className="-mx-1 overflow-hidden px-1"
                    onAnimationComplete={(def) => {
                      if (typeof def === 'object' && !Array.isArray(def) && (def as { height?: unknown }).height === 'auto') wheelRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
                    }}
                  >
                    <div ref={wheelRef} className="pt-4">
                      <ColorWheel value={draft.color} onChange={(color) => set({ color })} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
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
