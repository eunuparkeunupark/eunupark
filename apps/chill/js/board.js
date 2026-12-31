// 그림판(플랜 탭): 방 사람 모두가 한 판에 같이 그리는 회의용 칠판. 끝없는 판을 각자 옮기고 확대해서 본다(두 손가락·휠).
// 저장은 plansync.js 의 'board' 문서. 사람마다 자기가 그린 것만 쓰므로(s:쪽:묶음:사람) 동시에 그려도 서로 안 지워진다:
//   보이는 것 = 모두의 그린 것(a) - 누군가 지운 것(x) - 모두 지우기(c:쪽) 이전 것. 순서는 id(만든 때)
// 보내기: 그리는 중인 선 'bdl'(0.05초마다 새 점만) → 다 그리면 'bdo'(바뀐 것만, 앞 판이 다르면 'bdq' 로 통째로 다시 달라고 함)
import { L } from './i18n.js';
import { icon, askBox } from './util.js';
import { piece, PID } from './plansync.js';
import { KIND, enc, dec, thin, box as boxOf, touch, distLine, outline, cut } from './boardgeo.js';

const COL = ['#16181d', '#8a8f98', '#e03131', '#f08c00', '#2f9e44', '#1971c2', '#7048e8', '#e64980'];
const COLN = [L('검정', 'Black'), L('회색', 'Gray'), L('빨강', 'Red'), L('주황', 'Orange'), L('초록', 'Green'), L('파랑', 'Blue'), L('보라', 'Purple'), L('분홍', 'Pink')];
const SIZE = { pen: [3, 6, 13], mark: [16, 28, 48], shape: [3, 6, 12], text: [22, 36, 64], erase: [10, 22, 46] };
const TOOL = [['pen', 'pen', L('펜', 'Pen')], ['mark', 'marker', L('형광펜', 'Highlighter')], ['shape', 'shapes', L('도형', 'Shapes')], ['text', 'type', L('글자', 'Text')], ['erase', 'erase', L('지우개', 'Eraser')], ['hand', 'hand', L('옮기기', 'Move')]];
const SHAPE = [['arrow', L('화살표', 'Arrow')], ['line', L('직선', 'Line')], ['rect', L('네모', 'Rectangle')], ['oval', L('동그라미', 'Ellipse')]];
const FONT = '600 1px Inter,"Asta Sans",sans-serif', font = (n) => FONT.replace('1px', `${n}px`), LH = 1.3;
const SEG = 56000, PAGES = 'abcdefgh', FAR = 20000;
const rnd3 = () => { const a = crypto.getRandomValues(new Uint8Array(3)); return [...a].map((x) => (x % 36).toString(36)).join(''); };
const mctx = document.createElement('canvas').getContext('2d');

