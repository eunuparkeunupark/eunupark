export type ItemId =
  // crops
  | 'carrot' | 'potato' | 'apple' | 'wheat' | 'rice' | 'corn' | 'sugarcane' | 'onion' | 'beet' | 'tomato' | 'cabbage' | 'pumpkin' | 'strawberry'
  // mine
  | 'stone' | 'sand' | 'gravel' | 'clay' | 'limestone' | 'coal' | 'oil' | 'ore' | 'copper' | 'gold'
  // made
  | 'gear' | 'cement' | 'concrete' | 'glass' | 'brick' | 'steel' | 'wire' | 'goldbar' | 'plastic' | 'flour' | 'sugar' | 'bread' | 'cake'
  // equipment
  | 'sword' | 'spear' | 'helmet' | 'shield' | 'armor';
export type BuildingType = 'box' | 'farm' | 'cave' | 'factory' | 'armory' | 'workshop' | 'shop' | 'realty';
/** gen = produces, other = storage, place = a place you visit (one of each, can't be built) */
export type Kind = 'other' | 'gen' | 'place';

export interface ItemDef { name: string; sell: number; buy?: number; atk?: number; def?: number }
/** sell = what the shop pays you, buy = what the shop asks (only for things it stocks) */
export const ITEMS: Record<ItemId, ItemDef> = {
  carrot: { name: '당근', sell: 3, buy: 6 },
  potato: { name: '감자', sell: 4, buy: 8 },
  apple: { name: '사과', sell: 6, buy: 12 },
  wheat: { name: '밀', sell: 4, buy: 9 },
  rice: { name: '쌀', sell: 5, buy: 11 },
  corn: { name: '옥수수', sell: 5, buy: 11 },
  sugarcane: { name: '사탕수수', sell: 5, buy: 12 },
  onion: { name: '양파', sell: 4 },
  beet: { name: '비트', sell: 5 },
  tomato: { name: '토마토', sell: 6 },
  cabbage: { name: '양배추', sell: 7 },
  pumpkin: { name: '호박', sell: 11 },
  strawberry: { name: '딸기', sell: 9 },
  stone: { name: '돌', sell: 4, buy: 9 },
  sand: { name: '모래', sell: 3, buy: 7 },
  gravel: { name: '자갈', sell: 3, buy: 7 },
  clay: { name: '점토', sell: 4, buy: 9 },
  limestone: { name: '석회석', sell: 6, buy: 14 },
  coal: { name: '석탄', sell: 7, buy: 16 },
  oil: { name: '석유', sell: 14 },
  ore: { name: '철광석', sell: 10, buy: 24 },
  copper: { name: '구리', sell: 12 },
  gold: { name: '금', sell: 30 },
  gear: { name: '부품', sell: 15, buy: 38 },
  cement: { name: '시멘트', sell: 16 },
  concrete: { name: '콘크리트', sell: 34 },
  glass: { name: '유리', sell: 18 },
  brick: { name: '벽돌', sell: 18 },
  steel: { name: '강철', sell: 30 },
  wire: { name: '구리선', sell: 22 },
  goldbar: { name: '금괴', sell: 70 },
  plastic: { name: '플라스틱', sell: 28 },
  flour: { name: '밀가루', sell: 9 },
  sugar: { name: '설탕', sell: 10 },
  bread: { name: '빵', sell: 30 },
  cake: { name: '케이크', sell: 55 },
  sword: { name: '검', sell: 60, atk: 5 },
  spear: { name: '창', sell: 90, atk: 8 },
  helmet: { name: '투구', sell: 45, def: 4 },
  shield: { name: '방패', sell: 70, def: 6 },
  armor: { name: '갑옷', sell: 180, def: 12 },
};
export const SHOP_STOCK: ItemId[] = ['carrot', 'potato', 'apple', 'wheat', 'rice', 'corn', 'sugarcane', 'stone', 'sand', 'gravel', 'clay', 'limestone', 'coal', 'ore', 'gear'];

