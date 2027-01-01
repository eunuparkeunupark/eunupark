// What I own: coins, tools and everything I have gathered. There is no limit: it just keeps adding up.
// Kept in this browser; the old game's save is never touched.
import { ITEMS } from '../core/data';
import { ORES, type OreId } from '../low/mine';

export type Good = 'wood' | OreId;
export const GOODS = { wood: { name: '나무', color: '#b9814b', price: 3 }, ...Object.fromEntries(Object.entries(ORES).map(([k, o]) => [k, { name: o.name, color: o.color, price: ITEMS[k as OreId].sell }])) } as Record<Good, { name: string; color: string; price: number }>;
export const GOOD_IDS = Object.keys(GOODS) as Good[];
/** power = hits one blow is worth */
export const PICKS = [{ name: '나무 곡괭이', price: 30, power: 1 }, { name: '튼튼 곡괭이', price: 250, power: 2 }, { name: '황금 곡괭이', price: 1200, power: 4 }];
export const AXES = [{ name: '나무 도끼', price: 20 }];
const SHELF = { pick: PICKS, axe: AXES };
export type Tool = keyof typeof SHELF;
/** pick, axe = 0 none, 1.. which one */
export interface Bag { coins: number; pick: number; axe: number; goods: Record<Good, number> }
const MAX = 1e12, whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
export const START = 50;
export function cleanBag(v: unknown): Bag {
  const o = (v && typeof v === 'object' ? v : { coins: START }) as Record<string, any>, had = o.goods ?? o.ores; // saves from when bags were sold: their price comes back
  const b: Bag = { coins: whole(o.coins, MAX) + [0, 120, 600][whole(o.bag, 2)], pick: whole(o.pick, PICKS.length), axe: whole(o.axe, AXES.length), goods: Object.fromEntries(GOOD_IDS.map((k) => [k, whole(had?.[k], MAX)])) as Bag['goods'] };
  if (!b.pick && !GOOD_IDS.some((k) => b.goods[k]) && b.coins < PICKS[0].price) b.coins = PICKS[0].price; // never stuck without a pickaxe
  return b;
}
export const put = (b: Bag, o: Good, n: number) => { b.goods[o] = Math.min(MAX, b.goods[o] + n); };
export function sell(b: Bag, o: Good | 'all') { let got = 0; for (const k of o === 'all' ? GOOD_IDS : [o]) { got += b.goods[k] * GOODS[k].price; b.goods[k] = 0; } b.coins += got; return got; }
/** n = 1.. ; only something better than what you have */
export function buy(b: Bag, kind: Tool, n: number) { const it = SHELF[kind]?.[n - 1]; if (!it || n <= b[kind] || b.coins < it.price) return false; b.coins -= it.price; b[kind] = n; return true; }
/** 100, 1K, 1.3K, 10K, 2.5M: cut, never rounded up */
export function short(n: number) { for (const [k, s] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const) if (n >= k) { const v = n / k; return (v < 100 ? Math.floor(v * 10 + 1e-6) / 10 : Math.floor(v)) + s; } return String(n); }
const KEY = 'village.bag';
export const loadBag = () => { try { return cleanBag(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return cleanBag(null); } };
export const saveBag = (b: Bag) => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* private window */ } };
