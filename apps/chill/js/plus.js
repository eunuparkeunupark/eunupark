// Plus(유료) 상태와 꾸미기. 권한은 관리자이거나 chill_plus/{uid}.until 이 남은 사람(규칙: 본인만 읽고 관리자만 씀, 결제를 붙이면 서버가 씀).
// 아직 결제가 없어서 PAID 는 false: Plus 기능을 모두에게 열어 두고, 프리미엄이라는 표시도 하지 않는다(살 수 없는데 표시만 있으면 헷갈림). 무료 제한(아래 LIMIT)도 꺼져 있다.
// 결제를 열 때 PAID 를 true 로 바꾸면 Plus 인 사람만 쓰고 무료 제한이 켜진다. 그때 firestore.rules 의 chillPaid() 와 api/pack.js 의 PAID 도 같이 바꾼다.
// (*.eunupark.com 밖 데모에서는 ?paid 로 결제를 연 상태, ?paid&plus 로 그때의 Plus 를 시험)
import { L } from './i18n.js';
const q = new URLSearchParams(location.search), DEMO = !/(^|\.)eunupark\.com$/i.test(location.hostname);
export const PAID = false || (DEMO && q.has('paid'));
export const LIMIT = { plays: 5 }; // 무료: 게임마다 하루 판 수. 라이어게임은 주제가 무작위 + 두 바퀴 고정(games/liar.js 의 S.lim)

const OFF = 'chill.plus.off', LOOK = 'chill.look';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const plus = { on: !PAID, admin: false };
const subs = new Set();
export const onPlus = (f) => { subs.add(f); f(plus); };
let has = false;
const apply = () => { plus.on = !PAID || (has && !(plus.admin && read(OFF, false))); for (const f of subs) f(plus); };
export async function initPlus(store) {
  let r = null; try { r = await store.plus(); } catch (e) { console.warn('chill: plus', e?.code || e); }
  has = !!(r && r.on); plus.admin = !!(r && r.admin); apply(); return plus;
}
// 관리자: 무료 사용자 화면으로 보기(PAID 일 때만 뜻이 있음)
export const asFree = (v) => { if (v !== undefined) { save(OFF, !!v); apply(); } return read(OFF, false); };

// ── 내 꾸미기: 캠 테두리·입장 소리(이 브라우저에 저장, 방 사람에게는 DataChannel 'me' 로) ──
export const BORDERS = [['', L('없음', 'None')], ['rainbow', L('무지개', 'Rainbow')], ['neon', L('네온', 'Neon')], ['gold', L('골드', 'Gold')], ['leo', L('호피', 'Leopard')], ['heart', L('하트', 'Heart')], ['ice', L('얼음', 'Ice')]];
export const SOUNDS = [['', L('없음', 'None')], ['fanfare', L('팡파르', 'Fanfare')], ['arcade', L('오락실', 'Arcade')], ['harp', L('하프', 'Harp')], ['doom', L('두둥', 'Ta-dum')], ['laser', L('레이저', 'Laser')]];
const okIn = (l, k) => (l.some(([x]) => x === k) ? k : '');
export const cleanLook = (m) => ({ bd: okIn(BORDERS, m && m.bd), snd: okIn(SOUNDS, m && m.snd), plus: !!(m && m.plus) });
let mine = cleanLook(read(LOOK, {}));
export const myLook = () => (plus.on ? { bd: mine.bd, snd: mine.snd, plus: true } : { bd: '', snd: '', plus: false });
export const setLook = (o) => { mine = cleanLook({ ...mine, ...o }); save(LOOK, mine); for (const f of subs) f(plus); };

// ── 방 꾸미기: 색(테두리·아이콘)과 배경. 방 문서 theme {c, bg, v}, 사진 배경은 look/bg {img} ──
export const COLORS = ['', '#e2384d', '#e8590c', '#d6a400', '#2f9e44', '#1c7ed6', '#7048e8', '#d6336c', '#222222'];
export const BGS = [
  ['', '#ffffff'],
  ['sunset', 'linear-gradient(160deg,#ffd9a8,#ff9aa2 55%,#c48bd8)'],
  ['sky', 'linear-gradient(180deg,#a9d8ff,#eaf6ff)'],
  ['mint', 'linear-gradient(160deg,#c9f5e3,#a8dff0)'],
  ['lav', 'linear-gradient(160deg,#e6dcff,#ffd9ec)'],
  ['night', 'radial-gradient(circle at 20% 15%,#fff 0 1px,transparent 2px) 0 0/90px 90px,radial-gradient(circle at 70% 60%,#fff 0 1px,transparent 2px) 0 0/130px 130px,linear-gradient(180deg,#0c1445,#3a2a6b)'],
  ['dots', 'radial-gradient(circle,#f3a6bd 0 22%,transparent 24%) 0 0/34px 34px,#fff3f6'],
  ['check', 'conic-gradient(#e9f1e4 25%,#fff 0 50%,#e9f1e4 0 75%,#fff 0) 0 0/72px 72px'],
];
export const bgCss = (k) => (BGS.find(([x]) => x === k) || BGS[0])[1];
export function paintTheme(theme, img) {
  const s = document.body.style, t = theme || {}, c = COLORS.includes(t.c) ? t.c : '';
  for (const k of ['--line', '--ic']) c ? s.setProperty(k, c) : s.removeProperty(k);
  c ? s.setProperty('--ic-on', `color-mix(in srgb,${c} 70%,#000)`) : s.removeProperty('--ic-on');
  const photo = t.bg === 'img' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img || ''), bg = photo ? `center/cover no-repeat url("${img}")` : t.bg && t.bg !== 'img' ? bgCss(t.bg) : '';
  if (s.background !== bg && paintTheme.k !== bg) { paintTheme.k = bg; s.background = bg; }
  document.body.classList.toggle('themed', !!bg);
}

// ── 고정 방: uid 에서 만든 늘 같은 주소(앞이 my0: 랜덤 방 id 에는 0 이 안 나와 구별됨) ──
export async function myRoomId(uid) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`chill:${uid}`))), a = 'abcdefghjkmnpqrstuvwxyz23456789';
  return 'my0' + [...h.slice(0, 14)].map((x) => a[x % a.length]).join('');
}
export const isMine0 = (rid) => String(rid).startsWith('my0');

// ── 무료 하루 판 수(PAID 일 때만) ──
const today = () => new Date().toLocaleDateString('sv');
export function countPlay(game) { // 할 수 있으면 하나 세고 true
  if (!PAID || plus.on) return true;
  let d = read('chill.plays', {}); if (d.day !== today()) d = { day: today() };
  if ((d[game] || 0) >= LIMIT.plays) return false;
  d[game] = (d[game] || 0) + 1; save('chill.plays', d); return true;
}
