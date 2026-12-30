'use strict';
// 마스크 탭: 새 마스크(찾기·그리기·범위), 마스크 목록, 모양 합치기(더하기·빼기·겹치는 곳만), 부분 보정 막대, 사진 위 손잡이와 붓.
// 모양과 셰이더는 ../masks.js, 사진에서 찾기는 ../maskfind.js.
const MK = {
  id: null, p: 0,          // 고른 마스크와 그 안의 부분
  ov: true,                // 고른 영역을 빨갛게
  pend: null,              // { t, to, op } 사진을 눌러야 정해지는 것(물체 · 색)
  fresh: false,            // 방금 만든 선형·원형: 사진을 끌면 그 자리에 다시 그린다
  live: null, busy: '', space: false, at: null,
  brush: { size: 30, f: 60, a: 100, e: false, ...(() => { try { return JSON.parse(localStorage.getItem('epimage-brush') || '{}'); } catch { return {}; } })() },
};
const MIC = {
  subject: SVG('<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.6-4.2 3.4-6.4 7-6.4s6.4 2.2 7 6.4"/>'),
  sky: SVG('<path d="M7 18h10a4 4 0 0 0 .5-7.97A5.5 5.5 0 0 0 7 9.2 4.4 4.4 0 0 0 7 18z"/>'),
  background: SVG('<path d="M3.5 4.5h17v15h-17z" stroke-dasharray="3 2.6"/><circle cx="12" cy="10" r="2.3"/><path d="M7.5 19.5c.4-3.2 2.2-4.7 4.5-4.7s4.1 1.5 4.5 4.7"/>'),
  object: SVG('<path d="M12 3l7.5 4.2v9.6L12 21l-7.5-4.2V7.2z"/><path d="M4.5 7.2L12 11.5l7.5-4.3M12 11.5V21"/>'),
  brush: SVG('<path d="M20 4c-4 1.5-8 5-10.5 9l2.5 2.5C16 13 19 8.5 20 4z"/><path d="M8.5 14c-2 0-3 1.4-3 3 0 1.3-.8 2.2-2 2.6 3 1.2 7.5.6 7.5-3.1"/>'),
  linear: SVG('<path d="M3.5 8h17M3.5 16h17"/><path d="M3.5 12h17" stroke-dasharray="2.5 2.5"/>'),
  radial: SVG('<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/><circle cx="12" cy="12" r="1.3"/>'),
  color: SVG('<path d="M12 3.5S5.5 10.2 5.5 14.3a6.5 6.5 0 0 0 13 0C18.5 10.2 12 3.5 12 3.5z"/>'),
  luma: SVG('<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5a7.5 7.5 0 0 1 0 15z" fill="currentColor" stroke="none"/>'),
};
const MIC2 = {
  add: SVG('<path d="M12 5.5v13M5.5 12h13"/>'), sub: SVG('<path d="M5.5 12h13"/>'), and: SVG('<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>'),
  inv: SVG('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 20L20 4v16z" fill="currentColor" stroke="none"/>'), copy: SVG('<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 5.5v-1h-11v11h1"/>'),
};
const PNAME = PARTS, OPN = { add: '더하기', sub: '빼기', and: '겹치는 곳만' };
const mkSel = () => S.masks.find((m) => m.id === MK.id) || null;
const mkPart = () => { const m = mkSel(); return m ? m.parts[Math.min(MK.p, m.parts.length - 1)] : null; };
const mkOn = () => pTab === 'masks' && !!P && !!IMG && !!ENG;
const mkBusyTab = () => mkOn() && !V.compare && !V.hold;
// 그릴 때 view.js 가 부른다
const maskView = () => (mkBusyTab() && mkSel() && !V.peek ? { overlay: MK.ov || (MK.live && !Object.keys(mkSel().adj).length) ? MK.id : null, live: MK.live } : {});
function mkEdit(label) { presetState = null; commit(label); renderPanel(); draw(); }
function mkPick(id, p = 0) { MK.id = id; MK.p = p; MK.fresh = false; MK.pend = null; }

