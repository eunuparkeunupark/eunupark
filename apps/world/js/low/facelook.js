// 얼굴 커스텀: 고를 수 있는 것의 목록과 저장·전송 글자. 그리는 법은 face.js(model). 종류는 번호, 막대는 0..10(5 가 기본).
// 저장돼 있고 남에게도 보내는 값이라 KEYS 와 종류 목록은 맨 끝에만 더한다.
export const MID = 5, TOP = 10;
/** 꾸미기 탭마다: 종류 하나 + 막대 [열쇠, 이름] */
export const FACE_TABS = [
  { id: 'jaw', name: '얼굴형', type: 'jc', kind: '턱 모양', kinds: ['둥근', '갸름한', '각진', '통통한', '뾰족한'], slides: [['jw', '턱 너비'], ['jl', '턱 길이'], ['ck', '볼살'], ['bl', '볼 터치']] },
  { id: 'eye', name: '눈', type: 'ec', kind: '눈 모양', kinds: ['기본', '동그란', '날카로운', '처진', '졸린', '긴'], slides: [['es', '크기'], ['ey', '위아래'], ['eg', '눈 사이'], ['ew', '가로 길이'], ['eo', '세로 크기'], ['et', '눈꼬리']] },
  { id: 'brow', name: '눈썹', type: 'bc', kind: '눈썹 모양', kinds: ['일자', '아치', '처진', '치켜올린', '짧은', '없음'], slides: [['bh', '두께'], ['bw', '길이'], ['by', '위아래'], ['bt', '기울기']] },
  { id: 'nose', name: '코', type: 'nc', kind: '코 모양', kinds: ['일자', '들창코', '매부리', '둥근'], slides: [['ns', '크기'], ['ny', '위아래'], ['nw', '너비'], ['nh', '콧대 높이']] },
  { id: 'lip', name: '입', type: 'mc', kind: '입술 모양', kinds: ['기본', '하트', '도톰', '얇은', '미소'], slides: [['my', '위아래'], ['mw', '너비'], ['mh', '두께'], ['mt', '입꼬리']] },
];
const KINDS = Object.fromEntries(FACE_TABS.map((t) => [t.type, t.kinds.length]));
/** 글자로 보낼 때의 차례 */
export const KEYS = ['jc', 'ec', 'bc', 'nc', 'mc', 'jw', 'jl', 'ck', 'bl', 'es', 'ey', 'eg', 'ew', 'eo', 'et', 'bh', 'bw', 'by', 'bt', 'ns', 'ny', 'nw', 'nh', 'my', 'mw', 'mh', 'mt'];
export const sizeOf = (k) => KINDS[k] ?? TOP + 1;
const base = (k) => (k in KINDS ? 0 : MID);
export const FACE0 = Object.freeze(Object.fromEntries(KEYS.map((k) => [k, base(k)])));
/** 무엇이 들어와도 그릴 수 있는 얼굴로 */
export function cleanFace(v) { const o = v && typeof v === 'object' ? v : {}, out = { ...FACE0 }; for (const k of KEYS) { const x = o[k]; if (Number.isInteger(x) && x >= 0 && x < sizeOf(k)) out[k] = x; } return out; }
/** 기본 얼굴이면 빈 글자 */
export function packFace(f) { const c = cleanFace(f); return KEYS.every((k) => c[k] === FACE0[k]) ? '' : KEYS.map((k) => c[k].toString(11)).join(''); }
export const isFace = (s) => typeof s === 'string' && /^[0-9a]{10,60}$/.test(s);
export function openFace(s) { return cleanFace(isFace(s) ? Object.fromEntries(KEYS.map((k, i) => [k, i < s.length ? parseInt(s[i], 11) : base(k)])) : null); }
/** 아무 얼굴(막대는 가운데에 몰리게) */
export function someFace(r = Math.random) { const out = { ...FACE0 }; for (const k of KEYS) out[k] = k in KINDS ? Math.floor(r() * (k === 'bc' ? 5 : KINDS[k])) : Math.round(MID + (r() + r() + r() - 1.5) * 2.9); return cleanFace(out); }
