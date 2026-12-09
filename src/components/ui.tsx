import { motion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'

import { GlassInput } from '@/components/liquid-glass/glass-input'
import { parseAmount } from '@/lib/format'
import { useStore } from '@/lib/store'

/** The springs used across the app: snappy with a little overshoot, like iOS. */
export const SPRING = { type: 'spring', stiffness: 420, damping: 32, mass: 0.9 } as const
export const SOFT_SPRING = { type: 'spring', stiffness: 260, damping: 26 } as const

/** A plain panel (the docs keep big surfaces plain; glass goes on controls). */
export function Panel({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`rounded-[28px] bg-ios-panel p-4 sm:p-5 ${className}`} {...rest}>
      {children}
    </section>
  )
}

export function PanelTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
      <h2 className="text-[15px] font-semibold text-white">{children}</h2>
      {action}
    </div>
  )
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-5 flex items-end justify-between gap-4 pt-2">
      <div>
        <h1 className="text-[34px] leading-tight font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[15px] text-ios-label2">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}

/** Where the data lives right now: on this device, or synced with Google Sheets. */
export function SyncBadge() {
  const { status } = useStore()
  const label = { local: 'On this device', loading: 'Loading…', synced: 'Google Sheets', saving: 'Saving…', error: 'Sync error' }[status]
  const dot = { local: 'bg-ios-label2', loading: 'bg-amber-400', synced: 'bg-ios-green', saving: 'bg-amber-400', error: 'bg-ios-red' }[status]
  return (
    <span className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-ios-panel px-3 text-xs font-medium whitespace-nowrap text-ios-label2">
      <motion.span
        key={status}
        initial={{ scale: 0.3 }}
        animate={{ scale: 1 }}
        transition={SPRING}
        className={`size-2 rounded-full ${dot} ${status === 'saving' || status === 'loading' ? 'animate-pulse' : ''}`}
      />
      {label}
    </span>
  )
}

/**
 * A labelled number field. Keeps the typed text while you type (so "1." is not eaten) and reports
 * the number as it changes. Tinted glass: the panel behind it is flat, so clear glass has nothing to bend.
 */
export function NumberField({
  label,
  value,
  onChange,
  prefix,
  suffix,
  hint,
  decimals = false,
}: {
  label: string
  value: number
  onChange: (n: number) => void
  prefix?: string
  suffix?: string
  hint?: string
  decimals?: boolean
}) {
  const [text, setText] = useState(() => String(value))
  // Follow outside changes (a preset, a sync) without fighting the typing.
  useEffect(() => {
    setText((t) => (parseAmount(t) === value ? t : String(value)))
  }, [value])

  return (
    <label className="flex flex-col gap-1.5">
      <span className="px-1 text-[13px] font-medium text-ios-label2">{label}</span>
      <GlassInput
        material="tinted"
        className="w-full bg-ios-raised"
        inputMode={decimals ? 'decimal' : 'numeric'}
        value={text}
        clearable={false}
        start={prefix ? <span className="text-ios-label2">{prefix}</span> : undefined}
        end={suffix ? <span className="text-ios-label2">{suffix}</span> : undefined}
        onValueChange={(next: string) => {
          const cleaned = next.replace(decimals ? /[^0-9.]/g : /[^0-9]/g, '')
          setText(cleaned)
          onChange(parseAmount(cleaned))
        }}
        inputClassName="tnum"
      />
      {hint && <span className="px-1 text-xs text-ios-label2">{hint}</span>}
    </label>
  )
}

/** A label on the leading edge, the value on the trailing one. */
export function Row({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <div className="text-[15px] text-white">{label}</div>
        {sub && <div className="text-xs text-ios-label2">{sub}</div>}
      </div>
      <div className="shrink-0 text-right text-[15px] font-semibold text-white tnum">{value}</div>
    </div>
  )
}
