// P2P 신호 순서 맞추기. Firestore 는 한 번에 온 변경을 문서 id(무작위) 순서로 주기 때문에
// 보낸 순서(ts, 같은 ms 면 보낸 쪽 번호 n)대로 다시 줄 세운다. 순서가 섞이면 ICE 후보가 SDP 보다 먼저 처리돼 연결이 안 된다.
const nOf = (s) => { try { return JSON.parse(s.data).n || 0; } catch { return 0; } };
export const sortSignals = (list) => (/[?&]nosort\b/.test(location.search) ? list : list.sort((a, b) => (a.ts || 0) - (b.ts || 0) || nOf(a) - nOf(b)));
