// 집 가기 창: '내 집으로 가기' / '남의 집으로 가기'(아이디로 찾기), 그리고 집 설정(아이디·소개·누가 올 수 있는지).
// 로비 버튼·공원의 초록 원(js/homepad.js)·내 집의 설정 버튼이 같이 쓴다. 저장·찾기는 who.js.
import { h } from '../panel.js';
import { VIS, BIO, profileOf, findHome, saveProfile, cleanId } from './who.js';

export const css = () => new Promise((ok) => { if (document.getElementById('homeCss')) return ok(); const l = document.createElement('link'); l.id = 'homeCss'; l.rel = 'stylesheet'; l.href = new URL('../../home.css', import.meta.url).href; l.onload = l.onerror = () => ok(); document.head.append(l); });
const ic = (d) => { const s = document.createElement('span'); s.className = 'hd-ic'; s.innerHTML = `<svg viewBox="0 0 24 24">${d}</svg>`; return s; };
const HOUSE = '<path d="M4 11.2 12 4l8 7.2V20H4z"/><path d="M9.8 20v-5.5h4.4V20"/>', FIND = '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>';

// 창 하나를 띄운다(바깥을 누르거나 Esc 로 닫힘). 떠 있는 동안 키는 창에만 간다
export function sheet(node, onClose) {
  const root = h('div', { class: 'hd-over' }, node); let open = true;
  const close = () => { if (!open) return; open = false; root.remove(); document.removeEventListener('keydown', onKey, true); onClose?.(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } if (e.key === 'Escape' || !root.contains(e.target)) e.stopPropagation(); };
  document.addEventListener('keydown', onKey, true);
  for (const k of ['keydown', 'keyup', 'pointermove', 'pointerup', 'wheel']) root.addEventListener(k, (e) => e.stopPropagation());
  root.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.target === root) { e.preventDefault(); close(); } });
  document.body.append(root); root.querySelector('[autofocus]')?.focus();
  return close;
}

// 집 설정. getRow() = 지금 내 집 문서, done(row) = 저장한 뒤
export function settingsForm({ store, me, look, row, done, back }) {
  const p = profileOf(row); let vis = p.vis;
  const id = h('input', { type: 'text', name: 'homeid', value: p.id, maxlength: 21, placeholder: '아이디', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': '아이디' });
  const bio = h('textarea', { maxlength: BIO, rows: 2, placeholder: '놀러 온 사람에게 보여 줄 한마디', 'aria-label': '소개' }); bio.value = p.bio;
  const say = h('p', { class: 'hd-note' }), msg = h('p', { class: 'hd-msg', role: 'status' }), seg = h('div', { class: 'hd-seg', role: 'radiogroup', 'aria-label': '누가 올 수 있나요' });
  const paint = () => { for (const b of seg.children) { b.classList.toggle('on', b.dataset.v === vis); b.setAttribute('aria-checked', String(b.dataset.v === vis)); } say.textContent = VIS.find((v) => v[0] === vis)?.[2] || ''; };
  seg.append(...VIS.map(([v, t]) => h('button', { type: 'button', role: 'radio', 'data-v': v, onclick: () => { vis = v; msg.textContent = ''; paint(); } }, t))); paint();
  const go = h('button', { type: 'submit', class: 'hd-go' }, '저장');
  return h('form', { class: 'hd-card', onsubmit: async (e) => {
    e.preventDefault(); if (go.disabled) return; go.disabled = true; msg.textContent = '';
    const r = await saveProfile(store, me, row, { id: id.value, bio: bio.value, vis, look: look() }); go.disabled = false;
    if (r.err) msg.textContent = r.err; else done(r.row);
  } },
  h('h2', {}, '집 설정'),
  h('label', { class: 'hd-in' }, h('b', {}, '@'), id),
  h('label', { class: 'hd-f' }, '소개', bio),
  h('div', { class: 'hd-f' }, '누가 놀러 올 수 있나요', seg, say),
  msg, h('div', { class: 'hd-r' }, h('button', { type: 'button', class: 'hd-b', onclick: back }, '취소'), go));
}

// 고르는 창. go(visit) = visit 이 없으면 내 집, 있으면 { uid, row }. 돌려주는 노드를 창에 넣는다
export function doorCard({ store, me, look, go }) {
  const root = h('div', { class: 'hd-door' }); let row = null, read = 0; // read: 0 읽는 중 · 1 읽음 · -1 못 읽음
  const mineAt = h('div', { class: 'hd-me' });
  const paintMe = () => { const p = profileOf(row); mineAt.replaceChildren(...(read === 1 ? [h('span', {}, p.id ? `내 아이디 @${p.id}` : '아직 아이디가 없어요'), h('button', { type: 'button', onclick: settings }, p.id ? '집 설정' : '아이디 만들기')] : [])); };
  const show = (n) => { root.replaceChildren(n); n.querySelector('[data-first]')?.focus(); };
  function pick() {
    paintMe();
    show(h('div', { class: 'hd-card' }, h('h2', {}, '어디로 갈까요?'),
      h('div', { class: 'hd-two' },
        h('button', { type: 'button', class: 'hd-pick', 'data-go': 'mine', onclick: () => go(null) }, ic(HOUSE), '내 집으로 가기'),
        h('button', { type: 'button', class: 'hd-pick', 'data-go': 'visit', onclick: search }, ic(FIND), '남의 집으로 가기')),
      mineAt));
  }
  function search() {
    const id = h('input', { type: 'text', name: 'visit', maxlength: 21, placeholder: '아이디', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': '아이디', 'data-first': true });
    const msg = h('p', { class: 'hd-msg', role: 'status' }), b = h('button', { type: 'submit', class: 'hd-go' }, '가기');
    show(h('form', { class: 'hd-card', onsubmit: async (e) => {
      e.preventDefault(); if (b.disabled || !cleanId(id.value)) return; b.disabled = true; b.textContent = '찾는 중'; msg.textContent = '';
      const r = await findHome(store, me, id.value); if (!root.isConnected) return; // 그사이 창을 닫았으면 가지 않는다
      b.disabled = false; b.textContent = '가기';
      if (r.err) { msg.textContent = r.err; id.select(); } else go(r.mine ? null : r);
    } }, h('h2', {}, '누구 집으로 갈까요?'), h('label', { class: 'hd-in' }, h('b', {}, '@'), id), msg, h('div', { class: 'hd-r' }, h('button', { type: 'button', class: 'hd-b', onclick: pick }, '뒤로'), b)));
  }
  function settings() { show(settingsForm({ store, me, look, row, back: pick, done: (r) => { row = r; pick(); } })); }
  pick();
  Promise.resolve(store.read('world_homes', me.uid)).then((r) => { row = r; read = 1; }, (e) => { console.warn('world home: mine', e?.code || e); read = -1; }).then(paintMe);
  return root;
}
