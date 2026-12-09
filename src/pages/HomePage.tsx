import { HugeiconsIcon } from '@hugeicons/react'
import { ChartIncreaseIcon } from '@hugeicons/core-free-icons'
import NumberFlow from '@number-flow/react'

import { PageHeader, Panel, SyncBadge } from '@/components/ui'
import { ledgerBalance } from '@/lib/asb'
import { MYR_FORMAT } from '@/lib/format'
import { useStore } from '@/lib/store'

export function HomePage() {
  const { data } = useStore()
  return (
    <>
      <PageHeader title="BajetBajetJe" subtitle="Expense and savings charts are coming next" action={<SyncBadge />} />
      <div className="grid gap-3 md:grid-cols-2">
        <Panel>
          <a href="#/investment" className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-full bg-series-1/15 text-series-1">
              <HugeiconsIcon icon={ChartIncreaseIcon} className="size-5" />
            </span>
            <div>
              <p className="text-[13px] text-ios-label2">ASB balance</p>
              <p className="text-2xl font-semibold tnum">
                <NumberFlow value={ledgerBalance(data.asbLedger)} format={MYR_FORMAT} locales="en-MY" />
              </p>
            </div>
          </a>
        </Panel>
      </div>
    </>
  )
}
