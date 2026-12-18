// 건물 자리 표: 줄(N 북·S 남·W 서·E 동)마다 특수 건물이 차지하는 구간 [a, b](줄 방향 좌표: N·S 는 세계 x, W·E 는 세계 z).
// city.js 의 row() 는 이 구간을 뺀 나머지를 빈틈없이 채운다(앞 건물 폭을 구간 시작에 딱 맞춤). 특수 모듈은 여기서 자기 가운데를 읽는다.
import { PARK } from './map.js';

export const FRONT_X = PARK.x1 + 24.5, FRONT_Z = PARK.z1 + 24.5; // 빌딩 앞면(인도 5 + 차도 14 + 인도 5 + 0.5)
export const ROW = { N: [-170, 170], S: [-170, 170], W: [-FRONT_Z, FRONT_Z], E: [-FRONT_Z, FRONT_Z] };
export const LOTS = [ // 직접 만든 건물은 모두 북쪽 줄(의회 State House 를 가운데로), 서·동은 기본 건물, 남쪽은 놀이공원 통로
  // 북쪽 줄 -141.5..144.5 는 직접 만든 건물만 틈 없이(일반 건물 없음): 서 → 동
  { side: 'N', id: 'library', a: -141.5, b: -99.5 }, // 도서관 42m
  { side: 'N', id: 'bowling', a: -99.5, b: -71.5 }, // 28m
  { side: 'N', id: 'workshop', a: -71.5, b: -51.5 }, // 공방 20m
  { side: 'N', id: 'cafe', a: -51.5, b: -31.5 }, // 카페 20m
  { side: 'N', id: 'state', a: -31.5, b: 31.5 }, // State House 63m(가운데 x 0)
  { side: 'N', id: 'restaurant', a: 31.5, b: 61.5 }, // 30m
  { side: 'N', id: 'spa', a: 61.5, b: 97.5 }, // KOREAN SPA(spa.js), 36m
  { side: 'N', id: 'aquarium', a: 97.5, b: 132.5 }, // 아쿠아리움 35m
  { side: 'N', id: 'florist', a: 132.5, b: 144.5 }, // 꽃집 12m
  // 서쪽 줄 북쪽(도서관 옆 모퉁이, 모퉁이 6m 는 타운하우스): 오락실·경찰청(arcade.js·police.js, 앞면이 공원(동쪽))
  { side: 'W', id: 'arcade', a: -108.5, b: -78.5 }, // ARCADE 30m
  { side: 'W', id: 'police', a: -78.5, b: -52.5 }, // POLICE 26m
  { side: 'E', id: 'church', a: -53, b: -39 },
  { side: 'S', id: 'amuse', a: -11, b: 11 }, // 놀이공원 통로(amuse.js, 공원 남쪽): 건물 없이 뚫린 길
];
export const lot = (id) => LOTS.find((l) => l.id === id);
export const lotMid = (id) => { const l = lot(id); return (l.a + l.b) / 2; };
// 한 줄에서 특수 건물을 뺀 빈 구간들
export function freeSegs(side) {
  const [from, to] = ROW[side], ls = LOTS.filter((l) => l.side === side).sort((p, q) => p.a - q.a), out = [];
  let t = from;
  for (const l of ls) { if (l.a > t) out.push([t, l.a]); t = Math.max(t, l.b); }
  if (to > t) out.push([t, to]);
  return out;
}
// 빈 구간을 폭 wOf() 로 채운다: 남는 자투리가 5m 보다 작으면 마지막 건물에 붙인다 → 틈 0
export function fillSeg(a, b, wOf) {
  const out = []; let t = a;
  while (b - t > 1e-6) {
    let w = wOf(t);
    if (b - (t + w) < 5) w = b - t;
    out.push([t, t + w]); t += w;
  }
  return out;
}
// 특수 건물 앞(문) 근처에는 가로수를 두지 않는다
export const nearLot = (side, t, m = 2) => LOTS.some((l) => l.side === side && t > l.a - m && t < l.b + m);
