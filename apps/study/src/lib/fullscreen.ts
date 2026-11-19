/** Browser (Chrome) fullscreen helpers. */
export const isFullscreen = () => !!document.fullscreenElement
export async function enterFullscreen(el: HTMLElement = document.documentElement) {
  try { if (!document.fullscreenElement) await el.requestFullscreen() } catch { /* not allowed (e.g. iframe) */ }
}
export async function exitFullscreen() {
  try { if (document.fullscreenElement) await document.exitFullscreen() } catch { /* ignore */ }
}