/* ---------- 만들기 ---------- */
const mkName = (t) => { const n = PNAME[t]; let i = 1, s = n; while (S.masks.some((m) => m.name === s)) s = `${n} ${++i}`; return s; };
// part 를 새 마스크로, 또는 to 마스크에 op 로
function mkPut(part, to, op) {
  const m = to && S.masks.find((x) => x.id === to);
  if (to && !m) return null;
  if (m) { m.parts.push({ inv: false, ...part, op }); mkPick(m.id, m.parts.length - 1); }
  else { const id = uid(); S.masks.push({ id, name: mkName(part.t), on: true, inv: false, adj: {}, parts: [{ inv: false, ...part, op: 'add' }] }); mkPick(id); }
  MK.ov = true; return mkSel();
}
const mkRoom = (to) => {
  const m = to && S.masks.find((x) => x.id === to), max = Math.min(MASK_MAX, ENG ? ENG.maskMax : MASK_MAX);
  if (m ? m.parts.length >= PART_MAX : S.masks.length >= max) { toast(m ? `한 마스크에는 ${PART_MAX}개까지 합칠 수 있어요` : `마스크는 ${max}개까지 만들 수 있어요`); return false; }
  return true;
};
async function mkFind(t, to, op, at) { // 사진에서 찾기(maskfind.js)
  const p = P, img = IMG; MK.busy = t; renderPanel();
  try {
    const url = await (await import('../maskfind.js')).findArea(t, img.src, img.w, img.h, at); if (P !== p || IMG !== img) return null;
    if (!url) { toast({ sky: '하늘을 찾지 못했어요. 브러시나 선형으로 골라 보세요', object: '거기서는 물체를 찾지 못했어요' }[t] || '피사체를 찾지 못했어요. 브러시로 칠해 보세요'); return null; }
    if (!mkRoom(to)) return null; const b = uid(); maskData(P.mk)[b] = url; const m = mkPut({ t, b }, to, op); if (m) { await loadMasks(S.masks); if (P !== p) return null; } return m;
  } catch (e) { console.error(e); if (P === p) toast('찾지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요'); return null; } finally { if (MK.busy === t) MK.busy = ''; if (P === p) renderPanel(); }
}
async function mkNew(t, to = null, op = 'add') {
  if (!mkOn() || MK.busy || !mkRoom(to)) return; MK.pend = null; if (V.pick) stopPick(); if (V.compare) { V.compare = false; updateButtons(); }
  if (t === 'object' || t === 'color') { MK.pend = { t, to, op }; toast(t === 'color' ? '사진에서 고를 색을 누르세요' : '사진에서 고를 물체를 누르세요'); renderPanel(); maskLayout(); return; }
  if (isAI(t)) { if (await mkFind(t, to, op)) mkEdit(`마스크: ${PNAME[t]}`); return; }
  const [ax, ay] = mkAs();
  mkPut({ brush: { t, st: [] }, linear: { t, x0: 0.5, y0: 0.15, x1: 0.5, y1: 0.55 }, radial: { t, x: 0.5, y: 0.5, rx: ax * 0.28, ry: ay * 0.28, rot: 0, f: 60 }, luma: { t, lo: 65, hi: 100, f: 25 } }[t], to, op);
  MK.fresh = t === 'linear' || t === 'radial'; if (t === 'brush') MK.brush.e = false; mkEdit(`마스크: ${PNAME[t]}`);
}
const mkAs = () => { const L = Math.max(IMG.w, IMG.h); return [IMG.w / L, IMG.h / L]; };

