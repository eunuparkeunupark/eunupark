// 다른 사람(P2P 상대·접속자 목록)이 보낸 값을 받는 입구. 정본: packages/wae-ui/wae-peer.js — scripts/sync-ui.sh 로 앱에 복사한다.
// 게임 화면은 상태 값을 템플릿 문자열로 HTML 에 넣는 곳이 많다. 상대가 숫자 자리에 태그를 보내도 HTML 이 되지 않게,
// 받는 순간 모든 문자열(키 포함)의 < > " ` 를 모양이 비슷한 전각 글자로 바꾼다. 화면에 넣을 때의 esc() 는 그대로 쓴다.
const BAD = /[<>"`]/, ALL = /[<>"`]/g;
const TO = { '<': '＜', '>': '＞', '"': '”', '`': '｀' };
export const cleanText = (s) => (BAD.test(s) ? s.replace(ALL, (c) => TO[c]) : s);

// 값을 제자리에서 고쳐 돌려준다(ArrayBuffer 같은 바이너리는 그대로)
export function cleanPeer(v, depth = 0) {
  if (typeof v === 'string') return cleanText(v);
  if (!v || typeof v !== 'object') return v;
  if (depth > 40) return null;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) { const x = v[i]; if (typeof x === 'string' || typeof x === 'object') v[i] = cleanPeer(x, depth + 1); } return v; }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return v;
  for (const k of Object.keys(v)) {
    const x = v[k];
    if (k === '__proto__') { delete v[k]; continue; }
    const nk = cleanText(k), nx = typeof x === 'string' || typeof x === 'object' ? cleanPeer(x, depth + 1) : x;
    if (nk !== k) { delete v[k]; v[nk] = nx; } else if (nx !== x) v[k] = nx;
  }
  return v;
}

// JSON 글자를 읽으면서 정리. 위험한 글자가 없으면(대부분: 위치·점수) 훑지 않고 바로 돌려준다(따옴표·유니코드 표기는 \ 로 시작한다)
export function parsePeer(raw) {
  const s = String(raw), m = JSON.parse(s);
  return /[<>`\\]|__proto__/.test(s) ? cleanPeer(m) : m;
}
