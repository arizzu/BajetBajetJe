/**
 * Lite glass: turns off the kit's WebGL glass on this device, so every glass control keeps the
 * flat look the kit already gives it when a device has no WebGL. Animations stay. On by default
 * on Android, where the glass is heavy; kept per device (in localStorage), not in the sheet.
 *
 * The kit has no switch of its own, so this hides WebGL from it: imported first in main.tsx,
 * before any glass is drawn, it makes asking a canvas for WebGL answer "none". Every part of the
 * kit checks for that and falls back. The app draws its charts in SVG, so nothing else uses WebGL.
 */
const KEY = 'bbj.liteGlass'

export function liteGlassOn(): boolean {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved !== null) return saved === '1'
  } catch {
    // No storage: use the default.
  }
  return /Android/i.test(navigator.userAgent)
}

/** Save the choice and reload: the glass engine is set up once, when the app opens. */
export function setLiteGlass(on: boolean) {
  localStorage.setItem(KEY, on ? '1' : '0')
  location.reload()
}

if (typeof window !== 'undefined' && liteGlassOn()) {
  const getContext = HTMLCanvasElement.prototype.getContext
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
    if (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl') return null
    return (getContext as (this: HTMLCanvasElement, type: string, ...rest: unknown[]) => RenderingContext | null).call(this, type, ...rest)
  } as typeof getContext
}

/**
 * Firefox on Android draws CSS backdrop blur badly on anything that moves (ghost copies left
 * behind: the tab bar, sliding tab highlights). There, the app goes without it: index.css turns
 * the blur off under `html.no-backdrop` and makes the glass surfaces nearly solid instead.
 */
if (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent) && /Firefox\//.test(navigator.userAgent)) {
  document.documentElement.classList.add('no-backdrop')
}
