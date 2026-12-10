import NumberFlow from '@number-flow/react'
import { AnimatePresence, motion, useSpring, useTransform } from 'motion/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { money, money0, moneyShort, MYR_FORMAT } from '@/lib/format'
import { niceTicks, SpringBar } from './ProjectionChart'
import { SPRING } from './ui'

export interface Slice {
  id: string
  name: string
  color: string
  value: number
  /** Optional monthly amount to compare against (bars view). */
  limit?: number
}

// ── Donut ───────────────────────────────────────────────────────────────────

const TAU = Math.PI * 2

function arcPath(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  if (a1 - a0 < 0.0005) return ''
  // A full circle can't be drawn as one arc: stop just short of it.
  const end = Math.min(a1, a0 + TAU - 0.0001)
  const large = end - a0 > Math.PI ? 1 : 0
  const p = (r: number, a: number) => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`
  return `M${p(r1, a0)}A${r1},${r1} 0 ${large} 1 ${p(r1, end)}L${p(r0, end)}A${r0},${r0} 0 ${large} 0 ${p(r0, a0)}Z`
}

/** One slice whose angles and radius ride springs: it grows, shrinks and pops out smoothly. */
function SpringArc({ a0, a1, lift, color, size }: { a0: number; a1: number; lift: boolean; color: string; size: number }) {
  const s0 = useSpring(0, SPRING)
  const s1 = useSpring(0, SPRING)
  const out = useSpring(0, SPRING)
  useEffect(() => {
    s0.set(a0)
    s1.set(a1)
    out.set(lift ? 6 : 0)
  }, [a0, a1, lift, s0, s1, out])
  const c = size / 2
  const r1 = c - 8
  const r0 = r1 * 0.64
  const d = useTransform([s0, s1, out], ([x0, x1, o]: number[]) => arcPath(c, c, r0, r1 + o, x0, x1))
  // A 2px ring in the panel colour separates neighbouring slices.
  return <motion.path d={d} fill={color} stroke="var(--color-ios-panel)" strokeWidth={2} strokeLinejoin="round" />
}

export function DonutChart({ slices, size = 220, caption }: { slices: Slice[]; size?: number; caption: string }) {
  const [hover, setHover] = useState<string | null>(null)
  const total = slices.reduce((s, x) => s + x.value, 0)
  const angles = useMemo(() => {
    let a = 0
    return slices.map((s) => {
      const span = total > 0 ? (s.value / total) * TAU : 0
      const out = { id: s.id, a0: a, a1: a + span }
      a += span
      return out
    })
  }, [slices, total])
  const active = slices.find((s) => s.id === hover)

  return (
    <div className="chart-touch relative mx-auto" style={{ width: size, height: size }} onPointerLeave={() => setHover(null)} onContextMenu={(e) => e.preventDefault()}>
      <svg width={size} height={size} role="img" aria-label={`${caption}: ${slices.filter((s) => s.value > 0).map((s) => `${s.name} ${money(s.value)}`).join(', ') || 'nothing yet'}`} className="overflow-visible">
        {total === 0 && <circle cx={size / 2} cy={size / 2} r={(size / 2 - 8) * 0.82} fill="none" stroke="#ffffff" strokeOpacity={0.08} strokeWidth={(size / 2 - 8) * 0.36} />}
        {slices.map((s, i) => (
          <g key={s.id} onPointerEnter={() => setHover(s.id)} onPointerDown={() => setHover(s.id)} className="cursor-pointer">
            <SpringArc a0={angles[i].a0} a1={angles[i].a1} lift={hover === s.id} color={s.color} size={size} />
          </g>
        ))}
      </svg>
      {/* The middle says the total, or the slice under the pointer. */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={active?.id ?? 'total'} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={SPRING} className="text-xs text-ios-label2">
            {active ? active.name : caption}
          </motion.span>
        </AnimatePresence>
        <span className="mt-0.5 text-[22px] font-bold tnum">
          <NumberFlow value={active ? active.value : total} format={MYR_FORMAT} locales="en-MY" />
        </span>
        {active && total > 0 && <span className="text-xs text-ios-label2 tnum">{Math.round((active.value / total) * 100)}%</span>}
      </div>
    </div>
  )
}

/** Legend + table in one: every slice by name, with its amount and share. */
export function SliceList({ slices, onHover }: { slices: Slice[]; onHover?: (id: string | null) => void }) {
  const total = slices.reduce((s, x) => s + x.value, 0)
  return (
    <ul className="chart-touch divide-y divide-white/6" onPointerLeave={() => onHover?.(null)}>
      {slices.map((s) => (
        <li key={s.id} className="flex items-center gap-3 py-2" onPointerEnter={() => onHover?.(s.id)}>
          <span className="size-3 shrink-0 rounded-[4px]" style={{ background: s.color }} />
          <span className="min-w-0 flex-1 truncate text-[15px]">{s.name}</span>
          <span className="w-9 shrink-0 text-right text-[13px] text-ios-label2 tnum">{total > 0 ? `${Math.round((s.value / total) * 100)}%` : '–'}</span>
          <span className="shrink-0 text-right text-[15px] font-semibold tnum">
            <NumberFlow value={s.value} format={MYR_FORMAT} locales="en-MY" />
          </span>
        </li>
      ))}
    </ul>
  )
}

// ── Bars (a meter list) ─────────────────────────────────────────────────────

/**
 * One row per category: name, bar and figure. With a monthly amount set, the bar is how much of
 * it is used (full, and red, once over); without one, it is relative to the biggest figure.
 */
export function CategoryBars({ slices }: { slices: Slice[] }) {
  const scaleMax = Math.max(1, ...slices.map((s) => s.value))
  const share = (s: Slice) => (s.limit ? Math.min(1, s.value / s.limit) : s.value / scaleMax)
  return (
    <ul className="grid gap-3.5">
      {slices.map((s) => {
        const over = !!s.limit && s.value > s.limit
        return (
          <li key={s.id}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2 text-[15px]">
                <span className="size-3 shrink-0 rounded-[4px]" style={{ background: s.color }} />
                <span className="truncate">{s.name}</span>
              </span>
              <span className="shrink-0 text-[15px] font-semibold tnum">
                <NumberFlow value={s.value} format={MYR_FORMAT} locales="en-MY" />
                {!!s.limit && <span className="ml-1 text-[13px] font-normal text-ios-label2">of {money0(s.limit)}</span>}
              </span>
            </div>
            <div className="relative h-2.5 rounded-full bg-white/8">
              <motion.span
                className="absolute inset-y-0 left-0 rounded-full"
                initial={false}
                animate={{ width: `${Math.max(s.value > 0 ? 1.5 : 0, share(s) * 100)}%`, backgroundColor: over ? '#ff453a' : s.color }}
                transition={SPRING}
              />
            </div>
            {over && <p className="mt-1 text-xs text-ios-red">⚠ {money(s.value - s.limit!)} over this month's amount</p>}
          </li>
        )
      })}
    </ul>
  )
}

// ── Trend: last months, spending stacked by category beside savings ─────────

export interface TrendPoint {
  label: string
  /** Expense totals in category order. */
  expenses: { id: string; color: string; value: number }[]
  saved: number
  savedColor: string
}

const H = 210
const PAD = { top: 10, right: 4, bottom: 24, left: 48 }

export function TrendChart({ points }: { points: TrendPoint[] }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(560)
  const [hover, setHover] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const spentOf = (p: TrendPoint) => p.expenses.reduce((s, e) => s + e.value, 0)
  // An empty chart still gets a sensible scale (RM0–100), not fractions of a ringgit.
  const ticks = niceTicks(Math.max(100, ...points.map((p) => Math.max(spentOf(p), p.saved))))
  const yMax = ticks[ticks.length - 1]
  const plotW = width - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const slot = plotW / Math.max(1, points.length)
  const barW = Math.max(6, Math.min(22, slot * 0.3))
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH
  const hovered = hover !== null ? points[hover] : null

  return (
    <div ref={wrap} className="chart-touch relative w-full min-w-0" onPointerLeave={() => setHover(null)} onContextMenu={(e) => e.preventDefault()}>
      <svg width={width} height={H} role="img" aria-label="Spending by category and savings, last months" className="block overflow-visible">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke="#ffffff" strokeOpacity={v === 0 ? 0.22 : 0.07} />
            <text x={PAD.left - 8} y={y(v)} dy="0.35em" textAnchor="end" className="fill-ios-label2 text-[11px] tnum">
              {moneyShort(v)}
            </text>
          </g>
        ))}
        {points.map((p, i) => {
          const cx = PAD.left + i * slot + slot / 2
          const xSpent = cx - barW - 1
          const xSaved = cx + 1
          const base = y(0)
          // Stack the expenses, each segment 2px apart; only the top one is rounded.
          const segs: { id: string; color: string; top: number; bottom: number }[] = []
          let acc = 0
          let bottom = base
          const nonZero = p.expenses.filter((e) => e.value > 0)
          p.expenses.forEach((e) => {
            acc += e.value
            const top = y(acc)
            segs.push({ id: e.id, color: e.color, top, bottom: e.value > 0 ? bottom : top })
            if (e.value > 0) bottom = top - 2
          })
          const lastId = nonZero[nonZero.length - 1]?.id
          return (
            <g key={p.label + i} opacity={hover === null || hover === i ? 1 : 0.45} style={{ transition: 'opacity 120ms' }}>
              {segs.map((s) => (
                <SpringBar key={s.id} x={xSpent} w={barW} top={Math.min(s.top, s.bottom)} bottom={s.bottom} color={s.color} round={s.id === lastId} />
              ))}
              <SpringBar x={xSaved} w={barW} top={y(p.saved)} bottom={base} color={p.savedColor} round />
              <text x={cx} y={H - 7} textAnchor="middle" className="fill-ios-label2 text-[11px]">
                {p.label}
              </text>
              <rect x={PAD.left + i * slot} y={PAD.top} width={slot} height={plotH} fill="transparent" onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)} />
            </g>
          )
        })}
      </svg>
      <AnimatePresence>
        {hovered && hover !== null && (
          <motion.div
            key="tip"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1, left: Math.min(Math.max(PAD.left + hover * slot + slot / 2, 80), width - 80) }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={SPRING}
            className="pointer-events-none absolute top-0 z-10 w-40 -translate-x-1/2 rounded-2xl border border-white/10 bg-ios-raised/95 p-3 text-xs shadow-xl backdrop-blur"
          >
            <div className="mb-1 font-semibold text-white">{hovered.label}</div>
            <div className="flex justify-between text-ios-label2">
              <span>Spent</span>
              <span className="text-white tnum">{money0(spentOf(hovered))}</span>
            </div>
            <div className="flex justify-between text-ios-label2">
              <span>Saved</span>
              <span className="text-white tnum">{money0(hovered.saved)}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
