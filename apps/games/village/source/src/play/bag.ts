// What I own: coins, a pickaxe, a bag and what is in it. Kept in this browser; the old game's save is never touched.
import { ITEMS } from '../core/data';
import { ORES, type OreId } from '../low/mine';

export const ORE_IDS = Object.keys(ORES) as OreId[];
/** power = hits one blow is worth */
export const PICKS = [{ name: '아기 곡괭이', price: 30, power: 1 }, { name: '튼튼 곡괭이', price: 250, power: 2 }, { name: '황금 곡괭이', price: 1200, power: 4 }];
export const BAGS = [{ name: '작은 가방', price: 0, room: 15 }, { name: '큰 가방', price: 120, room: 40 }, { name: '수레 가방', price: 600, room: 100 }];
export const price = (o: OreId) => ITEMS[o].sell;
/** pick = 0 none, 1.. PICKS; bag = index in BAGS */
export interface Bag { coins: number; pick: number; bag: number; ores: Record<OreId, number> }
const whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
export const START = 50;
export function cleanBag(v: unknown): Bag {
  const o = (v && typeof v === 'object' ? v : { coins: START }) as Record<string, any>;
  const b: Bag = { coins: whole(o.coins, 1e9), pick: whole(o.pick, PICKS.length), bag: whole(o.bag, BAGS.length - 1), ores: Object.fromEntries(ORE_IDS.map((k) => [k, whole(o.ores?.[k], 999)])) as Bag['ores'] };
  if (!b.pick && !used(b) && b.coins < PICKS[0].price) b.coins = PICKS[0].price; // never stuck without a pickaxe
  return b;
}
export const used = (b: Bag) => ORE_IDS.reduce((n, k) => n + b.ores[k], 0);
export const room = (b: Bag) => BAGS[b.bag].room - used(b);
/** puts in what fits; how many did */
export function put(b: Bag, o: OreId, n: number) { const k = Math.max(0, Math.min(n, room(b))); b.ores[o] += k; return k; }
export function sell(b: Bag, o: OreId | 'all') { let got = 0; for (const k of o === 'all' ? ORE_IDS : [o]) { got += b.ores[k] * price(k); b.ores[k] = 0; } b.coins += got; return got; }
/** kind 'pick': n = 1.. ; kind 'bag': n = index. Only something better than what you have */
export function buy(b: Bag, kind: 'pick' | 'bag', n: number) {
  const it = kind === 'pick' ? PICKS[n - 1] : BAGS[n]; if (!it || n <= b[kind] || b.coins < it.price) return false; b.coins -= it.price; b[kind] = n; return true;
}
const KEY = 'village.bag';
export const loadBag = () => { try { return cleanBag(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return cleanBag(null); } };
export const saveBag = (b: Bag) => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* private window */ } };
