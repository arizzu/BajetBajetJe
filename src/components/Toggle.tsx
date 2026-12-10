import { motion } from 'motion/react'
import { useId } from 'react'

import { Switch as GlassSwitch, type SwitchProps } from '@/components/liquid-glass/controls/Switch'
import { liteGlassOn } from '@/lib/liteGlass'
import { SPRING } from './ui'

const LITE = liteGlassOn()

/**
 * An on/off switch. The kit's glass switch normally; with Lite glass, a flat iOS one. The kit's
 * switch draws with WebGL and shows nothing without it, so Lite glass needs a switch of its own.
 */
export function Switch(props: SwitchProps) {
  return LITE ? <FlatSwitch {...props} /> : <GlassSwitch {...props} />
}

function FlatSwitch({ checked = false, onChange, label, description, color = '#30d158', disabled, name }: SwitchProps) {
  const id = useId()
  return (
    <div className="inline-flex items-center gap-3">
      {(label || description) && (
        <label htmlFor={id} className={`min-w-0 flex-1 ${disabled ? 'opacity-40' : 'cursor-pointer'}`}>
          {label && <span className="block text-[15px] font-medium">{label}</span>}
          {description && <span className="block text-xs text-ios-label2">{description}</span>}
        </label>
      )}
      <motion.button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label ? undefined : 'Switch'}
        disabled={disabled}
        onClick={() => onChange?.(!checked)}
        whileTap={{ scale: 0.94 }}
        animate={{ backgroundColor: checked ? color : 'rgba(120,120,128,0.36)' }}
        transition={SPRING}
        className="relative h-[31px] w-[51px] shrink-0 cursor-pointer rounded-full disabled:cursor-not-allowed disabled:opacity-40"
      >
        <motion.span
          animate={{ x: checked ? 20 : 0 }}
          transition={SPRING}
          className="absolute top-[2px] left-[2px] size-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,0.15),0_3px_1px_rgba(0,0,0,0.06)]"
        />
      </motion.button>
      {name && checked && <input type="hidden" name={name} value="on" />}
    </div>
  )
}
