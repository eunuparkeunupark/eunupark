// Lists: 아는 사람(함께 10분 이상)을 함께 보낸 시간순으로. 프로필 안의 보기: 내 것은 Public 토글과 함께, 남의 것은 공개했을 때.
import { h, avatarEl, fmtSpent, levelOf, switchEl, timeAgo } from './ui.js';

function rowEl(r) {
  const lv = levelOf(r.secs);
  return h('a', { class: 'list-row', href: `#/u/${r.user.username}` },
    h('span', { class: 'list-av' }, avatarEl(r.user, 72)),
    h('span', { class: 'list-text' },
      h('b', {}, r.user.name),
      h('span', { class: 'list-spent' }, `Spent ${fmtSpent(r.secs)} together`),
      h('small', {}, [`${r.days} ${r.days === 1 ? 'day' : 'days'}`, r.last ? `last seen ${timeAgo(r.last)}` : null].filter(Boolean).join(' · '))),
    h('span', { class: `level lv-${lv.toLowerCase()}`, title: 'Closeness' }, lv));
}

/** 목록 본문(검색 + 줄). rows = data.getList() 결과 */
export function listBody(rows, { empty }) {
  const box = h('div', { class: 'list-rows' });
  const search = h('input', { type: 'search', class: 'list-search', placeholder: 'Search', 'aria-label': 'Search people', autocomplete: 'off' });
  const paint = () => {
    const q = search.value.trim().toLowerCase();
    const shown = q ? rows.filter((r) => r.user.name.toLowerCase().includes(q) || r.user.username.includes(q)) : rows;
    box.replaceChildren(...(shown.length ? shown.map(rowEl) : [h('p', { class: 'empty' }, q ? 'No match' : empty)]));
  };
  search.addEventListener('input', paint);
  paint();
  return h('div', { class: 'list-body' }, rows.length > 8 ? search : null, box);
}

/** 내 프로필의 Lists: Public 토글 + 목록 */
export function ownLists(rows, { me, data, setMe }) {
  const note = h('small', { class: 'muted' });
  const paint = (on) => { note.textContent = on ? 'Shown on your profile' : 'Only you can see this'; };
  const toggle = switchEl('Public', me.listPublic, async (on) => { setMe(await data.setPrefs({ listPublic: on })); paint(on); });
  paint(me.listPublic);
  return h('div', { class: 'lists in-profile' }, h('div', { class: 'lists-top' }, toggle, note),
    listBody(rows, { empty: 'No one yet. People you spend 10 minutes with show up here.' }));
}