export type Bag = Partial<Record<ItemId, number>>;
export interface Cost { gold: number; items?: Bag }

/** work slot: what a cell of a generator building produces, and how many seconds one unit takes */
export interface WorkDef { item: ItemId; name: string; period: number; cost: number }

export interface BuildingDef { name: string; kind: Kind; cost: Cost; desc: string; works?: WorkDef[] }
export const BUILDINGS: Record<BuildingType, BuildingDef> = {
  farm: {
    name: '농장', kind: 'gen', cost: { gold: 100 }, desc: '여러 작물을 길러요',
    works: [
      { item: 'carrot', name: '당근 밭', period: 6, cost: 10 },
      { item: 'wheat', name: '밀밭', period: 7, cost: 12 },
      { item: 'potato', name: '감자 밭', period: 8, cost: 15 },
      { item: 'onion', name: '양파 밭', period: 8, cost: 14 },
      { item: 'beet', name: '비트 밭', period: 9, cost: 16 },
      { item: 'rice', name: '논', period: 9, cost: 18 },
      { item: 'corn', name: '옥수수 밭', period: 9, cost: 18 },
      { item: 'sugarcane', name: '사탕수수 밭', period: 10, cost: 20 },
      { item: 'tomato', name: '토마토 밭', period: 10, cost: 20 },
      { item: 'cabbage', name: '양배추 밭', period: 11, cost: 22 },
      { item: 'apple', name: '사과 과수원', period: 12, cost: 25 },
      { item: 'strawberry', name: '딸기 밭', period: 13, cost: 28 },
      { item: 'pumpkin', name: '호박 밭', period: 15, cost: 32 },
    ],
  },
  cave: {
    name: '광산', kind: 'gen', cost: { gold: 150, items: { carrot: 10 } }, desc: '돌·광물·석유를 캐요',
    works: [
      { item: 'stone', name: '채석장', period: 7, cost: 15 },
      { item: 'sand', name: '모래 채취장', period: 6, cost: 12 },
      { item: 'gravel', name: '자갈 채취장', period: 6, cost: 12 },
      { item: 'clay', name: '점토 구덩이', period: 8, cost: 15 },
      { item: 'limestone', name: '석회석 채석장', period: 10, cost: 20 },
      { item: 'coal', name: '탄광', period: 11, cost: 24 },
      { item: 'ore', name: '철광맥', period: 14, cost: 35 },
      { item: 'copper', name: '구리 광맥', period: 16, cost: 40 },
      { item: 'oil', name: '유정', period: 20, cost: 55 },
      { item: 'gold', name: '금광', period: 30, cost: 90 },
    ],
  },
  factory: {
    name: '공장', kind: 'gen', cost: { gold: 250, items: { stone: 10 } }, desc: '부품을 만들어요',
    works: [{ item: 'gear', name: '조립 라인', period: 12, cost: 40 }],
  },
  box: { name: '창고', kind: 'other', cost: { gold: 80 }, desc: '아이템 9칸 보관' },
  armory: { name: '무기고', kind: 'place', cost: { gold: 0 }, desc: '재료로 무기·방어구 제작' },
  workshop: { name: '공방', kind: 'place', cost: { gold: 0 }, desc: '재료를 조합해 물건 제작' },
  shop: { name: '상점', kind: 'place', cost: { gold: 0 }, desc: '아이템 사고팔기' },
  realty: { name: '부동산', kind: 'place', cost: { gold: 0 }, desc: '건물 계약 · 땅 넓히기' },
};
/** what the real-estate agency can contract */
export const BUILD_ORDER: BuildingType[] = ['farm', 'cave', 'factory', 'box'];
export const PLACES: BuildingType[] = ['realty', 'shop', 'armory', 'workshop'];

