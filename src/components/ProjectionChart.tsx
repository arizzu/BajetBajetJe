import { AnimatePresence, motion, useSpring, useTransform } from 'motion/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import type { YearRow } from '@/lib/asb'
import { money0, moneyShort } from '@/lib/format'
import { SPRING } from './ui'

const H = 240
const PAD = { top: 12, right: 4, bottom: 26, left: 52 }
const GAP = 2 // surface gap between stacked segments

/** Ticks on a 1-2-2.5-5 scale, about four of them. */
export function niceTicks(max: number) {
  if (max <= 0) return [0]
  const raw = max / 4
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw) ?? raw
  const ticks: number[] = []
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(v)
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step)
  return ticks
}

/** A bar segment whose top and bottom ride springs: the chart moves as the inputs change. */
export function SpringBar({ x, w, top, bottom, color, round }: { x: number; w: number; top: number; bottom: number; color: string; round: boolean }) {
  const t = useSpring(bottom, SPRING)
  const b = useSpring(bottom, SPRING)
  const sx = useSpring(x, SPRING)
  const sw = useSpring(w, SPRING)
  useEffect(() => {
    t.set(top)
    b.set(bottom)
    sx.set(x)
    sw.set(w)
  }, [top, bottom, x, w, t, b, sx, sw])
  const d = useTransform([t, b, sx, sw], ([tv, bv, xv, wv]: number[]) => {
    const h = Math.max(0, bv - tv)
    if (h < 0.5) return ''
    const r = round ? Math.min(4, h, wv / 2) : 0
    return `M${xv},${bv}V${tv + r}Q${xv},${tv} ${xv + r},${tv}H${xv + wv - r}Q${xv + wv},${tv} ${xv + wv},${tv + r}V${bv}Z`
  })
  return <motion.path d={d} fill={color} />
}

export function ProjectionChart({ rows }: { rows: YearRow[] }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  const [hover, setHover] = useState<number | null>(null)

  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const { ticks, yMax } = useMemo(() => {
    const max = Math.max(1, ...rows.map((r) => r.principal + r.earned))
    const ticks = niceTicks(max)
    return { ticks, yMax: ticks[ticks.length - 1] }
  }, [rows])

  const plotW = width - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const slot = plotW / Math.max(1, rows.length)
  const barW = Math.max(3, Math.min(28, slot * 0.62))
  const y = (v: number) => PAD.top + plotH - (v / yMax) * plotH
  const labelEvery = Math.ceil(rows.length / Math.max(2, Math.floor(plotW / 44)))
  const hovered = hover !== null ? rows[hover] : null

  return (
    <div ref={wrap} className="relative w-full min-w-0 select-none" onPointerLeave={() => setHover(null)}>
      {/* Legend: two series, so it is always there; identity never rests on colour alone. */}
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ios-label2">
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-series-1" /> Your deposits
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm bg-series-2" /> Dividends earned
        </span>
      </div>

      <svg width={width} height={H} role="img" aria-label="Projected ASB balance by year: your deposits and dividends earned" className="block overflow-visible">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke="#ffffff" strokeOpacity={v === 0 ? 0.22 : 0.07} />
            <text x={PAD.left - 8} y={y(v)} dy="0.35em" textAnchor="end" className="fill-ios-label2 text-[11px] tnum">
              {moneyShort(v)}
            </text>
          </g>
        ))}

        {rows.map((r, i) => {
          const x = PAD.left + i * slot + (slot - barW) / 2
          const base = y(0)
          const pTop = y(Math.max(0, r.principal))
          const eTop = y(Math.max(0, r.principal + r.earned))
          const hasEarned = base - eTop - (base - pTop) > GAP + 0.5
          return (
            <g key={r.year} opacity={hover === null || hover === i ? 1 : 0.45} style={{ transition: 'opacity 120ms' }}>
              <SpringBar x={x} w={barW} top={pTop} bottom={base} color="var(--color-series-1)" round={!hasEarned} />
              <SpringBar x={x} w={barW} top={eTop} bottom={hasEarned ? pTop - GAP : pTop} color="var(--color-series-2)" round />
              {(i % labelEvery === 0 || i === rows.length - 1) && (
                <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="fill-ios-label2 text-[11px] tnum">
                  {r.current ? 'Now' : `'${String(r.year).slice(2)}`}
                </text>
              )}
              {/* Hit target: the whole column, bigger than the bar. */}
              <rect
                x={PAD.left + i * slot}
                y={PAD.top}
                width={slot}
                height={plotH}
                fill="transparent"
                onPointerEnter={() => setHover(i)}
                onPointerDown={() => setHover(i)}
              />
            </g>
          )
        })}
      </svg>

      <AnimatePresence>
        {hovered && hover !== null && (
          <motion.div
            key="tip"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1, left: Math.min(Math.max(PAD.left + hover * slot + slot / 2, 90), width - 90) }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={SPRING}
            className="pointer-events-none absolute top-6 z-10 w-44 -translate-x-1/2 rounded-2xl border border-white/10 bg-ios-raised/95 p-3 text-xs shadow-xl backdrop-blur"
          >
            <div className="mb-1.5 font-semibold text-white">
              {hovered.current ? `${hovered.year} (now)` : hovered.year} · after Jan dividend
            </div>
            <TipRow swatch="bg-series-1" label="Deposits" value={money0(hovered.principal)} />
            <TipRow swatch="bg-series-2" label="Dividends" value={money0(hovered.earned)} />
            <div className="mt-1.5 flex justify-between border-t border-white/10 pt-1.5 font-semibold text-white">
              <span>Total</span>
              <span className="tnum">{money0(hovered.principal + hovered.earned)}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function TipRow({ swatch, label, value }: { swatch: string; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2 py-0.5 text-ios-label2">
      <span className="inline-flex items-center gap-1.5">
        <span className={`size-2 rounded-sm ${swatch}`} />
        {label}
      </span>
      <span className="text-white tnum">{value}</span>
    </div>
  )
}
