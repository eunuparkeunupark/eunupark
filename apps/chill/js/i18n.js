// Chill 의 언어. 공통 설정(프로필 → Settings, wae_lang 쿠키·계정)을 따르고, 고른 적이 없으면 기기 언어(한국어면 ko, 아니면 en).
// 화면 글자는 늘 L('한국어', 'English') 로 두 언어를 나란히 쓴다: 한 화면에 두 언어를 섞지 말 것(tests/unit/chill-lang.test.mjs 가 빠진 것을 잡는다).
// index.html 의 글자는 data-ko 속성에 한국어를 둔다(여기서 바꿔 넣음).
import { waeLangChoice, setWaeLangDefault, onWaeLang } from '../wae/wae-lang.js';

const guess = /^ko/i.test(navigator.language || '') ? 'ko' : 'en';
setWaeLangDefault(guess);
export const LANG = waeLangChoice() || guess;
export const KO = LANG === 'ko';
export const L = (ko, en) => (KO ? ko : en);
// 게임을 진행하는 사람(호스트)이 모두에게 보내는 말: 두 언어를 같이 실어 보내고 받는 쪽이 자기 언어로 고른다(games.js 의 recvPub 이 pick 을 부름)
export const B = (ko, en) => `\u0001${ko}\u0002${en}\u0003`;
export const pick = (v) => {
  if (typeof v === 'string') { let s = v; while (/\u0001[^\u0001-\u0003]*\u0002[^\u0001-\u0003]*\u0003/.test(s)) s = s.replace(/\u0001([^\u0001-\u0003]*)\u0002([^\u0001-\u0003]*)\u0003/g, (_, k, e) => L(k, e)); return s; }
  if (!v || typeof v !== 'object') return v;
  for (const k in v) v[k] = pick(v[k]);
  return v;
};

document.documentElement.lang = LANG;
if (KO) for (const el of document.querySelectorAll('[data-ko]')) {
  const v = el.dataset.ko;
  if (el.placeholder) el.placeholder = v;
  else if (el.hasAttribute('aria-label')) { el.setAttribute('aria-label', v); if (el.title) el.title = v; } else el.textContent = v;
}

// 설정이 바뀌면 새로 불러온다. 통화 중에는 끊기지 않게 두고, 로비로 나가면 바뀐 언어로 뜬다
let busy = false;
export const setBusy = (v) => { busy = v; };
const check = () => { const c = waeLangChoice(); if (c && c !== LANG && !busy) location.reload(); };
onWaeLang(check);
addEventListener('pageshow', check);
document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
