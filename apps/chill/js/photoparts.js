// 사진 공유 조각 모으기('ph'). 남이 보낸 숫자를 그대로 믿고 배열을 만들지 않게: 조각 수·순서·길이를 확인하고, 한 사람은 한 번에 한 장만.
export const CH = 16000, MAX_N = 200;
export function photoParts() {
  const parts = new Map(); // uid → { id, n, got, c }
  // 다 모이면 { id, at, url }, 아니면 null
  return function add(uid, m) {
    if (typeof m.id !== 'string' || m.id.length > 40 || !Number.isInteger(m.n) || m.n < 1 || m.n > MAX_N || !Number.isInteger(m.i) || m.i < 0 || m.i >= m.n || typeof m.d !== 'string' || !m.d || m.d.length > CH) return null;
    let P = parts.get(uid);
    if (!P || P.id !== m.id) parts.set(uid, P = { id: m.id, n: m.n, got: new Array(m.n), c: 0 });
    if (m.n !== P.n) return null;
    if (P.got[m.i] == null) { P.got[m.i] = m.d; P.c++; }
    if (P.c < P.n) return null;
    parts.delete(uid);
    return { id: m.id, at: shareTime(m.at), url: P.got.join('') };
  };
}
// 공유한 시각: 먼 앞날을 보내면 그 뒤로 아무도 공유를 못 바꾸게 되므로 지금 + 1분까지만
export const shareTime = (at) => (Number.isFinite(at) ? Math.min(at, Date.now() + 60000) : 0);
