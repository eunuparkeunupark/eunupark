// OX 퀴즈(js/games/ox.js) 화면(받은 디자인): 위 큰 문제 판, 아래 O·X 두 칸. 고른 사람의 캠이 그 칸 안으로 들어가고(한 명이면 칸 가득, 여럿이면 나눠서),
// 아직 안 고른 사람·탈락한 사람은 아래 작은 줄. 정답 공개: 문제 판 초록 + 흰 글자, 맞은 칸 초록·틀린 칸 빨강, O·X 아이콘 검정,
// 틀린 사람 캠은 불이 붙어 타고 그을린 채 남음. 캠 노드는 사람마다 한 번 만들어 옮기기만 한다(영상이 다시 시작되지 않게).
import { L } from './i18n.js';
import { esc, initial } from './util.js';
import { sound } from './sound.js';

let A = null; // { call, games, me, nameOf, photoOf, streamOf }
export function initOx(o) { A = o; }

const ring = (cls) => `<svg class="ox-svg ${cls}" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="41" class="w"/><circle cx="60" cy="60" r="41" class="c"/></svg>`;
const cross = (cls) => `<svg class="ox-svg ${cls}" viewBox="0 0 120 120" aria-hidden="true"><path d="M22 22 98 98M98 22 22 98" class="w"/><path d="M22 22 98 98M98 22 22 98" class="c"/></svg>`;
const node = document.createElement('div');
node.className = 'ox';
node.innerHTML = `<div class="ox-q"><span class="ox-n"></span><b class="ox-t"></b><span class="ox-sec"></span></div>
  <div class="ox-cols"><div class="ox-col o" data-a="pick" data-v="1"><span class="ox-ic">${ring('o')}</span><div class="ox-list"></div></div><div class="ox-col x" data-a="pick" data-v="0"><span class="ox-ic">${cross('x')}</span><div class="ox-list"></div></div></div>
  <div class="ox-wait"></div><div class="ox-foot"></div><div class="ox-end"></div>`;
const qN = node.querySelector('.ox-n'), qT = node.querySelector('.ox-t'), qS = node.querySelector('.ox-sec');
const cols = [...node.querySelectorAll('.ox-col')], lists = cols.map((c) => c.querySelector('.ox-list'));
const wait = node.querySelector('.ox-wait'), foot = node.querySelector('.ox-foot'), endEl = node.querySelector('.ox-end');
let pend = null; // 내가 방금 누른 쪽(호스트 답이 오기 전에 바로 옮겨 보이게)
node.addEventListener('click', (e) => { const c = e.target.closest('.ox-col'); if (c && cur && cur.ph === 'q' && cur.alive.includes(A?.me.uid)) pend = { r: cur.round, v: +c.dataset.v }; });

const tiles = new Map(); // uid → { el, video, src, k }
function tileOf(u, p) {
  let t = tiles.get(u);
  if (!t) {
    const el = document.createElement('div'); el.className = 'ox-tile';
    el.innerHTML = '<video autoplay playsinline muted></video><span class="ox-av"></span><b class="ox-nm"></b><i class="ox-fire"><i></i><i></i><i></i><i></i><i></i><i></i></i>';
    t = { el, video: el.querySelector('video'), src: null, k: '' };
    tiles.set(u, t);
  }
  const bot = String(u).startsWith('bot:'), name = p.names?.[u] || A.nameOf(u), ph = bot ? '' : A.photoOf(u);
  const k = name + '|' + ph;
  if (t.k !== k) {
    t.k = k;
    t.el.querySelector('.ox-nm').textContent = name;
    t.el.querySelector('.ox-av').innerHTML = ph ? `<img src="${esc(ph)}" alt="" referrerpolicy="no-referrer">` : esc(bot ? 'B' : initial(name));
  }
  const s = bot ? null : A.streamOf(u);
  if (t.src !== s) { t.src = s; t.video.srcObject = s; }
  t.el.classList.toggle('vid', !!s);
  t.video.classList.toggle('mirror', u === A.me.uid);
  return t;
}
// 자리 맞추기: 순서까지 같으면 건드리지 않음(옮기면 영상이 멈춰서 다시 재생)
function place(box, us, p) {
  const want = us.map((u) => tileOf(u, p).el);
  if (want.length === box.children.length && want.every((el, i) => box.children[i] === el)) return;
  want.forEach((el, i) => { if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null); });
  while (box.children.length > want.length) box.lastChild.remove();
  for (const u of us) { const t = tiles.get(u); if (t.src) t.video.play().catch(() => {}); }
}

