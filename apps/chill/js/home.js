// 첫 화면과 Offline(만나서 노는) 화면들. 주소 # 으로 나눈다:
//   (없음) = Online | Offline, #online = 로비(app.js 의 lobby), #offline = 게임 목록 하나 + 코드로 들어가기,
//   #offline/<게임> = 폰 하나로 바로 하는 게임(onephone.js). 폰 하나·여러 개를 따로 고르지 않는다: 폰 하나로 되는 게임은 그 자리에서 열리고,
//   각자 폰이 필요한 게임(할리갈리 등)은 누르면 QR·코드 방이 열린다. 둘 다 되는 게임은 폰 하나 쪽만 목록에 둔다(옛 주소 #one·#multi 도 받음).
// 각자 폰 방은 통화가 없는 방(?r=mp0+코드 5자, app.js 의 mp): QR·코드로 모여서 게임만 한다.
import { $, esc, icon, roomId } from './util.js';
import { ONE, openOne } from './onephone.js';
import { MP_ORDER, mpLabel } from './games.js';

export const MP = 'mp0'; // 0 은 보통 방 id(roomId)에 안 나오는 글자라 겹치지 않는다
export const isMp = (rid) => String(rid || '').startsWith(MP);
const PARENT = { online: '', offline: '' };
// 목록 순서: o = 폰 하나(ONE), m = 각자 폰(MP_ORDER)
const FIRST = ['liar', 'yang', 'bell', 'dance', 'speed', 'mafia', 'bomb', 'draw', 'act', 'chosung', 'balance', 'ox', 'face', 'cards', 'wordchain', 'finger', 'omok', 'chess'];
const GAMES_OFF = [...ONE.map((g) => ({ key: g.key, name: g.name, one: true })), ...MP_ORDER.filter((k) => !ONE.some((g) => g.key === k)).map((k) => ({ key: k, name: mpLabel(k) }))]
  .sort((a, b) => (FIRST.indexOf(a.key) + 1 || 99) - (FIRST.indexOf(b.key) + 1 || 99));
const go = (h) => { if (h) location.hash = h; else { history.pushState(null, '', location.pathname); route(); } };
let route = () => {};

const card = (label, attr) => `<button class="hc" ${attr}><b>${label}</b></button>`;
const listHTML = (items) => `<div class="hgrid list">${items}</div>`;

export function home(store, showLobby) {
  document.body.classList.add('in-lobby');
  $('grid').hidden = true;
  const box = $('home');
  let close = null; // 열린 One-Phone 게임 정리
  const back = $('bBack'); back.innerHTML = icon('back');
  const cur = () => location.hash.slice(1);
  back.onclick = () => go(cur().includes('/') ? 'offline' : '');
  $('top').querySelector('.logo').onclick = () => go('');
  route = () => {
    if (close) { close(); close = null; }
    let [a, b] = cur().split('/');
    if (a === 'one' || a === 'multi') a = 'offline';
    if (!(a in PARENT)) a = '';
    if (b && !ONE.find((g) => g.key === b)) b = '';
    back.hidden = !a;
    box.hidden = a === 'online';
    showLobby(a === 'online');
    box.className = `home${!a ? ' mid' : ''}`;
    box.scrollTop = 0;
    if (a === 'online') { box.innerHTML = ''; return; }
    if (b) { close = openOne(box, b); return; }
    if (!a) box.innerHTML = `<div class="hgrid">${card('Online', 'data-h="online"')}${card('Offline', 'data-h="offline"')}</div>`;
    else box.innerHTML = `<form class="mp-join"><input name="code" maxlength="5" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="코드로 들어가기" aria-label="코드"><button>Join</button></form>${listHTML(GAMES_OFF.map((g) => card(esc(g.name), g.one ? `data-h="offline/${g.key}"` : `data-g="${g.key}"`)).join(''))}`;
  };
  box.addEventListener('click', (e) => {
    const b = e.target.closest('.hc'); if (!b) return;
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
