// Settings that stay in this browser. fps 0 = no limit, res 0 = automatic (gfx.ts), shadow 0 none 1 light 2 soft.
export interface Prefs { voice: number; mic: number; sfx: number; sens: number; fov: number; nr: number; micId: string; invY: boolean; tags: boolean; map: boolean; fps: number; res: number; shadow: number; aa: boolean; perf: boolean }
const DEF: Prefs = { voice: 1, mic: 1, sfx: 1, sens: 1, fov: 60, nr: 1, micId: '', invY: false, tags: true, map: true, fps: 60, res: 0, shadow: 1, aa: true, perf: false };
export const prefs: Prefs = { ...DEF };
try { const o = JSON.parse(localStorage.getItem('village.set') ?? '{}'); for (const k of Object.keys(DEF) as (keyof Prefs)[]) if (typeof o[k] === typeof DEF[k]) (prefs as any)[k] = o[k]; } catch { /* private window */ }
const subs = new Set<() => void>();
export const onPrefs = (f: () => void) => { subs.add(f); f(); };
export function setPref(p: Partial<Prefs>) { Object.assign(prefs, p); try { localStorage.setItem('village.set', JSON.stringify(prefs)); } catch { /* private window */ } subs.forEach((f) => f()); }
