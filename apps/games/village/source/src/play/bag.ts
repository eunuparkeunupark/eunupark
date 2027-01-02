// What I own: coins, tools, everything I have gathered, and the five slots along the bottom. There is no limit: it just keeps adding up.
// Kept in this browser; the old game's save is never touched.
import { ITEMS } from '../core/data';
import { ORES, type OreId } from '../low/mine';
import { TIERS, type Kind } from '../low/tools';

export type { Kind };
export type Good = 'wood' | OreId | 'grass' | 'dirt';
export const GOODS = { wood: { name: '나무', color: '#b9814b', price: 3 }, ...Object.fromEntries(Object.entries(ORES).map(([k, o]) => [k, { name: o.name, color: o.color, price: ITEMS[k as OreId].sell }])), grass: { name: '잔디', color: '#7cb850', price: 1 }, dirt: { name: '흙', color: '#8f6240', price: 1 } } as Record<Good, { name: string; color: string; price: number }>;
export const GOOD_IDS = Object.keys(GOODS) as Good[];
/** sold in wood; the smith makes the rest. why = what it is for, 이 / 를 = the particles its name takes */
export const TOOLS: Record<Kind, { name: string; price: number; why: string; s: string; o: string }> = { pick: { name: '곡괭이', price: 30, why: '광산에서 캐기', s: '가', o: '를' }, axe: { name: '도끼', price: 20, why: '나무 베기', s: '가', o: '를' }, shovel: { name: '삽', price: 10, why: '잔디와 흙 파기', s: '이', o: '을' } };
export const KINDS = Object.keys(TOOLS) as Kind[];
/** power = blows with the wooden one that a single blow is worth */
export const TIER = [{ name: '나무', power: 1 }, { name: '구리', power: 2 }, { name: '철', power: 3 }, { name: '금', power: 5 }];
/** what the smith needs next to the tool, and which one comes out */
export const METALS: Partial<Record<Good, number>> = { copper: 2, ore: 3, gold: 4 }, NEED = 5;
export const toolName = (k: Kind, tier: number) => `${TIER[tier - 1].name} ${TOOLS[k].name}`;
export type Item = Kind | Good;
export const isKind = (i: unknown): i is Kind => KINDS.includes(i as Kind);
export const SLOTS = 5;
/** pick, axe, shovel = 0 none, 1.. which one; bar = the five slots, on = the one in my hand */
export interface Bag { v: 2; coins: number; pick: number; axe: number; shovel: number; goods: Record<Good, number>; bar: (Item | null)[]; on: number }
const MAX = 1e12, whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
export const START = KINDS.reduce((n, k) => n + TOOLS[k].price, 0);
export const has = (b: Bag, i: Item) => (isKind(i) ? b[i] : b.goods[i]) > 0;
export const nameOf = (b: Bag, i: Item) => (isKind(i) ? toolName(i, b[i]) : GOODS[i].name);
/** nothing in a slot that I no longer have */
const tidy = (b: Bag) => { b.bar = b.bar.map((i, n) => (i && has(b, i) && b.bar.indexOf(i) === n ? i : null)); };
const pocket = (b: Bag, i: Item) => { const n = b.bar.indexOf(null); if (n >= 0 && !b.bar.includes(i)) b.bar[n] = i; };
export function cleanBag(v: unknown): Bag {
  const o = (v && typeof v === 'object' ? v : { coins: START }) as Record<string, any>, had = o.goods ?? o.ores, now = o.v === 2; // saves from when bags were sold: their price comes back
  const b: Bag = { v: 2, coins: whole(o.coins, MAX) + [0, 120, 600][whole(o.bag, 2)], pick: now ? whole(o.pick, TIERS) : [0, 1, 3, 4][whole(o.pick, 3)], axe: whole(o.axe, now ? TIERS : 1), shovel: whole(o.shovel, TIERS), goods: Object.fromEntries(GOOD_IDS.map((k) => [k, whole(had?.[k], MAX)])) as Bag['goods'], bar: Array(SLOTS).fill(null), on: whole(o.on, SLOTS - 1) };
  if (!b.pick && !GOOD_IDS.some((k) => b.goods[k]) && b.coins < TOOLS.pick.price) b.coins = TOOLS.pick.price; // never stuck without a pickaxe
  if (Array.isArray(o.bar)) b.bar = b.bar.map((_, i) => (isKind(o.bar[i]) || GOOD_IDS.includes(o.bar[i]) ? o.bar[i] : null)); else for (const k of KINDS) if (b[k]) pocket(b, k);
  tidy(b); return b;
}
export const put = (b: Bag, o: Good, n: number) => { b.goods[o] = Math.min(MAX, b.goods[o] + n); };
export function sell(b: Bag, o: Good | 'all') { let got = 0; for (const k of o === 'all' ? GOOD_IDS : [o]) { got += b.goods[k] * GOODS[k].price; b.goods[k] = 0; } b.coins += got; tidy(b); return got; }
/** the wooden one, if I have none of that kind; it goes into the first free slot */
export function buy(b: Bag, k: Kind) { if (!TOOLS[k] || b[k] || b.coins < TOOLS[k].price) return false; b.coins -= TOOLS[k].price; b[k] = 1; pocket(b, k); return true; }
/** the tier that comes out of this tool and this metal, 0 when it would be no better */
export const mix = (b: Bag, k: Kind | null, m: Good | null) => { const t = (m && METALS[m]) || 0; return k && b[k] && t > b[k] ? t : 0; };
export function forge(b: Bag, k: Kind, m: Good) { const t = mix(b, k, m); if (!t || b.goods[m] < NEED) return false; b.goods[m] -= NEED; b[k] = t; tidy(b); return true; }
/** an item into a slot: what was there goes where it came from, or back among the rest. null empties the slot */
export function place(b: Bag, i: Item | null, n: number) { if (!(n >= 0 && n < SLOTS) || (i && !has(b, i))) return; const from = i ? b.bar.indexOf(i) : -1; if (from >= 0) b.bar[from] = b.bar[n]; b.bar[n] = i; }
/** 100, 1K, 1.3K, 10K, 2.5M: cut, never rounded up */
export function short(n: number) { for (const [k, s] of [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']] as const) if (n >= k) { const v = n / k; return (v < 100 ? Math.floor(v * 10 + 1e-6) / 10 : Math.floor(v)) + s; } return String(n); }
const KEY = 'village.bag';
export const loadBag = () => { try { return cleanBag(JSON.parse(localStorage.getItem(KEY) ?? 'null')); } catch { return cleanBag(null); } };
export const saveBag = (b: Bag) => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* private window */ } };
