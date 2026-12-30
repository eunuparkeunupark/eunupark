// 공개범위 다섯 단계 고르기. 프로필(기본값)·글쓰기·글 카드가 같이 쓴다. 실제로 막는 것은 규칙(diaryCanSee).
import { h, icon } from './ui.js';

export const VIS = [
  ['anyone', 'Anyone', 'No sign-in needed'],
  ['members', 'Members', 'Anyone signed in'],
  ['friends', 'Friends', 'People you added as friends'],
  ['close', 'Close friends', 'Friends you starred'],
  ['only', 'Only me', ''],
];
export const visLabel = (v) => (VIS.find(([k]) => k === v) || VIS[0])[1];
export const visIcon = (v) => icon(`v_${VIS.some(([k]) => k === v) ? v : 'anyone'}`);

/**
 * 세로로 늘어선 다섯 줄. profile 을 주면 맨 위에 "프로필과 같게"(값 null)가 붙는다.
 * onPick(v) 는 누를 때마다. 돌려주는 것 { el, value, set(v) }
 */
export function visList({ value, profile, onPick }) {
  let cur = value;
  const rows = [...(profile ? [[null, 'Same as profile', visLabel(profile), profile]] : []), ...VIS];
  const btns = rows.map(([v, label, sub, ic]) => h('button', { type: 'button', role: 'radio', class: 'vis-row', 'data-v': v || 'profile', onClick: () => { set(v); onPick?.(v); } },
    visIcon(ic || v), h('span', {}, h('b', {}, label), sub && h('small', {}, sub)), h('i', { class: 'vis-dot' })));
  const set = (v) => { cur = v; btns.forEach((b, i) => b.setAttribute('aria-checked', String(rows[i][0] === v))); };
  set(value);
  return { el: h('div', { class: 'vis-list', role: 'radiogroup', 'aria-label': 'Who can see' }, btns), get value() { return cur; }, set };
}

/** 글쓰기의 작은 버튼 + 펼치는 목록. value null = 프로필과 같게 */
export function visPicker({ value, profile }) {
  const btn = h('button', { type: 'button', class: 'vis-pick', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
  const paint = () => {
    const v = list.value || profile;
    btn.replaceChildren(visIcon(v), h('span', {}, visLabel(v)), icon('down'));
    btn.setAttribute('aria-label', `Who can see this post: ${visLabel(v)}`);
  };
  const show = (on) => { menu.hidden = !on; btn.setAttribute('aria-expanded', String(on)); };
  const list = visList({ value, profile, onPick: () => { paint(); show(false); btn.focus(); } });
  const menu = h('div', { class: 'menu vis-menu', hidden: true }, list.el);
  btn.addEventListener('click', (e) => { e.stopPropagation(); show(menu.hidden); }); // 화면을 누르면 app.js 가 열린 .menu 를 모두 닫는다
  const el = h('div', { class: 'vis-wrap' }, btn, menu);
  const away = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !el.contains(e.target)) show(false); };
  document.addEventListener('pointerdown', away); document.addEventListener('keydown', away);
  paint();
  return { el, get value() { return list.value; }, destroy() { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', away); } };
}
