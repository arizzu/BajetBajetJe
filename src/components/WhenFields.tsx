import { HugeiconsIcon } from '@hugeicons/react'
import { Calendar03Icon, Clock01Icon } from '@hugeicons/core-free-icons'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { useId, useRef, useState } from 'react'

import { GlassDateReel } from '@/components/liquid-glass/glass-date-reel'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { prettyDate, prettyTime } from '@/lib/format'
import { useStore } from '@/lib/store'
import { Calendar } from './Calendar'
import { SPRING } from './ui'

const NONE = new Set<string>()

/**
 * Date (and optionally time) fields for a form, with the app's own pickers instead of the
 * phone's: the date shows in your date format and opens the app calendar; the time shows on
 * your 12/24-hour clock and opens a wheel. Submits `date` (YYYY-MM-DD) and `time` (HH:mm).
 */
export function WhenFields({ defaultDate, defaultTime, withTime = true }: { defaultDate: string; defaultTime?: string; withTime?: boolean }) {
  const { data } = useStore()
  const [date, setDate] = useState(defaultDate)
  const [time, setTime] = useState(defaultTime ?? '00:00')
  const [open, setOpen] = useState<'date' | 'time' | null>(null)
  const group = useId()
  const panel = useRef<HTMLDivElement>(null)
  const toggle = (which: 'date' | 'time') => setOpen((o) => (o === which ? null : which))

  // A tap on the field opens its picker (and never closes it, so a stray tap mid-choice loses
  // nothing); the icon opens and closes it.
  const field = (which: 'date' | 'time', label: string, shown: string, icon: typeof Calendar03Icon) => (
    <GlassInput
      aria-label={label}
      readOnly
      inputMode="none"
      value={shown}
      clearable={false}
      onClick={() => setOpen(which)}
      end={
        <button
          type="button"
          aria-label={`${open === which ? 'Close' : 'Open'} ${which === 'date' ? 'calendar' : 'time picker'}`}
          aria-expanded={open === which}
          onClick={() => toggle(which)}
          className={`-mr-2 grid size-9 cursor-pointer place-items-center rounded-full transition-colors hover:bg-white/10 ${open === which ? 'bg-ios-blue/20 text-ios-blue' : ''}`}
        >
          <HugeiconsIcon icon={icon} className="size-[18px]" />
        </button>
      }
      material="tinted"
      className={`w-full cursor-pointer bg-ios-raised [&_input]:cursor-pointer ${open === which ? 'ring-1 ring-ios-blue/60' : ''}`}
    />
  )

  return (
    <div data-picker-open={open ? '' : undefined} className="grid min-w-0 grid-cols-[minmax(0,1fr)]">
      <input type="hidden" name="date" value={date} />
      {withTime && <input type="hidden" name="time" value={time} />}
      <div className={`grid gap-2 ${withTime ? 'grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)]'}`}>
        {field('date', 'Date', prettyDate(date), Calendar03Icon)}
        {withTime && field('time', 'Time', prettyTime(time), Clock01Icon)}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key={open}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING}
            className="overflow-hidden"
            // Once open, bring the whole picker into view inside a scrolling form.
            onAnimationComplete={(def) => {
              if (typeof def === 'object' && !Array.isArray(def) && (def as { height?: unknown }).height === 'auto')
                panel.current?.scrollIntoView({
                  block: 'nearest',
                  behavior: 'smooth',
                })
            }}
          >
            <div ref={panel} className="pt-3">
              {open === 'date' ? (
                // Its own layout group, so the selected-day circle never flies to History's calendar.
                <LayoutGroup id={group}>
                  <Calendar
                    mode="date"
                    from={date}
                    to={null}
                    marked={NONE}
                    compact
                    // Stays open after a pick, so a wrong tap is fixed with another; the icon closes it.
                    onChange={(d) => d && setDate(d)}
                  />
                </LayoutGroup>
              ) : (
                <div className="flex justify-center">
                  <GlassDateReel mode="time" intro={false} aria-label="Pick a time" hourCycle={data.budget.clock24 ? 24 : 12} defaultValue={time} onValueChange={(v: string | null) => v && setTime(v.slice(0, 5))} />
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
