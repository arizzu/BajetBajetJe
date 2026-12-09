import { PageHeader, Panel } from '@/components/ui'

export function HistoryPage() {
  return (
    <>
      <PageHeader title="History" subtitle="Every expense and transaction, by date" />
      <Panel>
        <p className="text-sm text-ios-label2">Coming next: all-time list (10 at a time with Load more), a single date, a date range, and a time range.</p>
      </Panel>
    </>
  )
}
