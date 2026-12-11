import { WORKERS, BOX_SLOTS, INV_SLOTS, START_SIZE, WORK_SLOTS, PLACES, barOf, type BuildingType, type ItemId } from './data';

export interface Stack { item: ItemId; n: number }
/** a work cell: `workers` little helpers walk out, dig, and carry one item each to the center.
 * prog is the shared base phase (0..1) of one full round trip; worker i is at (prog + i/workers) mod 1. */
export interface WorkSlot { item: ItemId; prog: number; workers: number }
export interface Building {
  id: number;
  type: BuildingType;
  slots?: (WorkSlot | null)[]; // generators: 8 border cells
  out?: Partial<Record<ItemId, number>>; // generators: center (blue) cell
  box?: (Stack | null)[]; // storage: 9 cells
}
/** me, walking around the village. x = column, z = row (tile centers are whole numbers) */
export interface Me { x: number; z: number }
export interface GameState {
  v: 5;
  t: number;
  gold: number;
  atk: number; // base stats (equipment is added on top, see stats())
  def: number;
  cols: number; rows: number; // land is cols × rows (each 6..10)
  tiles: (Building | null)[]; // index = row * cols + col
  inv: (Stack | null)[]; // items
  wpn: (Stack | null)[]; // weapons (attack)
  gear: (Stack | null)[]; // armor and shields (defense)
  me: Me;
  nextId: number;
}

export function makeBuilding(s: GameState, type: BuildingType): Building {
  const b: Building = { id: s.nextId++, type };
  if (type === 'box') b.box = Array(BOX_SLOTS).fill(null);
  else if (type === 'farm' || type === 'cave' || type === 'factory') { b.slots = Array(WORK_SLOTS).fill(null); b.out = {}; }
  return b;
}

export function emptyState(cols = START_SIZE, rows = START_SIZE): GameState {
  return {
    v: 5, t: 0, gold: 0, atk: 0, def: 0, cols, rows, tiles: Array(cols * rows).fill(null),
    inv: Array(INV_SLOTS).fill(null), wpn: Array(INV_SLOTS).fill(null), gear: Array(INV_SLOTS).fill(null),
    me: { x: Math.floor(cols / 2), z: rows - 2 }, nextId: 1,
  };
}

/** the starting village */
export function newGame(): GameState {
  const s = emptyState();
  s.gold = 325; s.atk = 24; s.def = 32;
  const put = (c: number, r: number, t: BuildingType) => (s.tiles[r * s.cols + c] = makeBuilding(s, t));
  put(0, 0, 'realty'); put(2, 0, 'shop'); put(4, 0, 'armory'); put(5, 1, 'workshop');
  put(1, 2, 'box');
  put(4, 2, 'factory');
  put(3, 3, 'cave');
  const farm = put(4, 3, 'farm');
  farm.slots![0] = { item: 'carrot', prog: 0, workers: WORKERS };
  farm.slots![2] = { item: 'potato', prog: 0.1, workers: WORKERS };
  farm.slots![3] = { item: 'apple', prog: 0.2, workers: WORKERS };
  farm.out = { carrot: 2, potato: 3, apple: 12 };
  s.inv[0] = { item: 'carrot', n: 2 };
  s.inv[1] = { item: 'apple', n: 13 };
  s.me = { x: 2, z: 4 };
  return s;
}

const KEY = 'red-border-village-v1';
export function save(s: GameState, store: Pick<Storage, 'setItem'> | null = safeStorage()) {
  try { store?.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
export function load(store: Pick<Storage, 'getItem'> | null = safeStorage()): GameState | null {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (![1, 2, 3, 4, 5].includes(s?.v) || !Array.isArray(s.tiles)) return null;
    return migrate(s);
  } catch { return null; }
}
function safeStorage(): Storage | null {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}

const SCHOOL_REFUND = 200;
/** v1 → v2: work slots gain a worker count. v2 → v3: schools go (refunded), places + me + land size arrive */
export function migrate(s: any): GameState {
  if (s.v === 1) {
    for (const b of s.tiles) for (const w of b?.slots ?? []) if (w) { w.workers = WORKERS; w.prog = Math.min(w.prog, 0.999); }
    s.v = 2;
  }
  if (s.v === 2) {
    if (s.tiles.length !== START_SIZE * START_SIZE) s.tiles = resizeMap(s.tiles, 10);
    s.size = START_SIZE;
    s.tiles = s.tiles.map((b: any) => {
      if (b?.type === 'school') { s.gold += SCHOOL_REFUND; return null; }
      return b;
    });
    for (const t of PLACES) {
      if (s.tiles.some((b: any) => b?.type === t)) continue;
      const free = s.tiles.indexOf(null);
      if (free >= 0) s.tiles[free] = makeBuilding(s, t);
    }
    s.me = { x: Math.floor(s.size / 2), z: s.size - 2 };
    s.v = 3;
  }
  if (s.v === 3) { // v4: the land can be a rectangle; equipment gets its own bars
    s.cols = s.rows = s.size; delete s.size;
    s.wpn = Array(INV_SLOTS).fill(null); s.gear = Array(INV_SLOTS).fill(null);
    const keep: (Stack | null)[] = Array(INV_SLOTS).fill(null);
    for (const st of s.inv as (Stack | null)[]) {
      if (!st) continue;
      const bar = barOf(st.item);
      const to = bar === 'wpn' ? s.wpn : bar === 'gear' ? s.gear : keep;
      to[to.indexOf(null)] = st;
    }
    s.inv = keep;
    s.v = 4;
    placeMeFree(s);
  }
  if (s.v === 4) { // v5: the workshop arrives
    if (!s.tiles.some((b: any) => b?.type === 'workshop')) {
      const free = s.tiles.findIndex((b: any, i: number) => !b && !(Math.round(s.me.x) === i % s.cols && Math.round(s.me.z) === Math.floor(i / s.cols)));
      if (free >= 0) s.tiles[free] = makeBuilding(s, 'workshop');
    }
    s.v = 5;
  }
  return s as GameState;
}

/** if me stands on a building, step to the nearest free tile */
export function placeMeFree(s: GameState) {
  const c0 = Math.round(s.me.x), r0 = Math.round(s.me.z);
  const ok = (c: number, r: number) => c >= 0 && r >= 0 && c < s.cols && r < s.rows && !s.tiles[r * s.cols + c];
  if (ok(c0, r0)) return;
  let best: [number, number] | null = null, bd = Infinity;
  for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
    if (!ok(c, r)) continue;
    const d = (c - s.me.x) ** 2 + (r - s.me.z) ** 2;
    if (d < bd) { bd = d; best = [c, r]; }
  }
  if (best) s.me = { x: best[0], z: best[1] };
}

/** old saves used a wider map: keep each building at its column/row when it still fits, else put it in the first free tile */
function resizeMap(old: (Building | null)[], oldCols: number): (Building | null)[] {
  const n = START_SIZE;
  const tiles: (Building | null)[] = Array(n * n).fill(null);
  const homeless: Building[] = [];
  old.forEach((b, i) => {
    if (!b) return;
    const c = i % oldCols, r = Math.floor(i / oldCols);
    if (c < n && r < n && !tiles[r * n + c]) tiles[r * n + c] = b; else homeless.push(b);
  });
  for (const b of homeless) { const free = tiles.indexOf(null); if (free < 0) break; tiles[free] = b; }
  return tiles;
}
