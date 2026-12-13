// 그래픽 품질 하·중·상(localStorage epw.gfx, 기본 '중'). 바꾸면 페이지를 다시 불러와 적용한다(settings.js).
// 개수·크기를 정하는 곳은 모두 여기 Q 를 읽는다. 모바일 여부(터치)는 같은 단계 안에서 조금 더 줄이는 데만 쓴다.
const KEY = 'epw.gfx';
export const TIERS = ['low', 'mid', 'high'];
export const TIER = (() => {
  try {
    const q = new URLSearchParams(location.search).get('gfx');
    if (TIERS.includes(q)) return q;
    const v = localStorage.getItem(KEY); return TIERS.includes(v) ? v : 'mid';
  } catch { return 'mid'; }
})();
export function setTier(t) { try { localStorage.setItem(KEY, t); } catch {} }

const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
const pick = (d, m) => (touch ? m : d);
const TABLE = {
  // 하: 픽셀 배율 1 이하·AA 끔·작은 딱딱한 그림자·잔디 적게·가까운 빛 2개·안개를 당겨 먼 건물은 안 그림
  low: {
    dpr: pick(1, 0.8), aa: false, shadow: 1024, shadowS: 18, soft: false,
    grass: pick(40000, 22000), grassTile: pick(14, 12), lamps: 1, flood: 1,
    bikes: pick(14, 10), people: pick(14, 8), clerks: false, bugs: 0.4, fruit: pick(90, 60),
    fogNear: 50, fogFar: 170, far: 260, stars: 250, tex: 1024, engines: 3, post: false,
  },
  // 중: 지금 모습 그대로, 공짜 최적화(그림자 2048·빛 4개 고정)
  mid: {
    dpr: pick(1.5, 1.5), aa: true, shadow: 2048, shadowS: pick(30, 26), soft: true,
    grass: pick(150000, 50000), grassTile: pick(24, 16), lamps: pick(4, 3), flood: pick(2, 1),
    bikes: pick(24, 14), people: pick(36, 14), clerks: !touch, bugs: touch ? 0.35 : 1, fruit: pick(200, 90),
    fogNear: 70, fogFar: 260, far: 700, stars: pick(900, 350), tex: pick(2048, 1024), engines: pick(6, 3), post: false,
  },
  // 상: 큰 부드러운 그림자·잔디 1.5배·빛 8개 + 후처리(블룸·앰비언트 오클루전·SMAA)
  high: {
    dpr: pick(2, 2), aa: false, shadow: 4096, shadowS: 40, soft: true,
    grass: pick(225000, 80000), grassTile: pick(28, 18), lamps: pick(8, 5), flood: pick(3, 2),
    bikes: pick(24, 14), people: pick(36, 18), clerks: true, bugs: touch ? 0.5 : 1, fruit: pick(200, 120),
    fogNear: 90, fogFar: 320, far: 800, stars: 1400, tex: 2048, engines: 6, post: true,
  },
};
export const Q = { tier: TIER, touch, ...TABLE[TIER] };