/* ---------- 패널 ---------- */
const mkRow = (attr, [k, l, a, b, st, trk], v) => `<div class="row"><label title="${esc(l)}">${esc(l)}</label><input type="range" data-${attr}="${k}" min="${a}" max="${b}" step="${st}" value="${v}"${trk ? ` style="--trk:${trk}"` : ''}><input class="v" data-${attr}v="${k}" value="${fmtV(k, v)}" aria-label="${esc(l)}"></div>`;
const PROWS = {
  brush: [['size', '크기', 1, 100, 1], ['f', '부드러움', 0, 100, 1], ['a', '세기', 1, 100, 1]],
  radial: [['f', '부드러움', 0, 100, 1]], color: [['r', '범위', 1, 100, 1]],
  luma: [['lo', '어두운 끝', 0, 100, 1, LROWS.exposure[5]], ['hi', '밝은 끝', 0, 100, 1, LROWS.exposure[5]], ['f', '부드러움', 0, 100, 1]],
};
function masksHTML() {
  if (!P) return ''; const m = mkSel(), pt = mkPart();
  let h = `<div class="mk-new">${Object.keys(PNAME).map((t) => `<button data-mknew="${t}" class="${MK.busy === t ? 'busy' : MK.pend && !MK.pend.to && MK.pend.t === t ? 'on' : ''}"${MK.busy ? ' disabled' : ''}>${MIC[t]}<span>${PNAME[t]}</span></button>`).join('')}</div>`;
  if (MK.busy) h += '<p class="note">찾는 중… 처음에는 조금 더 걸려요.</p>';
  if (!S.masks.length) return h + (MK.busy ? '' : '<p class="note">사진의 한 부분만 골라 밝기와 색을 바꿔요.</p>');
  h += `<ul class="mk-list">${S.masks.map((x) => `<li class="${x === m ? 'on' : ''}${x.on ? '' : ' off'}"><button class="t" data-mk="${x.id}">${MIC[x.parts[0].t]}<span>${esc(x.name)}</span></button><button class="ib" data-mkeye="${x.id}" title="${x.on ? '잠시 끄기' : '켜기'}" aria-label="${x.on ? '잠시 끄기' : '켜기'}">${x.on ? IC.eye : IC.eyeOff}</button><button class="ib" data-mkdel="${x.id}" title="삭제" aria-label="삭제">${IC.x}</button></li>`).join('')}</ul>`;
  if (!m) return h;
  h += `<div class="mk-parts">${m.parts.map((x, i) => `<button data-mkp="${i}" class="${x === pt ? 'on' : ''}">${i ? `<i>${{ add: '+', sub: '−', and: '∩' }[x.op]}</i>` : ''}${MIC[x.t]}<span>${PNAME[x.t]}</span></button>`).join('')}</div>`;
  h += `<div class="pbtns"><button data-mkop="add">+ 더하기</button><button data-mkop="sub">− 빼기</button><button data-mkop="and">∩ 겹치는 곳만</button></div>`;
  h += `<div class="pbtns"><button data-mka="ov" class="${MK.ov ? 'on' : ''}" title="O">영역 보기</button><button data-mka="inv" class="${m.inv ? 'on' : ''}">뒤집기</button><button data-mka="dup">복제</button>${m.parts.length > 1 ? `<button data-mka="delp">${PNAME[pt.t]} 지우기</button>` : ''}</div>`;
  if (pt.t === 'brush') h += `<div class="grp">브러시</div><div class="seg" style="margin:4px 0 6px"><button data-mke="0" class="${MK.brush.e ? '' : 'on'}">칠하기</button><button data-mke="1" class="${MK.brush.e ? 'on' : ''}">지우기</button></div>`;
  else if (PROWS[pt.t]) h += `<div class="grp">${PNAME[pt.t]}${pt.t === 'color' ? `<button data-mka="repick">다시 고르기<i class="mk-sw" style="background:rgb(${pt.c.map((v) => Math.round(v * 255)).join()})"></i></button>` : ''}</div>`;
  if (PROWS[pt.t]) h += PROWS[pt.t].map((r) => mkRow('mg', r, pt.t === 'brush' ? MK.brush[r[0]] : pt[r[0]])).join('');
  LOCAL.forEach((g, i) => { h += `<div class="grp">${g.label}${i || !Object.keys(m.adj).length ? '' : '<button data-mka="zero">초기화</button>'}</div>${g.rows.map((r) => mkRow('ml', r, m.adj[r[0]] || 0)).join('')}`; });
  return h;
}
function mkSet(kind, k, v) {
  const m = mkSel(), p = mkPart(); if (!m) return;
  if (kind === 'ml') { if (v) m.adj[k] = v; else delete m.adj[k]; if (v) MK.ov = false; $('#pBody [data-mka="ov"]')?.classList.toggle('on', MK.ov); }
  else if (p.t === 'brush') { MK.brush[k] = v; try { localStorage.setItem('epimage-brush', JSON.stringify(MK.brush)); } catch {} mkCursor(); return; }
  else { p[k] = v; if (p.t === 'luma') { if (k === 'lo') p.hi = Math.max(p.hi, v); if (k === 'hi') p.lo = Math.min(p.lo, v); } MK.ov = true; }
  presetState = null; draw();
}
const mkLabel = (kind, k) => { const m = mkSel(), p = mkPart(), r = kind === 'ml' ? LROWS[k] : PROWS[p.t].find((x) => x[0] === k); return `${m.name}: ${r[1]} ${fmtV(k, kind === 'ml' ? m.adj[k] || 0 : p[k])}`; };
function mkOpMenu(btn, op) {
  const to = MK.id; stBar.menu(btn, Object.keys(PNAME).map((t) => ({ t: PNAME[t], ic: MIC[t], run: () => mkNew(t, to, op) })));
}
function mkDelete(id) { const m = S.masks.find((x) => x.id === id); if (!m) return; S.masks = S.masks.filter((x) => x !== m); if (MK.id === id) mkPick(null); mkEdit(`마스크 삭제: ${m.name}`); }
function mkClick(t) {
  const d = t.dataset, m = mkSel();
  if (d.mknew) { if (MK.pend && !MK.pend.to && MK.pend.t === d.mknew) { MK.pend = null; renderPanel(); maskLayout(); } else mkNew(d.mknew); return true; }
  if (d.mk) { if (MK.id === d.mk) mkPick(null); else { mkPick(d.mk); MK.ov = !Object.keys(mkSel().adj).length; } renderPanel(); draw(); return true; }
  if (d.mkeye) { const x = S.masks.find((q) => q.id === d.mkeye); x.on = !x.on; mkEdit(`${x.name} ${x.on ? '켜기' : '끄기'}`); return true; }
  if (d.mkdel) { mkDelete(d.mkdel); return true; }
  if (!m) return false;
  if (d.mkp) { mkPick(m.id, +d.mkp); renderPanel(); draw(); return true; }
  if (d.mkop) { mkOpMenu(t, d.mkop); return true; }
  if (d.mke) { MK.brush.e = d.mke === '1'; renderPanel(); mkCursor(); return true; }
  if (d.mka === 'ov') { MK.ov = !MK.ov; renderPanel(); draw(); return true; }
  if (d.mka === 'inv') { m.inv = !m.inv; MK.ov = true; mkEdit(`${m.name}: 뒤집기`); return true; }
  if (d.mka === 'zero') { m.adj = {}; mkEdit(`${m.name}: 초기화`); return true; }
  if (d.mka === 'dup') { if (!mkRoom()) return true; const c = clone(m); c.id = uid(); c.name = mkName(m.parts[0].t); S.masks.push(c); mkPick(c.id); mkEdit(`마스크 복제: ${c.name}`); return true; }
  if (d.mka === 'delp') { const p = mkPart(); m.parts.splice(m.parts.indexOf(p), 1); m.parts[0].op = 'add'; mkPick(m.id, 0); mkEdit(`${m.name}: ${PNAME[p.t]} 지우기`); return true; }
  if (d.mka === 'repick') { MK.pend = { t: 'color', re: true }; toast('사진에서 고를 색을 누르세요'); maskLayout(); return true; }
  return false;
}