let cur = null, key = '', burnt = '';
export function mount(root, p) {
  const s = p && p.game === 'ox' && p.s ? p.s : null;
  cur = s;
  const slot = root && root.querySelector('.ox-slot');
  if (slot && node.parentNode !== slot) slot.appendChild(node);
  if (!s || !A) { if (!s) for (const [, t] of tiles) { t.video.srcObject = null; t.src = null; } return; }
  const me = A.me.uid, isOver = p.phase === 'over' || s.ph === 'end', rev = s.ph === 'reveal';
  node.classList.toggle('rev', rev); node.classList.toggle('over', isOver);
  if (isOver) {
    const rank = s.order.slice().sort((a, b) => (s.alive.includes(b) - s.alive.includes(a)) || ((s.right[b] || 0) - (s.right[a] || 0)));
    const nm = (u) => esc(p.names?.[u] || A.nameOf(u));
    const h = `<div class="dr-top"><div class="dr-w"><b>${L('최종 결과', 'Final results')}</b></div></div><div class="dr-card dr-rank">${rank.map((u, i) => `<div${s.alive.includes(u) ? ' class="win"' : ''}><span>${i + 1}</span><b>${nm(u)}</b><i>${s.alive.includes(u) ? L('생존', 'Survived') : `${s.right[u] || 0}`}</i></div>`).join('')}</div>`;
    if (endEl.innerHTML !== h) endEl.innerHTML = h;
    for (const l of lists) place(l, [], p);
    place(wait, [], p);
    return;
  }
  endEl.innerHTML = '';
  // 고른 쪽: 호스트 공개 값 + 방금 누른 내 쪽
  const picks = { ...s.picks };
  if (pend && pend.r === s.round && s.ph === 'q') picks[me] = pend.v; else pend = null;
  const inCol = (v) => s.order.filter((u) => (s.alive.includes(u) || s.burn.includes(u)) && picks[u] === v);
  const side = [inCol(1), inCol(0)];
  const rest = s.order.filter((u) => !side[0].includes(u) && !side[1].includes(u));
  side.forEach((us, i) => { place(lists[i], us, p); lists[i].classList.toggle('two', us.length > 3); lists[i].style.setProperty('--n', us.length); });
  place(wait, rest, p);
  for (const u of s.order) {
    const t = tiles.get(u); if (!t) continue;
    t.el.classList.toggle('burn', rev && s.burn.includes(u));
    t.el.classList.toggle('ash', s.dead.includes(u) && !(rev && s.burn.includes(u)));
    t.el.classList.toggle('undec', s.ph === 'q' && s.alive.includes(u) && !(u in picks));
  }
  wait.classList.toggle('on', rest.length > 0);
  const canPick = s.ph === 'q' && s.alive.includes(me);
  cols.forEach((c, i) => {
    c.classList.toggle('ok', rev && s.ans === (i ? 0 : 1));
    c.classList.toggle('bad', rev && s.ans !== (i ? 0 : 1));
    c.classList.toggle('can', canPick);
    c.classList.toggle('mine', canPick && picks[me] === (i ? 0 : 1));
  });
  const k = [s.round, s.ph, s.until, s.burn.join(), s.saved].join('|');
  if (k !== key) {
    key = k;
    qN.textContent = `${s.n}/${s.total}`;
    qT.textContent = s.q;
    qS.innerHTML = s.ph === 'q' ? `<span data-until="${s.until}"></span>` : '';
    const nm = (u) => p.names?.[u] || A.nameOf(u);
    foot.innerHTML = !rev ? (s.alive.includes(me) ? '' : L('<span class="ox-gray">탈락했어요. 구경하면서 같이 맞혀 보세요</span>', '<span class="ox-gray">You\'re out. Watch and play along</span>'))
      : `<span>${s.burn.length ? `<b>${esc(s.burn.map(nm).join(', '))}</b> ${L('틀려서 불에 타버림', 'got it wrong and got burned')}` : s.saved ? L('모두 틀려서 아무도 탈락하지 않았어요', 'Everyone was wrong, so no one is out') : L('모두 맞혔어요', 'Everyone got it right')}</span><span class="ox-note">${esc(s.note || '')}</span>`;
  }
  // 공개 순간 소리(한 번)
  if (rev && burnt !== s.round) {
    burnt = s.round;
    if (s.burn.length) sound.fire(); else sound.ok();
  }
  qS.classList.toggle('hurry', s.ph === 'q' && s.until - Date.now() < 3500);
}
