// Getting around on foot: me walks on empty tiles only, along a BFS path of tile centers.
import { WALK_SPEED } from './data';
import type { GameState } from './state';

export type Cell = [number, number]; // [col, row]
const DIRS: Cell[] = [[0, 1], [1, 0], [-1, 0], [0, -1]];

export const cellOf = (s: GameState): Cell => [Math.round(s.me.x), Math.round(s.me.z)];
export const free = (s: GameState, c: number, r: number) => c >= 0 && r >= 0 && c < s.cols && r < s.rows && !s.tiles[r * s.cols + c];

/** the tiles you stand on to use a building: the one in front (door side) first, then the others */
export function doorCells(s: GameState, idx: number): Cell[] {
  const c = idx % s.cols, r = Math.floor(idx / s.cols);
  return DIRS.map(([dc, dr]) => [c + dc, r + dr] as Cell).filter(([cc, rr]) => free(s, cc, rr));
}

/** shortest path (tile centers, excluding the start) from me to any of the goal cells; null when none can be reached */
export function findPath(s: GameState, goals: Cell[], from: Cell = cellOf(s)): Cell[] | null {
  if (!goals.length) return null;
  const n = s.cols, key = (c: number, r: number) => r * n + c;
  const goal = new Set(goals.map(([c, r]) => key(c, r)));
  const prev = new Map<number, number>();
  const start = key(from[0], from[1]);
  prev.set(start, -1);
  const q = [start];
  // the start tile may be blocked (a building was dropped on me): still allow leaving it
  for (let i = 0; i < q.length; i++) {
    const k = q[i];
    if (goal.has(k)) {
      const path: Cell[] = [];
      for (let p = k; p !== start; p = prev.get(p)!) path.unshift([p % n, Math.floor(p / n)]);
      return path;
    }
    const c = k % n, r = Math.floor(k / n);
    for (const [dc, dr] of DIRS) {
      const cc = c + dc, rr = r + dr, kk = key(cc, rr);
      if (!free(s, cc, rr) || prev.has(kk)) continue;
      prev.set(kk, k); q.push(kk);
    }
  }
  return null;
}

/** move me along the path for dt seconds; returns true when the last point was reached */
export function walk(s: GameState, path: Cell[], dt: number): boolean {
  let left = dt * WALK_SPEED;
  while (path.length && left > 0) {
    const [tx, tz] = path[0];
    const dx = tx - s.me.x, dz = tz - s.me.z, d = Math.hypot(dx, dz);
    if (d <= left) { s.me.x = tx; s.me.z = tz; left -= d; path.shift(); }
    else { s.me.x += (dx / d) * left; s.me.z += (dz / d) * left; left = 0; }
  }
  return path.length === 0;
}

/** free movement (keyboard): slide along each axis separately so walls stop you without sticking */
export function nudge(s: GameState, vx: number, vz: number, dt: number) {
  const len = Math.hypot(vx, vz);
  if (!len) return;
  const step = (dt * WALK_SPEED) / len;
  const R = 0.28; // body radius in tiles
  const blocked = (x: number, z: number) =>
    x < -0.5 + R || z < -0.5 + R || x > s.cols - 0.5 - R || z > s.rows - 0.5 - R ||
    [[-R, -R], [R, -R], [-R, R], [R, R]].some(([ox, oz]) => {
      const c = Math.round(x + ox), r = Math.round(z + oz);
      return !!s.tiles[r * s.cols + c];
    });
  const nx = s.me.x + vx * step;
  if (!blocked(nx, s.me.z)) s.me.x = nx;
  const nz = s.me.z + vz * step;
  if (!blocked(s.me.x, nz)) s.me.z = nz;
}

/** the building me is standing next to (facing direction first), for "press Space to open" */
export function buildingNear(s: GameState, face: Cell = [0, -1]): number {
  const [c, r] = cellOf(s);
  for (const [dc, dr] of [face, [0, -1], [1, 0], [-1, 0], [0, 1]] as Cell[]) {
    const cc = c + dc, rr = r + dr;
    if (cc < 0 || rr < 0 || cc >= s.cols || rr >= s.rows) continue;
    const i = rr * s.cols + cc;
    if (s.tiles[i] && Math.hypot(s.me.x - c, s.me.z - r) < 0.35) return i;
  }
  return -1;
}
