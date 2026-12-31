// 텔레스트레이션(js/games/tele.js) 화면: 모두가 동시에 쓰는 내 그림판(.tl-slot) + 받은 그림을 그려 주는 캔버스([data-tl="판:책:장"], 모드에 따라 여러 장을 겹침 data-m).
// 그림은 서버에 남기지 않는다: '완료'(또는 시간이 다 됨)에 DataChannel 'tdw' {k: '판:책:장', a: [[색, 굵기, [x,y,…]], …]} 로 모두에게 한 번.
// 다 같이 한 장(coop)만 그리는 동안에도 바뀐 획부터 보낸다 {k, at: 몇 번째 획부터, a}. 새로 연결된 사람에게는 내가 그린 이번 판 그림을 다시 보낸다.
import { L } from './i18n.js';
import { sound } from './sound.js';
import { MODES } from './games/tele.js';
import { gif } from './gif.js';
let A = null; // { call, games, me }
export function initTele(o) { A = o; }
const W = 1000, H = 750, MAXN = 9000, EDGE = 90, WHITE = '#ffffff'; // MAXN = 한 그림의 좌표 수 상한(DataChannel 한 번에 가게), EDGE = 머리 몸통 다리에서 겹쳐 보이는 끝, WHITE = 지우개
const COLORS = ['#111111', '#868686', '#e03131', '#ff8787', '#f08c00', '#f2c200', '#2f9e44', '#94d82d', '#0ca678', '#1971c2', '#74c0fc', '#7048e8', '#e64980', '#8b5a2b', '#ffd8a8'], SIZES = [5, 14, 40];
const SVG = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const pics = new Map(), mine = new Map(); // '판:책:장' → 획들
export function clean(a) {
  if (!Array.isArray(a)) return null; const out = []; let n = 0;
  for (const s of a.slice(0, 600)) { if (!Array.isArray(s) || !/^#[0-9a-f]{6}$/i.test(s[0]) || !Array.isArray(s[2])) continue; const p = s[2].slice(0, MAXN - n).map((v, i) => Math.max(0, Math.min(i % 2 ? H : W, Math.round(+v) || 0))); n += p.length; if (p.length >= 2) out.push([s[0], Math.max(1, Math.min(60, +s[1] || 6)), p]); }
  return out;
}
let ver = 0; // 그림이 바뀔 때마다 +1(캔버스를 다시 그릴지)
function keep(k, a) { pics.delete(k); pics.set(k, a); ver++; while (pics.size > 200) pics.delete(pics.keys().next().value); }
const S0 = () => (A.games.st.pub?.game === 'tele' ? A.games.st.pub.s : null);
export function onTeleData(uid, m) {
  if (m.t === 'open') { for (const [k, a] of mine) A.call.send(uid, { t: 'tdw', k, a }); return; }
  const s = S0(), k = String(m.k || '').slice(0, 30), q = k.split(':'), a = clean(m.a); if (!a || q.length !== 4) return;
  if (s && s.round === `${q[0]}:${q[1]}` && s.h[(+q[2] + +q[3]) % s.h.length] !== uid) return; // 남의 장은 못 바꾼다
  if (m.at != null) { const old = pics.get(k) || [], at = Math.max(0, Math.min(old.length, m.at | 0)); keep(k, clean(old.slice(0, at).concat(a))); } else keep(k, a);
  paint(document); if (coop()) under();
}
// ── 그리기 ──
const tmp = document.createElement('canvas'), acc = document.createElement('canvas');
function strokes(g, a, k) { // 투명한 판에 획만(흰색 = 지우개)
  g.lineCap = g.lineJoin = 'round';
  for (const [col, sz, p] of a) { g.globalCompositeOperation = col === WHITE ? 'destination-out' : 'source-over'; g.strokeStyle = g.fillStyle = col; g.lineWidth = sz * k; g.beginPath(); if (p.length < 4) { g.arc(p[0] * k, p[1] * k, sz * k / 2, 0, 7); g.fill(); continue; } g.moveTo(p[0] * k, p[1] * k); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i] * k, p[i + 1] * k); g.stroke(); }
  g.globalCompositeOperation = 'source-over';
}
// 겹칠 것들: 획 배열 또는 { hole: [x, y, w, h] }
function layers(g, w, h, list) {
  const k = w / W; for (const c of [tmp, acc]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const t = tmp.getContext('2d'), a = acc.getContext('2d'); a.clearRect(0, 0, w, h);
  for (const l of list) { if (!l) continue; if (l.hole) { a.clearRect(...l.hole.map((v) => v * k)); continue; } t.clearRect(0, 0, w, h); strokes(t, l, k); a.drawImage(tmp, 0, 0); }
  g.drawImage(acc, 0, 0);
}
const hole = (b, s) => { const q = (b * 3 + s * 5) % 4; return [q % 2 ? 480 : 90, q > 1 ? 330 : 60, 430, 350]; }; // 빠진 조각 자리(장마다 다른 곳)
const get = (r, b, s) => pics.get(`${r}:${b}:${s}`);
function pile(m, r, b, to) { // 책 b 의 to 장까지 겹친 것
  if (m === 'coop') return Array.from({ length: to + 1 }, (_, i) => get(r, i, 0));
  const l = []; for (let i = 0; i <= to; i++) { if (m === 'miss' && i) l.push({ hole: hole(b, i) }); l.push(get(r, b, i)); } return l;
}
function size(c, ar) { const r = c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * d), h = Math.round(w * ar); if (!w) return null; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c.getContext('2d'); }
const bands = (n) => (H * n - EDGE * (n - 1)) / W;
// 캔버스 하나에 그 장(또는 겹친 장·이어 붙인 몸·움직이는 그림)을 그린다. f = 애니메이션 장
function draw(g, w, h, m, r, b, s, n, f) {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const M = MODES[m];
  if (M && M.show === 'anim') layers(g, w, h, [get(r, b, f % n)]);
  else if (M && M.show === 'body') { const k = w / W, hh = Math.round(H * k); for (let i = 0; i <= s; i++) { g.save(); g.translate(0, Math.round(i * (H - EDGE) * k)); layers(g, w, hh, [get(r, b, i)]); g.restore(); } }
  else layers(g, w, h, M && M.show === 'one' ? pile(m, r, b, s) : [get(r, b, s)]);
}
function paint(root) {
  const f = Math.floor(Date.now() / 420);
  for (const c of root.querySelectorAll('canvas[data-tl]')) {
    const [i, n, b, s] = c.dataset.tl.split(':'), r = `${i}:${n}`, m = c.dataset.m || '', N = +c.dataset.n || 1, an = MODES[m]?.show === 'anim', k = `${ver}|${c.clientWidth}|${c.dataset.tl}|${an ? f % N : ''}`;
    if (c._k === k) continue; c._k = k; const g = size(c, m === 'body' ? bands(N) : H / W); if (!g) { c._k = ''; continue; }
    draw(g, c.width, c.height, m, r, +b, +s, N, f); c.parentNode.classList.toggle('none', !m && !(get(r, b, s) || []).length);
  }
}
setInterval(() => { if (A && document.querySelector('canvas[data-m=anim]')) paint(document); }, 210);

