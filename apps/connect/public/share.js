// 프로필 공유 창: 누가 볼 수 있는 링크인지 고르고 복사·공유. Everyone 은 그냥 주소, Friends·Close friends 는 열쇠(?k=)가 붙어
// 그 링크를 연 회원이 내 친구/친한 친구가 된다(/api/link). 남의 프로필은 그냥 주소만.
import { h, icon, toast } from './ui.js';
import { visIcon } from './vis.js';

const WHO = [
  ['anyone', 'Everyone', 'Opens your profile. People see only what they’re allowed to.'],
  ['friends', 'Friends', 'Anyone signed in who opens this link becomes your friend and sees your Friends posts.'],
  ['close', 'Close friends', 'Anyone signed in who opens this link becomes your close friend and sees your Friends and Close friends posts.'],
];
const profileUrl = (user, k) => `${location.origin}/#/u/${encodeURIComponent(user.username)}${k ? `?k=${k}` : ''}`;

export function openShare(user, { self, data, openModal, errText }) {
  let who = 'anyone'; let url = profileUrl(user);
  const keys = {}; // 이 창에서 받은 열쇠
  const box = h('input', { class: 'share-url', readonly: true, 'aria-label': 'Link', onFocus: (e) => e.target.select() });
  const hint = h('p', { class: 'share-hint', 'aria-live': 'polite' });
  const copy = h('button', { class: 'btn', type: 'button', onClick: async () => {
    try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch { box.focus(); box.select(); toast('Copy the link above'); }
  } }, icon('link'), 'Copy link');
  const send = navigator.share && h('button', { class: 'btn secondary', type: 'button', onClick: () => {
    navigator.share({ title: `${user.name} · Connect`, url }).catch((e) => { if (e.name !== 'AbortError') toast(errText(e)); });
  } }, icon('share'), 'Share');
  const reset = h('button', { class: 'link-btn', type: 'button', onClick: () => pick(who, true) }, 'Reset link');
  const rows = WHO.map(([v, label]) => h('button', { type: 'button', role: 'radio', class: 'vis-row', 'data-v': v, onClick: () => pick(v) },
    visIcon(v), h('span', {}, h('b', {}, label)), h('i', { class: 'vis-dot' })));

  const paint = (busy, err = '') => {
    rows.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === who)));
    box.value = url || ''; box.placeholder = busy ? 'Making a link…' : '';
    copy.disabled = !url; if (send) send.disabled = !url; reset.disabled = !!busy;
    reset.hidden = who === 'anyone' || !!err;
    hint.textContent = err || (self ? WHO.find(([v]) => v === who)[2] : '');
  };
  let turn = 0;
  // 열쇠는 고를 때 받아 둔다: 복사·공유는 누른 그 순간에 해야 브라우저가 막지 않는다
  async function pick(v, again = false) {
    const t = ++turn; who = v;
    if (v === 'anyone' || (keys[v] && !again)) { url = profileUrl(user, keys[v]); return paint(); }
    url = null; paint(true);
    try {
      keys[v] = await data.linkKey(v, again);
      if (t !== turn) return;
      url = profileUrl(user, keys[v]); paint();
      if (again) toast('New link made. The old one no longer works.');
    } catch (e) { if (t === turn) paint(false, errText(e)); }
  }
  paint();
  openModal(h('div', { class: 'share-box' }, h('h2', {}, self ? 'Share profile' : `Share ${user.name}`),
    self && h('div', { class: 'vis-list', role: 'radiogroup', 'aria-label': 'Who can see' }, rows),
    box, self && hint, h('div', { class: 'share-btns' }, copy, send), self && reset));
  copy.focus();
}
