// Recommendation: 서버(/api/recs)가 고른 사람과 그 이유.
//   친구의 친구 · 자주 스친 사람 · 가족의 가족
import { h, avatarEl, toast } from './ui.js';

const reasonText = (r) => {
  if (r.kind === 'fof') return r.via ? `Spends time with ${r.via.name}` : 'Friend of a friend';
  if (r.kind === 'seen') return `Crossed paths on ${r.days} days`;
  if (r.kind === 'family') return r.via ? `${r.via.name}'s ${String(r.rel || 'relative').toLowerCase()}` : 'Family of your family';
  return '';
};

export async function viewRecs({ app, me, data, setMe }) {
  app.replaceChildren(h('div', { class: 'recs' }, h('p', { class: 'muted center' }, 'Loading…')));
  let recs;
  try { recs = await data.getRecs(); } catch (e) {
    const msg = e.status === 503 ? 'Recommendations need the Connect server to be set up.' : 'Could not load recommendations.';
    return app.replaceChildren(h('div', { class: 'recs' }, h('p', { class: 'empty' }, msg)));
  }
  const grid = h('div', { class: 'rec-grid' });
  const paint = () => grid.replaceChildren(...(recs.length ? recs.map((r) => h('article', { class: 'rec' },
    h('a', { class: 'rec-av', href: `#/u/${r.user.username}` }, avatarEl(r.user, 92)),
    h('a', { class: 'rec-name', href: `#/u/${r.user.username}` }, r.user.name),
    h('p', { class: 'rec-why' }, r.reason.kind === 'fof' && r.reason.via ? avatarEl(r.reason.via, 18) : null, reasonText(r.reason)),
    h('div', { class: 'rec-actions' },
      h('a', { class: 'btn sm', href: `#/u/${r.user.username}` }, 'View profile'),
      h('button', {
        class: 'btn sm secondary', type: 'button',
        onClick: async () => {
          try { me = await data.setPrefs({ recHide: [...me.recHide, r.user.id].slice(-200) }); setMe(me); } catch (e) { return toast(e.message); }
          recs = recs.filter((x) => x !== r); paint();
        },
      }, 'Hide'))))
    : [h('p', { class: 'empty' }, 'No suggestions yet. They come from the people you spend time with, people you keep crossing paths with, and your family.')]));
  paint();
  app.replaceChildren(h('div', { class: 'recs' }, grid));
}
