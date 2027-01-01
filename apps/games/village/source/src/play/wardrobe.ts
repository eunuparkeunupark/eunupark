// The dressing room of the lobby: hair and its colour, skin, eyes, and every part of the face with sliders. No clothes, no ears.
import * as THREE from 'three';
import { DEFAULT_LOOK, HAIRS, HAIR_COLORS, HAIR_ORDER, IRISES, SKINS, cleanLook, makePerson, type Look, type Part } from '../low/person';
import { FACE0, FACE_TABS, TOP, MID, someFace } from '../../../../../world/js/low/facelook.js';

const $ = (id: string) => document.getElementById(id)!;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
interface Group { name: string; part: Part; colors: string[] }
interface FaceTab { id: string; name: string; type: string; kind: string; kinds: string[]; slides: string[][] }
const SKIN: Group = { name: '피부색', part: 'skin', colors: SKINS }, IRIS: Group = { name: '눈동자색', part: 'eye', colors: IRISES }, DYE: Group = { name: '머리색', part: 'hc', colors: HAIR_COLORS };
const TABS = [{ id: 'hair', name: '머리', chips: DYE, face: null as FaceTab | null }, ...(FACE_TABS as FaceTab[]).map((f) => ({ id: f.id, name: f.name, chips: f.id === 'jaw' ? SKIN : f.id === 'eye' ? IRIS : null, face: f as FaceTab | null }))];
const MANY = 160;
/** where the pictures of each tab look: height, distance, how far the head is turned */
const CLOSE: Record<string, [number, number, number]> = { jaw: [1.12, 2.15, 0.16], eye: [1.16, 1.3, 0.12], brow: [1.22, 1.3, 0.12], nose: [1.08, 1.35, 0.72], lip: [0.95, 1.2, 0.1] };

