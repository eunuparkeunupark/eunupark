'use strict';
// Video Edit — helpers, storage, media, project model, undo/save, media elements. Classic scripts share one global scope (loaded in order from index.html).
const { Muxer, ArrayBufferTarget, createGrader, DEFAULT_GRADE, GRADE_SECTIONS, SECTION_KEYS, LOOKS, LOOK_GROUPS, isFilm, onFilm, needFilms, EFFECTS, EFFECT_INDEX, newEffect: newEffect0, curveFn, curvesIdentity, IDENTITY_CURVE, gradeIsDefault, needsGrade, needsMask, EFFECT_MODES, EFFECTS_UI, modeOf } = window.EPV_LIB;

/* ================= helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* Fill a toolbar button from the bottom while something renders: f = 0..1, null clears. */
function btnProg(el, f) {
  if (!el) return;
  if (f == null) { el.classList.remove('prog', 'hi'); el.style.removeProperty('--p'); el.removeAttribute('aria-busy'); return; }
  el.classList.add('prog'); el.classList.toggle('hi', f >= 0.55); el.style.setProperty('--p', `${(clamp(f, 0, 1) * 100).toFixed(1)}%`); el.setAttribute('aria-busy', 'true');
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (n) => String(n).padStart(2, '0');
const fmt = (s) => { s = Math.max(0, s || 0); return `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`; };
const fmtT = (s) => { s = Math.max(0, s || 0); return `${fmt(s)}.${Math.floor((s % 1) * 10 + 1e-6)}`; };
const fmtSize = (b) => b >= 1e9 ? (b / 1e9).toFixed(1) + 'GB' : b >= 1e6 ? Math.round(b / 1e6) + 'MB' : Math.max(1, Math.round(b / 1e3)) + 'KB';
const fmtDate = (ms) => { const d = new Date(ms); return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`; };
const even = (n) => Math.max(16, Math.min(4096, Math.round((+n || 0) / 2) * 2));
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
const isTyping = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

const SVG = (d, extra = '') => `<svg class="i" viewBox="0 0 24 24"${extra}>${d}</svg>`;
const IC = {
  rec: SVG('<circle cx="12" cy="12" r="6.2" fill="#e5322d" stroke="none"/>'),
  play: SVG('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/>'),
  pause: SVG('<rect x="7" y="5.5" width="3.4" height="13" rx="1" fill="currentColor" stroke="none"/><rect x="13.6" y="5.5" width="3.4" height="13" rx="1" fill="currentColor" stroke="none"/>'),
  timeline: SVG('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>'),
  monitor: SVG('<rect x="3" y="4" width="18" height="12.5" rx="1.5"/><path d="M8.5 20h7M12 16.5V20"/>'),
  sliders: SVG('<path d="M6 3v18M12 3v18M18 3v18"/><circle cx="6" cy="15" r="2.2" style="fill:var(--ic-bg,#e4e4e4)"/><circle cx="12" cy="8" r="2.2" style="fill:var(--ic-bg,#e4e4e4)"/><circle cx="18" cy="14" r="2.2" style="fill:var(--ic-bg,#e4e4e4)"/>'),
  folder: SVG('<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.2l2 2h8.8A1.5 1.5 0 0 1 21 9.5v8A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"/>'),
  download: SVG('<path d="M12 3.5v11.5M7 10l5 5 5-5M4.5 20h15"/>', ' style="stroke-width:2"'),
  gear: SVG('<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/><path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.6 7.6 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.6 7.6 0 0 0 2.6-1.5l2.4 1 2-3.4z"/>'),
  back: SVG('<path d="M15 5l-7 7 7 7"/>', ' style="stroke-width:2.4"'),
  plus: SVG('<path d="M12 5v14M5 12h14"/>'),
  trash: SVG('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  dup: SVG('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  dots: SVG('<path d="M5 12h.01M12 12h.01M19 12h.01" style="stroke-width:3.2!important"/>'),
  x: SVG('<path d="M6 6l12 12M18 6L6 18"/>', ' style="stroke-width:2.2"'),
  note: SVG('<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>', ' style="stroke-width:2"'),
  openDir: SVG('<path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4.2l2 2h8.8A1.5 1.5 0 0 1 21 9.5v1M3 7.5v10A1.5 1.5 0 0 0 4.5 19h13l3.5-7H7z"/>'),
  refresh: SVG('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>'),
  pointer: SVG('<path d="M6 3.5l12 7.2-5.3 1.4 3.2 6-2.3 1.2-3.2-6-4.4 3.6z" fill="currentColor" stroke-width="1.2"/>'),
  blade: SVG('<circle cx="6" cy="6.5" r="2.6"/><circle cx="6" cy="17.5" r="2.6"/><path d="M8.2 8l11.3 9.5M8.2 16L19.5 6.5"/>'),
  split: SVG('<path d="M12 3v18M5 7h4v10H5M19 7h-4v10h4"/>'),
  ripple: SVG('<path d="M4 7h7v10H4zM20 12h-6M16.5 9.5L14 12l2.5 2.5"/>'),
  magnet: SVG('<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4"/>'),
  link: SVG('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  marker: SVG('<path d="M7 3h10v12l-5 5-5-5z"/>'),
  undo: SVG('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
  redo: SVG('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
  eye: SVG('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>'),
  eyeOff: SVG('<path d="M3 3l18 18M10.6 5.6A10 10 0 0 1 12 5.5c6.4 0 10 6.5 10 6.5a17 17 0 0 1-3 3.6M6.3 6.8C3.6 8.5 2 12 2 12s3.6 6.5 10 6.5a9.6 9.6 0 0 0 4.4-1"/>'),
  speaker: SVG('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'),
  muted: SVG('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5"/>'),
  lock: SVG('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
  unlock: SVG('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5"/>'),
  media: SVG('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>'),
  text: SVG('<path d="M5 6.5V5h14v1.5M12 5v14M9 19h6"/>', ' style="stroke-width:2"'),
  sparkle: SVG('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>'),
  trans: SVG('<rect x="3" y="6" width="9" height="12" rx="1.5"/><path d="M12 6h7.5A1.5 1.5 0 0 1 21 7.5v9a1.5 1.5 0 0 1-1.5 1.5H12" stroke-dasharray="2 2"/><path d="M9 12h6M13 10l2 2-2 2"/>'),
  filter: SVG('<circle cx="9" cy="9.5" r="5.5"/><circle cx="15" cy="9.5" r="5.5"/><circle cx="12" cy="14.5" r="5.5"/>', ' style="stroke-width:1.5"'),
  expand: SVG('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', ' style="stroke-width:2"'),
  shrink: SVG('<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>', ' style="stroke-width:2"'),
  grip: SVG('<circle cx="9" cy="6" r="1.3"/><circle cx="15" cy="6" r="1.3"/><circle cx="9" cy="12" r="1.3"/><circle cx="15" cy="12" r="1.3"/><circle cx="9" cy="18" r="1.3"/><circle cx="15" cy="18" r="1.3"/>', ' style="fill:currentColor;stroke:none"'),
  grid: SVG('<rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="M9 4v16M15 4v16M3 9.3h18M3 14.7h18"/>', ' style="stroke-width:1.4"'),
};
// 텍스트 스타일 프리셋 (에셋 레일 · 텍스트)
const TEXT_PRESETS = [
  { id: 'basic', label: '기본 자막', p: {} },
  { id: 'box', label: '박스 자막', p: { box: true, boxOpacity: 65, shadow: 0, bold: false } },
  { id: 'title', label: '큰 제목', p: { font: 'Black Han Sans', sizeK: 0.14, y: 0.5, shadow: 50 }, text: '제목' },
  { id: 'outline', label: '외곽선', p: { stroke: 10, strokeColor: '#000000', shadow: 0, sizeK: 0.08 } },
  { id: 'neon', label: '네온', p: { color: '#fdf4ff', shadow: 100, shadowColor: '#ff3df2', sizeK: 0.09, y: 0.5 }, text: 'NEON' },
  { id: 'yellow', label: '노랑 자막', p: { font: 'Do Hyeon', color: '#ffd400', stroke: 9, strokeColor: '#000000', shadow: 0, sizeK: 0.07 } },
  { id: 'pen', label: '손글씨', p: { font: 'Nanum Pen Script', bold: false, sizeK: 0.1, shadow: 20 } },
  { id: 'quote', label: '명조 인용', p: { font: 'Nanum Myeongjo', bold: true, sizeK: 0.06, y: 0.5, lineH: 150 }, text: '“인용문”' },
  { id: 'typer', label: '타자기', p: { font: 'monospace', bold: false, sizeK: 0.055, y: 0.5 }, anim: { in: 'typewriter', inD: 1.2 }, text: 'Typing…' },
  { id: 'lower', label: '하단 자막', p: { align: 'left', box: true, boxColor: '#16181d', boxOpacity: 85, shadow: 0, x: 0.3, y: 0.82, sizeK: 0.045 }, text: '이름 · 소개' },
];
const FONTS = ['Asta Sans', 'Inter', 'Montserrat', 'Black Han Sans', 'Do Hyeon', 'Nanum Myeongjo', 'Nanum Pen Script', 'serif', 'monospace'];
const TRANSITIONS = [['dissolve', '디졸브'], ['dipBlack', '검정 페이드'], ['dipWhite', '흰색 페이드'], ['slide', '슬라이드'], ['push', '밀기'], ['wipe', '와이프'], ['zoom', '줌'], ['blur', '블러'], ['glitch', '글리치'], ['circle', '원형']];
const ANIM_CH = [['chFade', '글자 페이드'], ['chPop', '글자 튀어오름'], ['chUp', '글자 올라오기'], ['wordFade', '단어 페이드']];
const ANIM_IN = [['none', '없음'], ['fade', '페이드'], ['pop', '튀어오름'], ['zoom', '줌'], ['slideUp', '아래서 위로'], ['slideLeft', '옆에서'], ['typewriter', '타자기'], ...ANIM_CH];
const ANIM_OUT = [['none', '없음'], ['fade', '페이드'], ['pop', '작아지기'], ['zoom', '줌'], ['slideDown', '아래로'], ['slideLeft', '옆으로'], ...ANIM_CH];
const TEXT_ONLY_ANIM = new Set(['typewriter', ...ANIM_CH.map((a) => a[0])]);
const BLENDS = [['source-over', '보통'], ['multiply', '곱하기'], ['screen', '스크린'], ['overlay', '오버레이'], ['soft-light', '소프트 라이트'], ['hard-light', '하드 라이트'], ['lighter', '더하기'], ['difference', '차이'], ['exclusion', '제외'], ['darken', '어둡게'], ['lighten', '밝게'], ['color-dodge', '색상 닷지'], ['color-burn', '색상 번'], ['hue', '색조'], ['saturation', '채도'], ['color', '색'], ['luminosity', '광도']];
const EASES = [['linear', '선형'], ['inout', '부드럽게'], ['in', '가속'], ['out', '감속'], ['hold', '정지']];
const PLAYTRI = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z"/></svg>';
const FOLDER_TILE = '<svg viewBox="0 0 66 50" width="66" height="50"><path d="M2 8a4 4 0 0 1 4-4h17l5 5h32a4 4 0 0 1 4 4v1H2z" fill="#5b95cf"/><path d="M2 14h62l-3 32a4 4 0 0 1-4 3.6H9A4 4 0 0 1 5 46z" fill="#6fa8dc"/></svg>';
const BADGE = {
  text: 'T',
  video: '<svg viewBox="0 0 10 10"><path d="M3 2v6l5-3z"/></svg>',
  audio: '<svg viewBox="0 0 10 10"><path d="M4 1.5v5.2a1.6 1.6 0 1 0 1 1.5V3.3l3-.8V1z"/></svg>',
  image: '<svg viewBox="0 0 10 10"><path d="M1.5 8l2.5-3 1.6 1.8L7 5l1.5 3z"/></svg>',
  adjust: 'fx',
};

/* ================= IndexedDB (media files, folder handle) ================= */
const idb = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((ok, bad) => {
    const r = indexedDB.open('epvideo', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('media'); r.result.createObjectStore('handles'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error);
  }));
  const run = async (store, mode, fn) => {
    const db = await open();
    return new Promise((ok, bad) => {
      const t = db.transaction(store, mode); const req = fn(t.objectStore(store));
      t.oncomplete = () => ok(req && req.result); t.onerror = () => bad(t.error); t.onabort = () => bad(t.error);
    });
  };
  return {
    get: (s, k) => run(s, 'readonly', (x) => x.get(k)),
    put: (s, k, v) => run(s, 'readwrite', (x) => x.put(v, k)),
    del: (s, k) => run(s, 'readwrite', (x) => x.delete(k)),
  };
})();

/* ================= projects store (account Firestore or this browser) ================= */
const LKEY = 'epvideo-projects';
const localList = () => { try { return JSON.parse(localStorage.getItem(LKEY) || '[]'); } catch { return []; } };
const DATA_KEYS = ['fps', 'bg', 'tracks', 'clips', 'markers', 'transitions', 'range', 'thumb', 'thumbAt']; // thumb: 첫 화면 JPEG(홈 카드), thumbAt: 그때의 updated
const toDoc = (p) => ({ name: p.name, w: p.w, h: p.h, duration: p.duration || 0, updated: p.updated || Date.now(), data: JSON.stringify(Object.fromEntries(DATA_KEYS.map((k) => [k, k === 'clips' ? p[k].filter((c) => !c.live) : k === 'tracks' ? p[k].filter((t) => !t._temp) : p[k]]))) });
const fromDoc = (id, d) => { if (!d) return null; let x = {}; try { x = JSON.parse(d.data || '{}'); } catch {} return { id, name: d.name || 'No name', w: d.w || 1920, h: d.h || 1080, duration: d.duration || 0, updated: d.updated || 0, ...x }; };
const store = {
  mode: 'local', col: null, list: [],
  async init(auth) {
    if (!auth) { this.list = localList(); return; }
    this.mode = 'db'; this.col = auth.col('projects');
    try {
      const snap = await this.col.get();
      this.list = snap.docs.map((d) => fromDoc(d.id, d.data())).filter(Boolean);
      const local = localList();
      for (const p of local) if (!this.list.find((x) => x.id === p.id)) { await this.col.doc(p.id).set(toDoc(p)); this.list.push(p); }
      if (local.length) try { localStorage.removeItem(LKEY); } catch {}
    } catch (e) {
      console.error('load projects', e); this.mode = 'local'; this.list = localList();
      toast('Couldn’t reach your account. Saving in this browser.');
    }
  },
  local() { try { localStorage.setItem(LKEY, JSON.stringify(this.list)); } catch { toast('Couldn’t save in this browser.'); } },
  async save(p) {
    const i = this.list.findIndex((x) => x.id === p.id); if (i >= 0) this.list[i] = p; else this.list.push(p);
    if (this.mode === 'db') { try { await (this.last = this.col.doc(p.id).set(toDoc(p))); } catch (e) { console.error('save', e); toast('Save failed. Check your connection.'); return false; } }
    else this.local();
    return true;
  },
  // 썸네일만 덧붙인다. 그 사이 다른 탭·기기에서 바뀐 프로젝트(updated 가 다름)는 건드리지 않는다
  async addThumb(id, updated, thumb) {
    try {
      if (this.mode === 'db') { await Promise.resolve(this.last).catch(() => {}); return await this.col.doc(id).addThumb(updated, thumb); }
      const l = localList(), p = l.find((x) => x.id === id); if (!p || p.updated !== updated) return false;
      Object.assign(p, { thumb, thumbAt: updated }); localStorage.setItem(LKEY, JSON.stringify(l)); return true;
    } catch (e) { console.warn('thumbnail', e); return false; }
  },
  async remove(id) {
    this.list = this.list.filter((x) => x.id !== id);
    if (this.mode === 'db') { try { await this.col.doc(id).delete(); } catch (e) { console.error(e); } } else this.local();
  },
};

/* ================= media ================= */
const MEDIA = new Map(); // key -> media
const SESSION = new Set(); // keys added with "Add files"
const EXT = { video: ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'], image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif', 'svg'], audio: ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'flac', 'opus'] };
const kindByExt = (name) => { const e = (name.split('.').pop() || '').toLowerCase(); return Object.keys(EXT).find((k) => EXT[k].includes(e)) || null; };
const kindOf = (type, name) => (type || '').startsWith('video/') ? 'video' : (type || '').startsWith('image/') ? 'image' : (type || '').startsWith('audio/') ? 'audio' : kindByExt(name);
const mediaKey = (f) => `${f.name}|${f.size}|${f.lastModified}`;
const metaOf = (m) => ({ key: m.key, name: m.name, size: m.size, lastModified: m.lastModified, type: m.type, kind: m.kind, duration: m.duration || 0, w: m.w || 0, h: m.h || 0 });
const waitEv = (el, ok, ms = 8000) => new Promise((res, rej) => {
  const t = setTimeout(() => { done(); rej(new Error('timeout')); }, ms);
  const y = () => { done(); res(); }; const n = () => { done(); rej(new Error('media error')); };
  const done = () => { clearTimeout(t); el.removeEventListener(ok, y); el.removeEventListener('error', n); };
  el.addEventListener(ok, y); el.addEventListener('error', n);
});
const probing = new Map();
function probe(file) {
  const key = mediaKey(file);
  const have = MEDIA.get(key); if (have && !have.missing) return Promise.resolve(have);
  if (probing.has(key)) return probing.get(key);
  const p = (async () => {
    const kind = kindOf(file.type, file.name);
    const m = { key, name: file.name, size: file.size, lastModified: file.lastModified, type: file.type, kind, blob: file, url: URL.createObjectURL(file), duration: 0, w: 0, h: 0 };
    try {
      if (kind === 'image') {
        const img = new Image(); img.src = m.url; await img.decode();
        m.img = img; m.w = img.naturalWidth || 1; m.h = img.naturalHeight || 1; m.thumb = m.url;
      } else if (kind === 'video') {
        const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = m.url;
        await waitEv(v, 'loadedmetadata');
        // MediaRecorder 로 만든 webm 은 길이가 Infinity 로 나온다: 끝으로 보내면 실제 길이가 잡힌다
        if (!isFinite(v.duration)) { v.currentTime = 1e9; await waitEv(v, 'seeked', 5000).catch(() => {}); v.currentTime = 0; }
        m.duration = isFinite(v.duration) ? v.duration : 0; m.w = v.videoWidth || 16; m.h = v.videoHeight || 9;
        try {
          v.currentTime = Math.min(0.5, m.duration / 3 || 0); await waitEv(v, 'seeked', 5000);
          const c = document.createElement('canvas'); c.height = 90; c.width = Math.max(1, Math.round(90 * m.w / m.h));
          c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); m.thumb = c.toDataURL('image/jpeg', 0.7);
        } catch {}
        v.removeAttribute('src'); v.load();
      } else if (kind === 'audio') {
        const a = new Audio(); a.preload = 'metadata'; a.src = m.url;
        await waitEv(a, 'loadedmetadata'); m.duration = isFinite(a.duration) ? a.duration : 0;
      } else m.error = true;
    } catch { m.error = true; }
    MEDIA.set(key, m); probing.delete(key);
    return m;
  })();
  probing.set(key, p);
  return p;
}
// 타임라인용: 영상 썸네일 줄(스프라이트)과 오디오 파형. 세션마다 원본에서 만든다
const STRIP_N = 12;
const stripJobs = new Map();
function needStrip(m) {
  if (!m || m.kind !== 'video' || m.sprite || m.error || m.missing || !m.url || stripJobs.has(m.key)) return;
  stripJobs.set(m.key, (async () => {
    const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = m.url;
    try {
      await waitEv(v, 'loadeddata');
      const th = 60, tw = Math.max(20, Math.round(th * (m.w || 16) / (m.h || 9)));
      const cv = document.createElement('canvas'); cv.width = tw * STRIP_N; cv.height = th; const x = cv.getContext('2d');
      for (let i = 0; i < STRIP_N; i++) {
        const t = (m.duration || 0) * (i + 0.5) / STRIP_N; v.currentTime = t; await waitEv(v, 'seeked', 5000);
        x.drawImage(v, i * tw, 0, tw, th);
      }
      m.sprite = cv.toDataURL('image/jpeg', 0.7); m.spriteAR = tw / th;
    } catch {}
    v.removeAttribute('src'); v.load();
    if (P) renderTimeline();
  })());
}
const peakJobs = new Map();
function needPeaks(m) {
  if (!m || m.peaks || m.error || m.missing || !m.blob || peakJobs.has(m.key)) return;
  peakJobs.set(m.key, (async () => {
    try {
      const buf = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await m.blob.arrayBuffer());
      const R = 100, n = Math.max(1, Math.ceil(buf.duration * R)), out = new Float32Array(n), step = buf.sampleRate / R;
      const chs = [...Array(buf.numberOfChannels)].map((_, i) => buf.getChannelData(i));
      for (let i = 0; i < n; i++) { let mx = 0; const a = Math.floor(i * step), b = Math.min(buf.length, Math.floor((i + 1) * step)); for (const d of chs) for (let j = a; j < b; j++) { const v = Math.abs(d[j]); if (v > mx) mx = v; } out[i] = mx; }
      let top = 0; for (const v of out) if (v > top) top = v; if (top > 0) for (let i = 0; i < n; i++) out[i] /= top;
      m.peaks = out; m.peakRate = R;
    } catch { m.peaks = new Float32Array(0); m.peakRate = 100; }
    if (P) renderTimeline();
  })());
}
let quotaWarned = false;
function ensureSaved(m) {
  if (m.saved || !m.blob) return;
  m.saved = true;
  idb.put('media', m.key, { blob: m.blob, name: m.name, type: m.type, lastModified: m.lastModified, size: m.size }).catch(() => {
    m.saved = false; if (!quotaWarned) { quotaWarned = true; toast('This browser couldn’t keep a copy of the file. Keep the original.'); }
  });
}
async function loadProjectMedia() {
  const clips = P.clips, keys = [...new Set(clips.filter((c) => c.media).map((c) => c.media.key))]; // 기다리는 동안 P 가 바뀔 수 있다
  await Promise.all(keys.map(async (k) => {
    const have = MEDIA.get(k); if (have && !have.missing) return;
    let rec = null; try { rec = await idb.get('media', k); } catch {}
    if (rec && rec.blob) {
      const f = new File([rec.blob], rec.name, { type: rec.type, lastModified: rec.lastModified });
      const m = await probe(f); m.saved = true;
    } else {
      const c = clips.find((x) => x.media && x.media.key === k);
      MEDIA.set(k, { ...c.media, missing: true });
    }
  }));
}

/* ================= project model ================= */
const TRACK_COLORS = ['#ea9999', '#f6b26b', '#c27ba0', '#3d85c6', '#f1c232', '#990000', '#93c47d', '#8e7cc3', '#76a5af', '#e06666'];
const TEXT_COLORS = ['#6fa8dc', '#ffd966', '#6aa84f', '#e06666', '#b4a7d6', '#76a5af'];
const PRESET_SIZES = [{ ar: '16:9', w: 2560, h: 1440 }, { ar: '16:9', w: 1920, h: 1080 }, { ar: '9:16', w: 1080, h: 1920 }, { ar: '4:3', w: 1440, h: 1080 }];
let P = null, SEL = null, SELS = new Set(), T = 0, pps = 60, playing = false;
let HW = 96, RULER_H = 18, ADD_H = 24; // other sizes on a phone (phone.js)
const VISUAL = (c) => !!c && (c.kind === 'image' || c.kind === 'video' || c.kind === 'adjust');
const clone = (o) => JSON.parse(JSON.stringify(o));

function newProject(w, h) {
  let n = store.list.length + 1; const names = new Set(store.list.map((p) => p.name));
  while (names.has('No name ' + n)) n++;
  return {
    id: uid(), name: 'No name ' + n, w: even(w), h: even(h), fps: 30, bg: '#000000', duration: 0, updated: Date.now(),
    tracks: defaultTracks(), clips: [], markers: [], transitions: [], range: null,
  };
}
const defaultTracks = () => ['Text', 'Text2', 'V1', 'V2', 'A1', 'A2'].map((name, i) => ({ id: uid(), name, color: TRACK_COLORS[i], kind: i >= 4 ? 'audio' : 'video' }));
// 옛 프로젝트(props.bright/sat)와 붙여넣은 클립을 지금 구조로 맞춘다
const newEffect = (id) => ({ ...newEffect0(id), id: uid() });
function migrateClip(c) {
  c.props = c.props || {};
  if (c.kf && typeof c.kf === 'object') { for (const k in c.kf) if (!Array.isArray(c.kf[k]) || !c.kf[k].length) delete c.kf[k]; if (!Object.keys(c.kf).length) delete c.kf; } else delete c.kf;
  if (VISUAL(c)) {
    c.grade = { ...(c.grade || {}) }; if (!isFilm(c.grade.film)) delete c.grade.film;
    if (c.props.bright !== undefined && c.props.bright !== 100 && c.grade.bright === undefined) c.grade.bright = clamp(c.props.bright - 100, -100, 100);
    if (c.props.sat !== undefined && c.props.sat !== 100 && c.grade.sat === undefined) c.grade.sat = c.props.sat;
    if (!Array.isArray(c.fx)) c.fx = [];
    for (const fx of c.fx) if (!fx.id) fx.id = uid();
  }
  delete c.props.bright; delete c.props.sat;
  if (c.kind !== 'audio' && c.kind !== 'adjust') { if (c.props.rot === undefined) c.props.rot = 0; }
  if (c.kind === 'text') for (const k in TEXT_DEFAULT) if (c.props[k] === undefined) c.props[k] = TEXT_DEFAULT[k];
  if (!(c.speed > 0)) c.speed = 1; c.reverse = !!c.reverse;
  c.fadeIn = +c.fadeIn || 0; c.fadeOut = +c.fadeOut || 0; if (c.link === undefined) c.link = null;
  if (c.kind !== 'audio' && c.kind !== 'adjust' && !c.anim) c.anim = { in: 'none', out: 'none', inD: 0.5, outD: 0.5 };
  return c;
}
function normalize(p) {
  p = clone(p);
  p.fps = p.fps || 30; p.bg = p.bg || '#000000';
  if (!Array.isArray(p.tracks) || !p.tracks.length) p.tracks = defaultTracks();
  if (!Array.isArray(p.clips)) p.clips = [];
  const ids = new Set(p.tracks.map((t) => t.id));
  p.clips = p.clips.filter((c) => ids.has(c.track));
  p.clips.forEach(migrateClip);
  // 옛 프로젝트: 오디오만 있는 트랙은 오디오 트랙, 나머지는 비디오 트랙
  for (const t of p.tracks) if (t.kind !== 'audio' && t.kind !== 'video') { const cs = p.clips.filter((c) => c.track === t.id); t.kind = cs.length && cs.every((c) => c.kind === 'audio') ? 'audio' : 'video'; }
  const bad = p.clips.filter((c) => (c.kind === 'audio') !== (p.tracks.find((t) => t.id === c.track).kind === 'audio'));
  for (const c of bad) p.tracks.find((t) => t.id === c.track).kind = c.kind === 'audio' ? 'audio' : 'video';
  p.markers = Array.isArray(p.markers) ? p.markers : [];
  p.transitions = Array.isArray(p.transitions) ? p.transitions : [];
  p.range = p.range && p.range.out > p.range.in ? p.range : null;
  return p;
}
const duration = () => P ? P.clips.reduce((a, c) => Math.max(a, c.start + c.dur), 0) : 0;
const trackIndex = (id) => P.tracks.findIndex((t) => t.id === id);
const selClip = () => P && SEL ? P.clips.find((c) => c.id === SEL) || null : null;
const selClips = () => P ? P.clips.filter((c) => SELS.has(c.id)) : [];
function pruneSel() { if (!P) return; SELS = new Set([...SELS].filter((id) => P.clips.some((c) => c.id === id))); if (!SELS.has(SEL)) SEL = [...SELS].pop() || null; }
const mediaOf = (c) => c.media ? MEDIA.get(c.media.key) : null;
const timed = (c) => (c.kind === 'video' || c.kind === 'audio') && !!c.media;
const maxDurOf = (c) => timed(c) && c.media.duration ? (c.media.duration - c.in) / (c.speed || 1) : Infinity;
const trackOf = (c) => P.tracks.find((t) => t.id === c.track) || {};
const isAudioTrack = (t) => t && t.kind === 'audio';
const fitsTrack = (kind, t) => (kind === 'audio') === isAudioTrack(t);
// 타임라인 시간 t 에서 원본 미디어 시간 (속도·역재생). 전환 구간에서는 클립 밖도 원본 범위 안으로 자른다
function mediaTime(c, t) {
  const s = c.speed || 1, rel = t - c.start;
  const v = c.reverse ? c.in + (c.dur - rel) * s : c.in + rel * s;
  return clamp(v, 0, c.media && c.media.duration ? Math.max(0, c.media.duration - 0.001) : Infinity);
}
/* ---- 키프레임 ----
   c.kf = { 'p.x': [{ t, v, e }] } — t 는 클립 시작 기준(초), e 는 다음 키까지의 이징.
   키: p.x p.y p.scale p.rot p.opacity p.volume / g.<색보정> / fx.<효과 id>.<값> / m.<마스크 값> */
const EASE_F = { linear: (k) => k, in: (k) => k * k * k, out: (k) => 1 - (1 - k) ** 3, inout: (k) => k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2, hold: () => 0 };
const KF_P = new Set(['x', 'y', 'scale', 'rot', 'opacity', 'volume']);
const KF_M = new Set(['x', 'y', 'w', 'h', 'feather', 'expand']);
const kfOf = (c, key) => c && c.kf && c.kf[key] && c.kf[key].length ? c.kf[key] : null;
const hasKf = (c) => !!(c && c.kf && Object.keys(c.kf).some((k) => c.kf[k].length));
const kfTol = () => 0.5 / ((P && P.fps) || 30);
function effDef(type, k) { const d = EFFECTS[EFFECT_INDEX[type]]; const r = d && d.p.find((q) => q[0] === k); return r ? r[4] : 0; }
function baseVal(c, key) {
  const [a, b, d] = key.split('.');
  if (a === 'p') return c.props[b] ?? (b === 'opacity' || b === 'volume' || b === 'scale' ? 100 : 0);
  if (a === 'g') return (c.grade && typeof c.grade[b] === 'number') ? c.grade[b] : DEFAULT_GRADE[b];
  if (a === 'fx') { const f = (c.fx || []).find((q) => q.id === b); return f ? (f[d] ?? effDef(f.type, d)) : 0; }
  if (a === 'm') return c.mask ? c.mask[b] ?? 0 : 0;
  return 0;
}
function setBase(c, key, v) {
  const [a, b, d] = key.split('.');
  if (a === 'p') c.props[b] = v;
  else if (a === 'g') { c.grade = c.grade || {}; c.grade[b] = v; delete c.grade._p; }
  else if (a === 'fx') { const f = (c.fx || []).find((q) => q.id === b); if (f) f[d] = v; }
  else if (a === 'm' && c.mask) c.mask[b] = v;
}
function interpKeys(ks, lt) {
  if (lt <= ks[0].t) return ks[0].v; const L = ks[ks.length - 1]; if (lt >= L.t) return L.v;
  let i = 0; while (i < ks.length - 2 && lt >= ks[i + 1].t) i++;
  const a = ks[i], b = ks[i + 1]; const k = (lt - a.t) / Math.max(1e-6, b.t - a.t);
  return a.v + (b.v - a.v) * (EASE_F[a.e] || EASE_F.linear)(clamp(k, 0, 1));
}
function valueAt(c, key, t) { const ks = kfOf(c, key); return ks ? interpKeys(ks, t - c.start) : baseVal(c, key); }
// 키프레임 값을 입힌 얕은 사본 (그리기·소리 전용)
function evalClip(c, t) {
  if (!hasKf(c)) return c;
  const o = { ...c, props: { ...c.props } }; let g = null, fx = null, m = null;
  for (const key in c.kf) {
    if (!c.kf[key].length) continue;
    const v = interpKeys(c.kf[key], t - c.start); const [a, b, d] = key.split('.');
    if (a === 'p') o.props[b] = v;
    else if (a === 'g') { g = g || (o.grade = { ...c.grade }); g[b] = v; }
    else if (a === 'fx') { fx = fx || (o.fx = (c.fx || []).map((q) => ({ ...q }))); const q = fx.find((z) => z.id === b); if (q) q[d] = v; }
    else if (a === 'm' && c.mask) { m = m || (o.mask = { ...c.mask }); m[b] = v; }
  }
  return o;
}
const keyIdx = (ks, lt) => ks ? ks.findIndex((k) => Math.abs(k.t - lt) <= kfTol()) : -1;
const localT = (c, t) => +clamp(t - c.start, 0, c.dur).toFixed(4);
function setKey(c, key, t, v) {
  c.kf = c.kf || {}; const ks = c.kf[key] || (c.kf[key] = []); const lt = localT(c, t); const i = keyIdx(ks, lt);
  if (i >= 0) ks[i].v = v; else { ks.push({ t: lt, v, e: 'linear' }); ks.sort((a, b) => a.t - b.t); }
}
// 애니메이션 중이면 재생 위치에 키, 아니면 기본값
function kset(c, key, v, t = T) { if (kfOf(c, key)) setKey(c, key, t, v); else setBase(c, key, v); }
function toggleKey(c, key, t = T) {
  const ks = kfOf(c, key); const lt = localT(c, t); const i = keyIdx(ks, lt);
  if (i >= 0) { ks.splice(i, 1); if (!ks.length) { setBase(c, key, valueAt(c, key, t)); delete c.kf[key]; } }
  else setKey(c, key, t, valueAt(c, key, t));
  if (c.kf && !Object.keys(c.kf).length) delete c.kf;
}
function clearKeys(c, key, t = T) { if (!kfOf(c, key)) return; setBase(c, key, valueAt(c, key, t)); delete c.kf[key]; if (!Object.keys(c.kf).length) delete c.kf; }
const kfTimes = (c) => hasKf(c) ? [...new Set(Object.values(c.kf).flat().map((k) => +k.t.toFixed(3)))].sort((a, b) => a - b) : [];
function shiftKeys(c, base, dt) { if (!base) return; c.kf = {}; for (const k in base) c.kf[k] = base[k].map((q) => ({ ...q, t: +(q.t + dt).toFixed(4) })); }
// 분할: 앞 조각은 자르는 점까지, 뒤 조각은 그 뒤(경계에 보간값 키)
function splitKeys(c, n, cut) {
  if (!hasKf(c)) return; const a = {}, b = {};
  for (const key in c.kf) {
    const ks = c.kf[key], v = interpKeys(ks, cut), e = (ks.filter((q) => q.t <= cut).pop() || ks[0]).e;
    a[key] = ks.filter((q) => q.t < cut - 1e-4).map((q) => ({ ...q })); a[key].push({ t: +cut.toFixed(4), v, e });
    b[key] = [{ t: 0, v, e }, ...ks.filter((q) => q.t > cut + 1e-4).map((q) => ({ ...q, t: +(q.t - cut).toFixed(4) }))];
  }
  c.kf = a; n.kf = b;
}
// 클립 페이드(0~1): 영상·이미지·텍스트는 투명도, 오디오는 볼륨
function fadeK(c, t) {
  const rel = clamp(t - c.start, 0, c.dur); let k = 1;
  if (c.fadeIn > 0) k = Math.min(k, rel / c.fadeIn);
  if (c.fadeOut > 0) k = Math.min(k, (c.dur - rel) / c.fadeOut);
  return clamp(k, 0, 1);
}
function audible(c) {
  const tr = trackOf(c); if (tr.mute) return false;
  return !P.tracks.some((t) => t.solo) || !!tr.solo;
}
function defaultProps(kind) {
  const base = { x: Math.round(P.w / 2), y: Math.round(P.h / 2), scale: 100, rot: 0, flipX: false, flipY: false, opacity: 100 };
  if (kind === 'text') return { ...base, y: Math.round(P.h * 0.85), ...TEXT_DEFAULT, size: Math.round(P.h * 0.06) };
  if (kind === 'audio') return { volume: 100 };
  if (kind === 'adjust') return { opacity: 100 };
  if (kind === 'video') return { ...base, volume: 100 };
  return base;
}
const TEXT_DEFAULT = { font: 'Asta Sans', color: '#ffffff', bold: true, italic: false, align: 'center', stroke: 0, strokeColor: '#000000', shadow: 35, shadowColor: '#000000', box: false, boxColor: '#000000', boxOpacity: 60, lineH: 125, spacing: 0 };
const exHas = (ex, id) => ex instanceof Set ? ex.has(id) : id === ex;
const overlaps = (ti, s, d, ex) => P.clips.some((c) => !exHas(ex, c.id) && c.track === P.tracks[ti].id && s < c.start + c.dur - 1e-6 && c.start < s + d - 1e-6);
// 클립 종류에 맞는(비디오/오디오), 잠기지 않은, 비어 있는 트랙. 없으면 새로 만든다
function freeTrack(pref, s, d, ex, kind) {
  pref = clamp(pref, 0, P.tracks.length - 1);
  const order = [pref]; for (let i = pref + 1; i < P.tracks.length; i++) order.push(i); for (let i = pref - 1; i >= 0; i--) order.push(i);
  for (const i of order) { const t = P.tracks[i]; if (t.lock || (kind && !fitsTrack(kind, t))) continue; if (!overlaps(i, s, d, ex)) return i; }
  return addTrack(kind === 'audio' ? 'audio' : 'video');
}
function addTrack(kind = 'video') {
  const n = P.tracks.filter((t) => (t.kind || 'video') === kind).length + 1;
  const t = { id: uid(), name: (kind === 'audio' ? 'A' : 'V') + n, color: TRACK_COLORS[P.tracks.length % TRACK_COLORS.length], kind };
  if (kind === 'audio') { P.tracks.push(t); return P.tracks.length - 1; }
  let i = P.tracks.findIndex((x) => x.kind === 'audio'); if (i < 0) i = P.tracks.length;
  P.tracks.splice(i, 0, t); return i;
}
function addClip(kind, ti, start, m) {
  const dur = kind === 'text' ? 3 : kind === 'image' || kind === 'adjust' ? 5 : (m && m.duration > 0 ? m.duration : 5);
  const i = freeTrack(ti, start, dur, null, kind);
  const nText = P.clips.filter((c) => c.kind === 'text').length;
  const c = { id: uid(), track: P.tracks[i].id, kind, start: Math.max(0, start), dur, in: 0, media: m ? metaOf(m) : null,
    color: kind === 'text' ? TEXT_COLORS[nText % TEXT_COLORS.length] : kind === 'audio' ? '#d5a6bd' : kind === 'adjust' ? '#9b7fd1' : '#555', props: defaultProps(kind) };
  if (kind === 'text') c.text = 'Text';
  if (VISUAL(c)) { c.grade = {}; c.fx = []; }
  migrateClip(c); P.clips.push(c);
  return c;
}

/* ================= undo + save ================= */
let undoS = [], redoS = [], pending = null, saveT = null;
// 카메라 미리보기(LIVE 클립·임시 트랙)는 저장·실행취소에 넣지 않는다
const snap = () => JSON.stringify({ tracks: P.tracks.filter((t) => !t._temp), clips: P.clips.filter((c) => !c.live), markers: P.markers, transitions: P.transitions, range: P.range });
function pushUndo(s) { undoS.push(s); if (undoS.length > 120) undoS.shift(); redoS = []; }
function edit(fn) { pushUndo(snap()); fn(); changed(); }
function beginEdit() { if (!pending) pending = snap(); }
function endEdit() { if (pending) { if (pending !== snap()) pushUndo(pending); pending = null; } if (typeof updUndo === 'function') updUndo(); }
function restore(s) { const o = JSON.parse(s); P.tracks = o.tracks; P.clips = o.clips; P.markers = o.markers || []; P.transitions = o.transitions || []; P.range = o.range || null; pruneSel(); changed(); }
function undo() { endEdit(); if (!undoS.length) return; redoS.push(snap()); restore(undoS.pop()); }
function redo() { if (!redoS.length) return; undoS.push(snap()); restore(redoS.pop()); }
function changed() { pruneSel(); pruneTransitions(); renderTimeline(); renderProps(); if (!playing) syncPaused(); requestRender(); scheduleSave(); if (typeof updUndo === 'function') updUndo(); }
function scheduleSave() { stBar.state('saving'); clearTimeout(saveT); saveT = setTimeout(saveNow, 700); }
function saveNow() {
  clearTimeout(saveT); saveT = null; if (!P) return;
  P.updated = Date.now(); P.duration = Math.round(duration() * 1000) / 1000;
  store.save(JSON.parse(JSON.stringify(P))).then((ok) => { if (!saveT) stBar.state(!ok ? 'failed' : store.mode === 'db' ? 'saved' : 'local'); });
}
addEventListener('beforeunload', () => { if (saveT) saveNow(); });

/* ================= media elements (preview/export) ================= */
const pool = new Map(); // clip id -> <video>|<audio>
function mediaEl(c) {
  const m = mediaOf(c); if (!m || m.missing || m.error || !m.url) return null;
  let el = pool.get(c.id);
  if (el && el.dataset.key !== m.key) { el.remove(); pool.delete(c.id); el = null; }
  if (!el) {
    el = document.createElement(c.kind === 'video' ? 'video' : 'audio');
    el.preload = 'auto'; el.playsInline = true; el.dataset.key = m.key; el.src = m.url;
    el.addEventListener('seeked', onMediaFrame); el.addEventListener('loadeddata', onMediaFrame);
    $('#pool').appendChild(el); pool.set(c.id, el);
  }
  return el;
}
function onMediaFrame() { if (ppTab !== 'basic') thumbsStale = true; requestRender(); }
function prunePool() { const ids = new Set(P ? P.clips.map((c) => c.id) : []); for (const [id, el] of pool) if (!ids.has(id)) { el.pause(); el.remove(); pool.delete(id); } }
function clearPool() { for (const el of pool.values()) { el.pause(); el.removeAttribute('src'); el.load(); el.remove(); } pool.clear(); }
const activeAt = (c, t) => t >= c.start && t < c.start + c.dur;
// 전환: 같은 트랙에서 A 끝 = B 시작. 경계 가운데에 dur 만큼 걸친다
const clipById = (id) => P.clips.find((c) => c.id === id);
const TRANS_OK = (c) => !!c && c.kind !== 'audio' && c.kind !== 'adjust';
function transValid(tr) {
  const a = clipById(tr.a), b = clipById(tr.b);
  return a && b && a.track === b.track && TRANS_OK(a) && TRANS_OK(b) && Math.abs(a.start + a.dur - b.start) < 0.002 ? { a, b, cut: b.start, d: Math.min(tr.dur, a.dur, b.dur) } : null;
}
function pruneTransitions() { if (P) P.transitions = P.transitions.filter((tr) => transValid(tr)); }
function transExt(c) {
  let l = 0, r = 0;
  for (const tr of P.transitions) { if (tr.a !== c.id && tr.b !== c.id) continue; const v = transValid(tr); if (!v) continue; if (tr.b === c.id) l = v.d / 2; else r = v.d / 2; }
  return [l, r];
}
// 보이는/들리는 구간 (전환으로 늘어난 부분 포함)
function liveAt(c, t) { if (activeAt(c, t)) return true; if (!P.transitions.length || !TRANS_OK(c)) return false; const [l, r] = transExt(c); return t >= c.start - l && t < c.start + c.dur + r; }
function syncPaused() {
  if (!P) return; prunePool();
  for (const c of P.clips) {
    if (c.kind !== 'video' && c.kind !== 'audio') continue;
    const el = mediaEl(c); if (!el) continue;
    if (!el.paused) el.pause();
    if (c.kind === 'video' && liveAt(c, T)) {
      const target = mediaTime(c, T);
      if (Math.abs(el.currentTime - target) > 0.01) el.currentTime = target;
    }
  }
}
// rate: 셔틀 재생 배속(J/K/L). 역재생 클립이나 거꾸로 셔틀은 멈춘 채로 프레임을 찾아간다
function syncPlaying(t, mute, rate = 1) {
  for (const c of P.clips) {
    if (c.kind !== 'video' && c.kind !== 'audio') continue;
    const el = mediaEl(c); if (!el) continue;
    if (liveAt(c, t)) {
      const target = mediaTime(c, t);
      el.volume = clamp(valueAt(c, 'p.volume', t) / 100 * fadeK(c, t), 0, 1);
      el.muted = !!mute || !audible(c) || rate < 0 || c.reverse || !activeAt(c, t);
      if (rate < 0 || c.reverse) { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - target) > 0.04) el.currentTime = target; continue; }
      const pr = clamp((c.speed || 1) * rate, 0.0625, 16); if (Math.abs(el.playbackRate - pr) > 1e-3) el.playbackRate = pr;
      if (el.paused) { el.currentTime = target; el.play().catch(() => {}); }
      else if (Math.abs(el.currentTime - target) > 0.3 * Math.max(1, pr)) el.currentTime = target;
    } else if (!el.paused) el.pause();
  }
}