export interface Recipe { item: ItemId; needs: Bag; gold: number }
export const RECIPES: Recipe[] = [
  { item: 'sword', needs: { ore: 3, stone: 2 }, gold: 40 },
  { item: 'spear', needs: { ore: 2, gear: 1 }, gold: 60 },
  { item: 'helmet', needs: { ore: 2 }, gold: 30 },
  { item: 'shield', needs: { stone: 4, gear: 1 }, gold: 50 },
  { item: 'armor', needs: { ore: 5, gear: 2 }, gold: 120 },
];
/** the workshop: combine materials into goods */
export const WORKSHOP_RECIPES: Recipe[] = [
  { item: 'cement', needs: { limestone: 2, clay: 1 }, gold: 5 },
  { item: 'concrete', needs: { sand: 2, gravel: 2, cement: 1 }, gold: 10 },
  { item: 'glass', needs: { sand: 3, coal: 1 }, gold: 8 },
  { item: 'brick', needs: { clay: 2, coal: 1 }, gold: 6 },
  { item: 'steel', needs: { ore: 2, coal: 1 }, gold: 10 },
  { item: 'wire', needs: { copper: 1 }, gold: 6 },
  { item: 'goldbar', needs: { gold: 2, coal: 1 }, gold: 10 },
  { item: 'plastic', needs: { oil: 1 }, gold: 8 },
  { item: 'flour', needs: { wheat: 2 }, gold: 1 },
  { item: 'sugar', needs: { sugarcane: 2 }, gold: 1 },
  { item: 'bread', needs: { flour: 2, sugar: 1 }, gold: 5 },
  { item: 'cake', needs: { flour: 2, sugar: 1, strawberry: 2 }, gold: 8 },
];

export const START_SIZE = 6;
export const MAX_SIZE = 10;
/** which bar an item lives in: weapons, gear (defense) or everything else */
export type Bar = 'inv' | 'wpn' | 'gear';
export const barOf = (i: ItemId): Bar => (ITEMS[i].atk ? 'wpn' : ITEMS[i].def ? 'gear' : 'inv');
/** price of adding one column (dir 'right') or one row ('down'): grows with how much land you already added */
export function expandCost(cols: number, rows: number): Cost {
  const k = Math.max(0, cols - START_SIZE) + Math.max(0, rows - START_SIZE); // steps taken so far, 0..6
  const items: Bag = { stone: 15 * (k + 1) };
  if (k >= 2) items.ore = 8 * (k - 1);
  if (k >= 4) items.gear = 4 * (k - 3);
  return { gold: Math.round((250 * 1.55 ** k) / 10) * 10, items };
}

export const INV_SLOTS = 5; // per bar (items / weapons / gear)
export const BOX_SLOTS = 9;
export const WORK_SLOTS = 8;
/** max items waiting in a generator's center cell */
export const OUT_CAP = 99;
/** helpers per work cell (upgradable later) */
export const WORKERS = 4;
/** worker trip: drop at center 0..DROP, walk out ..DIG0, dig ..DIG1, carry back ..1 */
export const TRIP = { drop: 0.06, dig0: 0.42, dig1: 0.6 };
/** walking speed of me, in tiles per second */
export const WALK_SPEED = 2.2;

const trim = (x: number) => String(+x.toFixed(1));
/** short count: 9999 · 12.3K · 123K · 1.2M · 45M · 1.2B */
export const fmtNum = (n: number) => {
  n = Math.floor(n);
  if (n < 1e4) return String(n);
  if (n < 1e5) return trim(Math.floor(n / 100) / 10) + 'K';
  if (n < 1e6) return Math.floor(n / 1e3) + 'K';
  if (n < 1e8) return trim(Math.floor(n / 1e5) / 10) + 'M';
  if (n < 1e9) return Math.floor(n / 1e6) + 'M';
  return trim(Math.floor(n / 1e8) / 10) + 'B';
};
export const fmtFull = (n: number) => Math.floor(n).toLocaleString('en-US');
