// The animals in numbers (no three.js): how tough they are, how they behave, where they live, what their hide looks like and what armour made of it does.
// The order travels to other people as a number (1..), so new ones go at the end.
export const SPECIES = ['cow', 'pig', 'sheep', 'rabbit', 'chicken', 'duck', 'pigeon', 'frog', 'croc', 'fox', 'bear', 'wolf', 'turtle'] as const;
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
}
export const BEASTS: Record<Species, Beast> = {
  cow: { name: '소', s: '가', hp: 70, r: 0.62, tall: 1.75, walk: 0.7, run: 3.4, gait: 'walk', mad: { bite: 10 }, drop: 2, hide: ['#f6f0e6', '#33302f'], price: 9, homes: [[-28, 24, 8, 2], [30, -26, 7, 2], [34, 56, 7, 2]] },
  pig: { name: '돼지', s: '가', hp: 45, r: 0.5, tall: 1.05, walk: 0.7, run: 3.3, gait: 'walk', drop: 1, hide: ['#f0a9a2', '#d47f80'], price: 7, homes: [[-27, -5, 6, 2], [9, 24, 6, 2], [66, 20, 7, 2]] },
  sheep: { name: '양', s: '이', hp: 40, r: 0.5, tall: 1.4, walk: 0.7, run: 2.9, gait: 'walk', drop: 1, hide: ['#f6f0e2', '#d9ccb4'], price: 8, homes: [[-26, 14, 4, 3], [26, 24, 4, 2], [-62, 6, 7, 3]] },
  rabbit: { name: '토끼', s: '가', hp: 20, r: 0.26, tall: 0.72, walk: 1.5, run: 4.5, gait: 'hop', drop: 1, hide: ['#c9ab88', '#f6ecdc'], price: 6, homes: [[6, 36, 8, 2], [-22, 32, 7, 2], [27, 2, 6, 1], [46, 54, 8, 2], [-20, 58, 8, 2]] },
  chicken: { name: '닭', s: '이', hp: 15, r: 0.26, tall: 0.82, walk: 0.8, run: 3.5, gait: 'walk', drop: 1, hide: ['#fdf8ee', '#d8392f'], price: 5, homes: [[-28, 5, 4, 3], [-9, 21, 5, 2]] },
  duck: { name: '오리', s: '가', hp: 15, r: 0.26, tall: 0.66, walk: 0.7, run: 2.8, gait: 'walk', swim: true, drop: 1, hide: ['#b7a58d', '#2f7d54'], price: 6, homes: [[37, 14, 6.5, 4], [-50, 37, 10, 4]] },
  pigeon: { name: '비둘기', s: '가', hp: 10, r: 0.2, tall: 0.52, walk: 0.7, run: 6.5, gait: 'bird', drop: 1, hide: ['#98a6ba', '#55617c'], price: 6, homes: [[0, 0, 8, 6], [-3, 27, 5, 2]] },
  frog: { name: '개구리', s: '가', hp: 10, r: 0.22, tall: 0.46, walk: 1.5, run: 3, gait: 'hop', swim: true, drop: 1, hide: ['#6fc043', '#e2eeac'], price: 7, homes: [[37, 14, 8, 5], [-50, 37, 12, 4]] },
  croc: { name: '악어', s: '가', hp: 110, r: 0.6, tall: 0.68, walk: 0.6, run: 3.4, gait: 'walk', swim: true, mad: { bite: 18, near: 3.4 }, drop: 2, hide: ['#5f8240', '#cfca93'], price: 18, homes: [[37, 14, 6, 2], [-50, 37, 9, 1]] },
  fox: { name: '여우', s: '가', hp: 35, r: 0.36, tall: 1.02, walk: 1, run: 4.4, gait: 'walk', drop: 1, hide: ['#e07b32', '#fff4e2'], price: 11, homes: [[-30, -18, 6, 1], [30, -36, 7, 1], [12, 44, 6, 1], [-34, 58, 8, 1]] },
  bear: { name: '곰', s: '이', hp: 160, r: 0.75, tall: 1.78, walk: 0.7, run: 4, gait: 'walk', mad: { bite: 24, near: 4.6 }, drop: 2, hide: ['#70492f', '#a87a52'], price: 24, homes: [[-25, -42, 6, 1], [24, -46, 6, 1], [-46, -44, 7, 1]] },
  wolf: { name: '늑대', s: '가', hp: 60, r: 0.42, tall: 1.3, walk: 1, run: 4.7, gait: 'walk', mad: { bite: 13, near: 4.4 }, drop: 1, hide: ['#7d8693', '#e2e6ea'], price: 16, homes: [[50, -37, 9, 3], [60, -24, 6, 1], [-58, -34, 7, 1]] },
  turtle: { name: '거북이', s: '가', hp: 90, r: 0.5, tall: 0.67, walk: 0.35, run: 0.9, gait: 'walk', swim: true, drop: 1, hide: ['#4f8a4a', '#c8a45c'], price: 15, homes: [[-50, 37, 12.5, 4], [37, 14, 7.5, 1]] },
};
/** armour goes from 1 to 5: how many hides of its animal the next step takes. Little to begin with, a great deal at the end */
export const LEVELS = 5, HIDES = [3, 5, 8, 12, 18];
/** life, and how it comes back: points a second, once nothing has hurt you for `calm` seconds */
export const LIFE = { max: 100, heal: 4, calm: 5 };
/** walking, swimming, and the speed a jump starts at, without any armour */
export const BODY = { walk: 5.4, swim: 3, jump: 5.4, fall: Infinity };
/** how much of a blow each armour keeps off, in hundredths, step by step. A turtle's shell is the best there is, then bearskin and wool */
const SOME = [5, 8, 12, 16, 20], DEFENCE: Partial<Record<Species, number[]>> = { sheep: [15, 25, 34, 42, 50], bear: [22, 35, 48, 60, 72], cow: [7, 11, 16, 21, 26], croc: [8, 13, 18, 24, 30], pig: [6, 10, 14, 18, 23], turtle: [28, 42, 56, 70, 85] };
/** what else they do, step by step */
const POWER = {
  /** more life */ cow: [10, 25, 45, 70, 100], /** times faster back */ pig: [1.5, 2, 3, 4, 6], /** the second jump */ rabbit: [3.6, 4.6, 5.8, 7.2, 9], /** falls no faster than */ chicken: [5.5, 4.2, 3.2, 2.3, 1.5],
  /** swims at */ duck: [4, 5.2, 6.6, 8.2, 10.5], /** seconds in the air */ pigeon: [1.5, 3, 5, 8, 12], /** jumps at */ frog: [6.6, 8, 9.8, 12, 15], /** hundredths of a bite handed back */ croc: [15, 30, 50, 75, 100], /** walks at */ fox: [6, 6.7, 7.5, 8.4, 9.6],
  /** points a second for everyone round it, me too, even in a fight */ wolf: [1, 2, 3.5, 5.5, 9],
} satisfies Partial<Record<Species, number[]>>;
/** seconds before the wings carry me again */
const REST = [14, 12, 10, 8, 6];
/** how far round a wolf's armour does good */
const ROUND = [4, 5, 6.5, 8, 10];
/** everything the armour I wear does for me */
export interface Powers { defence: number; life: number; heal: number; again: number; fall: number; swim: number; fly: number; rest: number; jump: number; back: number; walk: number; /** heals this much a second, this far round */ aura: number; round: number }
export function powersOf(k: Species | null, lv = 1): Powers {
  const i = Math.max(0, Math.min(LEVELS, lv) - 1), of = (s: keyof typeof POWER, none: number) => (k === s ? POWER[s][i] : none);
  return { defence: k ? (DEFENCE[k] ?? SOME)[i] : 0, life: LIFE.max + of('cow', 0), heal: of('pig', 1), again: of('rabbit', 0), fall: of('chicken', k === 'pigeon' ? 3.4 : BODY.fall), swim: of('duck', BODY.swim), fly: of('pigeon', 0), rest: REST[i], jump: of('frog', BODY.jump), back: of('croc', 0), walk: of('fox', BODY.walk), aura: of('wolf', 0), round: k === 'wolf' ? ROUND[i] : 0 };
}
/** the same in words, with what it comes to at this step */
export function giftOf(k: Species, lv: number): string {
  const p = powersOf(k, lv), up = (v: number) => (v * v) / 30;
  switch (k) {
    case 'cow': return `최대 체력 +${p.life - LIFE.max}`;
    case 'pig': return `체력이 ${p.heal}배 빨리 차요`;
    case 'sheep': return `푹신해서 ${p.defence}% 덜 아파요`;
    case 'rabbit': return `공중에서 한 번 더 ${up(p.again).toFixed(1)}m 뛰어요`;
    case 'chicken': return lv < 3 ? '조금 천천히 내려와요' : lv < LEVELS ? '천천히 내려와요' : '깃털처럼 내려와요';
    case 'duck': return `헤엄이 ${(p.swim / BODY.swim).toFixed(1)}배 빨라요`;
    case 'pigeon': return `점프를 꾹 누르면 ${p.fly}초 날아요 (${p.rest}초 쉼)`;
    case 'frog': return `${(up(p.jump) / up(BODY.jump)).toFixed(1)}배 높이 뛰어요`;
    case 'croc': return `맞은 피해의 ${p.back}%를 돌려줘요`;
    case 'fox': return `걷는 속도 +${Math.round((p.walk / BODY.walk - 1) * 100)}%`;
    case 'wolf': return `${p.round}m 안 모두의 체력을 1초에 ${p.aura}씩 채워요`;
    case 'turtle': return `단단한 등딱지로 ${p.defence}% 덜 아파요`;
    case 'bear': return `두꺼워서 ${p.defence}% 덜 아파요`;
  }
}
/** the number that travels for an armour and its step, and back; 0 = none */
export const wearCode = (k: Species | null, lv = 1) => (k ? SPECIES.indexOf(k) + 1 + 100 * (lv - 1) : 0);
export const wearOf = (n: number): Species | null => SPECIES[(n % 100) - 1] ?? null;
export const levelOf = (n: number) => Math.floor(n / 100) + 1;
export const isWear = (n: unknown): n is number => n === 0 || (typeof n === 'number' && Number.isInteger(n) && n > 0 && n < LEVELS * 100 && n % 100 >= 1 && n % 100 <= SPECIES.length);
/** points a blow takes off an animal: a fist, or a tool of this power */
export const hurtOf = (power: number) => (power < 1 ? 5 : Math.round(8 + power * 5));