/* ---------- 사진 위 ---------- */
const mkXY = (e) => { const c = $('#pvCanvas').getBoundingClientRect(); return [(e.clientX - c.left) / c.width, (e.clientY - c.top) / c.height]; };
const mkR = () => 0.002 + (MK.brush.size / 100) ** 2 * 0.25; // 붓 반지름(긴 변에 대한 비율)
const mkBrushing = () => mkBusyTab() && !MK.pend && !MK.space && mkPart()?.t === 'brush';
function mkDrag(e, move, done) { // 끌기 하나. 손가락이 하나 더 닿으면(확대) 그만둔다
  const pv = $('#pv'); pv.setPointerCapture(e.pointerId); let dead = false;
  const mv = (ev) => { if (ev.pointerId !== e.pointerId || dead) return; if (stBar.multi()) { dead = true; done(false); return; } move(ev); };
  const up = (ev) => { if (ev.pointerId !== e.pointerId) return; pv.removeEventListener('pointermove', mv); pv.removeEventListener('pointerup', up); pv.removeEventListener('pointercancel', up); if (!dead) done(ev.type === 'pointerup'); };
  pv.addEventListener('pointermove', mv); pv.addEventListener('pointerup', up); pv.addEventListener('pointercancel', up);
}
// view.js 의 pointerdown 이 먼저 묻는다. true = 마스크가 가져감(사진을 움직이지 않음)
function maskDown(e) {
  if (!mkBusyTab() || MK.space || stBar.multi()) return false;
  const [x, y] = mkXY(e), inside = x >= 0 && y >= 0 && x <= 1 && y <= 1;
  if (MK.pend) {
    const q = MK.pend, go = () => { if (MK.pend !== q) return; if (!inside) return; MK.pend = null;
      if (q.t === 'object') mkFind('object', q.to, q.op, [x, y]).then((m) => { if (m) mkEdit('마스크: 물체'); });
      else { const c = mkColorAt(x, y), p = mkPart(); if (q.re && p?.t === 'color') { p.c = c; MK.ov = true; } else mkPut({ t: 'color', c, r: 35 }, q.to, q.op); mkEdit('마스크: 색'); } };
    if (stBar.finger(e)) stBar.tap(e, go); else go(); return true;
  }
  const h = e.target.closest?.('[data-mh]'), p = mkPart(), m = mkSel(); if (!p) return false;
  if (h) { mkHandle(e, h.dataset.mh, p, m); return true; }
  if (p.t === 'brush') { mkPaint(e, m, x, y); return true; }
  if (MK.fresh && inside && (p.t === 'linear' || p.t === 'radial')) {
    const was = clone(p), [ax, ay] = mkAs(); let moved = false;
    mkDrag(e, (ev) => { const [u, v] = mkXY(ev); if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 6) return; moved = true;
      if (p.t === 'linear') Object.assign(p, { x0: x, y0: y, x1: u, y1: v }); else Object.assign(p, { x, y, rx: Math.max(0.01, Math.abs(u - x) * ax), ry: Math.max(0.01, Math.abs(v - y) * ay), rot: 0 });
      presetState = null; draw(); }, (ok) => { if (!ok) Object.assign(p, was); else if (moved) { MK.fresh = false; mkEdit(`${m.name}: 자리`); } draw(); });
    return true;
  }
  return false;
}
function mkColorAt(u, v) { // 누른 자리 둘레 5×5 의 평균 색
  if (!pickSrc || pickSrc.w !== IMG.w) { pickSrc = scaled(IMG.src, IMG.w, IMG.h, 800); pickSrc.w = IMG.w; }
  const w = Math.min(5, pickSrc.width), h = Math.min(5, pickSrc.height), d = pickSrc.getContext('2d').getImageData(clamp(Math.floor(u * pickSrc.width) - 2, 0, pickSrc.width - w), clamp(Math.floor(v * pickSrc.height) - 2, 0, pickSrc.height - h), w, h).data, s = [0, 0, 0];
  for (let i = 0; i < d.length; i++) if (i % 4 < 3) s[i % 4] += d[i]; return s.map((a) => +(a / (w * h) / 255).toFixed(4));
}
function mkPaint(e, m, x, y) {
  const part = mkPart(), i = m.parts.indexOf(part), r = mkR(), [ax, ay] = mkAs(), s = { r, f: MK.brush.f, a: MK.brush.a, e: MK.brush.e !== !!e.altKey, pts: [x, y] }; // Alt = 칠하기와 지우기 바꾸기
  MK.live = { m: m.id, p: i, s }; let lx = x, ly = y; draw();
  mkDrag(e, (ev) => {
    for (const q of ev.getCoalescedEvents?.().length ? ev.getCoalescedEvents() : [ev]) { const [u, v] = mkXY(q); if (Math.hypot((u - lx) * ax, (v - ly) * ay) < Math.max(0.0012, r * 0.18)) continue; s.pts.push(u, v); lx = u; ly = v; }
    mkCursor(ev); draw();
  }, (ok) => {
    MK.live = null; if (!ok) { draw(); return; }
    const id = uid(); maskData(P.mk)[id] = packStroke(s); part.st.push(id); mkEdit(`${m.name}: ${s.e ? '지우기' : '칠하기'}`);
  });
}
function mkHandle(e, k, p, m) {
  const was = clone(p), [x, y] = mkXY(e), [ax, ay] = mkAs(); MK.fresh = false; MK.ov = MK.ov || !Object.keys(m.adj).length;
  mkDrag(e, (ev) => {
    const [u, v] = mkXY(ev), dx = u - x, dy = v - y;
    if (p.t === 'linear') { if (k !== '1') { p.x0 = was.x0 + dx; p.y0 = was.y0 + dy; } if (k !== '0') { p.x1 = was.x1 + dx; p.y1 = was.y1 + dy; } }
    else if (k === 'c') { p.x = was.x + dx; p.y = was.y + dy; }
    else {
      const a = (u - p.x) * ax, b = (v - p.y) * ay, t = p.rot * Math.PI / 180;
      if (k === 'rot') { let d = Math.atan2(b, a) * 180 / Math.PI + 90; if (ev.shiftKey) d = Math.round(d / 15) * 15; p.rot = ((d + 540) % 360) - 180; }
      else { const q = k === 'x' ? Math.abs(a * Math.cos(t) + b * Math.sin(t)) : Math.abs(b * Math.cos(t) - a * Math.sin(t)), key = k === 'x' ? 'rx' : 'ry'; p[key] = clamp(q, 0.005, 2); if (ev.shiftKey) p[key === 'rx' ? 'ry' : 'rx'] = p[key]; }
    }
    presetState = null; draw();
  }, (ok) => { if (ok) mkEdit(`${m.name}: 자리`); else { Object.assign(p, was); draw(); } });
}
// 손잡이·붓 동그라미. view.js 의 layout() 이 사진이 움직일 때마다 부른다
function maskLayout() {
  const pv = $('#pv'), sv = $('#mkSvg'); if (!sv) return; const on = mkBusyTab(), p = on && !MK.pend ? mkPart() : null;
  pv.classList.toggle('mkpick', on && !!MK.pend); pv.classList.toggle('mkbrush', !!p && p.t === 'brush' && !MK.space); pv.classList.toggle('mkdraw', !!p && MK.fresh);
  if (!p || (p.t !== 'linear' && p.t !== 'radial')) { if (sv.innerHTML) sv.innerHTML = ''; mkCursor(); return; }
  const L = canvasPos(), s = curScale(), W = ENG.width * s, H = ENG.height * s, M = Math.max(W, H), X = (v) => L.x + v * W, Y = (v) => L.y + v * H, dot = (x, y, k, c = '') => `<g data-mh="${k}" class="${c}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle class="hit" r="20"/><circle class="k" r="6.5"/></g>`;
  let h;
  if (p.t === 'linear') {
    const a = [X(p.x0), Y(p.y0)], b = [X(p.x1), Y(p.y1)], dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, ux = -dy / n * 4000, uy = dx / n * 4000, c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const ln = (q, k) => `<path class="${k}" d="M${(q[0] - ux).toFixed(1)} ${(q[1] - uy).toFixed(1)}L${(q[0] + ux).toFixed(1)} ${(q[1] + uy).toFixed(1)}"/>`;
    h = ln(a, 'l') + ln(b, 'l d') + `<path class="l t" d="M${a.map((v) => v.toFixed(1))}L${b.map((v) => v.toFixed(1))}"/>` + dot(...a, '0') + dot(...b, '1') + dot(...c, 'c', 'mid');
  } else {
    const cx = X(p.x), cy = Y(p.y), rx = p.rx * M, ry = p.ry * M, t = p.rot * Math.PI / 180, at = (u, v) => [cx + u * Math.cos(t) - v * Math.sin(t), cy + u * Math.sin(t) + v * Math.cos(t)], el = (k, c) => `<ellipse class="${c}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(rx * k).toFixed(1)}" ry="${(ry * k).toFixed(1)}" transform="rotate(${p.rot} ${cx.toFixed(1)} ${cy.toFixed(1)})"/>`, r = at(0, -ry - 30);
    h = el(1, 'l') + (p.f > 3 && p.f < 97 ? el(1 - p.f / 100, 'l d') : '') + `<path class="l t" d="M${at(0, -ry).map((v) => v.toFixed(1))}L${r.map((v) => v.toFixed(1))}"/>` + dot(...r, 'rot', 'rot') + dot(...at(rx, 0), 'x') + dot(...at(-rx, 0), 'x') + dot(...at(0, ry), 'y') + dot(...at(0, -ry), 'y') + dot(cx, cy, 'c', 'mid');
  }
  if (sv.innerHTML !== h) sv.innerHTML = h; mkCursor();
}
function mkCursor(e) {
  if (e) MK.at = e.pointerType === 'mouse' || MK.live ? [e.clientX, e.clientY] : null; const c = $('#mkCur'); if (!c) return;
  const on = mkBrushing() && MK.at; c.hidden = !on; if (!on) return;
  const r = $('#pv').getBoundingClientRect(), d = mkR() * Math.max(ENG.width, ENG.height) * curScale() * 2; c.style.width = c.style.height = d + 'px'; c.style.transform = `translate(${MK.at[0] - r.left - d / 2}px,${MK.at[1] - r.top - d / 2}px)`;
  c.style.setProperty('--in', `${clamp(100 - MK.brush.f, 2, 100)}%`); c.classList.toggle('er', MK.brush.e);
}
// 단축키(main.js). true = 처리함
function maskKey(e, k) {
  if (!mkOn()) return false;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { if (!MK.space) { MK.space = true; maskLayout(); } return true; }
  if (k === 'o' && mkSel()) { MK.ov = !MK.ov; renderPanel(); draw(); return true; }
  if ((k === '[' || k === ']') && mkPart()?.t === 'brush') { MK.brush.size = clamp(MK.brush.size + (k === ']' ? 4 : -4), 1, 100); renderPanel(); mkCursor(); return true; }
  if (k === 'x' && mkPart()?.t === 'brush') { MK.brush.e = !MK.brush.e; renderPanel(); mkCursor(); return true; }
  if ((k === 'delete' || k === 'backspace') && mkSel()) { mkDelete(MK.id); return true; }
  if (k === 'escape' && (MK.pend || MK.id)) { if (MK.pend) MK.pend = null; else mkPick(null); renderPanel(); draw(); return true; }
  return false;
}
function maskReset() { Object.assign(MK, { id: null, p: 0, ov: true, pend: null, fresh: false, live: null, busy: '', at: null }); maskLayout(); } // 다른 사진을 열 때
function maskInit() {
  const pb = $('#pBody'), pv = $('#pv'), at = (t) => (t.dataset.ml || t.dataset.mlv ? ['ml', t.dataset.ml || t.dataset.mlv] : t.dataset.mg || t.dataset.mgv ? ['mg', t.dataset.mg || t.dataset.mgv] : null);
  $('#pvCanvas').insertAdjacentHTML('afterend', '<svg id="mkSvg" aria-hidden="true"></svg><div id="mkCur" hidden></div>');
  pb.addEventListener('input', (e) => { const q = e.target.type === 'range' && at(e.target); if (!q) return; mkSet(...q, +e.target.value); const v = e.target.parentElement.querySelector('.v'); if (v) v.value = fmtV(q[1], +e.target.value); if (mkPart()?.t === 'luma' && q[0] === 'mg') for (const k of ['lo', 'hi']) { $(`[data-mg="${k}"]`, pb).value = mkPart()[k]; $(`[data-mgv="${k}"]`, pb).value = Math.round(mkPart()[k]); } });
  pb.addEventListener('change', (e) => {
    const t = e.target, q = at(t); if (!q || !mkSel()) return; const [kind, k] = q, r = kind === 'ml' ? LROWS[k] : PROWS[mkPart().t]?.find((x) => x[0] === k); if (!r) return;
    if (t.type !== 'range') { const v = parseFloat(t.value); if (Number.isFinite(v)) mkSet(kind, k, clamp(v, r[2], r[3])); }
    if (kind === 'mg' && mkPart().t === 'brush') { if (t.type !== 'range') renderPanel(); return; }
    presetState = null; commit(mkLabel(kind, k)); renderPanel();
  });
  pb.addEventListener('dblclick', (e) => { const k = e.target.dataset?.ml; if (!k || !mkSel()) return; mkSet('ml', k, 0); mkEdit(`${mkSel().name}: ${LROWS[k][1]} 초기화`); });
  pv.addEventListener('pointermove', (e) => { if (mkBrushing()) mkCursor(e); });
  pv.addEventListener('pointerleave', () => { MK.at = null; mkCursor(); });
  document.addEventListener('keyup', (e) => { if (e.key === ' ' && MK.space) { MK.space = false; maskLayout(); } });
  window.addEventListener('blur', () => { MK.space = false; });
}