// ── 내 그림판: 밑그림 판(bg) 위에 내 획 판(cv) ──
const node = document.createElement('div'); node.className = 'dr-box tl-pad';
node.innerHTML = `<div class="dr-cv"><canvas class="bg"></canvas><canvas class="pen"></canvas><span class="tl-blind">${L('안 보이는 게 정상이에요', "It's supposed to be invisible")}</span></div><div class="dr-tools"><span class="cs">${COLORS.map((c) => `<button class="dr-c" data-c="${c}" style="--c:${c}" aria-label="${L('색', 'Color')}"></button>`).join('')}</span><span>${SIZES.map((s, i) => `<button class="dr-s" data-s="${s}" aria-label="${L(`굵기 ${i + 1}`, `Size ${i + 1}`)}"><i style="--d:${5 + i * 7}px"></i></button>`).join('')}</span><span><button class="dr-e" aria-label="${L('지우개', 'Eraser')}">${SVG('M16.24 3.56l4.95 4.94a2 2 0 0 1 0 2.83L12 20.53A5 5 0 0 1 8.46 22H6.24L2.81 18.56a2 2 0 0 1 0-2.83L13.41 3.56a2 2 0 0 1 2.83 0zM4.22 15.15l3.54 3.54c.24.24.56.38.9.38h1.79l2.25-2.25-4.95-4.95-3.53 3.28z')}</button><button class="tl-u" aria-label="${L('되돌리기', 'Undo')}">${SVG('M12.5 8c-2.65 0-5.05 1-6.9 2.6L2 7v9h9l-3.62-3.62A7.96 7.96 0 0 1 12.5 10.5c3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z')}</button><button class="tl-x" aria-label="${L('전체 지우기', 'Clear')}">${SVG('M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z')}</button></span><button class="pt-btn tl-ok">${L('완료', 'Done')}</button></div><span class="pt-k tl-wait">${L('다른 사람을 기다려요', 'Waiting for the others')}</span>`;
const cv = node.querySelector('.pen'), bg = node.querySelector('.bg'), pen = { c: COLORS[0], w: SIZES[1], e: false };
let key = '', see = '', blind = false, done = false, S = [], cur = null, n = 0, sent = 0;
const coop = () => see === 'coop' && !!key;
const redraw = () => { const g = size(cv, H / W); if (!g) return; g.clearRect(0, 0, cv.width, cv.height); if (!blind) strokes(g, S, cv.width / W); };
function under() { // 밑그림: 비춰 보기·이어 그리기·빈 곳·앞 그림 끝·다른 사람들이 지금 그리는 것
  const g = size(bg, H / W); if (!g || !key) return; const w = bg.width, h = bg.height, [i, n1, s, b] = key.split(':'), r = `${i}:${n1}`, k = w / W; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  if (see === 'onion') { g.globalAlpha = 0.28; layers(g, w, h, [get(r, b, s - 1)]); g.globalAlpha = 1; }
  else if (see === 'base' || see === 'miss') { layers(g, w, h, [...pile(see === 'miss' ? 'miss' : 'add', r, +b, s - 1), ...(see === 'miss' ? [{ hole: hole(+b, +s) }] : [])]); if (see === 'miss') { const q = hole(+b, +s).map((v) => v * k); g.fillStyle = '#f1f1ee'; g.fillRect(...q); g.strokeStyle = '#999'; g.lineWidth = 3 * k; g.setLineDash([14 * k, 12 * k]); g.strokeRect(...q); g.setLineDash([]); } }
  else if (see === 'strip') { g.save(); g.translate(0, -(H - EDGE) * k); layers(g, w, h, [get(r, b, s - 1)]); g.restore(); g.fillStyle = 'rgba(0,0,0,.05)'; g.fillRect(0, 0, w, EDGE * k); g.strokeStyle = '#999'; g.lineWidth = 3 * k; g.setLineDash([14 * k, 12 * k]); g.beginPath(); g.moveTo(0, EDGE * k); g.lineTo(w, EDGE * k); g.stroke(); g.setLineDash([]); }
  else if (see === 'coop') { const st = S0(); if (st) layers(g, w, h, st.h.map((_, x) => (x === +b ? null : get(r, x, 0)))); }
  if (see === 'none' || see === 'strip') { const st = S0(); if (st && +s < st.total - 1) { g.strokeStyle = '#c9c9c4'; g.lineWidth = 3 * k; g.setLineDash([14 * k, 12 * k]); g.beginPath(); g.moveTo(0, (H - EDGE) * k); g.lineTo(w, (H - EDGE) * k); g.stroke(); g.setLineDash([]); } }
}
const tools = () => { for (const b of node.querySelectorAll('.dr-c')) b.classList.toggle('on', !pen.e && b.dataset.c === pen.c); for (const b of node.querySelectorAll('.dr-s')) b.classList.toggle('on', +b.dataset.s === pen.w); node.querySelector('.dr-e').classList.toggle('on', pen.e); };
const pos = (e) => { const r = cv.getBoundingClientRect(), f = (v, a, w, m) => Math.round(Math.max(0, Math.min(m, (v - a) / w * m))); return [f(e.clientX, r.left, r.width, W), f(e.clientY, r.top, r.height, H)]; };
cv.addEventListener('pointerdown', (e) => { if (done || !key || e.button > 0 || cur || n >= MAXN - 4) return; e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch {} cur = { id: e.pointerId, s: [pen.e ? WHITE : pen.c, pen.e ? Math.max(36, pen.w) : pen.w, pos(e)] }; n += 2; S.push(cur.s); if (!blind) strokes(cv.getContext('2d'), [cur.s], cv.width / W); });
cv.addEventListener('pointermove', (e) => {
  if (!cur || e.pointerId !== cur.id || n >= MAXN) return; const p = cur.s[2], [x, y] = pos(e), a = p[p.length - 2], b = p[p.length - 1]; if (Math.abs(x - a) + Math.abs(y - b) < 5) return; p.push(x, y); n += 2;
  if (!blind) strokes(cv.getContext('2d'), [[cur.s[0], cur.s[1], [a, b, x, y]]], cv.width / W);
});
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) cv.addEventListener(ev, (e) => { if (cur && e.pointerId === cur.id) { cur = null; live(); } });
const recount = () => { n = S.reduce((a, s) => a + s[2].length, 0); sent = Math.min(sent, S.length); redraw(); live(true); };
const picKey = () => { const [id, r, s, b] = key.split(':'); return `${id}:${r}:${b}:${s}`; };
function live(cut) { // 다 같이 한 장: 새 획부터 바로 보낸다(그리는 중인 획은 0.2초마다 다시)
  if (!coop() || done) return; const at = Math.max(0, Math.min(sent, S.length)); if (at >= S.length && !cut) return;
  A.call.broadcast({ t: 'tdw', k: picKey(), at, a: clean(S.slice(at)) }); sent = cur ? S.length - 1 : S.length;
}
setInterval(() => { if (cur) live(); }, 200);
node.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b || done) return;
  if (b.dataset.c) { pen.c = b.dataset.c; pen.e = false; } else if (b.dataset.s) pen.w = +b.dataset.s; else if (b.matches('.dr-e')) pen.e = !pen.e; else if (b.matches('.tl-u')) { S.pop(); recount(); } else if (b.matches('.tl-x')) { S = []; recount(); } else if (b.matches('.tl-ok')) submit();
  tools();
});
function submit() { // key = '판id:바퀴:장:책' → 그림 이름은 '판id:바퀴:책:장'
  if (done || !key) return; done = true; cur = null; const [id, r, s] = key.split(':'), k = picKey(), a = clean(S) || [];
  keep(k, a); if ([...mine.keys()].some((x) => !x.startsWith(`${id}:`))) mine.clear(); mine.set(k, a); A.call.broadcast({ t: 'tdw', k, a }); A.games.send({ a: 'drawn', r: `${id}:${r}:${s}` }); state();
}
const state = () => { node.classList.toggle('done', done); node.classList.toggle('blind', blind); };

