/**
 * Talks to the Google Apps Script web app bound to your Google Sheet (see apps-script/Code.gs).
 *
 * Every call is a POST with a text/plain JSON body: Apps Script web apps don't answer CORS
 * preflights, and text/plain keeps the request "simple" so the browser sends none. The shared
 * token travels in the body, never in the URL.
 */

export interface SheetsConfig {
  url: string
  token: string
}

const KEY = 'bbj.sheets'

export function loadSheetsConfig(): SheetsConfig | null {
  try {
    const raw = localStorage.getItem(KEY)
    const cfg = raw ? (JSON.parse(raw) as SheetsConfig) : null
    return cfg?.url ? cfg : null
  } catch {
    return null
  }
}

export function saveSheetsConfig(cfg: SheetsConfig | null) {
  if (cfg) localStorage.setItem(KEY, JSON.stringify(cfg))
  else localStorage.removeItem(KEY)
}

export async function callSheets<T = unknown>(cfg: SheetsConfig, action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(cfg.url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action, token: cfg.token, ...payload }),
    redirect: 'follow',
  })
  if (!res.ok) throw new Error(`Google Sheets answered ${res.status}`)
  const data = (await res.json()) as { ok: boolean; error?: string; data?: T }
  if (!data.ok) throw new Error(data.error || 'Google Sheets refused the request')
  return data.data as T
}
