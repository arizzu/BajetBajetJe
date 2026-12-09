import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { ChartIncreaseIcon, Clock01Icon, Home01Icon, Settings01Icon } from '@hugeicons/core-free-icons'

import { GlassCard, GlassLens } from '@/components/liquid-glass'

export type Page = 'home' | 'history' | 'investment' | 'settings'

const TABS: { page: Page; label: string; icon: IconSvgElement }[] = [
  { page: 'home', label: 'Home', icon: Home01Icon },
  { page: 'history', label: 'History', icon: Clock01Icon },
  { page: 'investment', label: 'Invest', icon: ChartIncreaseIcon },
  { page: 'settings', label: 'Settings', icon: Settings01Icon },
]

/**
 * The floating tab bar, iOS 26 style: a capsule of clear glass that bends the page scrolling
 * under it, with the selection as Liquid Glass's travelling lens (GlassLens on our own tabs,
 * because GlassTabs is meant for switching views, not pages).
 */
export function TabBar({ page, onChange }: { page: Page; onChange: (page: Page) => void }) {
  return (
    <nav
      aria-label="Main"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(env(safe-area-inset-bottom),1rem)]"
    >
      <GlassCard className="pointer-events-auto rounded-full p-1.5" blur={4} tint={0.5}>
        <div role="tablist" aria-label="Pages" className="relative isolate flex gap-1">
          <GlassLens value={page} />
          {TABS.map((tab) => {
            const selected = tab.page === page
            return (
              <button
                key={tab.page}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onChange(tab.page)}
                className={`relative flex h-14 w-[4.25rem] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold select-none sm:h-12 sm:w-auto sm:flex-row sm:gap-2 sm:px-5 sm:text-sm ${
                  selected ? 'text-ios-blue [[data-glass-traveling]_&]:text-white/70' : 'text-white/70'
                }`}
              >
                {selected && (
                  <span data-glass-highlight className="absolute inset-0 rounded-full bg-[#3a3a3c] [[data-glass-moving]_&]:opacity-0" />
                )}
                <HugeiconsIcon icon={tab.icon} className="relative z-20 size-6 sm:size-5" strokeWidth={selected ? 2 : 1.6} />
                <span className="relative z-20">{tab.label}</span>
              </button>
            )
          })}
        </div>
      </GlassCard>
    </nav>
  )
}
