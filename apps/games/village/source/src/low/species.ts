// The animals in numbers (no three.js): how tough they are, how they behave, where they live, what their hide looks like and what armour made of it does.
// The order travels to other people as a number (1..), so new ones go at the end.
export const SPECIES = ['cow', 'pig', 'sheep', 'rabbit', 'chicken', 'duck', 'pigeon', 'frog', 'croc', 'fox', 'bear'] as const;
export type Species = (typeof SPECIES)[number];
export type Hide = `${Species}hide`;
export const hideOf = (k: Species) => `${k}hide` as Hide;
export interface Beast {
  name: string; /** 이 / 가 after the name */ s: string; hp: number;
  /** half its width: how close you get */ r: number; tall: number; /** metres a second, strolling and running */ walk: number; run: number;
  gait: 'walk' | 'hop' | 'bird'; swim?: boolean;
  /** what it does when you hit it: runs, or comes at you; `near` = it does that as soon as you are this close */ mad?: { bite: number; near?: number };
  /** hides that come out of one */ drop: number; /** the main colour of the hide, and the other one */ hide: [string, string]; price: number;
  /** x, z, how far round it, how many */ homes: [number, number, number, number][];
  /** what the armour does, in the carpenter's words */ gift: string;
}
export const BEASTS: Record<Species, Beast> = {
  cow: { name: '소', s: '가', hp: 70, r: 0.62, tall: 1.75, walk: 0.7, run: 3.4, gait: 'walk', mad: { bite: 10 }, drop: 2, hide: ['#f6f0e6', '#33302f'], price: 9, homes: [[-28, 24, 8, 2], [30, -26, 7, 2]], gift: '최대 체력이 50 늘어요' },
  pig: { name: '돼지', s: '가', hp: 45, r: 0.5, tall: 1.05, walk: 0.7, run: 3.3, gait: 'walk', drop: 1, hide: ['#f0a9a2', '#d47f80'], price: 7, homes: [[-27, -5, 6, 2], [9, 24, 6, 2]], gift: '체력이 세 배 빨리 차요' },
  sheep: { name: '양', s: '이', hp: 40, r: 0.5, tall: 1.4, walk: 0.7, run: 2.9, gait: 'walk', drop: 1, hide: ['#f6f0e2', '#d9ccb4'], price: 8, homes: [[-26, 14, 4, 3], [26, 24, 4, 2]], gift: '푹신해서 반만 아파요' },
  rabbit: { name: '토끼', s: '가', hp: 20, r: 0.26, tall: 0.72, walk: 1.5, run: 4.5, gait: 'hop', drop: 1, hide: ['#c9ab88', '#f6ecdc'], price: 6, homes: [[6, 36, 8, 2], [-22, 32, 7, 2], [27, 2, 6, 1]], gift: '훨씬 빨리 달려요' },
  chicken: { name: '닭', s: '이', hp: 15, r: 0.26, tall: 0.82, walk: 0.8, run: 3.5, gait: 'walk', drop: 1, hide: ['#fdf8ee', '#d8392f'], price: 5, homes: [[-28, 5, 4, 3], [-9, 21, 5, 2]], gift: '공중에서 한 번 더 뛰고 천천히 내려와요' },
  duck: { name: '오리', s: '가', hp: 15, r: 0.26, tall: 0.66, walk: 0.7, run: 2.8, gait: 'walk', swim: true, drop: 1, hide: ['#b7a58d', '#2f7d54'], price: 6, homes: [[37, 14, 6.5, 4]], gift: '연못에서 헤엄칠 수 있어요' },
  pigeon: { name: '비둘기', s: '가', hp: 10, r: 0.2, tall: 0.52, walk: 0.7, run: 6.5, gait: 'bird', drop: 1, hide: ['#98a6ba', '#55617c'], price: 6, homes: [[0, 0, 8, 6], [-3, 27, 5, 2]], gift: '점프를 누르고 있으면 하늘을 날아요' },
  frog: { name: '개구리', s: '가', hp: 10, r: 0.22, tall: 0.46, walk: 1.5, run: 3, gait: 'hop', swim: true, drop: 1, hide: ['#6fc043', '#e2eeac'], price: 7, homes: [[37, 14, 8, 5]], gift: '네 배 높이 뛰어요' },
  croc: { name: '악어', s: '가', hp: 110, r: 0.6, tall: 0.68, walk: 0.6, run: 3.4, gait: 'walk', swim: true, mad: { bite: 18, near: 3.4 }, drop: 2, hide: ['#5f8240', '#cfca93'], price: 18, homes: [[37, 14, 6, 2]], gift: '동물을 두 배 세게 때려요' },
  fox: { name: '여우', s: '가', hp: 35, r: 0.36, tall: 1.02, walk: 1, run: 4.4, gait: 'walk', drop: 1, hide: ['#e07b32', '#fff4e2'], price: 11, homes: [[-30, -18, 6, 1], [30, -36, 7, 1], [12, 44, 6, 1]], gift: '동물이 도망가지도 덤비지도 않아요' },
  bear: { name: '곰', s: '이', hp: 160, r: 0.75, tall: 1.78, walk: 0.7, run: 4, gait: 'walk', mad: { bite: 24, near: 4.6 }, drop: 2, hide: ['#70492f', '#a87a52'], price: 24, homes: [[-25, -42, 6, 1], [24, -46, 6, 1]], gift: '나무와 광석을 두 배 세게 캐요' },
};
/** the number that travels for an armour, and back; 0 = none */
export const wearCode = (k: Species | null) => (k ? SPECIES.indexOf(k) + 1 : 0);
export const wearOf = (n: number): Species | null => SPECIES[n - 1] ?? null;
export const isWear = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= SPECIES.length;
/** hides one armour takes */
export const SKINS_NEED = 3;
/** how much life there is, and how it comes back: points a second, once nothing has hurt you for `calm` seconds */
export const LIFE = { max: 100, heal: 4, calm: 5 };
export const maxLife = (k: Species | null) => LIFE.max + (k === 'cow' ? 50 : 0);
/** points a blow takes off an animal: a fist, or a tool of this power */
export const hurtOf = (power: number, k: Species | null) => Math.round((power < 1 ? 5 : 8 + power * 5) * (k === 'croc' ? 2 : 1));
