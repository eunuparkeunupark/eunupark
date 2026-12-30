// AI 채팅(../../studio-ai.js): AI 가 도면에서 할 수 있는 일. 도구 이름과 입력은 api/_lib/assist-tools.js 와 짝이다.
// 들어온 값은 여기서 걸러서 넣는다(모르는 종류·숫자가 아닌 값·색이 아닌 글자는 도면에 들어가지 않는다).
import { uid, dist, inPoly } from './util.js';
import { syncRooms, addWall, addRectWalls, deleteWall, deleteRoom, wallAt, clampOpen, wallById, wlen, roomArea, roomSides, finishOf } from './plan.js';
import { ITEMS, OPENINGS, CATS, FLOORS, WALLS, restZ, ridersOf } from './catalog.js';

const MAX = 20000; // cm
export function initAssist({ app, hist, project, setMode, fit, snapshot }) {
  const { bad, num, str, hex, arr } = window.stAI, r1 = (v) => Math.round(v * 10) / 10, turn = (v) => ((v % 360) + 360) % 360;
  const clean = (v, n) => str(v, n).replace(/[<>"`]/g, '').trim();
  const need = (v, what) => { const n = num(v, -MAX, MAX, null); return n == null ? bad(`${what} has to be a number of centimeters.`) : n; };
  const { step } = hist;

  const at = (o) => { const w = wallById(app.plan, o.wall); return w ? { w, x: w.a[0] + (w.b[0] - w.a[0]) * o.at, y: w.a[1] + (w.b[1] - w.a[1]) * o.at } : null; };
  const item = (i) => ({ id: i.id, type: i.type, x: r1(i.x), y: r1(i.y), r: r1(i.r || 0), w: r1(i.w), d: r1(i.d), h: r1(i.h), ...(i.z && { above_floor: r1(i.z) }), ...(i.c && i.c !== ITEMS[i.type]?.c && { color: i.c }), ...(i.lock && { locked: true }) });
  const room = (r) => { const s = roomSides(app.plan, r)[0], f = s && finishOf(...s); return { id: r.id, name: r.name, floor: r.floor, area: r1(roomArea(r)), poly: r.pts.map((q) => q.map(Math.round)), ...(f && { wall: f.f, wall_color: f.c }) }; };
  const open = (o) => { const p = at(o); return { id: o.id, type: o.type, wall: o.wall, ...(p && { at: Math.round(o.at * wlen(p.w)), x: Math.round(p.x), y: Math.round(p.y) }), w: r1(o.w), h: r1(o.h) }; };
  const state = (lite) => {
    const p = app.plan;
    return {
      name: project()?.name || '', view: app.mode, selected: app.sel ? { kind: app.sel.kind, id: app.sel.id } : null,
      walls: p.walls.map((w) => (lite ? [w.id, ...w.a, ...w.b].map((v) => (typeof v === 'number' ? Math.round(v) : v)) : { id: w.id, x1: r1(w.a[0]), y1: r1(w.a[1]), x2: r1(w.b[0]), y2: r1(w.b[1]), thickness: w.t })),
      rooms: p.rooms.map(room), openings: p.opens.map(open), items: p.items.slice(0, 600).map(item),
    };
  };

  const ground = (l) => { for (const i of l) if (ITEMS[i.type]?.on) i.z = restZ(i, app.plan.items); }; // 작은 물건은 밑에 있는 가구 위로
  const itemOf = (v) => { const i = app.plan.items.find((x) => x.id === str(v)) || bad(`No item "${str(v, 40)}".`); return i.lock ? bad('That item is locked. The person has to unlock it first.') : i; };
  function size(i, x) { for (const k of ['w', 'd', 'h']) if (x[k] != null) i[k] = num(x[k], 1, 2000, i[k]); if (x.color != null) i.c = hex(x.color, i.c); if (x.r != null) i.r = turn(num(x.r, -3600, 3600, i.r || 0)); }

  const run = {
    get_project: () => state(false),
    look: () => ({ images: [{ url: snapshot() }] }),
    add_items(i) {
      const xs = arr(i.items, 200).map((x) => { const t = str(x && x.type, 40); if (!Object.hasOwn(ITEMS, t)) bad(`No such item: ${t}. Use an id from the catalog.`); const d = ITEMS[t], o = { id: uid(), type: t, x: need(x.x, 'x'), y: need(x.y, 'y'), r: 0, w: d.w, d: d.d, h: d.h, z: d.z, c: d.c }; size(o, x); return o; });
      if (!xs.length) bad('Give the items to add.');
      step(() => { app.plan.items.push(...xs); ground(xs); }); return { added: xs.map((o) => ({ id: o.id, type: o.type, w: o.w, d: o.d })) };
    },
    update_items(i) {
      const js = arr(i.items, 300).map((x) => [itemOf(x && x.id), x]); if (!js.length) bad('Give the items to change.');
      step(() => {
        const own = new Set(js.map(([o]) => o.id));
        for (const [o, x] of js) {
          const ride = ridersOf(o, app.plan.items).filter((q) => !own.has(q.id)), nx = num(x.x, -MAX, MAX, o.x), ny = num(x.y, -MAX, MAX, o.y), dx = nx - o.x, dy = ny - o.y;
          o.x = nx; o.y = ny; size(o, x); for (const q of ride) { q.x += dx; q.y += dy; } // 위에 놓인 것도 같이
          ground([o, ...ride]);
        }
      });
      return { items: js.map(([o]) => item(o)) };
    },
    delete(i) {
      const p = app.plan, ids = arr(i.ids, 500).map((v) => str(v)), kind = (id) => (p.items.some((x) => x.id === id) ? 'item' : p.opens.some((x) => x.id === id) ? 'open' : p.walls.some((x) => x.id === id) ? 'wall' : p.rooms.some((x) => x.id === id) ? 'room' : bad(`Nothing has the id "${id.slice(0, 40)}".`));
      const js = ids.map((id) => [kind(id), id]); if (!js.length) bad('Give the ids to delete.'); for (const [k, id] of js) if (k === 'item') itemOf(id);
      step(() => {
        const gone = new Set(js.filter(([k]) => k === 'item').map(([, id]) => id)), ride = p.items.filter((o) => gone.has(o.id)).flatMap((o) => ridersOf(o, p.items)).filter((o) => !gone.has(o.id));
        p.items = p.items.filter((o) => !gone.has(o.id)); ground(ride);
        for (const [k, id] of js) { if (k === 'open') p.opens = p.opens.filter((o) => o.id !== id); else if (k === 'wall') deleteWall(p, id); else if (k === 'room') deleteRoom(p, id); }
      });
      return { deleted: js.length, rooms: p.rooms.map(room) };
    },
    add_rooms(i) {
      const xs = arr(i.rooms, 60).map((x) => { x = x || {}; const w = num(x.w, 30, MAX, null), h = num(x.h, 30, MAX, null); if (!w || !h) bad('A room needs w and h of at least 30 cm.'); return { x: Math.round(need(x.x, 'x')), y: Math.round(need(x.y, 'y')), w: Math.round(w), h: Math.round(h), name: clean(x.name, 60), floor: Object.hasOwn(FLOORS, str(x.floor)) ? x.floor : null }; });
      if (!xs.length) bad('Give the rooms to add.');
      step(() => {
        const p = app.plan; for (const x of xs) { addRectWalls(p, x.x, x.y, x.x + x.w, x.y + x.h); syncRooms(p); }
        for (const x of xs) { const r = p.rooms.find((q) => inPoly([x.x + x.w / 2, x.y + x.h / 2], q.pts)); if (r) { if (x.name) r.name = x.name; if (x.floor) r.floor = x.floor; } }
      });
      fit(); const s = state(false); return { rooms: s.rooms, walls: s.walls };
    },
    add_walls(i) {
      const xs = arr(i.walls, 200).map((w) => { w = w || {}; const a = [need(w.x1, 'x1'), need(w.y1, 'y1')], b = [need(w.x2, 'x2'), need(w.y2, 'y2')]; return dist(a, b) < 5 ? bad('A wall has to be at least 5 cm long.') : [a, b]; }); if (!xs.length) bad('Give the walls to add.');
      step(() => { for (const [a, b] of xs) addWall(app.plan, a, b); syncRooms(app.plan); }); const s = state(false); return { rooms: s.rooms, walls: s.walls };
    },
    add_openings(i) {
      const xs = arr(i.openings, 100).map((x) => { x = x || {}; const t = str(x.type, 40); if (!Object.hasOwn(OPENINGS, t)) bad(`No such door or window: ${t}. Use an id from the catalog.`); const hit = wallAt(app.plan, [need(x.x, 'x'), need(x.y, 'y')], 60) || bad(`There is no wall near ${x.x}, ${x.y}.`), d = OPENINGS[t]; return { id: uid(), wall: hit.w.id, kind: d.kind, type: t, at: hit.t, w: num(x.w, 20, 1000, d.w), h: d.h, s: d.s, flip: x.flip === true, hinge: x.hinge === true, c: d.c }; });
      if (!xs.length) bad('Give the doors and windows to add.');
      step(() => { for (const o of xs) { clampOpen(app.plan, o); app.plan.opens.push(o); } }); return { added: xs.map(open) };
    },
    set_rooms(i) {
      const p = app.plan, js = arr(i.rooms, 100).map((x) => { const r = p.rooms.find((q) => q.id === str(x && x.id)) || bad(`No room "${str(x && x.id, 40)}".`); if (x.floor != null && !Object.hasOwn(FLOORS, str(x.floor))) bad(`No such floor. Floors: ${Object.keys(FLOORS).join(', ')}.`); if (x.wall != null && !Object.hasOwn(WALLS, str(x.wall))) bad(`No such wall finish. Finishes: ${Object.keys(WALLS).join(', ')}.`); return [r, x]; });
      if (!js.length) bad('Give the rooms to change.');
      step(() => { for (const [r, x] of js) { if (clean(x.name, 60)) r.name = clean(x.name, 60); if (x.floor != null) r.floor = x.floor; if (x.wall != null || x.wall_color != null) for (const [w, k] of roomSides(p, r)) { const f = finishOf(w, k); w[k] = { f: x.wall ?? f.f, c: hex(x.wall_color, f.c) }; } } });
      return { rooms: js.map(([r]) => room(r)) };
    },
    set_view(i) { setMode(i.view === '3d' ? '3d' : '2d'); return { ok: true }; },
  };

  window.stAI.init({
    app: 'house', hint: 'Furnish the living room', auth: window.__houseAuth, project: () => project()?.id || null, state,
    catalog: () => ({
      items: Object.fromEntries(CATS.map((c) => [c, Object.fromEntries(Object.values(ITEMS).filter((d) => d.cat === c).map((d) => [d.id, `${d.w}x${d.d}`]))])),
      openings: Object.fromEntries(Object.values(OPENINGS).map((o) => [o.id, o.w])), floors: Object.keys(FLOORS), wall_finishes: Object.keys(WALLS),
    }),
    run, begin: hist.begin, undo: { can: hist.can, run: hist.undo },
    doing: { look: 'Checking the plan…', add_items: 'Placing furniture…', update_items: 'Moving furniture…', delete: 'Deleting…', add_rooms: 'Drawing rooms…', add_walls: 'Drawing walls…', add_openings: 'Adding doors and windows…', set_rooms: 'Finishing rooms…' },
  });
}
