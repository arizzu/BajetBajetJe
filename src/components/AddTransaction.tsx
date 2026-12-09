import { motion } from 'motion/react'
import { useEffect, useState } from 'react'

import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, type GlassDialogProps } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { nowTime, slotColor, type Transaction } from '@/lib/budget'
import { isoDate, money, parseAmount } from '@/lib/format'
import { useStore } from '@/lib/store'
import { SPRING } from './ui'
import { WhenFields } from './WhenFields'

type Controller = NonNullable<Extract<GlassDialogProps, { alert?: false }>['controller']>

/**
 * Add an expense, a saving or income: pick a category, type the amount, done. Date and time default to now.
 * Given an `entry`, it edits that one instead (same id, so an automatic monthly entry stays the one for its month).
 */
export function AddTransactionDialog({ controller, entry }: { controller: Controller; entry?: Transaction | null }) {
  const { data, addTransaction, updateTransaction } = useStore()
  const [categoryId, setCategoryId] = useState(data.categories[0]?.id ?? '')
  useEffect(() => {
    if (entry) setCategoryId(entry.categoryId)
  }, [entry])
  // Fresh date and time each time it opens (the form remounts with this key).
  const [opened, setOpened] = useState(0)
  const category = data.categories.find((c) => c.id === categoryId) ?? data.categories[0]

  return (
    <GlassDialog controller={controller} onOpenChange={(open: boolean) => open && setOpened((n) => n + 1)}>
      <GlassDialogContent>
        <GlassDialogTitle>{entry ? 'Edit Transaction' : 'Add Transaction'}</GlassDialogTitle>
        <GlassDialogDescription>{entry ? 'Change the amount, date or anything else. Your Google Sheet is updated too.' : 'An expense, money put into savings, or income received.'}</GlassDialogDescription>
        <form
          key={`${opened}-${entry?.id ?? 'new'}`}
          method="dialog"
          className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3"
          onSubmit={(ev) => {
            const f = new FormData(ev.currentTarget)
            const amount = parseAmount(String(f.get('amount')))
            if (amount <= 0 || !category) return
            const months = Math.min(24, Math.max(1, Math.round(Number(f.get('months')) || 1)))
            const fields = {
              months: months > 1 ? months : undefined,
              categoryId: category.id,
              amount,
              date: String(f.get('date')) || isoDate(),
              time: String(f.get('time')) || nowTime(),
              note: String(f.get('note') || '').trim() || undefined,
            }
            if (entry) void updateTransaction({ ...fields, id: entry.id }).then(() => toast.success(`${category.name}: saved as ${money(amount)}`))
            else void addTransaction(fields).then(() => toast.success(`${category.name}: ${money(amount)} added`))
          }}
        >
          {/* The fields scroll while a picker makes them taller than the screen; the buttons stay. */}
          <div className="dialog-fields -mx-2 -my-1 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 px-2 py-1">
            <div role="radiogroup" aria-label="Category" className="flex flex-wrap gap-2">
              {data.categories.map((c) => {
                const on = c.id === category?.id
                return (
                  <motion.button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setCategoryId(c.id)}
                    whileTap={{ scale: 0.92 }}
                    initial={false}
                    animate={{ scale: on ? 1.04 : 1, backgroundColor: on ? slotColor(c.slot) : 'rgba(255,255,255,0.08)' }}
                    transition={SPRING}
                    className={`flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[14px] font-medium ${on ? 'text-white' : 'text-white/75'}`}
                  >
                    {!on && <span className="size-2 rounded-full" style={{ background: slotColor(c.slot) }} />}
                    {c.name}
                  </motion.button>
                )
              })}
            </div>
            <GlassInput name="amount" aria-label="Amount" required inputMode="decimal" pattern="[0-9.,]+" placeholder="Amount" defaultValue={entry ? String(entry.amount) : undefined} start={<span className="opacity-60">RM</span>} className="w-full" clearLabel="Clear amount" />
            <WhenFields defaultDate={entry?.date ?? isoDate()} defaultTime={entry?.time ?? nowTime()} />
            {category && (
              <GlassInput
                name="months"
                aria-label="Months it covers"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="Months it covers (1 if blank)"
                defaultValue={entry?.months ? String(entry.months) : undefined}
                start={<span className="opacity-60">Covers</span>}
                end={<span className="opacity-60">months</span>}
                className="w-full"
                clearLabel="Clear months"
              />
            )}
            <GlassInput name="note" aria-label="Note" placeholder="Note (optional)" defaultValue={entry?.note} className="w-full" clearLabel="Clear note" />
          </div>
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose type="submit" variant="solid">
              {entry ? 'Save' : 'Add'}
            </GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  )
}
