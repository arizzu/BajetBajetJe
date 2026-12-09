import { motion } from 'motion/react'
import { useState } from 'react'

import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, type GlassDialogProps } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { nowTime, slotColor } from '@/lib/budget'
import { isoDate, money, parseAmount } from '@/lib/format'
import { useStore } from '@/lib/store'
import { SPRING } from './ui'

type Controller = NonNullable<Extract<GlassDialogProps, { alert?: false }>['controller']>

/** Add an expense, a saving or income: pick a category, type the amount, done. Date and time default to now. */
export function AddTransactionDialog({ controller }: { controller: Controller }) {
  const { data, addTransaction } = useStore()
  const [categoryId, setCategoryId] = useState(data.categories[0]?.id ?? '')
  // Fresh date and time each time it opens (the form remounts with this key).
  const [opened, setOpened] = useState(0)
  const category = data.categories.find((c) => c.id === categoryId) ?? data.categories[0]

  return (
    <GlassDialog controller={controller} onOpenChange={(open: boolean) => open && setOpened((n) => n + 1)}>
      <GlassDialogContent>
        <GlassDialogTitle>Add Transaction</GlassDialogTitle>
        <GlassDialogDescription>An expense, money put into savings, or income received.</GlassDialogDescription>
        <form
          key={opened}
          method="dialog"
          className="grid gap-3"
          onSubmit={(ev) => {
            const f = new FormData(ev.currentTarget)
            const amount = parseAmount(String(f.get('amount')))
            if (amount <= 0 || !category) return
            const months = category.kind === 'income' ? Math.min(24, Math.max(1, Math.round(Number(f.get('months')) || 1))) : 1
            void addTransaction({
              months: months > 1 ? months : undefined,
              categoryId: category.id,
              amount,
              date: String(f.get('date')) || isoDate(),
              time: String(f.get('time')) || nowTime(),
              note: String(f.get('note') || '').trim() || undefined,
            }).then(() => toast.success(`${category.name}: ${money(amount)} added`))
          }}
        >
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
          <GlassInput name="amount" aria-label="Amount" required inputMode="decimal" pattern="[0-9.,]+" placeholder="Amount" start={<span className="opacity-60">RM</span>} className="w-full" clearLabel="Clear amount" />
          <div className="grid grid-cols-2 gap-2">
            <GlassInput name="date" aria-label="Date" type="date" required defaultValue={isoDate()} clearable={false} className="w-full" />
            <GlassInput name="time" aria-label="Time" type="time" required defaultValue={nowTime()} clearable={false} className="w-full" />
          </div>
          {category?.kind === 'income' && (
            <GlassInput
              name="months"
              aria-label="Months it covers"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="Months it covers (1 if blank)"
              start={<span className="opacity-60">Covers</span>}
              end={<span className="opacity-60">months</span>}
              className="w-full"
              clearLabel="Clear months"
            />
          )}
          <GlassInput name="note" aria-label="Note" placeholder="Note (optional)" className="w-full" clearLabel="Clear note" />
          <GlassDialogFooter>
            <GlassDialogClose>Cancel</GlassDialogClose>
            <GlassDialogClose type="submit" variant="solid">
              Add
            </GlassDialogClose>
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  )
}