// ── 저장: 애니메이션은 GIF, 나머지는 책 한 권을 세로로 이어 붙인 PNG ──
const name = (x) => L(`텔레스트레이션.${x}`, `sketch-and-pass.${x}`);
function down(blob, x) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name(x); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }
function save(k) {
  const st = S0(), all = st ? [...(st.all || []), ...(st.book ? [st.book] : [])] : [], b = all.find((x) => `${x.r}:${x.b}` === k); if (!b) return; const M = MODES[b.m], N = b.p.length, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  if (M.show === 'anim') { c.width = 480; c.height = 360; const fr = []; for (let i = 0; i < N; i++) { draw(g, 480, 360, b.m, b.r, b.b, i, N, i); fr.push(g.getImageData(0, 0, 480, 360).data); } down(new Blob([gif(480, 360, fr, 42)], { type: 'image/gif' }), 'gif'); return; }
  const w = 800, hh = 600, pad = 24, rows = [], nm = (u) => A.games.st.pub.names?.[u] || ''; if (b.w) rows.push({ t: b.w, h: 84, big: 1 });
  if (M.show === 'list') b.p.forEach((p, i) => { rows.push({ t: nm(p.u), h: 34 }); rows.push(p.d ? { s: i, h: hh } : { t: p.t || '…', h: 76, big: 1 }); }); else { rows.push({ s: N - 1, h: M.show === 'body' ? Math.round(w * bands(N)) : hh }); rows.push({ t: [...new Set(b.p.map((p) => nm(p.u)))].join(' · '), h: 40 }); }
  c.width = w + pad * 2; c.height = rows.reduce((a, r) => a + r.h + 10, pad * 2 + 40); g.fillStyle = '#f5f5f5'; g.fillRect(0, 0, c.width, c.height); let y = pad;
  for (const r of rows) {
    if (r.s != null) { const o = document.createElement('canvas'); o.width = w; o.height = r.h; draw(o.getContext('2d'), w, r.h, b.m, b.r, b.b, r.s, N, 0); g.save(); g.beginPath(); g.roundRect(pad, y, w, r.h, 16); g.clip(); g.drawImage(o, pad, y); g.restore(); }
    else { g.font = `${r.big ? 800 : 600} ${r.big ? 38 : 22}px Inter,"Asta Sans",sans-serif`; g.fillStyle = r.big ? '#16181d' : '#888'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(r.t, c.width / 2, y + r.h / 2, w - 20); }
    y += r.h + 10;
  }
  g.font = '900 24px Outfit,Inter,sans-serif'; g.fillStyle = '#16181d'; g.fillText('EP CHILL', c.width / 2, y + 16); c.toBlob((x) => x && down(x, 'png'), 'image/png');
}
document.addEventListener('click', (e) => { const b = e.target.closest('[data-save]'); if (b && A) save(b.dataset.save); });

