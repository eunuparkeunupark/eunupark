// Everything on top of the 3D view: who is here, the emote/dance wheel, settings, photo, little map.
import { HOUSES, MILL, MINE, PATHS, PLAZA, WATERS, edge, faceSquare } from '../low/land';
import { PRESETS, presetOf } from './gfx';
import { DANCES, EMOTES, type Move } from './moves';
import { prefs, setPref, type Prefs } from './prefs';
import { sound } from './sound';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <T extends HTMLElement>(html: string) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild as T; };
/** one panel at a time; Esc or a tap outside closes it */
let shown: { el: HTMLElement; done: () => void } | null = null;
export const panel = {
  get open() { return !!shown; },
  show(e: HTMLElement, done: () => void = () => {}) { panel.close(); shown = { el: e, done }; e.hidden = false; },
  close() { const s = shown; if (!s) return false; shown = null; s.el.hidden = true; s.done(); return true; },
};

// ---------- emotes (R) and dances (T) ----------
export function makeWheel(onPick: (m: Move) => void, closed: () => void) {
  const box = $('wheel'), R = 150, C = 160, at = (i: number, k: number) => { const a = ((-112.5 + i * 45) * Math.PI) / 180; return `${(C + R * k * Math.cos(a)).toFixed(1)} ${(C + R * k * Math.sin(a)).toFixed(1)}`; };
  const out = (i: number) => [1, 0.92, 1.03, 0.95][i % 4], mid = (i: number) => at(i + 0.55, i % 2 ? 0.98 : 0.9); let list = EMOTES;
  const draw = () => {
    const wedge = (m: Move, i: number) => { const a = ((-90 + i * 45) * Math.PI) / 180, x = C + Math.cos(a) * R * 0.68, y = C + Math.sin(a) * R * 0.68; return `<g class="wg" role="button" tabindex="0" aria-label="${m.n}" data-i="${i}"><path d="M${at(i, 0.3)}L${at(i, out(i))}L${mid(i)}L${at(i + 1, out(i + 1))}L${at(i + 1, 0.3)}Z"/><path class="fa" d="M${at(i, 0.3)}L${mid(i)}L${at(i + 1, out(i + 1))}L${at(i + 1, 0.3)}Z"/><text x="${x}" y="${y - 9}" class="k">${i + 1}</text><text x="${x}" y="${y + 9}">${m.n}</text></g>`; };
    box.innerHTML = `<div class="wh"><svg viewBox="0 0 320 320">${list.map(wedge).join('')}</svg><div class="wh-t"><button type="button" data-l="e" class="${list === EMOTES ? 'on' : ''}">감정</button><button type="button" data-l="d" class="${list === DANCES ? 'on' : ''}">댄스</button></div></div>`;
  };
  const choose = (i: number) => { const m = list[i]; if (!m) return; panel.close(); onPick(m); };
  box.addEventListener('click', (e) => { const t = e.target as Element, g = t.closest('[data-i]'), l = t.closest<HTMLElement>('[data-l]'); if (g) choose(+g.getAttribute('data-i')!); else if (l) { list = l.dataset.l === 'e' ? EMOTES : DANCES; draw(); } else if (t === box) panel.close(); });
  box.addEventListener('keydown', (e) => { const g = (e.target as Element).closest?.('[data-i]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); choose(+g.getAttribute('data-i')!); } });
  return {
    get open() { return !box.hidden; },
    toggle(which: 'e' | 'd') { const l = which === 'e' ? EMOTES : DANCES; if (!box.hidden && list === l) { panel.close(); return; } list = l; draw(); if (box.hidden) panel.show(box, closed); },
    key(code: string) { const n = /^(?:Digit|Numpad)([1-8])$/.exec(code); if (n) choose(+n[1] - 1); return !!n; },
  };
}

// ---------- settings (I) ----------
export function makeSettings(o: { closed: () => void; lobby: () => void; photo: () => void; blocked: (() => void) | null; size: () => string; restart: () => void; guide: () => void }) {
  const box = $('settings');
  const slide = (k: keyof Prefs, n: string, a: number, b: number, s: number) => `<label><span>${n}</span><input type="range" data-k="${k}" min="${a}" max="${b}" step="${s}"><em></em></label>`, tick = (k: keyof Prefs, n: string) => `<label><span>${n}</span><input type="checkbox" data-k="${k}"></label>`, pick = (k: keyof Prefs, n: string, l: [number, string][]) => `<label><span>${n}</span><select data-k="${k}">${l.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>`;
  box.innerHTML = `<div class="sp" role="dialog" aria-label="설정"><h2>설정</h2>
    <h3>소리</h3>${slide('voice', '사람들 목소리', 0, 1, 0.01)}${slide('mic', '내 목소리', 0, 2, 0.01)}${slide('sfx', '효과음', 0, 1, 0.01)}
    <label><span>마이크</span><select data-k="micId"><option value="">기본 마이크</option></select></label>
    <label><span>잡음 줄이기</span><select data-k="nr"><option value="0">끄기</option><option value="1">보통</option><option value="2">강하게</option></select></label>
    <h3>화면</h3>${slide('sens', '둘러보기 감도', 0.2, 3, 0.05)}${tick('invY', '상하 반전')}${slide('fov', '시야각', 45, 100, 1)}${tick('tags', '이름표')}${tick('map', '지도')}
    <h3>그래픽</h3><label><span>한 번에 고르기</span><select data-p><option value="" hidden>직접 설정</option>${PRESETS.map((p) => `<option value="${p.id}">${p.name}</option>`).join('')}</select></label>
    ${pick('fps', '초당 프레임', [[30, '30'], [60, '60쯤'], [120, '120쯤'], [0, '제한 없음']])}${pick('res', '해상도', [[0, '자동'], [1, '100%'], [0.75, '75%'], [0.5, '50%']])}${pick('shadow', '그림자', [[0, '끄기'], [1, '가볍게'], [2, '부드럽게']])}${tick('aa', '가장자리 매끈하게')}${tick('perf', '성능 표시')}<p class="sp-i"></p>
    <div class="sp-a"><button type="button" class="w-btn" data-b="photo">사진 찍기</button><button type="button" class="w-btn" data-b="blocked">차단한 사람</button><button type="button" class="w-btn" data-b="guide">튜토리얼 다시 보기</button><button type="button" class="w-btn" data-b="lobby">나가기</button><button type="button" class="w-btn w-primary" data-b="back">닫기</button></div></div>`;
  const paint = () => { paintGfx(); box.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-k]').forEach((i) => { const k = i.dataset.k as keyof Prefs, v = prefs[k]; if (i instanceof HTMLInputElement && i.type === 'checkbox') i.checked = !!v; else i.value = String(v); const em = i.parentElement!.querySelector('em'); if (em) em.textContent = k === 'fov' ? String(v) : Math.round(+v * 100) + '%'; }); };
  const paintGfx = () => { box.querySelector<HTMLSelectElement>('[data-p]')!.value = presetOf(prefs); box.querySelector('.sp-i')!.textContent = `지금 그리는 크기 ${o.size()}. 낮출수록 그래픽카드가 덜 일해요`; };
  box.addEventListener('input', (e) => { const i = e.target as HTMLInputElement, k = i.dataset.k as keyof Prefs, set = PRESETS.find((p) => 'p' in i.dataset && p.id === i.value); if (set) { setPref(set.v); paint(); return; } if (!k) return; setPref({ [k]: i.type === 'checkbox' ? i.checked : k === 'micId' ? i.value : +i.value }); paint(); if (k === 'aa') o.restart(); });
  box.addEventListener('click', (e) => { const t = e.target as HTMLElement, b = t.closest<HTMLElement>('[data-b]')?.dataset.b; if (!b && t !== box) return; panel.close(); if (b === 'lobby') o.lobby(); else if (b === 'photo') o.photo(); else if (b === 'guide') o.guide(); else if (b === 'blocked') o.blocked?.(); });
  return {
    toggle() {
      if (!box.hidden) { panel.close(); return; } box.querySelector<HTMLElement>('[data-b=blocked]')!.hidden = !o.blocked; paint(); panel.show(box, o.closed);
      navigator.mediaDevices?.enumerateDevices().then((d) => { const s = box.querySelector<HTMLSelectElement>('[data-k=micId]')!; s.replaceChildren(new Option('기본 마이크', ''), ...d.filter((x) => x.kind === 'audioinput' && x.deviceId && x.deviceId !== 'default').map((x, i) => new Option(x.label || `마이크 ${i + 1}`, x.deviceId))); s.value = prefs.micId; if (s.selectedIndex < 0) s.value = ''; }).catch(() => {});
    },
  };
}

// ---------- photo (C) ----------
export function makePhoto(canvas: HTMLCanvasElement, render: () => () => void, closed: () => void, shot: () => void) {
  const box = $('photo'), cv = box.querySelector('canvas')!; let raw: HTMLCanvasElement | null = null, ratio = 1;
  const draw = () => { if (!raw) return; let w = raw.width, h = w / ratio; if (h > raw.height) { h = raw.height; w = h * ratio; } const p = Math.round(Math.min(w, h) * 0.05); cv.width = Math.round(w) + p * 2; cv.height = Math.round(h) + p * 2; const x = cv.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(raw, (raw.width - w) / 2, (raw.height - h) / 2, w, h, p, p, Math.round(w), Math.round(h)); box.querySelectorAll<HTMLElement>('[data-r]').forEach((b) => b.classList.toggle('on', +b.dataset.r! === ratio)); };
  box.addEventListener('click', (e) => {
    const t = e.target as HTMLElement, b = t.closest<HTMLElement>('button'); if (!b) { if (t === box) panel.close(); return; }
    if (b.dataset.r) { ratio = +b.dataset.r; draw(); } else cv.toBlob((f) => { if (!f) return; const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = `village-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '')}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); });
  });
  return { shoot() { if (!box.hidden) { panel.close(); return; } const back = render(); raw = document.createElement('canvas'); raw.width = canvas.width; raw.height = canvas.height; raw.getContext('2d')!.drawImage(canvas, 0, 0); back(); sound.shutter(); shot(); draw(); panel.show(box, closed); } };
}

// ---------- who is here ----------
export function makeList(o: { report: (uid: string, name: string) => void }) {
  const box = $('people'); let open = false, was = '';
  box.addEventListener('click', (e) => { const r = (e.target as Element).closest<HTMLElement>('[data-u]'); if (r) { o.report(r.dataset.u!, r.dataset.n!); return; } open = !open; was = ''; });
  return (rows: { uid: string; name: string; loud: boolean }[], me: string, bad: boolean) => {
    const few = matchMedia('(max-width: 560px)').matches ? 3 : 6, key = JSON.stringify([rows, me, open, bad, few]); if (key === was) return; was = key; box.hidden = false;
    const line = (n: string, c = '') => { const d = document.createElement('div'); d.className = 'pl ' + c; const s = document.createElement('span'); s.textContent = n; d.append(s); return d; };
    const head = document.createElement('button'); head.type = 'button'; head.className = 'ph'; head.textContent = bad ? '연결 안 됨' : `Online ${rows.length + 1}`; head.classList.toggle('bad', bad); head.setAttribute('aria-expanded', String(open));
    const list = (open ? rows : rows.slice(0, few)).map((r) => { const d = line(r.name || '…', r.loud ? 'loud' : ''); if (open) { const b = document.createElement('button'); b.type = 'button'; b.dataset.u = r.uid; b.dataset.n = r.name; b.textContent = '신고·차단'; d.append(b); } return d; });
    box.replaceChildren(head, line(me || '나', 'me'), ...list, ...(!open && rows.length > few ? [line(`+${rows.length - few}`, 'more')] : []));
  };
}

// ---------- little map: you in the middle, looking up ----------
export function makeMap() {
  const cv = $<HTMLCanvasElement>('map'), D = 2, W = 168, S = 2.6, N = 190; cv.width = cv.height = W * D; const g = cv.getContext('2d')!; let was = '';
  const bg = document.createElement('canvas'); bg.width = bg.height = N * S * D; const b = bg.getContext('2d')!; b.scale(S * D, S * D); b.translate(N / 2, N / 2);
  b.beginPath(); for (let i = 0; i <= 30; i++) { const a = (i / 30) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), r = 1 / edge(x, z); b.lineTo(x * r, z * r); } b.fillStyle = '#9fd07e'; b.fill();
  b.strokeStyle = '#e2cf9f'; b.lineWidth = 2.6; b.lineJoin = 'bevel'; for (const p of PATHS) { b.beginPath(); p.forEach(([x, z]) => b.lineTo(x, z)); b.stroke(); }
  const dot = (x: number, z: number, r: number, c: string) => { b.beginPath(); for (let i = 0; i < 8; i++) b.lineTo(x + Math.cos(i * 0.785 + 0.3) * r * (i % 3 ? 1.06 : 0.94), z + Math.sin(i * 0.785 + 0.3) * r * (i % 3 ? 1.06 : 0.94)); b.fillStyle = c; b.fill(); }; dot(0, 0, PLAZA, '#eadfc4'); dot(0, 0, 3.3, '#7fd2e6'); for (const w of WATERS) dot(w.x, w.z, w.r, '#7fd2e6'); dot(MILL.x, MILL.z, 2.6, '#f4ead8');
  for (const h of HOUSES) { b.save(); b.translate(h.x, h.z); b.rotate(-faceSquare(h.x, h.z)); b.fillStyle = h.roof; b.fillRect(-h.w / 2, -h.d / 2, h.w, h.d); b.restore(); }
  dot(MINE.x, MINE.z, MINE.r, '#8f877e'); dot(MINE.x + 1, MINE.z - 1, MINE.r * 0.58, '#b9b2a8'); dot(MINE.x + 1.5, MINE.z - 1.5, MINE.r * 0.26, '#f3f6f8'); b.fillStyle = '#3b2a1d'; b.fillRect(MINE.x - 2.6, MINE.z + MINE.r - 3, 5.2, 4);
  // a cut stone, not a circle: crooked rim, faint facets
  const RIM = [1, 0.95, 1, 0.94, 0.99, 0.96, 1, 0.93, 0.98, 0.96].map((r, i) => [Math.cos(i * 0.6283 + 0.2) * r, Math.sin(i * 0.6283 + 0.2) * r]), rim = (r: number) => { g.beginPath(); for (const [x, y] of RIM) g.lineTo((W * D * (1 + x * r)) / 2, (W * D * (1 + y * r)) / 2); g.closePath(); };
  return (me: { x: number; z: number }, yaw: number, others: Iterable<{ x: number; z: number }>, goal: { x: number; z: number } | null = null) => {
    cv.hidden = !prefs.map; if (cv.hidden) return; const now = [me.x, me.z, yaw, goal?.x ?? 0, goal?.z ?? 0, ...[...others].flatMap((o) => [o.x, o.z])].map((v) => v.toFixed(2)).join(); if (now === was) return; was = now; const k = S * D; // nothing moved: leave it as it is
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W * D, W * D); g.fillStyle = '#fff'; rim(1); g.fill(); g.save(); rim(0.94); g.clip(); g.fillStyle = '#cfe9f4'; g.fillRect(0, 0, W * D, W * D); g.translate((W * D) / 2, (W * D) / 2); g.rotate(yaw); g.translate(-me.x * k, -me.z * k); g.drawImage(bg, (-N / 2) * k, (-N / 2) * k);
    for (const o of others) { const x = o.x * k, y = o.z * k, q = 5 * D; g.beginPath(); g.moveTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.lineTo(x - q, y); g.closePath(); g.fillStyle = '#16181d'; g.fill(); g.lineWidth = 2 * D; g.strokeStyle = '#fff'; g.stroke(); }
    if (goal) { let x = goal.x - me.x, y = goal.z - me.z; const d = Math.hypot(x, y), far = W / 2 / S - 5; if (d > far) { x *= far / d; y *= far / d; } x = (x + me.x) * k; y = (y + me.z) * k; const q = 7 * D; g.save(); g.translate(x, y); g.rotate(-yaw); g.beginPath(); g.moveTo(0, q * 0.7); g.lineTo(q * 0.8, -q * 0.4); g.lineTo(0, -q); g.lineTo(-q * 0.8, -q * 0.4); g.closePath(); g.fillStyle = '#ffcf3a'; g.fill(); g.lineWidth = 2 * D; g.strokeStyle = '#16181d'; g.stroke(); g.restore(); } // where the guide wants me, on the rim when it is farther
    g.restore(); g.setTransform(1, 0, 0, 1, 0, 0); for (const [i, a] of [[1, 0.1], [2, 0.16], [3, 0.07], [6, 0.05]] as const) { g.beginPath(); g.moveTo(W * D * 0.46, W * D * 0.47); for (const j of [i, (i + 1) % 10]) g.lineTo((W * D * (1 + RIM[j][0] * 0.94)) / 2, (W * D * (1 + RIM[j][1] * 0.94)) / 2); g.fillStyle = `rgba(30,34,42,${a})`; g.fill(); }
    g.setTransform(1, 0, 0, 1, (W * D) / 2, (W * D) / 2); g.beginPath(); g.moveTo(0, -8 * D); g.lineTo(6 * D, 6 * D); g.lineTo(0, 3 * D); g.lineTo(-6 * D, 6 * D); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2 * D; g.strokeStyle = '#16181d'; g.lineJoin = 'miter'; g.stroke();
  };
}
