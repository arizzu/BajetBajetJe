import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import { GlassInput } from '@/components/liquid-glass/glass-input'

/**
 * Pick any colour: hue and strength on a colour wheel, brightness on a slider below it, or type
 * it as hex or as red, green and blue. Drag anywhere on the wheel or the slider.
 */
export function ColorWheel({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  // Hue/saturation/brightness live here, so the knob keeps its hue even at black or white.
  const [hsv, setHsv] = useState(() => rgbToHsv(hexToRgb(value) ?? [51, 140, 237]))
  const last = useRef(value)
  useEffect(() => {
    // A new colour from outside (a typed one is already in step).
    if (value.toLowerCase() !== last.current.toLowerCase()) {
      const rgb = hexToRgb(value)
      if (rgb) setHsv(rgbToHsv(rgb))
      last.current = value
    }
  }, [value])

  const commit = (next: Hsv) => {
    setHsv(next)
    const hex = rgbToHex(hsvToRgb(next))
    last.current = hex
    onChange(hex)
  }
  const [h, s, v] = hsv
  const hex = rgbToHex(hsvToRgb(hsv))
  const pure = rgbToHex(hsvToRgb([h, s, 1]))

  const wheel = useRef<HTMLDivElement>(null)
  const pickOnWheel = (e: ReactPointerEvent) => {
    const r = wheel.current!.getBoundingClientRect()
    const dx = e.clientX - (r.left + r.width / 2)
    const dy = e.clientY - (r.top + r.height / 2)
    const hue = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360
    commit([hue, Math.min(1, Math.hypot(dx, dy) / (r.width / 2)), v || 1])
  }
  const slider = useRef<HTMLDivElement>(null)
  const pickOnSlider = (e: ReactPointerEvent) => {
    const r = slider.current!.getBoundingClientRect()
    commit([h, s, Math.min(1, Math.max(0, (e.clientX - r.left) / r.width))])
  }
  const drag = (pick: (e: ReactPointerEvent) => void) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      pick(e)
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e)
    },
  })

  const angle = (h * Math.PI) / 180
  const rgb = hsvToRgb(hsv)

  return (
    <div className="grid min-w-0 gap-4 pt-1 select-none">
      <div className="flex items-center justify-center gap-5">
        {/* The wheel: hue round the edge, white at the centre; darkened by the brightness. */}
        <div
          ref={wheel}
          role="slider"
          aria-label="Hue and strength"
          aria-valuetext={hex}
          aria-valuenow={Math.round(h)}
          className="relative size-48 shrink-0 cursor-crosshair touch-none rounded-full"
          style={{
            background: 'radial-gradient(closest-side, #fff, rgba(255,255,255,0)), conic-gradient(red, yellow, lime, cyan, blue, magenta, red)',
          }}
          {...drag(pickOnWheel)}
        >
          <div className="pointer-events-none absolute inset-0 rounded-full bg-black" style={{ opacity: 1 - v }} />
          <span
            className="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_2px_8px_rgba(0,0,0,0.5)]"
            style={{ left: `${50 + Math.sin(angle) * s * 50}%`, top: `${50 - Math.cos(angle) * s * 50}%`, background: hex }}
          />
        </div>
      </div>

      {/* Brightness. */}
      <div
        ref={slider}
        role="slider"
        aria-label="Brightness"
        aria-valuenow={Math.round(v * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="relative mx-3.5 h-7 cursor-pointer touch-none rounded-full"
        style={{ background: `linear-gradient(to right, #000, ${pure})` }}
        {...drag(pickOnSlider)}
      >
        <span
          className="pointer-events-none absolute top-1/2 size-8 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_2px_8px_rgba(0,0,0,0.5)]"
          style={{ left: `${v * 100}%`, background: hex }}
        />
      </div>

      <div className="grid min-w-0 grid-cols-[repeat(3,minmax(0,1fr))] gap-2 [&>label:first-child]:col-span-3">
        <TypedField label="Hex" start="#" text={hex.slice(1).toUpperCase()} maxLength={6} filter={/[^0-9a-f]/gi} parse={(t) => (t.length === 6 ? hexToRgb(`#${t}`) : null)} onRgb={(c) => commit(rgbToHsv(c))} />
        {(['R', 'G', 'B'] as const).map((name, i) => (
          <TypedField
            key={name}
            label={name}
            text={String(rgb[i])}
            maxLength={3}
            filter={/[^0-9]/g}
            parse={(t) => {
              const n = Number(t)
              if (t === '' || n > 255) return null
              const next = [...rgb] as Rgb
              next[i] = n
              return next
            }}
            onRgb={(c) => commit(rgbToHsv(c))}
          />
        ))}
      </div>
    </div>
  )
}

/** A small field that shows the colour and applies what you type once it is a whole value. */
function TypedField({ label, start, text, maxLength, filter, parse, onRgb }: { label: string; start?: string; text: string; maxLength: number; filter: RegExp; parse: (t: string) => Rgb | null; onRgb: (c: Rgb) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="px-1 text-[11px] font-medium text-ios-label2">{label}</span>
      <GlassInput
        material="tinted"
        className="w-full bg-ios-raised"
        inputClassName="tnum"
        aria-label={label}
        inputMode={label === 'Hex' ? 'text' : 'numeric'}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        maxLength={maxLength}
        clearable={false}
        start={start ? <span className="text-ios-label2">{start}</span> : undefined}
        value={draft ?? text}
        onValueChange={(t: string) => {
          const clean = t.replace(filter, '').slice(0, maxLength)
          setDraft(clean)
          const c = parse(clean)
          if (c) onRgb(c)
        }}
        onBlur={() => setDraft(null)}
      />
    </label>
  )
}

type Rgb = [number, number, number]
type Hsv = [number, number, number]

export function hexToRgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

const rgbToHex = ([r, g, b]: Rgb) => `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`

function rgbToHsv([r, g, b]: Rgb): Hsv {
  const [R, G, B] = [r / 255, g / 255, b / 255]
  const max = Math.max(R, G, B)
  const d = max - Math.min(R, G, B)
  let h = 0
  if (d) h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4
  return [(h * 60 + 360) % 360, max ? d / max : 0, max]
}

function hsvToRgb([h, s, v]: Hsv): Rgb {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255)
  }
  return [f(5), f(3), f(1)]
}