let seen = '', said = '';
export function mount(root, p) {
  const s = p && p.game === 'tele' && p.s ? p.s : null; if (!s) { if (key) { key = ''; S = []; cur = null; } return; }
  // 시간이 다 되면 그린 데까지·쓴 데까지 저절로 낸다(다른 탭을 보고 있어도 그림은 냄)
  const left = s.until - Date.now(), late = s.ph === 'pass' || left < 250;
  if (key && !done && ((s.ph === 'draw' && late) || s.ph === 'pass') && key.startsWith(`${s.round}:${s.s}:`)) submit();
  if (!root) return;
  const slot = root.querySelector('.tl-slot');
  if (slot) {
    if (slot.dataset.k !== key) { key = slot.dataset.k; see = slot.dataset.see; blind = !!slot.dataset.blind; done = !!slot.dataset.done; S = []; n = 0; sent = 0; cur = null; pen.e = false; tools(); state(); node._w = ''; }
    if (node.parentNode !== slot) slot.appendChild(node); const w = `${cv.clientWidth}|${key}|${coop() ? 0 : ver}`; if (node._w !== w) { node._w = w; redraw(); under(); }
  }
  const inp = root.querySelector('input[name="tl-say"]'), k = `${s.round}:${s.ph === 'first' || s.first ? 'f' : s.s}`; if (inp && inp.value.trim() && s.ph !== 'reveal' && late && said !== k) { said = k; A.games.send({ a: 'say', r: k, v: inp.value.trim() }); }
  paint(root);
  const v = `${s.ph}|${s.s}|${s.bi}|${s.rp}`; if (v !== seen) { const was = seen; seen = v; if (was && p.phase === 'play' && s.ph !== 'set') { if (s.ph === 'reveal' || s.ph === 'res') { s.rp || s.ph === 'res' ? sound.swish() : sound.join(); const l = root.querySelector('.tl-book')?.lastElementChild; if (l && s.rp) l.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); } else if (s.ph !== 'pass') sound.turn(); } }
}
export const teleState = () => ({ key, done, S, pics });
