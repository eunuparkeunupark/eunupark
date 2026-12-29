// 첫 화면. 위 줄 로고 오른쪽 스위치 #sw 로 Online | Offline 을 바꾼다. 주소 # 으로 나눈다:
//   (없음)·#online = 로비(app.js 의 lobby), #offline = 만나서 노는 게임 목록 하나 + 코드로 들어가기,
//   #offline/<게임> = 폰 하나로 바로 하는 게임(onephone.js). 폰 하나·여러 개를 따로 고르지 않는다: 폰 하나로 되는 게임은 그 자리에서 열리고,
//   각자 폰이 필요한 게임(동물 파이브 등)은 누르면 QR·코드 방이 열린다. 둘 다 되는 게임은 폰 하나 쪽만 목록에 둔다(옛 주소 #one·#multi 도 받음).
// 각자 폰 방은 통화가 없는 방(?r=mp0+코드 5자, app.js 의 mp): QR·코드로 모여서 게임만 한다.
import { L } from './i18n.js';
import { $, esc, icon, roomId } from './util.js';
import { ONE, openOne } from './onephone.js';
import { GAMES, playable, MP_ORDER, mpLabel, genreBar, inGenre, countOf } from './games.js';
import { gameCard } from './thumbs.js';

export const MP = 'mp0'; // 0 은 보통 방 id(roomId)에 안 나오는 글자라 겹치지 않는다
export const isMp = (rid) => String(rid || '').startsWith(MP);
// 목록 순서: o = 폰 하나(ONE), m = 각자 폰(MP_ORDER)
const FIRST = ['race', 'rope', 'dub', 'iron', 'liar', 'yang', 'land', 'tele', 'bell', 'dance', 'speed', 'mafia', 'bomb', 'face', 'orange', 'stare', 'cham', 'mugung', 'yum', 'parts', 'dodge', 'draw', 'act', 'chosung', 'balance', 'ox', 'yut', 'bingo', 'yacht', 'davinci', 'ship', 'cards', 'wordchain', 'hunmin', 'finger', 'wheel', 'four', 'omok', 'chess'];
const GAMES_OFF = [...ONE.filter((g) => playable(g.key)).map((g) => ({ key: g.key, name: g.name, n: g.n, one: true })), ...MP_ORDER.filter((k) => !ONE.some((g) => g.key === k)).map((k) => ({ key: k, name: mpLabel(k), n: countOf(GAMES[k].min, GAMES[k].max) }))]
  .sort((a, b) => (FIRST.indexOf(a.key) + 1 || 99) - (FIRST.indexOf(b.key) + 1 || 99));
const go = (h) => { if (h) location.hash = h; else if (location.hash) { history.pushState(null, '', location.pathname); route(); } };
let route = () => {};


export function home(store, showLobby) {
  document.body.classList.add('in-lobby');
  $('grid').hidden = true;
  const box = $('home');
  let genre = 'all';
  let close = null; // 열린 One-Phone 게임 정리
  const sw = $('sw'); sw.onclick = (e) => { const b = e.target.closest('[data-h]'); if (b) go(b.dataset.h); };
  const list = store.offline ? GAMES_OFF.filter((g) => g.one) : GAMES_OFF; // 인터넷이 없으면 폰 하나로 하는 것만
  const back = $('bBack'); back.innerHTML = icon('back');
  const cur = () => location.hash.slice(1);
  back.onclick = () => go('offline');
  $('top').querySelector('.logo').onclick = () => go('');
  route = () => {
    if (close) { close(); close = null; }
    let [a, b] = cur().split('/');
    if (a === 'one' || a === 'multi') a = 'offline';
    if (a !== 'offline') a = '';
    if (b && !ONE.find((g) => g.key === b)) b = '';
    for (const x of sw.children) x.setAttribute('aria-pressed', x.dataset.h === a);
    back.hidden = !a || !b;
    box.hidden = !a;
    showLobby(!a);
    box.scrollTop = 0;
    if (!a) { box.innerHTML = ''; return; }
    if (b) { close = openOne(box, b); return; }
    box.innerHTML = `${store.offline ? '' : `<form class="mp-join"><input name="code" maxlength="5" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="${L('코드로 들어가기', 'Join with a code')}" aria-label="${L('코드', 'Code')}"><button>${L('들어가기', 'Join')}</button></form>`}${genreBar(list.map((g) => g.key), genre)}<div class="gcards">${list.filter((g) => inGenre(g.key, genre)).map((g) => gameCard(g.key, g.name, g.n, g.one ? `data-h="offline/${g.key}"` : `data-g="${g.key}"`)).join('')}</div>`;
  };
  box.addEventListener('click', (e) => {
    const gn = e.target.closest('[data-gn]'); if (gn) { genre = gn.dataset.gn; const code = box.querySelector('[name=code]')?.value; route(); const c = box.querySelector('[name=code]'); if (c) c.value = code; return; }
    const b = e.target.closest('.gc'); if (!b) return;
    if (b.dataset.h) go(b.dataset.h);
    else if (b.dataset.g) location.href = `${location.pathname}?r=${MP}${roomId(5)}&g=${b.dataset.g}`;
  });
  box.addEventListener('submit', async (e) => {
    const f = e.target.closest('.mp-join'); if (!f) return;
    e.preventDefault();
    const v = f.code.value.trim().toLowerCase(), btn = f.querySelector('button');
    btn.disabled = true;
    const ok = /^[a-z2-9]{5}$/.test(v) && await store.hasRoom(MP + v).catch(() => false);
    btn.disabled = false;
    if (ok) { location.href = `${location.pathname}?r=${MP}${v}`; return; }
    f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake'); f.code.select();
  });
  addEventListener('hashchange', () => route());
  addEventListener('popstate', () => route());
  window.__chill = { lobby: true, me: store.me };
  route();
}