export function makeWardrobe(renderer: THREE.WebGLRenderer, get: () => Look, set: (l: Look, done: boolean) => void) {
  const tabs = $('lkTabs'), pane = $('lkPane'), undoB = $('lkUndo') as HTMLButtonElement;
  let tab = TABS[0]; const past: Look[] = [];

  // ---------- little pictures, a few at a time so that a slider never waits for them ----------
  const shots = new Map<string, string>(); let todo: (() => void)[] = [], timer = 0;
  const snap = (who: ReturnType<typeof makePerson>, near: string) => {
    const N = 168, rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 }), sc = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, 1, 0.1, 20); rt.texture.colorSpace = THREE.SRGBColorSpace;
    const d = new THREE.DirectionalLight('#fff1d2', 2.4); d.position.set(2, 4, 5); sc.add(d, new THREE.HemisphereLight('#e6f2ff', '#b9b4a4', 1.7), who.root);
    const at = CLOSE[near]; if (at) { who.root.rotation.y = at[2]; const x = near === 'nose' ? 0.19 : 0; c.position.set(x, at[0] + 0.03, at[1]); c.lookAt(x, at[0], 0); } else { who.root.rotation.y = 0.45; c.position.set(1.1, 1.4, 2.8); c.lookAt(0, 1.22, 0); }
    const a = renderer.getClearAlpha(); renderer.setClearAlpha(0); renderer.setRenderTarget(rt); renderer.render(sc, c);
    const px = new Uint8Array(N * N * 4); renderer.readRenderTargetPixels(rt, 0, 0, N, N, px); renderer.setRenderTarget(null); renderer.setClearAlpha(a); rt.dispose(); who.dispose();
    const cv = make('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d')!, im = g.createImageData(N, N);
    for (let y = 0; y < N; y++) im.data.set(px.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), y * N * 4);
    g.putImageData(im, 0, 0); return cv.toDataURL();
  };
  const run = () => { timer = 0; const end = performance.now() + 9; while (todo.length && performance.now() < end) todo.shift()!(); if (todo.length) timer = window.setTimeout(run, 24); };
  const shot = (im: HTMLImageElement, l: Look, near: string) => {
    const key = JSON.stringify(l) + near, had = shots.get(key); if (had) { im.src = had; return; }
    todo.push(() => { const u = snap(makePerson(l), near); shots.set(key, u); if (shots.size > MANY) shots.delete(shots.keys().next().value!); im.src = u; }); if (!timer) timer = window.setTimeout(run, 0);
  };
  /** the picture of each kind is of the face as it is now */
  let pics: (() => void)[] = []; const develop = () => { todo = []; for (const p of pics) p(); };

  // ---------- changing ----------
  const same = (a: Look, b: Look) => JSON.stringify(a) === JSON.stringify(b);
  const keep = () => { const l = get(); if (!past.length || !same(past[past.length - 1], l)) { past.push(l); if (past.length > 80) past.shift(); } };
  const put = (l: Look) => { if (same(l, get())) return; keep(); set(l, true); draw(); };
  const draw = () => {
    const at = pane.scrollTop, had = document.activeElement instanceof HTMLElement && pane.contains(document.activeElement) ? document.activeElement.dataset.k : null, l = get();
    todo = []; pics = []; pane.replaceChildren(); undoB.disabled = !past.length;
    for (const b of tabs.children) { const on = (b as HTMLElement).dataset.t === tab.id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
    const head = (t: string) => pane.append(make('h2', '', t));
    const card = (k: string, name: string, on: boolean, look: () => Look, near: string) => { const b = make('button', 'lk-card' + (on ? ' on' : '')), im = new Image(); im.alt = ''; b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', String(on)); b.append(im, name); pics.push(() => shot(im, look(), near)); b.addEventListener('click', () => put(look())); return b; };
    const f = tab.face;
    if (f) {
      head(f.kind); const grid = make('div', 'lk-kinds'); pane.append(grid); f.kinds.forEach((n, i) => grid.append(card(f.type + i, n, l.face[f.type] === i, () => ({ ...get(), face: { ...get().face, [f.type]: i } }), f.id)));
      head('세부 조절'); const box = make('div', 'lk-slides'); pane.append(box);
      for (const [k, name] of f.slides) {
        const row = make('label', 'lk-slide'), inp = make('input'), val = make('b'), show = () => { const n = +inp.value - MID; val.textContent = (n > 0 ? '+' : '') + n; };
        Object.assign(inp, { type: 'range', min: '0', max: String(TOP), step: '1' }); inp.value = String(l.face[k]); inp.dataset.k = k; row.append(make('span', '', name), inp, val); show(); box.append(row);
        let from: Look | null = null;
        inp.addEventListener('input', () => { from ??= get(); show(); set({ ...get(), face: { ...get().face, [k]: +inp.value } }, false); });
        inp.addEventListener('change', () => { if (from && !same(from, get())) { past.push(from); undoB.disabled = false; } from = null; set(get(), true); develop(); });
      }
    }
    if (tab.chips) {
      const { name, part, colors } = tab.chips, row = make('div', 'lk-chips'); head(name); pane.append(row);
      colors.forEach((c, i) => { const b = make('button', 'lk-chip' + (l[part] === i ? ' on' : '')); b.type = 'button'; b.dataset.k = part + i; b.style.setProperty('--c', c); b.setAttribute('aria-label', `${name} ${i + 1}`); b.setAttribute('aria-pressed', String(l[part] === i)); b.addEventListener('click', () => put({ ...get(), [part]: i })); row.append(b); });
    }
    if (!f) { head('머리 모양'); const grid = make('div', 'lk-grid'); pane.append(grid); for (const i of HAIR_ORDER) grid.append(card('hair' + i, HAIRS[i], l.hair === i, () => ({ ...get(), hair: i }), '')); }
    develop(); pane.scrollTop = at; if (had) pane.querySelector<HTMLElement>(`[data-k="${had}"]`)?.focus({ preventScroll: true });
  };
  const undo = () => { const l = past.pop(); if (l) { set(l, true); draw(); } };
  for (const t of TABS) { const b = make('button', 'lk-tab', t.name); b.type = 'button'; b.dataset.t = t.id; b.setAttribute('role', 'tab'); b.addEventListener('click', () => { if (t === tab) return; tab = t; pane.scrollTop = 0; draw(); }); tabs.append(b); }
  undoB.addEventListener('click', undo);
  /** only what this tab changes goes back to how it was at first */
  $('lkReset').addEventListener('click', () => {
    const l = get(), face = { ...l.face }; if (tab.face) for (const k of [tab.face.type, ...tab.face.slides.map((s) => s[0])]) face[k] = (FACE0 as Record<string, number>)[k];
    put({ ...l, ...(tab.face ? {} : { hair: DEFAULT_LOOK.hair }), ...(tab.chips ? { [tab.chips.part]: DEFAULT_LOOK[tab.chips.part] } : {}), face });
  });
  $('lkAny').addEventListener('click', () => put(cleanLook({ ...get(), face: someFace() })));
  return { open: () => { past.length = 0; draw(); }, close: () => { todo = []; }, undo };
}
