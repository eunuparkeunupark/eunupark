// Today 화면의 계산 — 순수 함수(DOM·지도 없음). 테스트가 같이 쓴다.
// pts = [[t(초), lat, lng], ...], people = [{user, secs, segs:[{s,e,lat,lng,d}]}]

const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
export function dist(a, b) {
  const dLat = rad(b[0] - a[0]); const dLng = rad(b[1] - a[1]);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export const WINDOW = 15 * 60; // 시각을 고르면 그 앞뒤 15분

/** 구간 하나의 길이(초). 핑 한 번뿐이면 15초로 본다. */
export const segSecs = (g) => Math.max(15, (g.e || 0) - (g.s || 0));

/** 거리(range m)·시각(time 초|null)에 맞는 구간들 → [{user, seg}] */
export function visibleSegs(people, range, time) {
  const out = [];
  for (const p of people) {
    for (const g of p.segs) {
      if ((g.d ?? 0) > range) continue;
      if (time != null && (g.e < time - WINDOW || g.s > time + WINDOW)) continue;
      out.push({ user: p.user, seg: g });
    }
  }
  return out;
}

/** 사람별 합계(보이는 구간만) → [{user, secs, first, last}] 오래 함께한 순 */
export function peopleTotals(people, range, time) {
  const m = new Map();
  for (const { user, seg } of visibleSegs(people, range, time)) {
    const r = m.get(user.id) || { user, secs: 0, first: Infinity, last: 0 };
    r.secs += segSecs(seg); r.first = Math.min(r.first, seg.s); r.last = Math.max(r.last, seg.e);
    m.set(user.id, r);
  }
  return [...m.values()].sort((a, b) => b.secs - a.secs);
}

/** 머문 곳: 반지름 radius m 안에서 minSecs 이상 → [{lat, lng, s, e}] */
export function stops(pts, { radius = 60, minSecs = 300 } = {}) {
  const out = [];
  let i = 0;
  while (i < pts.length) {
    let j = i + 1;
    let cLat = pts[i][1]; let cLng = pts[i][2]; let n = 1;
    while (j < pts.length && dist([cLat, cLng], [pts[j][1], pts[j][2]]) <= radius) {
      n += 1; cLat += (pts[j][1] - cLat) / n; cLng += (pts[j][2] - cLng) / n; j += 1;
    }
    const s = pts[i][0]; const e = pts[j - 1][0];
    // 다음 점이 멀리 있어도, 마지막 점에서 다음 점까지 오래 비면(앱을 닫았다 연 경우) 그 사이는 세지 않는다
    if (e - s >= minSecs) out.push({ lat: cLat, lng: cLng, s, e });
    i = j;
  }
  return out;
}

/** t(초) 에 내가 있던 곳(앞뒤 점 사이를 이음). 경로 밖이면 null. */
export function posAt(pts, t) {
  if (!pts.length || t < pts[0][0] || t > pts[pts.length - 1][0]) return null;
  let lo = 0; let hi = pts.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (pts[mid][0] <= t) lo = mid; else hi = mid; }
  const a = pts[lo]; const b = pts[hi];
  const k = b[0] === a[0] ? 0 : (t - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** 경로를 끊긴 곳(gap 초 넘게 빈 곳)에서 나눈다 → [[[lat,lng],...], ...] */
export function pathPieces(pts, gap = 600) {
  const out = [];
  let cur = [];
  for (let i = 0; i < pts.length; i++) {
    if (i && pts[i][0] - pts[i - 1][0] > gap && cur.length) { out.push(cur); cur = []; }
    cur.push([pts[i][1], pts[i][2]]);
  }
  if (cur.length) out.push(cur);
  return out;
}

/** 구간들이 지도에서 겹치지 않게 아주 조금씩 벌린다(같은 자리 여러 구간). 반환: [lat, lng] 배열 */
export function spread(points, minDeg = 0.00012) {
  const placed = [];
  return points.map(([lat, lng]) => {
    let p = [lat, lng]; let k = 0;
    while (placed.some((q) => Math.abs(q[0] - p[0]) < minDeg && Math.abs(q[1] - p[1]) < minDeg * 1.25) && k < 12) {
      k += 1;
      const ang = k * 2.39996; const r = minDeg * (0.9 + k * 0.35);
      p = [lat + Math.sin(ang) * r, lng + Math.cos(ang) * r * 1.25];
    }
    placed.push(p);
    return p;
  });
}
