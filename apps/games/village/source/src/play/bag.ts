// What I own: coins, tools, everything I have gathered, and the five slots along the bottom. There is no limit: it just keeps adding up.
// Kept in this browser; the old game's save is never touched.
import { ORES, type OreId } from '../low/mine';
import { BEASTS, SKINS_NEED, SPECIES, hideOf, type Species } from '../low/species';
import { COLOR, THINGS, TIERS, type Kind, type Thing } from '../low/tools';

export type { Kind };
export type Good = Thing;
/** name and what one sells for, in the order they are listed */
const LIST: [Good, string, number][] = [
  ['wood', '나무', 3], ['leaf', '초록 나뭇잎', 1], ['lime', '연두 나뭇잎', 1], ['deep', '짙은 나뭇잎', 2], ['needle', '솔잎', 2], ['amber', '주황 나뭇잎', 2], ['maple', '단풍잎', 3], ['petal', '벚꽃잎', 3],
  ['apple', '사과', 6], ['orange', '귤', 7], ['cherry', '체리', 8], ['strawberry', '딸기', 9], ['carrot', '당근', 5], ['wheat', '밀', 4], ['corn', '옥수수', 6], ['cabbage', '양배추', 7], ['pumpkin', '호박', 11],
  ['stone', '돌', 4], ['coal', '석탄', 7], ['copper', '구리', 12], ['silver', '은', 18], ['ore', '철', 22], ['gold', '금', 40], ['grass', '잔디', 1], ['dirt', '흙', 1],
  ...SPECIES.map((k) => [hideOf(k), `${BEASTS[k].name} 가죽`, BEASTS[k].price] as [Good, string, number]),
];
export const GOODS = Object.fromEntries(LIST.map(([k, name, price]) => [k, { name, price, color: k in ORES ? ORES[k as OreId].color : COLOR[k] }])) as Record<Good, { name: string; color: string; price: number }>;
export const GOOD_IDS = LIST.map((l) => l[0]);
/** what the shop has to sell, and what it asks: always more than it pays */
export const STOCK: Good[] = ['apple', 'orange', 'cherry', 'strawberry', 'carrot', 'corn', 'coal', 'copper', 'silver', 'ore'];
export const costOf = (g: Good) => GOODS[g].price * 3;
/** the workshop makes them out of wood, the smith out of metal. wood = pieces of it, why = what it is for, 이 / 를 = the particles its name takes */
export const TOOLS: Record<Kind, { name: string; wood: number; why: string; s: string; o: string }> = { axe: { name: '도끼', wood: 4, why: '나무 베기', s: '가', o: '를' }, pick: { name: '곡괭이', wood: 6, why: '광산에서 캐기', s: '가', o: '를' }, shovel: { name: '삽', wood: 4, why: '잔디와 흙 파기', s: '이', o: '을' }, hoe: { name: '괭이', wood: 5, why: '농장에서 밭일하기', s: '가', o: '를' } };
export const KINDS = Object.keys(TOOLS) as Kind[];
/** power = blows with the wooden one that a single blow is worth; time = seconds one blow takes (moves.ts). Wood is slow on purpose: you want the next one */
export const TIER = [{ name: '나무', power: 1 }, { name: '구리', power: 2 }, { name: '철', power: 4 }, { name: '금', power: 7 }];
/** bare hands: enough for a tree, when there is no axe yet */
export const FIST = 0.5;
/** what the smith needs next to the tool, and which one comes out */
export const METALS: Partial<Record<Good, number>> = { copper: 2, ore: 3, gold: 4 }, NEED = 5;
export const toolName = (k: Kind, tier: number) => `${TIER[tier - 1].name} ${TOOLS[k].name}`;
export type Item = Kind | Good;
export const isKind = (i: unknown): i is Kind => KINDS.includes(i as Kind);
export const SLOTS = 5;
/** pick, axe, shovel, hoe = 0 none, 1.. which one; bar = the five slots, on = the one in my hand; armor = the leather ones I have, worn = the one on me */
export interface Bag { v: 2; coins: number; pick: number; axe: number; shovel: number; hoe: number; goods: Record<Good, number>; bar: (Item | null)[]; on: number; armor: Species[]; worn: Species | null }
const MAX = 1e12, whole = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
/** nothing to begin with: the trees are there, and hands */
export const START = 0;
export const has = (b: Bag, i: Item) => (isKind(i) ? b[i] : b.goods[i]) > 0;
export const nameOf = (b: Bag, i: Item) => (isKind(i) ? toolName(i, b[i]) : GOODS[i].name);
/** nothing in a slot that I no longer have */
const tidy = (b: Bag) => { b.bar = b.bar.map((i, n) => (i && has(b, i) && b.bar.indexOf(i) === n ? i : null)); };
const pocket = (b: Bag, i: Item) => { const n = b.bar.indexOf(null); if (n >= 0 && !b.bar.includes(i)) b.bar[n] = i; };
export function cleanBag(v: unknown): Bag {
  const o = (v && typeof v === 'object' ? v : { coins: START }) as Record<string, any>, had = o.goods ?? o.ores, now = o.v === 2; // saves from when bags were sold: their price comes back
  const b: Bag = { v: 2, coins: whole(o.coins, MAX) + [0, 120, 600][whole(o.bag, 2)], pick: now ? whole(o.pick, TIERS) : [0, 1, 3, 4][whole(o.pick, 3)], axe: whole(o.axe, now ? TIERS : 1), shovel: whole(o.shovel, TIERS), hoe: whole(o.hoe, TIERS), goods: Object.fromEntries(GOOD_IDS.map((k) => [k, whole(had?.[k], MAX)])) as Bag['goods'], bar: Array(SLOTS).fill(null), on: whole(o.on, SLOTS - 1), armor: SPECIES.filter((k) => Array.isArray(o.armor) && o.armor.includes(k)), worn: null };
  if (b.armor.includes(o.worn)) b.worn = o.worn;
  if (Array.isArray(o.bar)) b.bar = b.bar.map((_, i) => (isKind(o.bar[i]) || GOOD_IDS.includes(o.bar[i]) ? o.bar[i] : null)); else for (const k of KINDS) if (b[k]) pocket(b, k);
  tidy(b); return b;
}
export const put = (b: Bag, o: Good, n: number) => { b.goods[o] = Math.min(MAX, b.goods[o] + n); };
/** n of one thing (all of it if left out), or everything */
export function sell(b: Bag, o: Good | 'all', n = Infinity) { let got = 0; for (const k of o === 'all' ? GOOD_IDS : [o]) { const m = Math.min(n, b.goods[k]); got += m * GOODS[k].price; b.goods[k] -= m; } b.coins = Math.min(MAX, b.coins + got); tidy(b); return got; }
export function buy(b: Bag, o: Good, n = 1) { const c = costOf(o) * n; if (!STOCK.includes(o) || !(n > 0) || b.coins < c) return false; b.coins -= c; put(b, o, n); return true; }
/** the wooden one, if I have none of that kind, out of wood; it goes into the first free slot */
export function craft(b: Bag, k: Kind) { if (!TOOLS[k] || b[k] || b.goods.wood < TOOLS[k].wood) return false; b.goods.wood -= TOOLS[k].wood; b[k] = 1; tidy(b); pocket(b, k); return true; }
export const armorName = (k: Species) => `${BEASTS[k].name} 가죽갑바`;
/** three hides of one animal into its armour: one of each is enough, and I put it on at once */
export function tan(b: Bag, k: Species) { const h = hideOf(k); if (!BEASTS[k] || b.armor.includes(k) || b.goods[h] < SKINS_NEED) return false; b.goods[h] -= SKINS_NEED; b.armor = SPECIES.filter((s) => s === k || b.armor.includes(s)); b.worn = k; tidy(b); return true; }
/** on, or off when it already is */
export const wear = (b: Bag, k: Species) => { if (b.armor.includes(k)) b.worn = b.worn === k ? null : k; };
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
