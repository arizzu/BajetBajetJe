import { HugeiconsIcon } from '@hugeicons/react'
import { GoogleSheetIcon, Link02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { toast } from '@/components/liquid-glass/glass-toast'
import { PageHeader, Panel, PanelTitle, SyncBadge } from '@/components/ui'
import { useStore } from '@/lib/store'

export function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" action={<SyncBadge />} />
      <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
        <SheetsConnection />
        <Panel>
          <PanelTitle>Categories & start of month</PanelTitle>
          <p className="text-sm text-ios-label2">Coming next: expense and savings categories, their fixed monthly amounts, and the day your month starts.</p>
        </Panel>
      </div>
    </>
  )
}

function SheetsConnection() {
  const { sheets, connect, disconnect, reload, status } = useStore()
  const [url, setUrl] = useState(sheets?.url ?? '')
  const [token, setToken] = useState(sheets?.token ?? '')

  const save = async () => {
    try {
      await connect({ url: url.trim(), token: token.trim() })
      toast.success('Connected to Google Sheets')
    } catch (err) {
      toast.error('Could not connect', { description: err instanceof Error ? err.message : String(err) })
    }
  }

  return (
    <Panel>
      <PanelTitle>
        <span className="inline-flex items-center gap-2">
          <HugeiconsIcon icon={GoogleSheetIcon} className="size-5 text-ios-green" /> Google Sheets
        </span>
      </PanelTitle>
      <p className="mb-4 text-sm text-ios-label2">
        {sheets
          ? 'Your data is read from and saved to your Google Sheet.'
          : 'Until you connect a sheet, data is kept on this device only. Set up the Apps Script from the README, then paste its web app URL and your token here.'}
      </p>
      <div className="grid gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="px-1 text-[13px] font-medium text-ios-label2">Web app URL</span>
          <GlassInput
            material="tinted"
            className="w-full bg-ios-raised"
            type="url"
            placeholder="https://script.google.com/macros/s/…/exec"
            value={url}
            onValueChange={(v: string) => setUrl(v)}
            start={<HugeiconsIcon icon={Link02Icon} />}
            clearLabel="Clear URL"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="px-1 text-[13px] font-medium text-ios-label2">Token</span>
          <GlassInput
            material="tinted"
            className="w-full bg-ios-raised"
            type="password"
            autoComplete="off"
            placeholder="The TOKEN you set in the script"
            value={token}
            onValueChange={(v: string) => setToken(v)}
            clearLabel="Clear token"
          />
        </label>
        <div className="flex flex-wrap justify-end gap-2 pt-1">
          {sheets && (
            <>
              <GlassButton material="tinted" className="bg-ios-raised text-white" onClick={disconnect}>
                Disconnect
              </GlassButton>
              <GlassButton material="tinted" className="bg-ios-raised text-white" onClick={() => reload()} disabled={status === 'loading'}>
                Reload
              </GlassButton>
            </>
          )}
          <GlassButton material="tinted" className="bg-ios-blue text-white" disabled={!url.trim() || !token.trim()} onClick={save}>
            {sheets ? 'Save' : 'Connect'}
          </GlassButton>
        </div>
      </div>
    </Panel>
  )
}