export function initBoard({ S, me, call, nameOf, toast, onChange }) {
  const el = document.createElement('div'); el.className = 'bd';
  const B = (k, ic, t, cls = '') => `<button type="button" class="bd-b ${cls}" data-b="${k}" aria-label="${t}" title="${t}">${icon(ic)}</button>`;
  el.innerHTML = `<div class="bd-cv"><canvas class="m"></canvas><canvas class="t"></canvas><button type="button" class="bd-far" data-b="far" hidden></button></div>
    <div class="bd-bar"><span class="bd-g">${TOOL.map(([k, ic, t]) => B(k, ic, t, 'tl')).join('')}</span><span class="bd-g un">${B('undo', 'undo', L('되돌리기', 'Undo'))}${B('redo', 'redo', L('다시 하기', 'Redo'))}</span>
    <span class="bd-g cs">${COL.map((c, i) => `<button type="button" class="bd-c" data-c="${i}" style="--c:${c}" aria-label="${COLN[i]}" title="${COLN[i]}"></button>`).join('')}</span><span class="bd-g sz">${[8, 14, 22].map((d, i) => `<button type="button" class="bd-s" data-s="${i}" aria-label="${[L('가늘게', 'Thin'), L('보통', 'Medium'), L('굵게', 'Thick')][i]}"><i style="--d:${d}px"></i></button>`).join('')}</span>
    <div class="bd-pop" hidden>${SHAPE.map(([k, t]) => `<button type="button" class="bd-b" data-sh="${k}" aria-label="${t}" title="${t}">${icon(k)}</button>`).join('')}</div></div>`;
  const head = document.createElement('div'); head.className = 'bd-top';
  const wrap = el.querySelector('.bd-cv'), cm = el.querySelector('.m'), ct = el.querySelector('.t'), gm = cm.getContext('2d'), gt = ct.getContext('2d'), far = el.querySelector('.bd-far'), pop = el.querySelector('.bd-pop');
  const P = { tool: 'pen', shape: 'arrow', c: 0, s: { pen: 1, mark: 1, shape: 1, text: 1, erase: 1 } };
  try { const j = JSON.parse(localStorage.getItem('chill.board') || '{}'); if (COL[j.c]) P.c = j.c; if (TOOL.some(([k]) => k === j.tool)) P.tool = j.tool; if (SHAPE.some(([k]) => k === j.shape)) P.shape = j.shape; for (const k in P.s) if ([0, 1, 2].includes(j.s?.[k])) P.s[k] = j.s[k]; } catch {}
  let on = false, page = 'a', W = 0, H = 0, dpr = 1, top = 0;
  const cams = {}, hist = {}, lives = new Map(), cache = new Map(), marks = new Set(); // 쪽마다 보는 자리 · 되돌리기 · 남이 지금 그리는 선(uid →) · 그림 계산해 둔 것 · 남이 그린 쪽(점)
  const cam = () => (cams[page] ||= start()), H0 = () => (hist[page] ||= { un: [], re: [] });
  const size = (k = P.tool) => SIZE[k][P.s[k]];

  // ── 지금 쪽에 보이는 것들 ──
  let list = [], stale = true, ids = new Map();
  const segs = (pg) => { const o = []; for (const [k, e] of S.data.board) if (e.v && k.startsWith(`s:${pg}:`)) o.push([k, e]); return o; };
  const cutId = (pg) => S.get('board', `c:${pg}`)?.i || '';
  function build() {
    if (!stale) return; stale = false; const gone = new Set(), c = cutId(page), all = segs(page);
    for (const [, e] of all) for (const x of e.v.x) gone.add(x);
    ids = new Map(); for (const [, e] of all) for (const o of e.v.a) if (o[0].slice(0, 8) > c.slice(0, 8) && !gone.has(o[0])) ids.set(o[0], o);
    list = [...ids.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1)); if (cache.size > list.length + 800) cache.clear();
  }
  const seeTime = () => { for (const [k, e] of S.data.board) { if (!e.v) continue; const v = k[0] === 'c' ? e.v.i : k[0] === 's' ? e.v.a[e.v.a.length - 1]?.[0] : ''; if (v) top = Math.max(top, parseInt(v.slice(0, 8), 36)); } };
  // 만든 때가 늘 지금까지 본 것보다 뒤여야 '모두 지우기' 뒤에 그린 것이 보인다(기기 시계가 달라도)
  const newId = () => { top = Math.min(Math.max(Date.now(), top + 1), Date.now() + 86400000); return top.toString(36).padStart(8, '0').slice(-8) + rnd3(); };
  function calc(o) { // [점, 상자, Path2D]
    let r = cache.get(o[0]); if (r && r.o === o) return r; r = { o };
    if (o[1] === KIND.text) { const [x, y, t] = o[4], ls = t.split('\n'); mctx.font = font(o[3]); r.ls = ls; r.bb = [x, y, x + Math.max(...ls.map((l) => mctx.measureText(l).width)), y + ls.length * o[3] * LH]; }
    else { r.p = dec(o[4]); if (!r.p.length) r.p = [0, 0]; r.bb = boxOf(r.p, o[3] / 2 + (o[1] === KIND.arrow ? o[3] * 3 + 8 : 1)); r.path = pathOf(o[1], r.p, o[3]); }
    cache.set(o[0], r); return r;
  }
  function pathOf(k, p, w) {
    const q = new Path2D(), n = p.length; if (n < 4 && k < 2) { q.moveTo(p[0], p[1]); q.lineTo(p[0] + 0.01, p[1]); return q; }
    if (k < 2) { q.moveTo(p[0], p[1]); for (let i = 2; i < n - 2; i += 2) q.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); q.lineTo(p[n - 2], p[n - 1]); return q; }
    const [ax, ay, bx = ax, by = ay] = p;
    if (k === KIND.rect) { const x = Math.min(ax, bx), y = Math.min(ay, by), ww = Math.abs(bx - ax), h = Math.abs(by - ay); q.roundRect(x, y, ww, h, Math.min(8, ww / 2, h / 2)); }
    else if (k === KIND.oval) q.ellipse((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2, 0, 0, 7);
    else { q.moveTo(ax, ay); q.lineTo(bx, by); if (k === KIND.arrow) { const t = Math.atan2(by - ay, bx - ax), l = Math.min(w * 3 + 8, Math.hypot(bx - ax, by - ay) * 0.7); for (const s of [-1, 1]) { q.moveTo(bx, by); q.lineTo(bx - Math.cos(t + s * 0.5) * l, by - Math.sin(t + s * 0.5) * l); } } }
    return q;
  }
  function ink(g, o, r = calc(o), dx = 0, dy = 0) {
    g.save(); if (dx || dy) g.translate(dx, dy); g.strokeStyle = g.fillStyle = COL[o[2]];
    if (o[1] === KIND.text) { g.font = font(o[3]); g.textBaseline = 'middle'; r.ls.forEach((l, i) => g.fillText(l, o[4][0], o[4][1] + (i + 0.5) * o[3] * LH)); }
    else { if (o[1] === KIND.mark) { g.globalAlpha = 0.36; g.globalCompositeOperation = 'multiply'; } g.lineWidth = o[3]; g.lineCap = g.lineJoin = 'round'; g.stroke(r.path); }
    g.restore();
  }

  // ── 그리기(필요할 때만 한 장) ──
  let raf = 0, needM = true;
  const redraw = (main) => { if (main) needM = true; if (on && !raf) raf = requestAnimationFrame(frame); };
  function view(g, clear) { const c = cam(); g.setTransform(1, 0, 0, 1, 0, 0); if (clear) g.clearRect(0, 0, cm.width, cm.height); g.setTransform(dpr * c.z, 0, 0, dpr * c.z, -c.x * c.z * dpr, -c.y * c.z * dpr); }
  function frame() {
    raf = 0; if (!on || !W) return; const c = cam(), vb = [c.x, c.y, c.x + W / c.z, c.y + H / c.z], seen = (b) => b[0] < vb[2] && b[2] > vb[0] && b[1] < vb[3] && b[3] > vb[1];
    if (needM) {
      needM = false; build(); view(gm, true); gm.setTransform(dpr, 0, 0, dpr, 0, 0);
      let gap = 32; while (gap * c.z < 20) gap *= 2; while (gap * c.z > 60) gap /= 2; gm.fillStyle = '#dededa'; // 점 바탕
      for (let y = Math.ceil(vb[1] / gap) * gap; y < vb[3]; y += gap) for (let x = Math.ceil(vb[0] / gap) * gap; x < vb[2]; x += gap) gm.fillRect((x - c.x) * c.z - 1, (y - c.y) * c.z - 1, 2, 2);
      view(gm); for (const o of shownList()) { const r = calc(o); if (seen(r.bb)) ink(gm, o, r); }
    }
    view(gt, true); if (drag) { const r = calc(drag.o); ink(gt, drag.o, r, drag.dx, drag.dy); }
    if (cur && cur.p.length) ink(gt, ['', cur.k, cur.c, cur.w, ''], { path: pathOf(cur.k, cur.p, cur.w) });
    const now = performance.now(); let out = null, wait = false;
    for (const [u, l] of lives) {
      if (now - l.at > (l.end ? 900 : 5000)) { lives.delete(u); continue; } wait = true; if (l.pg !== page) continue;
      if (!l.end && l.p.length) { view(gt); ink(gt, ['', l.k, l.c, l.w, ''], { path: pathOf(l.k, l.p, l.w) }); }
      const n = l.p.length, x = (l.p[n - 2] - c.x) * c.z, y = (l.p[n - 1] - c.y) * c.z; if (!(n > 1)) continue; if (x < -20 || y < -20 || x > W + 20 || y > H + 20) { out = u; continue; }
      gt.setTransform(dpr, 0, 0, dpr, 0, 0); gt.font = font(12); const t = String(nameOf(u)).slice(0, 14), w = gt.measureText(t).width + 14, lx = Math.max(2, Math.min(W - w - 2, x + 10)), ly = Math.max(2, Math.min(H - 24, y + 10)); // 누가 그리는지
      gt.fillStyle = '#16181d'; gt.beginPath(); gt.roundRect(lx, ly, w, 22, 8); gt.fill(); gt.fillStyle = '#fff'; gt.textBaseline = 'middle'; gt.fillText(t, lx + 7, ly + 11.5);
    }
    if (er) { gt.setTransform(dpr, 0, 0, dpr, 0, 0); gt.strokeStyle = '#8a8f98'; gt.lineWidth = 1.5; gt.beginPath(); gt.arc(er.sx, er.sy, er.r * c.z, 0, 7); gt.stroke(); }
    if (far.dataset.u !== (out || '')) { far.dataset.u = out || ''; far.hidden = !out; if (out) far.textContent = L(`${nameOf(out)} 그리는 곳 보기`, `See where ${nameOf(out)} is drawing`); }
    placeText(); if (wait) setTimeout(redraw, 250);
  }
  const shownList = () => { if (!er && !drag && !edit) return list; const a = list.filter((o) => !(er && er.del.has(o[0])) && !(drag && drag.o === o) && !(edit && edit.o === o)); return er && er.add.size ? [...a, ...er.add.values()].sort((x, y) => (x[0] < y[0] ? -1 : 1)) : a; };
  function fitSize() { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w || !h) return; const c = W ? cam() : null, d = Math.min(2, devicePixelRatio || 1); if (w === W && h === H && d === dpr) return; if (c) { c.x += (W - w) / 2 / c.z; c.y += (H - h) / 2 / c.z; } W = w; H = h; dpr = d; for (const x of [cm, ct]) { x.width = Math.round(w * d); x.height = Math.round(h * d); } if (!c || !c.used) delete cams[page]; redraw(true); }
  if (typeof ResizeObserver === 'function') new ResizeObserver(fitSize).observe(wrap);

  // ── 보는 자리 ──
  const Z0 = () => Math.min(1.25, Math.max(0.5, Math.min(W / 1000, H / 600))); // 처음 크기
  const start = () => { const z = Z0(); return fitCam() || { z, x: -W / 2 / z, y: -H / 2 / z }; };
  function fitCam() { build(); if (!list.length || !W) return null; const b = list.map((o) => calc(o).bb).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]), z = Math.min(Z0(), Math.max(0.1, Math.min((W - 40) / (b[2] - b[0]), (H - 40) / (b[3] - b[1])))); return { z, x: (b[0] + b[2]) / 2 - W / 2 / z, y: (b[1] + b[3]) / 2 - H / 2 / z }; }
  const zoom = (sx, sy, k) => { const c = cam(), z = Math.min(5, Math.max(0.1, c.z * k)), wx = c.x + sx / c.z, wy = c.y + sy / c.z; c.z = z; c.x = wx - sx / z; c.y = wy - sy / z; c.used = true; redraw(true); };
  const pan = (dx, dy) => { const c = cam(), f = (v) => Math.min(FAR, Math.max(-FAR, v)); c.x = f(c.x - dx / c.z); c.y = f(c.y - dy / c.z); c.used = true; redraw(true); };
  const at = (e) => { const r = ct.getBoundingClientRect(), c = cam(), sx = e.clientX - r.left, sy = e.clientY - r.top, f = (v) => Math.min(FAR * 2, Math.max(-FAR * 2, v)); return { sx, sy, x: f(c.x + sx / c.z), y: f(c.y + sy / c.z) }; };

  // ── 바꾸기: 내 묶음에만 쓴다 ──
  const mineK = (pg) => segs(pg).filter(([k]) => k.slice(6) === me.uid).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  function commit({ add = [], del = [], back = [], pg = page }) {
    const V = new Map(mineK(pg).map(([k, e]) => [k, { a: e.v.a, x: e.v.x, t: e.t }])), op = new Map(), O = (k) => { if (!op.has(k)) op.set(k, { add: [], del: [], xa: [], xd: [] }); return op.get(k); };
    let last = [...V.keys()].pop() || `s:${pg}:0:${me.uid}`; const raw = S.data.board.get(last); if (!V.has(last)) V.set(last, { a: [], x: [], t: raw ? raw.t : 0 });
    const room = (n) => { // 묶음이 차면 다음 묶음에
      const v = V.get(last); if (JSON.stringify([v.a, v.x]).length + n < SEG || (!v.a.length && !v.x.length)) return true; const s = +last[4] + 1; if (s > 9) return false;
      last = `s:${pg}:${s}:${me.uid}`; V.set(last, { a: [], x: [], t: S.data.board.get(last)?.t || 0 }); return true;
    };
    for (const o of back) { const e = [...V].find(([, v]) => v.x.includes(o[0])); if (e) { e[1].x = e[1].x.filter((i) => i !== o[0]); O(e[0]).xd.push(o[0]); } else add = [...add, o]; }
    for (const i of del) { const e = [...V].find(([, v]) => v.a.some((o) => o[0] === i)); if (e) { e[1].a = e[1].a.filter((o) => o[0] !== i); O(e[0]).del.push(i); } else { if (!room(14)) return full(); V.get(last).x = [...V.get(last).x, i]; O(last).xa.push(i); } }
    for (const o of add) { if (!room(JSON.stringify(o).length)) return full(); V.get(last).a = [...V.get(last).a, o]; O(last).add.push(o); }
    for (const [k, d] of op) { const v = V.get(k); if (!S.put('board', { [k]: { a: v.a, x: v.x } }, { quiet: true })) return full(); call.broadcast({ t: 'bdo', k, was: v.t, at: S.data.board.get(k).t, ...d }); }
    stale = true; redraw(true); return true;
  }
  const full = () => { toast(L('그림판이 가득 찼어요. 다른 쪽에 그려 주세요', 'This board is full. Use another page')); stale = true; redraw(true); return false; };
  function act(a) { cam().used = true; if (!commit({ add: a.add, del: (a.del || []).map((o) => o[0]) })) return; const h = H0(); h.un.push(a); if (h.un.length > 200) h.un.shift(); h.re = []; paintBar(); }
  function step(from, to, undo) {
    const h = H0(), a = h[from].pop(); if (!a) return; let ok = true;
    if ('clr' in a) S.put('board', { [`c:${page}`]: (undo ? a.was : a.clr) ? { i: undo ? a.was : a.clr } : null }); else { const x = undo ? a.add : a.del, y = undo ? a.del : a.add; ok = commit({ del: (x || []).map((o) => o[0]), back: y || [] }); }
    if (ok) h[to].push(a); stale = true; redraw(true); paintBar();
  }

  // ── 손·펜·마우스 ──
  let cur = null, er = null, drag = null, pinch = null, pen = false, space = false, sent = 0, sentAt = 0;
  const fp = new Map(); // 눌린 손가락들
  const cancel = () => { if (cur) { call.broadcast({ t: 'bdl', x: 1, i: cur.i }); cur = null; } er = drag = null; redraw(true); };
  const hit = (q, all) => { build(); const c = cam(), t = 9 / c.z; for (let i = list.length - 1; i >= 0; i--) { const o = list[i], r = calc(o); if (o[1] < 2 && !all) continue; if (!touch(r.bb, q.x, q.y, t)) continue; if (o[1] === KIND.text || distLine(o[1] < 2 ? r.p : outline(o[1], r.p), q.x, q.y) < t + o[3] / 2) return o; } return null; };
  ct.addEventListener('pointerdown', (e) => {
    e.preventDefault(); pop.hidden = true; if (e.pointerType === 'pen') pen = true; if (e.button > 1 || (e.button === 2)) return;
    if (document.activeElement && document.activeElement !== document.body && !edit) document.activeElement.blur?.();
    const q = at(e); fp.set(e.pointerId, q); try { ct.setPointerCapture(e.pointerId); } catch {}
    if (fp.size === 2 && e.pointerType === 'touch') { cancel(); const [a, b] = [...fp.values()]; pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy), x: (a.sx + b.sx) / 2, y: (a.sy + b.sy) / 2 }; return; }
    if (fp.size > 1) return; if (edit) { endText(); fp.get(e.pointerId).off = true; return; }
    const palm = pen && e.pointerType === 'touch'; // 펜을 쓰는 기기에서 손가락은 옮기기
    if (e.button === 1 || space || palm) { drag = null; fp.get(e.pointerId).pan = true; return; }
    if (P.tool === 'hand') { const o = hit(q); if (o) { drag = { o, x: q.x, y: q.y, dx: 0, dy: 0 }; redraw(true); } else fp.get(e.pointerId).pan = true; return; }
    if (P.tool === 'text') { fp.get(e.pointerId).txt = true; return; }
    if (P.tool === 'erase') { er = { del: new Map(), add: new Map(), r: size() / cam().z, x: q.x, y: q.y, sx: q.sx, sy: q.sy }; rub(q); return; }
    const k = P.tool === 'shape' ? P.shape : P.tool; cur = { i: newId(), k: KIND[k], c: P.c, w: size(), p: [q.x, q.y], id: e.pointerId }; sent = 0; redraw();
  });
  ct.addEventListener('pointermove', (e) => {
    const f = fp.get(e.pointerId); if (!f) return; const q = at(e), dx = q.sx - f.sx, dy = q.sy - f.sy;
    if (pinch) { Object.assign(f, q); const [a, b] = [...fp.values()]; if (!b) return; const d = Math.hypot(a.sx - b.sx, a.sy - b.sy), x = (a.sx + b.sx) / 2, y = (a.sy + b.sy) / 2; pan(x - pinch.x, y - pinch.y); zoom(x, y, d / Math.max(1, pinch.d)); pinch = { d, x, y }; return; }
    if (f.pan) { pan(dx, dy); f.sx = q.sx; f.sy = q.sy; return; }
    if (drag) { drag.dx = q.x - drag.x; drag.dy = q.y - drag.y; redraw(); return; }
    if (er) { rub(q); return; }
    if (!cur || cur.id !== e.pointerId) return;
    if (cur.k > 1) { let { x, y } = q; const [ax, ay] = cur.p; if (e.shiftKey) { if (cur.k > 3) { const m = Math.max(Math.abs(x - ax), Math.abs(y - ay)); x = ax + Math.sign(x - ax || 1) * m; y = ay + Math.sign(y - ay || 1) * m; } else { const t = Math.round(Math.atan2(y - ay, x - ax) / (Math.PI / 12)) * (Math.PI / 12), l = Math.hypot(x - ax, y - ay); x = ax + Math.cos(t) * l; y = ay + Math.sin(t) * l; } } cur.p = [ax, ay, x, y]; sent = 0; }
    else for (const c of (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e])) { const w = at(c), p = cur.p, n = p.length; if (Math.hypot(w.x - p[n - 2], w.y - p[n - 1]) * cam().z >= 1.6) p.push(w.x, w.y); }
    if (cur.p.length > 7000) { const { k, c, w, id, p } = cur; finish(); cur = { i: newId(), k, c, w, id, p: p.slice(-2) }; sent = 0; }
    stream(); redraw();
  });
  function stream() { const n = performance.now(); if (n - sentAt < 50 || cur.p.length <= sent) return; sentAt = n; call.broadcast({ t: 'bdl', pg: page, i: cur.i, k: cur.k, c: cur.c, w: cur.w, n: sent, d: enc(cur.p.slice(sent)) }); sent = cur.p.length; }
  function finish() {
    const { i, k, c, w, p } = cur, q = k < 2 ? thin(p, 0.3 / cam().z) : p; cur = null;
    if (k > 1 && (p.length < 4 || Math.hypot(p[2] - p[0], p[3] - p[1]) * cam().z < 6)) { call.broadcast({ t: 'bdl', x: 1, i }); redraw(); return; }
    act({ add: [[i, k, c, w, enc(q)]] });
  }
  const again = (o, d) => [o[0].slice(0, 8) + rnd3(), o[1], o[2], o[3], d]; // 순서는 그대로 두고 새로 만든 것
  function rub(q) {
    build(); const reach = Math.hypot(q.x - er.x, q.y - er.y) + er.r;
    for (const o of shownList()) {
      const r = calc(o); if (!touch(r.bb, q.x, q.y, reach)) continue; let left = null;
      if (o[1] === KIND.text) left = touch(r.bb, q.x, q.y, er.r * 0.5) ? [] : null;
      else if (o[1] > 1) left = distLine(outline(o[1], r.p), q.x, q.y) < er.r + o[3] / 2 ? [] : null;
      else left = cut(r.p, er.x, er.y, q.x, q.y, er.r + o[3] / 2);
      if (!left) continue; if (!er.add.delete(o[0])) er.del.set(o[0], o); for (const p of left) { const n = again(o, enc(thin(p, 0.3))); er.add.set(n[0], n); }
    }
    er.x = q.x; er.y = q.y; er.sx = q.sx; er.sy = q.sy; redraw(true);
  }
  function up(e, bad) {
    const f = fp.get(e.pointerId); if (!f) return; fp.delete(e.pointerId); if (pinch) { if (!fp.size) pinch = null; return; } if (bad) { cancel(); return; }
    if (cur && cur.id === e.pointerId) { finish(); return; }
    if (er) { const { del, add } = er; er = null; if (del.size) act({ del: [...del.values()], add: [...add.values()] }); redraw(true); return; }
    if (drag) {
      const { o, dx, dy } = drag; drag = null; const c = cam();
      if (Math.hypot(dx, dy) * c.z > 3) act({ del: [o], add: [o[1] === KIND.text ? again(o, [Math.round(o[4][0] + dx), Math.round(o[4][1] + dy), o[4][2]]) : again(o, enc(calc(o).p.map((v, i) => v + (i % 2 ? dy : dx))))] }); else if (o[1] === KIND.text) startText(null, o);
      redraw(true); return;
    }
    if (f.txt) { const q = at(e); if (Math.hypot(q.sx - f.sx, q.sy - f.sy) < 12) { const o = hit(q); startText(q, o && o[1] === KIND.text ? o : null); } }
  }
  ct.addEventListener('pointerup', (e) => up(e)); ct.addEventListener('pointercancel', (e) => up(e, true)); ct.addEventListener('contextmenu', (e) => e.preventDefault());
  for (const k of ['touchstart', 'touchmove']) ct.addEventListener(k, (e) => e.preventDefault(), { passive: false });
  ct.addEventListener('wheel', (e) => { e.preventDefault(); const r = ct.getBoundingClientRect(), m = e.deltaMode ? 18 : 1; if (e.ctrlKey || e.metaKey) zoom(e.clientX - r.left, e.clientY - r.top, Math.exp(-Math.max(-60, Math.min(60, e.deltaY * m)) * 0.01)); else if (e.shiftKey && !e.deltaX) pan(-e.deltaY * m, 0); else pan(-e.deltaX * m, -e.deltaY * m); }, { passive: false });

  // ── 글자: 판 위에 글 칸을 띄우고, 다른 곳을 누르면 붙는다 ──
  let edit = null;
  function startText(q, o) {
    endText(); const w = o ? o[3] : size('text'), t = document.createElement('textarea'); t.className = 'bd-txt'; t.maxLength = 400; t.value = o ? o[4][2] : ''; t.rows = 1; t.spellcheck = false; t.setAttribute('aria-label', L('글자', 'Text'));
    edit = { o, t, w, c: o ? o[2] : P.c, x: o ? o[4][0] : q.x, y: o ? o[4][1] : q.y - (w * LH) / 2 }; wrap.append(t);
    t.oninput = placeText; t.onkeydown = (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); endText(); } }; t.onblur = () => { if (edit && edit.t === t) endText(); };
    placeText(); t.focus({ preventScroll: true }); redraw(true);
  }
  function placeText() {
    if (!edit) return; const { t, x, y, w, c } = edit, m = cam(), f = w * m.z; mctx.font = font(w); const ls = t.value.split('\n'), tw = Math.max(...ls.map((l) => mctx.measureText(l).width), w);
    Object.assign(t.style, { left: `${(x - m.x) * m.z}px`, top: `${(y - m.y) * m.z}px`, font: font(f), lineHeight: LH, width: `${tw * m.z + f}px`, height: `${ls.length * f * LH + 2}px`, color: COL[c] });
  }
  function endText() {
    if (!edit) return; const { o, t, w, c, x, y } = edit, v = t.value.trimEnd(); edit = null; t.remove(); redraw(true);
    if (o && v === o[4][2]) return; const d = [Math.round(x), Math.round(y), v]; if (!v.trim()) { if (o) act({ del: [o] }); return; }
    act(o ? { del: [o], add: [again(o, d)] } : { add: [[newId(), KIND.text, c, w, d]] });
  }

  // ── 누르는 것들 ──
  const keep = () => { try { localStorage.setItem('chill.board', JSON.stringify(P)); } catch {} };
  const pages = () => ['a', ...[...PAGES.slice(1)].filter((k) => S.get('board', `p:${k}`))];
  function paintBar() {
    const sk = P.tool === 'hand' ? '' : P.tool; for (const b of el.querySelectorAll('.tl')) { const y = b.dataset.b === P.tool; b.classList.toggle('on', y); b.setAttribute('aria-pressed', y); if (b.dataset.b === 'shape' && b.dataset.cur !== P.shape) { b.dataset.cur = P.shape; b.innerHTML = icon(P.shape); } }
    for (const b of el.querySelectorAll('.bd-c')) b.classList.toggle('on', +b.dataset.c === P.c); el.querySelector('.cs').classList.toggle('dim', P.tool === 'erase' || !sk); el.querySelector('.sz').classList.toggle('dim', !sk);
    for (const b of el.querySelectorAll('.bd-s')) b.classList.toggle('on', !!sk && +b.dataset.s === P.s[sk]); for (const b of pop.children) b.classList.toggle('on', b.dataset.sh === P.shape);
    el.querySelector('[data-b=undo]').disabled = !H0().un.length; el.querySelector('[data-b=redo]').disabled = !H0().re.length; wrap.dataset.t = P.tool;
    const ps = pages(), h = `<div class="bd-pgs">${ps.length > 1 || S.data.board.size ? ps.map((k, i) => `<button type="button" class="pn-chip${k === page ? ' on' : ''}${marks.has(k) && k !== page ? ' dot' : ''}" data-pg="${k}" aria-label="${L(`${i + 1}쪽`, `Page ${i + 1}`)}">${i + 1}</button>`).join('') : ''}${ps.length < PAGES.length ? `<button type="button" class="pn-i mm-add" data-b="add" aria-label="${L('새 쪽', 'New page')}" title="${L('새 쪽', 'New page')}">${icon('plus')}</button>` : ''}</div><span class="mm-acts">${[['fit', 'fit', L('전체 보기', 'Fit to screen')], ['save', 'down', L('사진으로 저장', 'Save as an image')], ['clear', 'trash', L('모두 지우기', 'Clear page')]].map(([k, ic, t]) => `<button type="button" class="pn-i" data-b="${k}" aria-label="${t}" title="${t}"${list.length ? '' : ' disabled'}>${icon(ic)}</button>`).join('')}</span>`;
    if (head.dataset.h !== h) { head.dataset.h = h; head.innerHTML = h; }
  }
  function go(k) { endText(); cancel(); page = k; marks.delete(k); stale = true; build(); redraw(true); paintBar(); }
  const X = {
    undo: () => step('un', 're', true), redo: () => step('re', 'un', false),
    fit() { const c = fitCam(); if (c) { cams[page] = { ...c, used: true }; redraw(true); } },
    add() { const k = [...PAGES].find((x) => x !== 'a' && !S.get('board', `p:${x}`)); if (k && S.put('board', { [`p:${k}`]: { o: Date.now() } })) go(k); },
    async clear() {
      if (!list.length || !await askBox({ title: L('이 쪽을 모두 지울까요?', 'Clear this page?'), text: L('방 사람 모두에게서 지워져요. 되돌리기로 다시 살릴 수 있어요.', "It will be cleared for everyone. You can undo it."), yes: L('모두 지우기', 'Clear page'), no: L('취소', 'Cancel') })) return;
      const was = cutId(page), clr = newId(); if (S.put('board', { [`c:${page}`]: { i: clr } })) { const h = H0(); h.un.push({ clr, was }); h.re = []; stale = true; redraw(true); build(); paintBar(); }
    },
    save() {
      build(); if (!list.length) return; const b = list.map((o) => calc(o).bb).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]), w = b[2] - b[0] + 80, h = b[3] - b[1] + 80, k = Math.min(2, 4000 / Math.max(w, h)), c = document.createElement('canvas'), g = c.getContext('2d');
      c.width = Math.ceil(w * k); c.height = Math.ceil(h * k); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, (40 - b[0]) * k, (40 - b[1]) * k); for (const o of list) ink(g, o);
      c.toBlob((x) => { if (!x) return; const a = document.createElement('a'); a.href = URL.createObjectURL(x); a.download = 'ep-chill-board.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }, 'image/png');
    },
    far() { const l = lives.get(far.dataset.u); if (!l) return; const c = cam(), n = l.p.length; c.x = l.p[n - 2] - W / 2 / c.z; c.y = l.p[n - 1] - H / 2 / c.z; c.used = true; redraw(true); },
  };
  const click = (e) => {
    const b = e.target.closest('button'); if (!b || b.disabled) return; e.stopPropagation(); const { b: k, c, s, sh, pg } = b.dataset; if (!b.classList.contains('tl')) { if (k !== 'shape' && !sh) pop.hidden = true; }
    if (pg) go(pg); else if (c) { P.c = +c; if (P.tool === 'erase' || P.tool === 'hand') P.tool = 'pen'; if (edit) { edit.c = P.c; placeText(); } } else if (s) { if (P.tool !== 'hand') P.s[P.tool] = +s; } else if (sh) { P.shape = sh; P.tool = 'shape'; pop.hidden = true; }
    else if (b.classList.contains('tl')) { if (edit && k !== 'text') endText(); pop.hidden = !(k === 'shape' && (P.tool !== 'shape' || pop.hidden)); P.tool = k; } else if (X[k]) { X[k](); }
    keep(); paintBar();
  };
  el.addEventListener('click', click); head.addEventListener('click', click); el.querySelector('.bd-bar').addEventListener('mousedown', (e) => { if (edit) e.preventDefault(); }); // 색을 골라도 글 칸이 안 닫히게
  addEventListener('keydown', (e) => {
    if (!on || !el.isConnected || document.getElementById('ask') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    if (e.code === 'Space') { space = true; e.preventDefault(); return; } if (!(e.ctrlKey || e.metaKey) || e.altKey) return; const k = e.key.toLowerCase();
    if (e.code === 'KeyZ' || k === 'z') { e.preventDefault(); X[e.shiftKey ? 'redo' : 'undo'](); } else if (e.code === 'KeyY' || k === 'y') { e.preventDefault(); X.redo(); }
  });
  addEventListener('keyup', (e) => { if (e.code === 'Space') space = false; });

  return {
    el, head, get list() { build(); return list; }, get page() { return page; }, get cam() { return cam(); }, lives,
    show(v) { if (on && !v) { endText(); cancel(); fp.clear(); pinch = null; space = false; pop.hidden = true; S.flush('board'); } on = v; if (v) { for (const k in cams) if (!cams[k].used) delete cams[k]; seeTime(); stale = true; if (!pages().includes(page)) page = 'a'; tidy(); fitSize(); build(); redraw(true); paintBar(); } },
    changed(k, why) { stale = true; if (k[0] !== 'p') seeTime(); if (!on) return; if (why !== 'me' && k[0] === 's' && k[2] !== page) marks.add(k[2]); const none = !list.length; build(); const c = cam(); if (!c.used && (why === 'load' || none) && !list.some((o) => { const b = calc(o).bb; return b[0] < c.x + W / c.z && b[2] > c.x && b[1] < c.y + H / c.z && b[3] > c.y; })) delete cams[page]; redraw(true); paintBar(); },
    onData(uid, m) {
      if (m.t === 'bdq') { const k = String(m.k || ''); if (k.startsWith('s:') && k.slice(6) === me.uid) S.sendKey(uid, 'board', k); return; }
      if (m.t === 'bdl') {
        const l = lives.get(uid); if (!PID.test(m.i)) return; if (m.x) { if (l && l.i === m.i) lives.delete(uid); redraw(); return; }
        const n = m.n | 0, k = m.k | 0; if (!/^[a-h]$/.test(m.pg) || k < 0 || k > 5 || !Number.isInteger(m.c) || !COL[m.c] || typeof m.d !== 'string' || m.d.length > 24000) return; const p = dec(m.d, 9100); if (!p.length) return;
        if (l && l.i === m.i) { if (n > l.p.length || l.p.length > 9100) return; l.p = l.p.slice(0, n).concat(p); l.at = performance.now(); } else if (n === 0) lives.set(uid, { i: m.i, pg: m.pg, k, c: m.c, w: Math.min(200, Math.max(1, +m.w || 3)), p, at: performance.now() }); if (on && m.pg !== page) { marks.add(m.pg); paintBar(); } redraw(); return;
      }
      if (m.t !== 'bdo' || typeof m.k !== 'string' || !/^s:[a-h]:\d:/.test(m.k) || m.k.slice(6) !== uid) return; // 남의 묶음은 못 바꿈
      const e = S.data.board.get(m.k), at2 = +m.at, was = +m.was; if (!(at2 > 0) || (e && e.t >= at2)) return;
      const arr = (x) => (Array.isArray(x) ? x.slice(0, 3000) : []), v = (e && e.v) || { a: [], x: [] }, del = new Set(arr(m.del)), xd = new Set(arr(m.xd)), add = arr(m.add).map(piece).filter(Boolean);
      const l = lives.get(uid); if (l && add.some((o) => o[0] === l.i)) { l.end = true; l.at = performance.now(); }
      if (!S.patch(uid, 'board', m.k, was, at2, { a: [...v.a.filter((o) => !del.has(o[0])), ...add], x: [...v.x.filter((i) => !xd.has(i)), ...arr(m.xa)] })) call.send(uid, { t: 'bdq', k: m.k });
    },
  };
  // 모두 지운 지 10분이 지난 내 그림은 정말로 비운다(자리를 비움)
  function tidy() {
    for (const pg of PAGES) {
      const c = cutId(pg).slice(0, 8); if (!c || Date.now() - parseInt(c, 36) < 600000) continue;
      for (const [k, e] of segs(pg)) if (e.v.a.every((o) => o[0].slice(0, 8) <= c) && e.v.x.every((i) => i.slice(0, 8) <= c) && (k.slice(6) === me.uid || S.server)) S.put('board', { [k]: null });
    }
  }
}
