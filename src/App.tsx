import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'

import { GlassToaster } from '@/components/liquid-glass/glass-toast'
import { TabBar, type Page } from '@/components/TabBar'
import { HistoryPage } from '@/pages/HistoryPage'
import { HomePage } from '@/pages/HomePage'
import { InvestmentPage } from '@/pages/InvestmentPage'
import { SettingsPage } from '@/pages/SettingsPage'

const PAGES: Page[] = ['home', 'history', 'investment', 'settings']

/** The page lives in the URL hash (#/investment), so it works on GitHub Pages and survives reloads. */
function readHash(): Page {
  const name = location.hash.replace(/^#\/?/, '') as Page
  return PAGES.includes(name) ? name : 'home'
}

export default function App() {
  const [page, setPage] = useState<Page>(readHash)

  useEffect(() => {
    const onHash = () => setPage(readHash())
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  const go = (next: Page) => {
    if (next === page) return
    location.hash = `/${next}`
    scrollTo({ top: 0 })
  }

  return (
    <>
      {/* Pages only fade: their contents stay still while switching. */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.main
          key={page}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="mx-auto w-full max-w-6xl px-4 pt-[max(env(safe-area-inset-top),1.25rem)] pb-36 sm:px-6 lg:px-8"
        >
          {page === 'home' && <HomePage />}
          {page === 'history' && <HistoryPage />}
          {page === 'investment' && <InvestmentPage />}
          {page === 'settings' && <SettingsPage />}
        </motion.main>
      </AnimatePresence>

      <TabBar page={page} onChange={go} />
      <GlassToaster side="top" align="center" aria-label="Notifications" />
    </>
  )
}
