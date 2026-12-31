// 꾸미기의 '벽' 칸: 바닥을 끌어 벽 그리기, 벽·문 고르고 옮기기, 벽 끝 늘이기, 문 달기. 이 칸에서는 벽을 낮게 잘라 보여 준다(shell 묶음의 scale.y). 셈은 walls.js
import * as THREE from 'three';
import { ITEMS } from '../house/catalog.js';
import { W, H, TI, CEIL, MAX_DOORS, makeDoor } from './plan.js';
import * as L from './walls.js';

export const CUT = 0.42; // 잘라 보이는 벽 높이
const clone = (st) => ({ walls: st.walls.map((w) => ({ ...w, a: [...w.a], b: [...w.b] })), doors: st.doors.map((d) => ({ ...d })) });
export function createWallTool({ A, scene, onWall, place, move, ridersOf, half, commit, say, at, repaint }) {
  const { st } = A; let on = false, draw = true, sel = null, drag = null, hinted = false;
  const top = CEIL * CUT / 100, box = new THREE.BoxGeometry(1, 1, 1), M = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false });
  const ghost = new THREE.Mesh(box, M('#2f6fed', 0.55)), mark = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: '#2f6fed', depthTest: false, transparent: true }));
  const knob = [0, 1].map(() => new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), M('#2f6fed', 1))); for (const m of [ghost, mark, ...knob]) { m.visible = false; m.renderOrder = 9; scene.add(m); }
  const tag = document.createElement('div'); tag.className = 'hm-len'; tag.hidden = true; A.ui.append(tag);
  const wallOf = (id) => st.walls.find((w) => w.id === id), doorOf = (id) => st.doors.find((d) => d.id === id), host = (d) => st.walls.find((w) => L.onWall(w, d.x, d.y, 1.5));
  const fit = (m, { k, c, s, e }, t = TI) => { m.scale.set((k ? t : e - s) / 100, top + 0.02, (k ? e - s : t) / 100); m.position.set((k ? c : (s + e) / 2) / 100, top / 2, (k ? (s + e) / 2 : c) / 100); m.visible = true; };
  const doorLine = (d, w) => { const l = L.line(w), u = l.k ? d.y : d.x; return { k: l.k, c: l.c, s: u - d.w / 2, e: u + d.w / 2 }; };
  const len = (cm) => (cm / 100).toFixed(1) + 'm · ' + Math.round(cm / 30.48) + 'ft';
  function paint() {
    const w = on && sel?.k === 'wall' && wallOf(sel.id), d = on && sel?.k === 'door' && doorOf(sel.id), h = d && host(d); mark.visible = !!(w || h); for (const q of knob) q.visible = !!w;
    if (w) { const l = L.line(w); fit(mark, l, TI + 4); knob.forEach((q, i) => q.position.set((l.k ? l.c : i ? l.e : l.s) / 100, top, (l.k ? (i ? l.e : l.s) : l.c) / 100)); } else if (h) fit(mark, doorLine(d, h), TI + 6);
  }
  const attached = (it, l) => { const u = l.k ? it.y : it.x, v = l.k ? it.x : it.y; return Math.abs(v - l.c) < TI / 2 + it.d / 2 + 4 && u > l.s - 5 && u < l.e + 5; };
  // 벽이 바뀌는 일은 모두 여기로: 벽에 걸린 것은 따라가고, 벽에 깔린 가구는 옆으로 비킨다
  function edit(fn) {
    const prev = A.plan, hung = st.items.filter((i) => onWall(i.type)).map((it) => [it, st.walls.find((w) => attached(it, L.line(w)))]).filter((q) => q[1]).map(([it, w]) => [it, w.id, L.line(w)]);
    const r = fn(); if (r === false || r == null) return r; L.sweep(st); A.rebuild(prev);
    for (const [it, id, l] of hung) { const w = wallOf(id), n = w && L.line(w); if (n) { it[l.k ? 'x' : 'y'] += n.c - l.c; } if (!n || !attached(it, n)) place(it, it.x, it.y); A.pose(it); }
    for (const it of st.items) {
      const d = ITEMS[it.type]; if (onWall(it.type) || d.on || d.cat === 'Rugs' || it.h < 4 || (it.z || 0) >= CEIL - 100) continue; const [hx, hy] = half(it);
      if (st.walls.some((w) => { const l = L.line(w), x0 = l.k ? l.c - TI / 2 : l.s, x1 = l.k ? l.c + TI / 2 : l.e, y0 = l.k ? l.s : l.c - TI / 2, y1 = l.k ? l.e : l.c + TI / 2; return it.x - hx < x1 - 1 && it.x + hx > x0 + 1 && it.y - hy < y1 - 1 && it.y + hy > y0 + 1; })) move(it, it.x, it.y, ridersOf(it, st.items));
    }
    commit(); if (sel && !(sel.k === 'wall' ? wallOf(sel.id) : doorOf(sel.id))) sel = null; paint(); repaint(); return r;
  }
  const pick = (id, k) => { sel = id ? { id, k } : null; paint(); repaint(); };
  // 눌린 벽·문
  const b3 = new THREE.Box3(), hit = new THREE.Vector3();
  function find(ray) {
    let best = null; for (const w of st.walls) { const { k, c, s, e } = L.line(w), t = 11; b3.min.set((k ? c - t : s) / 100, 0, (k ? s : c - t) / 100); b3.max.set((k ? c + t : e) / 100, top, (k ? e : c + t) / 100); if (!ray.intersectBox(b3, hit)) continue; const d = hit.distanceTo(ray.origin); if (!best || d < best.d) best = { d, w, u: (k ? hit.z : hit.x) * 100 }; }
    if (!best) return null; const d = st.doors.find((q) => L.onWall(best.w, q.x, q.y, 1.5) && Math.abs((L.line(best.w).k ? q.y : q.x) - best.u) < q.w / 2); return { w: best.w, d };
  }
  function nearest(x, y, w = 90) { // 문을 달 자리: 가장 가까운 안쪽 벽
    let b = null; for (const v of st.walls) { const l = L.line(v); if (l.e - l.s < 80) continue; const m = Math.min((l.e - l.s) / 2, w / 2 + 10), u = Math.min(l.e - m, Math.max(l.s + m, l.k ? y : x)), px = l.k ? l.c : u, py = l.k ? u : l.c, d = Math.hypot(px - x, py - y); if (!b || d < b.d) b = { d, w: v, x: Math.round(px), y: Math.round(py) }; }
    return b;
  }
  const free = (q, w, me) => !st.doors.some((o) => o !== me && L.onWall(w, o.x, o.y, 1.5) && Math.hypot(o.x - q.x, o.y - q.y) < (o.w + (me?.w || q.w || 90)) / 2 + 8);
  const show = (e, l) => { tag.hidden = !l; if (l) { tag.textContent = len(l.e - l.s); tag.style.transform = `translate(${e.clientX}px,${e.clientY - 34}px) translate(-50%,-100%)`; } };
  const end = () => { ghost.visible = false; tag.hidden = true; drag = null; };
  return {
    get sel() { return sel && (sel.k === 'wall' ? { k: 'wall', v: wallOf(sel.id) } : { k: 'door', v: doorOf(sel.id) }); }, get draw() { return draw; }, get busy() { return !!drag; }, paint, end, len,
    set(v) { on = v; if (!v) { sel = null; end(); } else if (!hinted) { hinted = true; say(st.walls.length ? '바닥을 끌면 벽이 생겨요. 벽을 누르면 옮기거나 지울 수 있어요.' : '바닥을 끌어서 벽을 그려 보세요'); } paint(); },
    clear() { pick(null); },
    // 이 칸이 맡을 누름이면 true
    down(e, ray, screen) {
      const q = at(0); if (sel?.k === 'wall') { const i = knob.findIndex((m) => { const s = screen(m.position); return Math.hypot(s[0] - e.clientX, s[1] - e.clientY) < (e.pointerType === 'mouse' ? 18 : 28); }); if (i >= 0) { drag = { id: e.pointerId, k: 'end', end: i ? 'e' : 's', w: sel.id, x: e.clientX, y: e.clientY }; return true; } }
      const f = find(ray); if (f?.d) { pick(f.d.id, 'door'); drag = { id: e.pointerId, k: 'door', d: f.d.id, x: e.clientX, y: e.clientY }; return true; }
      if (f) { pick(f.w.id, 'wall'); const p = at(top); drag = { id: e.pointerId, k: 'wall', w: f.w.id, off: p ? L.line(f.w).c - p[L.line(f.w).k ? 0 : 1] : 0, x: e.clientX, y: e.clientY }; return true; }
      if (draw && q && q[0] > -40 && q[1] > -40 && q[0] < W + 40 && q[1] < H + 40) { drag = { id: e.pointerId, k: 'new', a: q, x: e.clientX, y: e.clientY }; return true; } return false;
    },
    move(e) {
      if (!drag || drag.id !== e.pointerId) return; if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return; drag.on = true;
      const q = at(0), p = at(top); if (!q || !p) return; ghost.visible = false; let l = null;
      if (drag.k === 'new') { l = drag.l = L.draft(st, drag.a, q); if (l) fit(ghost, l); }
      else if (drag.k === 'wall') { const c = clone(st), w = c.walls.find((v) => v.id === drag.w), k = L.kind(w); drag.c = p[k ? 0 : 1] + drag.off; L.shift(c, w, drag.c); l = L.line(w); fit(ghost, l); }
      else if (drag.k === 'end') { const c = clone(st), w = c.walls.find((v) => v.id === drag.w); drag.u = p[L.kind(w)]; L.stretch(c, w, drag.end, drag.u); l = L.line(w); fit(ghost, l); }
      else { const d = doorOf(drag.d), n = d && nearest(p[0], p[1], d.w); drag.n = n && free(n, n.w, d) ? n : null; if (drag.n) fit(ghost, doorLine({ ...d, ...n }, n.w), TI + 4); }
      show(e, l);
    },
    up(e) {
      if (!drag || drag.id !== e.pointerId) return; const d = drag; end(); if (!d.on) { if (d.k === 'new' && sel) pick(null); return; }
      if (d.k === 'new') { if (d.l) this.add(d.l); } else if (d.k === 'wall') edit(() => L.shift(st, wallOf(d.w), d.c) || false); else if (d.k === 'end') edit(() => L.stretch(st, wallOf(d.w), d.end, d.u)); else if (d.n) edit(() => { const q = doorOf(d.d); q.x = d.n.x; q.y = d.n.y; return true; });
      paint();
    },
    add(l) { const w = edit(() => L.addLine(st, l)); if (!w) return say('벽은 더 세울 수 없어요'); pick(w.id, 'wall'); },
    line(k, x, y) { const l = L.across2(st, k, x, y); if (l && !st.walls.some((w) => { const o = L.line(w); return o.k === l.k && o.c === l.c && o.s < l.e - 5 && o.e > l.s + 5; })) this.add(l); else say('여기에는 벽이 이미 있어요. 바닥을 끌어서 그려 보세요.'); },
    door(type, x, y) {
      if (!st.walls.length) return say('먼저 벽을 세워 주세요'); if (st.doors.length >= MAX_DOORS) return say('문은 더 달 수 없어요'); const d = makeDoor(type, 0, 0), s = this.sel, w = s?.k === 'wall' ? s.v : s?.k === 'door' ? host(s.v) : null; let n = null;
      if (s?.k === 'door') { edit(() => { Object.assign(s.v, { type, w: d.w, c: '' }); return true; }); return; } // 고른 문이 있으면 종류를 바꾼다
      if (w) { const l = L.line(w), at = (u) => ({ w, x: l.k ? l.c : u, y: l.k ? u : l.c }); for (const f of [0.5, 0.25, 0.75, 0.12, 0.88]) { const q = at(Math.round(l.s + (l.e - l.s) * f)); if (free({ ...q, w: d.w }, w)) { n = q; break; } } } else { n = nearest(x, y, d.w); if (n && !free({ ...n, w: d.w }, n.w)) n = null; }
      if (!n) return say('이 벽에는 문을 달 자리가 없어요'); edit(() => { st.doors.push(Object.assign(d, { x: n.x, y: n.y })); return true; }); pick(d.id, 'door');
    },
    del() { const s = this.sel; if (!s?.v) return; if (s.k === 'wall') edit(() => { L.remove(st, s.v); return true; }); else edit(() => { st.doors = st.doors.filter((d) => d !== s.v); return true; }); },
    wipe() { if (st.walls.length) { sel = null; edit(() => { st.walls = []; st.doors = []; return true; }); say('벽을 모두 치웠어요. 되돌리기로 취소할 수 있어요.'); } },
    change(o) { const s = this.sel; if (s?.v) edit(() => { Object.assign(s.v, o); return true; }); },
    nudge(dx, dy) { const s = this.sel; if (s?.k === 'wall') { const l = L.line(s.v), d = l.k ? dx : dy; if (d) edit(() => L.shift(st, s.v, l.c + d * 5) || false); } else if (s?.v) { const w = host(s.v), l = L.line(w), d = l.k ? dy : dx, u = Math.min(l.e - s.v.w / 2 - 10, Math.max(l.s + s.v.w / 2 + 10, (l.k ? s.v.y : s.v.x) + d * 5)); if (d) this.change({ [l.k ? 'y' : 'x']: Math.round(u) }); } },
    toggle() { draw = !draw; if (draw) say('바닥을 끌어서 벽을 그려요'); },
    dispose() { for (const m of [ghost, mark, ...knob]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } tag.remove(); },
  };
}
