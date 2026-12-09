import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'

import { GlassDateReel } from '@/components/liquid-glass/glass-date-reel'
import { isoDate } from '@/lib/format'
import { SPRING } from './ui'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`

/** Monday-first grid of one month: leading blanks, then the days. */
function monthGrid(y: number, m: number) {
  const first = (new Date(y, m, 1).getDay() + 6) % 7
  const days = new Date(y, m + 1, 0).getDate()
  return [...Array<null>(first).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
}

export interface CalendarProps {
  mode: 'date' | 'range'
  from: string | null
  to: string | null
  onChange: (from: string | null, to: string | null) => void
  /** Dates (YYYY-MM-DD) that have entries: they get a dot. */
  marked: Set<string>
  /** Shorter rows, for inside a dialog. */
  compact?: boolean
}

/**
 * An iOS-style month calendar. In `date` mode a tap picks the day; in `range` mode the first
 * tap starts the range, the second ends it (in either order), and a third starts over.
 * Tapping the month and year swaps the days for a month and year wheel, to jump far quickly.
 */
export function Calendar({ mode, from, to, onChange, marked, compact = false }: CalendarProps) {
  const today = isoDate()
  const anchor = from ?? today
  const [view, setView] = useState(() => ({ y: Number(anchor.slice(0, 4)), m: Number(anchor.slice(5, 7)) - 1 }))
  const [dir, setDir] = useState(0)
  // The month and year wheel in place of the days; `wheel` counts openings, so each starts at the month shown.
  const [picking, setPicking] = useState(false)
  const [wheel, setWheel] = useState(0)
  const togglePicking = () => {
    if (!picking) setWheel((n) => n + 1)
    setDir(0)
    setPicking((p) => !p)
  }

  const step = (delta: number) => {
    setDir(delta)
    setView(({ y, m }) => {
      const n = m + delta
      return { y: y + Math.floor(n / 12), m: ((n % 12) + 12) % 12 }
    })
  }

  const pick = (date: string) => {
    if (mode === 'date') return onChange(date, null)
    if (!from || to) return onChange(date, null) // start a new range
    return date < from ? onChange(date, from) : onChange(from, date)
  }

  const lo = from && to ? (from < to ? from : to) : from
  const hi = from && to ? (from < to ? to : from) : from
  const cells = monthGrid(view.y, view.m)

  return (
    <div className="select-none">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" aria-label="Previous month" onClick={() => step(-1)} disabled={picking} className={`grid size-9 cursor-pointer place-items-center rounded-full text-ios-blue transition-opacity hover:bg-white/8 ${picking ? 'pointer-events-none opacity-0' : ''}`}>
          <HugeiconsIcon icon={ArrowLeft01Icon} className="size-5" />
        </button>
        <button
          type="button"
          aria-label={`${MONTHS[view.m]} ${view.y}, ${picking ? 'back to the days' : 'choose month and year'}`}
          aria-expanded={picking}
          onClick={togglePicking}
          className={`flex h-9 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-full transition-colors hover:bg-white/8 ${picking ? 'text-ios-blue' : ''}`}
        >
          <span className="relative h-6 min-w-0 overflow-hidden">
            {/* Invisible copy for the width; the shown one slides in from the side it came from. */}
            <span className="invisible text-[17px] font-semibold whitespace-nowrap">
              {MONTHS[view.m]} {view.y}
            </span>
            <AnimatePresence mode="popLayout" initial={false} custom={dir}>
              <motion.span
                key={`${view.y}-${view.m}`}
                custom={dir}
                initial={{ opacity: 0, y: dir * 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: dir * -10 }}
                transition={SPRING}
                className="absolute inset-0 text-center text-[17px] font-semibold whitespace-nowrap"
              >
                {MONTHS[view.m]} {view.y}
              </motion.span>
            </AnimatePresence>
          </span>
          <motion.span initial={false} animate={{ rotate: picking ? 180 : 0 }} transition={SPRING} className="grid shrink-0 place-items-center">
            <HugeiconsIcon icon={ArrowDown01Icon} className="size-4" />
          </motion.span>
        </button>
        <button type="button" aria-label="Next month" onClick={() => step(1)} disabled={picking} className={`grid size-9 cursor-pointer place-items-center rounded-full text-ios-blue transition-opacity hover:bg-white/8 ${picking ? 'pointer-events-none opacity-0' : ''}`}>
          <HugeiconsIcon icon={ArrowRight01Icon} className="size-5" />
        </button>
      </div>

      {picking ? (
        // The kit's date wheel with its day reel hidden: month and year only.
        <div className="flex justify-center py-2">
          <GlassDateReel
            key={wheel}
            mode="date"
            intro={false}
            locale="en-GB"
            min="2000-01-01"
            aria-label="Month and year"
            defaultValue={ymd(view.y, view.m, 1)}
            onValueChange={(v: string | null) => v && setView({ y: Number(v.slice(0, 4)), m: Number(v.slice(5, 7)) - 1 })}
            className="[&_[data-reel=day]]:hidden"
          />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-ios-label2">
            {WEEKDAYS.map((d, i) => (
              <span key={i} className="py-1">
                {d}
              </span>
            ))}
          </div>

          <div role="grid" aria-label={`${MONTHS[view.m]} ${view.y}`} className={`grid grid-cols-7 ${compact ? 'gap-y-0.5' : 'gap-y-1'}`}>
            {cells.map((day, i) => {
              if (day === null) return <span key={`b${i}`} />
              const date = ymd(view.y, view.m, day)
              const isEnd = date === lo || date === hi
              const inRange = mode === 'range' && lo && hi && date > lo && date < hi
              const col = i % 7
              // The band behind a range: squared where it continues, rounded at its ends and at week edges.
              const band =
                mode === 'range' && lo && hi && lo !== hi && date >= lo && date <= hi
                  ? `${date === lo || col === 0 ? 'rounded-l-full' : ''} ${date === hi || col === 6 ? 'rounded-r-full' : ''} ${date === lo ? 'ml-[10%]' : ''} ${date === hi ? 'mr-[10%]' : ''}`
                  : null
              return (
                <div key={date} role="gridcell" className={`relative flex items-center justify-center ${compact ? 'h-9' : 'h-10'}`}>
                  {band !== null && <span className={`absolute inset-y-0.5 right-0 left-0 bg-ios-blue/22 ${band}`} />}
                  <button
                    type="button"
                    aria-label={date}
                    aria-pressed={isEnd || !!inRange}
                    onClick={() => pick(date)}
                    className={`relative grid cursor-pointer place-items-center rounded-full ${compact ? 'size-9' : 'size-10'}`}
                  >
                    {isEnd &&
                      (mode === 'date' ? (
                        // One circle that springs from day to day.
                        <motion.span layoutId="cal-selected" transition={SPRING} className="absolute inset-0.5 rounded-full bg-ios-blue" />
                      ) : (
                        <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING} className="absolute inset-0.5 rounded-full bg-ios-blue" />
                      ))}
                    <span
                      className={`relative text-[16px] tnum ${isEnd ? 'font-semibold text-white' : date === today ? 'font-semibold text-ios-blue' : date > today ? 'text-white/45' : 'text-white'}`}
                    >
                      {day}
                    </span>
                    {marked.has(date) && <span className={`absolute bottom-1 size-1 rounded-full ${isEnd ? 'bg-white' : 'bg-ios-label2'}`} />}
                  </button>
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
