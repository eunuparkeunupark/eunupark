// 게임 고르기 목록(게임 탭·각자 폰·Offline 이 같이 씀): 찾기 칸 + 장르 줄 + 카드. 하트를 누르면 즐겨찾기 = 늘 맨 위(이 기기에 저장).
import { L } from './i18n.js';
import { icon, esc } from './util.js';
import { genreBar, inGenre } from './games.js';
import { gameCard } from './thumbs.js';
import { find } from './gamesearch.js';

const KEY = 'chill.fav';
const read = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return new Set(Array.isArray(a) ? a.filter((x) => typeof x === 'string').slice(0, 200) : []); } catch { return new Set(); } };
let fav = read();
addEventListener('storage', (e) => { if (e.key === KEY) fav = read(); });
const isFav = (k) => fav.has(k);
function toggle(k) { if (!fav.delete(k)) fav.add(k); try { localStorage.setItem(KEY, JSON.stringify([...fav])); } catch {} }

// list(): [{ key, name, n, attr }], extra: 장르 줄 오른쪽에 붙일 HTML
export function picker(list) {
  let q = '', genre = 'all';
  const one = (g) => gameCard(g.key, g.name, g.n, g.attr, isFav(g.key));
  const cards = () => {
    const all = list(), r = q.trim() ? find(q, all, isFav) : all.filter((g) => inGenre(g.key, genre)).sort((a, b) => isFav(b.key) - isFav(a.key));
    return r.map(one).join('') || `<p class="gs-no">${L('찾는 게임이 없어요', 'No games found')}</p>`;
  };
  return {
    html: (extra = '') => `<div class="gs">${icon('search')}<input name="gameq" type="text" inputmode="search" enterkeyhint="search" maxlength="40" autocomplete="off" autocorrect="off" spellcheck="false" value="${esc(q)}" placeholder="${L('게임 찾기', 'Search games')}" aria-label="${L('게임 찾기', 'Search games')}"><button type="button" class="gs-x" aria-label="${L('지우기', 'Clear')}">${icon('close')}</button></div><div class="gn-row${q.trim() ? ' off' : ''}">${genreBar(list().map((g) => g.key), genre)}${extra}</div><div class="gcards">${cards()}</div>`,
    clear() { q = ''; },
    // 누르기: 처리했으면 true. draw() 는 목록을 다시 그리는 함수
    click(e, root, draw) {
      const h = e.target.closest('[data-fav]'), g = e.target.closest('[data-gn]'), x = e.target.closest('.gs-x');
      if (h) {
        const old = new Map([...root.querySelectorAll('.gc-w')].map((el) => [el.dataset.k, el.getBoundingClientRect()])); const k = h.dataset.fav;
        toggle(k); draw(); glide(root, old);
        root.querySelector(`[data-fav="${k}"]`)?.animate?.([{ scale: 1 }, { scale: 1.45 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
        return true;
      }
      if (g) { genre = g.dataset.gn; q = ''; const i = root.querySelector('[name=gameq]'); if (i) i.value = ''; draw(); return true; }
      if (x) { q = ''; const i = root.querySelector('[name=gameq]'); if (i) { i.value = ''; i.focus(); } this.fill(root); return true; }
      return false;
    },
    // 치는 동안에는 카드만 바꾼다(입력칸을 다시 그리면 한글 조합이 끊김)
    input(e, root) { if (e.target.name !== 'gameq') return false; q = e.target.value; this.fill(root); return true; },
    fill(root) { const b = root.querySelector('.gcards'); if (b) b.innerHTML = cards(); root.querySelector('.gn-row')?.classList.toggle('off', !!q.trim()); },
  };
}
// 자리가 바뀐 카드는 옛 자리에서 미끄러져 온다
function glide(root, old) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  for (const el of root.querySelectorAll('.gc-w')) { const a = old.get(el.dataset.k), b = el.getBoundingClientRect(); if (!a || (Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1)) continue; el.animate?.([{ transform: `translate(${a.left - b.left}px,${a.top - b.top}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
}
