// 그래픽 품질 하·중·상(localStorage epw.gfx, 기본 '중'). 바꾸면 페이지를 다시 불러와 적용한다(settings.js).
// view = 정적 물체를 그리는 반경(m, 0 = 전부, 칸 단위 스트리밍은 main.js). 개수·크기를 정하는 곳은 모두 여기 Q 를 읽는다. 모바일 여부(터치)는 같은 단계 안에서 조금 더 줄이는 데만 쓴다.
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
  // 하: 픽셀 배율 낮게·AA 없음·실그림자 없음(발밑 원판만)·Lambert 재질·환경맵 없음·실제 빛 0·가까운 70m 만 그림
  low: {
    dpr: pick(0.75, 0.6), aa: false, shadow: 0, shadowS: 0, soft: false, lambert: true, env: false,
    lamps: 0, flood: 0, lights: 0, view: pick(80, 60),
    bikes: pick(8, 6), people: pick(6, 4), clerks: false, bugs: 0.2, fruit: pick(40, 30),
    fogNear: 35, fogFar: 82, far: 145, stars: 250, tex: 512, aniso: 1, engines: 2, post: false,
  },
  // 중: 그림자 2048·실제 빛 4개(lightpool.js 가 가까운 것을 고름)·130m 까지 그림
  // 휴대폰 '중'은 하와 중 사이: 실그림자 대신 발밑 원판·Lambert 재질·AA 없음·픽셀 배율 1·75m(휴대폰 GPU 가 버티게)
  mid: {
    dpr: pick(1.25, 1), aa: !touch, shadow: pick(2048, 0), shadowS: pick(30, 0), soft: !touch, lambert: touch, env: !touch,
    lamps: pick(4, 3), flood: pick(2, 1), lights: 2 + (touch ? 0 : 2), view: pick(130, 75),
    bikes: pick(24, 10), people: pick(36, 10), clerks: !touch, bugs: touch ? 0.3 : 1, fruit: pick(200, 60),
    fogNear: 60, fogFar: pick(140, 95), far: pick(240, 170), stars: pick(900, 300), tex: pick(2048, 1024), aniso: pick(8, 4), engines: pick(6, 2), post: false,
  },
  // 상: 큰 부드러운 그림자·빛 8개·전부 그림 + 후처리(앰비언트 오클루전·블룸·색 보정·SMAA)·하늘 환경맵·물 반사
  high: {
    dpr: 2, aa: false, shadow: 4096, shadowS: pick(60, 40), soft: true, lambert: false, env: true,
    lamps: pick(8, 5), flood: pick(3, 2), lights: pick(8, 4), view: 0,
    bikes: pick(24, 14), people: pick(36, 18), clerks: true, bugs: touch ? 0.5 : 1, fruit: pick(200, 120),
    fogNear: 120, fogFar: 420, far: 900, stars: 1400, tex: 2048, aniso: 16, engines: 6, post: true,
    ao: !touch, reflect: !touch, skyEnv: true,
  },
};
// 그림체는 로우폴리(Games Village 와 같음): 모든 단계가 무광 Lambert 이고 환경맵 반사가 없다. warm = 실제 빛이 적은 단계라 밤을 반구광으로 더 밝힌다
const row = TABLE[TIER];
export const Q = { tier: TIER, touch, ...row, warm: row.lambert, lambert: true, env: false, skyEnv: false };
