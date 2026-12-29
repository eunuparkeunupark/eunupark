// 동물 파이브 카드의 동물 얼굴 넷(고양이·강아지·소·돼지). EP World 책상 게임의 고양이 카드처럼 납작한 둥근 얼굴 + 동그란 검은 눈 + 도톰한 주둥이.
// 색도 모양(귀·뿔·코)도 달라 멀리서도 구별된다. 썸네일(js/thumbs.js)도 같이 쓴다.
import { L } from '../i18n.js';
const eyes = (x = 40, y = -8, r = 13) => [-1, 1].map((s) => `<circle cx="${s * x}" cy="${y}" r="${r}" fill="#16181d"/><circle cx="${s * x - r * 0.3}" cy="${y - r * 0.35}" r="${r * 0.32}" fill="#fff"/>`).join('');
const both = (f) => f(-1) + f(1);
const ART = [
  // 고양이: 주황, 뾰족한 귀, 흰 OO 주둥이
  both((s) => `<path d="M${s * 94} -22L${s * 80} -118Q${s * 76} -126 ${s * 68} -120L${s * 14} -84Z" fill="#e69138"/><path d="M${s * 76} -58L${s * 71} -98L${s * 42} -76Z" fill="#f7c9a0"/>`)
  + `<circle r="98" fill="#e69138"/><path d="M0 -97V-62M-24 -93L-20 -66M24 -93L20 -66" stroke="#b9661a" stroke-width="10" stroke-linecap="round"/>${eyes()}${both((s) => `<circle cx="${s * 19}" cy="38" r="23" fill="#fff"/>`)}<path d="M-10 17H10L0 29Z" fill="#d9587a"/>`,
  // 강아지: 갈색, 늘어진 귀, 큰 검은 코, 혀
  `<circle r="96" fill="#b98253"/><path d="M-30 -92Q0 -104 30 -92Q22 -20 0 -14Q-22 -20 -30 -92Z" fill="#f6e6d2"/>${both((s) => `<path d="M${s * 52} -88Q${s * 118} -92 ${s * 116} -10Q${s * 114} 50 ${s * 86} 44Q${s * 66} 36 ${s * 70} -20Q${s * 68} -60 ${s * 52} -88Z" fill="#6f4526"/>`)}${eyes(38)}<path d="M-13 58H13V76Q13 90 0 90Q-13 90 -13 76Z" fill="#ef6b7d"/><ellipse cy="38" rx="42" ry="30" fill="#f6e6d2"/><ellipse cy="22" rx="18" ry="13" fill="#16181d"/><path d="M0 34V50M-20 48Q-9 60 0 50Q9 60 20 48" fill="none" stroke="#16181d" stroke-width="5" stroke-linecap="round"/>`,
  // 소: 흰 얼굴에 검은 얼룩, 뿔, 분홍 주둥이
  both((s) => `<path d="M${s * 34} -84Q${s * 40} -122 ${s * 70} -120Q${s * 60} -104 ${s * 64} -72Z" fill="#e2c48d"/><ellipse cx="${s * 102}" cy="-42" rx="32" ry="17" transform="rotate(${s * -18} ${s * 102} -42)" fill="#2f3035"/>`)
  + `<circle r="94" fill="#fff" stroke="#2f3035" stroke-width="7"/><path d="M12 -92Q92 -84 90 -4Q62 26 32 6Q4 -22 12 -92Z" fill="#2f3035"/><circle cx="40" cy="-10" r="19" fill="#fff"/>${eyes(40, -10)}<ellipse cy="46" rx="60" ry="38" fill="#f4a9b8"/>${both((s) => `<ellipse cx="${s * 22}" cy="42" rx="8" ry="11" fill="#a4536a"/>`)}`,
  // 돼지: 분홍, 접힌 귀, 큰 코
  `<circle r="97" fill="#f58fa9"/>${both((s) => `<path d="M${s * 28} -88Q${s * 62} -128 ${s * 96} -104Q${s * 104} -66 ${s * 78} -42Q${s * 58} -58 ${s * 28} -88Z" fill="#d9607f"/>`)}${eyes(46, -10)}${both((s) => `<circle cx="${s * 68}" cy="28" r="14" fill="#ee6c8c"/>`)}<ellipse cy="32" rx="38" ry="28" fill="#fbc4d1"/>${both((s) => `<ellipse cx="${s * 14}" cy="32" rx="7" ry="12" fill="#b7405f"/>`)}<path d="M-16 72Q0 84 16 72" fill="none" stroke="#b7405f" stroke-width="6" stroke-linecap="round"/>`,
];
export const NAMES = [L('고양이', 'Cat'), L('강아지', 'Dog'), L('소', 'Cow'), L('돼지', 'Pig')];
export const animal = (k, x, y, r) => `<g transform="translate(${x} ${y}) scale(${r / 100})">${ART[k]}</g>`;
// 카드 안 자리(가로 200·세로 300)
const SPOTS = { 1: [[100, 152]], 2: [[64, 86], [136, 214]], 3: [[56, 66], [100, 152], [144, 238]], 4: [[56, 82], [144, 82], [56, 222], [144, 222]], 5: [[54, 62], [146, 62], [100, 152], [54, 242], [146, 242]] };
const SIZE = { 1: 56, 2: 45, 3: 38, 4: 36, 5: 35 };
export const spots = (k, n) => SPOTS[n].map(([x, y]) => animal(k, x, y, SIZE[n])).join('');
