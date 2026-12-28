// 돌림판(2~10명): 방 사람 이름이 적힌 판이 5초 돌고 한 명이 걸린다(벌칙·심부름·순서 정하기). 걸린 사람은 호스트가 정하고 모두 같은 각도로 돈다.
import { esc, newId, live, humans, go, panel } from './kit.js';
import { sound } from '../sound.js';
export const SPIN = 5000;
const COL = ['#cc0000', '#f1c232', '#3d85c6', '#6aa84f', '#e69138', '#674ea7', '#45818e', '#a64d79', '#999999', '#b45f06'];
const pt = (a, r) => `${(100 + Math.sin(a) * r).toFixed(2)} ${(100 - Math.cos(a) * r).toFixed(2)}`;
export function wheelSVG(names) {
  const n = names.length, w = (2 * Math.PI) / n, fs = Math.min(15, 110 / Math.max(4, ...names.map((x) => [...x].length)), 190 / n);
  return `<div class="wh"><svg viewBox="0 0 200 200" aria-hidden="true"><g class="wh-r">${names.map((x, i) => `<path d="M100 100L${pt(i * w, 97)}A97 97 0 ${w > Math.PI ? 1 : 0} 1 ${pt((i + 1) * w, 97)}Z" fill="${COL[n > 10 && i === n - 1 && i % 10 === 0 ? 5 : i % 10]}" stroke="#fff" stroke-width="2"/><text transform="rotate(${(((i + 0.5) * w * 180) / Math.PI).toFixed(2)} 100 100) translate(100 ${100 - 88}) rotate(90)" dominant-baseline="central" font-size="${fs.toFixed(1)}">${esc(x)}</text>`).join('')}</g><circle cx="100" cy="100" r="12" fill="#fff" stroke="#434343" stroke-width="5"/></svg><i class="wh-p"></i></div>`;
}
// f(0~1) 때 각도로 돌린다. 칸이 바뀔 때마다 틱, 다 돌았으면 true
export function spin(el, n, who, jit, f) {
  const w = 360 / n, end = 360 * 7 - (who + 0.15 + jit * 0.7) * w, k = 1 - Math.pow(1 - Math.min(1, f), 3.2), a = end * k, c = Math.floor(a / w);
  el.style.transform = `rotate(${a.toFixed(2)}deg)`; if (el._c != null && el._c !== c && f < 1) sound.tick(false, false); el._c = c; return f >= 1;
}
export default {
  key: 'wheel', title: '돌림판', min: 2, max: 10, rules: '돌림판이 한 명을 골라요.',
  init(S, players, ctx) { Object.assign(S, { id: newId(), order: players, gone: [], who: Math.floor(ctx.rnd() * players.length), jit: ctx.rnd() }); go(S, 'spin', ctx, SPIN + 300); },
  input() {},
  tick(S, ctx) { if (S.over || ctx.now() < S.until) return false; S.ph = 'end'; S.over = { win: [S.order[S.who]], t: '당첨!' }; return true; },
  bot: () => null,
  leave(S, uid) { S.gone.push(uid); if (!humans(S).length || !live(S).length) S.over = { text: '끝!' }; },
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, ph: S.ph, left: S.until - ctx.now(), who: S.who, jit: S.jit }),
  status: () => '', badge: () => '',
  view: (s, priv, me, nm, ui, over) => panel(`${wheelSVG(s.order.map((u) => nm(u).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')))}<b class="pt-h">${over || s.ph === 'end' ? `${nm(s.order[s.who])} 당첨!` : '&nbsp;'}</b>`, 'wh-panel'),
};
