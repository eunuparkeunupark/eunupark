'use strict';
// Image Edit — 헬퍼, 저장(Firestore 또는 이 브라우저), 이미지(IndexedDB), 프로젝트 모델, 기록(undo/history).
// 클래식 스크립트들은 전역 범위를 같이 쓴다(index.html 순서대로 로드).
const { DEFAULT, SECTIONS, HSL_COLORS, WB_PRESETS, PRESET_GROUPS, PRESETS, IDENTITY_CURVE, curveFn, paramFn, curveIsId, sectionChanged, isDefault, applyPreset, removePreset, FILMS, loadFilm, filmReady, createEngine, wbGains, AUTO, AUTO_KEYS, autoById, sample, solve, measure, rank, fresh, normalize, clone, GRAINS, LOCAL, LROWS, PARTS, MASK_MAX, PART_MAX, isAI, maskIds, maskData, packStroke, masksReady, loadMasks } = window.EPI_LIB;

/* ================= helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const pad = (n) => String(n).padStart(2, '0');
const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
const isTyping = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !(el.type === 'range'));

const SVG = (d, extra = '') => `<svg class="i" viewBox="0 0 24 24"${extra}>${d}</svg>`;
const IC = {
  download: SVG('<path d="M12 3.5v11.5M7 10l5 5 5-5M4.5 20h15"/>', ' style="stroke-width:2.2"'),
  gear: SVG('<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4z"/>'),
  undo: SVG('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
  redo: SVG('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
  compare: SVG('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 2v20"/><path d="M12 4h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-7z" fill="currentColor" stroke="none" opacity=".35"/>'),
  clip: SVG('<path d="M4 20h16M6 20V9M10 20V5M14 20v-8M18 20V7"/><path d="M17 3l4 4M21 3l-4 4" style="stroke:#e5322d"/>'),
  panel: SVG('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/><path d="M17 8h2M17 11h2M17 14h2"/>'),
  hist: SVG('<path d="M3.5 20.5h17"/><path d="M4.5 17.5c2.5 0 3-9 5.5-9s2.5 4 4.5 4 2.5-7 4.5-7v12z" fill="currentColor" fill-opacity=".25"/>'),
  info: SVG('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L20 20M10.5 8v5M8 10.5h5"/>'),
  eye: SVG('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  eyeOff: SVG('<path d="M3 3l18 18M10.6 5.6A10 10 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17 17 0 0 1-3 3.6M6.3 6.8C3.6 8.5 2 12 2 12s3.6 6.5 10 6.5a9.6 9.6 0 0 0 4.4-1"/>'),
  reset: SVG('<path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5"/>'),
  picker: SVG('<path d="M14.5 4.5l5 5M17 2.5l4.5 4.5-3 3-4.5-4.5zM15 8l-9.5 9.5L4 20l2.5-1.5L16 9"/>'),
  x: SVG('<path d="M6 6l12 12M18 6L6 18"/>', ' style="stroke-width:2.2"'),
};

/* ================= IndexedDB (원본 이미지) ================= */
const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((ok, bad) => {
    const r = indexedDB.open('epimage', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('images'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((ok, bad) => {
      const t = db.transaction('images', mode); const req = fn(t.objectStore('images'));
      t.oncomplete = () => ok(req && req.result); t.onerror = () => bad(t.error); t.onabort = () => bad(t.error);
    });
  };
  return { get: (k) => run('readonly', (x) => x.get(k)), put: (k, v) => run('readwrite', (x) => x.put(v, k)), del: (k) => run('readwrite', (x) => x.delete(k)) };
})();

/* ================= 저장소 (계정 Firestore 또는 이 브라우저) ================= */
// 프로젝트 문서: name, w, h, thumb(작은 JPEG dataURL), updated, data(JSON 문자열: 보정값·기록·스냅샷·파일 정보)
// mk = 붓 자국과 찾은 영역(id → 글자). 기록 여러 줄이 같은 것을 같이 쓴다
const DATA_KEYS = ['s', 'hist', 'hi', 'snaps', 'file', 'mk', 'set']; // set = 묶음(js/set.js)
const DATA_MAX = 780000; // 규칙(firestore.rules)의 한도 80만 글자보다 조금 작게
const usedMk = (p, hist) => { const ids = new Set([p.s, ...(hist || []).map((h) => h.s), ...(p.snaps || []).map((x) => x.s)].flatMap((s) => maskIds(s && s.masks))); return Object.fromEntries(Object.entries(p.mk || {}).filter(([k]) => ids.has(k))); };
function packData(p) {
  let hist = p.hist, hi = p.hi;
  for (;;) { // 너무 크면 오래된 기록부터 뺀다(열려 있는 동안의 기록은 그대로)
    const s = JSON.stringify(Object.fromEntries(DATA_KEYS.map((k) => [k, { ...p, hist, hi, mk: usedMk(p, hist) }[k]])));
    if (s.length <= DATA_MAX || !hist || hist.length < 2) return s;
    const n = Math.min(hist.length - 1, Math.max(1, hist.length >> 2)), cut = Math.min(n, hi); if (cut) { hist = hist.slice(cut); hi -= cut; } else hist = hist.slice(0, Math.max(1, hist.length - n));
  }
}
const toDoc = (p) => ({ name: p.name, w: p.w, h: p.h, thumb: p.thumb || '', updated: p.updated || Date.now(), data: packData(p) });
const fromDoc = (id, d) => { if (!d) return null; let x = {}; try { x = JSON.parse(d.data || '{}'); } catch {} return { id, name: d.name || 'No name', w: d.w || 0, h: d.h || 0, thumb: d.thumb || '', updated: d.updated || 0, ...x }; };
function makeStore(kind, lkey, to, from) {
  const localList = () => { try { return JSON.parse(localStorage.getItem(lkey) || '[]'); } catch { return []; } };
  return {
    mode: 'local', col: null, list: [],
    async init(auth) {
      if (!auth) { this.list = localList(); return; }
      this.mode = 'db'; this.col = auth.col(kind);
      try {
        const snap = await this.col.get();
        this.list = snap.docs.map((d) => from(d.id, d.data())).filter(Boolean);
        const local = localList();
        for (const p of local) if (!this.list.find((x) => x.id === p.id)) { await this.col.doc(p.id).set(to(p)); this.list.push(p); }
        if (local.length) try { localStorage.removeItem(lkey); } catch {}
      } catch (e) {
        console.error('load ' + kind, e); this.mode = 'local'; this.list = localList();
        toast('Couldn’t reach your account. Saving in this browser.');
      }
    },
    local() { try { localStorage.setItem(lkey, JSON.stringify(this.list)); } catch { toast('Couldn’t save in this browser.'); } },
    async save(p) {
      const i = this.list.findIndex((x) => x.id === p.id); if (i >= 0) this.list[i] = p; else this.list.push(p);
      if (this.mode === 'db') { try { await this.col.doc(p.id).set(to(p)); } catch (e) { console.error('save', e); toast('Save failed. Check your connection.'); return false; } }
      else this.local();
      return true;
    },
    async remove(id) {
      this.list = this.list.filter((x) => x.id !== id);
      if (this.mode === 'db') { try { await this.col.doc(id).delete(); } catch (e) { console.error(e); } } else this.local();
    },
  };
}
const store = makeStore('projects', 'epimage-projects', toDoc, fromDoc);
// 내 프리셋: name, updated, data(JSON: 바뀐 값만)
const presetStore = makeStore('presets', 'epimage-presets',
  (p) => ({ name: p.name, updated: p.updated || Date.now(), data: JSON.stringify(p.s || {}) }),
  (id, d) => { let s = {}; try { s = JSON.parse(d.data || '{}'); } catch {} return { id, name: d.name || 'Preset', updated: d.updated || 0, s }; });

/* ================= 이미지 ================= */
// EXIF 방향을 반영해 디코드한다. 원본(풀 해상도)과 미리보기용 축소본 캔버스를 만든다.
async function decode(blob) {
  let bmp;
  try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch { const url = URL.createObjectURL(blob); const im = new Image(); im.src = url; await im.decode(); bmp = im; }
  return { src: bmp, w: bmp.width || bmp.naturalWidth, h: bmp.height || bmp.naturalHeight };
}
function scaled(src, w, h, max) {
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/* ================= 현재 프로젝트 · 기록 ================= */
let P = null;      // 열린 프로젝트
let S = fresh();   // 현재 보정값
let IMG = null;    // { blob, src, w, h }
let off = new Set(); // 잠시 끈 섹션(눈 아이콘)
// 기록: P.hist = [{l: 이름, s: 값, b: 묶음에서 같이 바꾼 표시}], P.hi = 현재 위치
const HIST_MAX = 100;
function histInit() { if (!P.hist || !P.hist.length) { P.hist = [{ l: '가져오기', s: clone(S) }]; P.hi = 0; } }
function pushHist(p, label, s, b) {
  p.hist = p.hist.slice(0, p.hi + 1); p.hist.push({ l: label, s: clone(s), ...(b && { b }) });
  if (p.hist.length > HIST_MAX) p.hist.splice(1, p.hist.length - HIST_MAX);
  p.hi = p.hist.length - 1;
}
// how: 묶음의 나머지 사진에 넣는 방법(js/set.js 의 setSync). 없으면 바뀐 값만
function commit(label, how) {
  const last = P.hist[P.hi];
  if (last && JSON.stringify(last.s) === JSON.stringify(S)) { setDrop(); return; }
  pushHist(P, label, S); setSync(last ? last.s : fresh(), label, how);
  afterEdit();
}
function goHist(i) {
  if (!P || i < 0 || i >= P.hist.length) return;
  setHist(P.hi, i); P.hi = i; S = normalize(P.hist[i].s); presetState = null;
  afterEdit(true);
}
const undo = () => goHist(P.hi - 1);
const redo = () => goHist(P.hi + 1);
// 보정값으로 렌더할 때: 꺼 둔 섹션은 기본값으로
function effective() {
  if (!off.size) return S;
  const o = clone(S);
  for (const id of off) for (const k of SECTIONS.find((x) => x.id === id).keys) o[k] = clone(DEFAULT[k]);
  return o;
}
let saveT = null;
function scheduleSave() { stBar.state('saving'); clearTimeout(saveT); saveT = setTimeout(saveNow, 900); }
async function saveNow() {
  clearTimeout(saveT); saveT = null; if (!P) return;
  P.s = clone(S); P.updated = Date.now();
  try { if (IMG && filmReady(S.film) && masksReady(S.masks)) P.thumb = makeThumb(); } catch {}
  const ok = await store.save(P);
  if (!saveT) stBar.state(!ok ? 'failed' : store.mode === 'db' ? 'saved' : 'local');
}
let presetState = null; // { id, label, ps, base, amount, own } 고른 프리셋(js/presets.js curLook). 직접 만지면 null 이 되고 S.look 에서 다시 구한다
