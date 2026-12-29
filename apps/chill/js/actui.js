// 몸으로 말해요(js/games/act.js) 화면: 무대 패널 안 큰 캠(설명하는 사람)·위 줄(단어/빈칸·주제·남은 초)·
// 아래 줄(맞히는 사람 = 정답 입력칸)·캠 위 안내(단어 고르기·정답 공개·최종 점수). 뭘 그렸게?의 dr- 스타일을 같이 쓴다.
// 노드는 한 번 만들어 옮겨 붙이기만 한다(영상이 다시 시작되거나 입력 중인 글자가 날아가지 않게).
// 설명하는 동안: 그 사람 목소리를 받는 쪽에서 끄고(p.el.muted), 설명하는 사람 캠이 꺼져 있으면 차례가 올 때 한 번 켠다.
import { L } from './i18n.js';
import { esc } from './util.js';

let A = null; // { call, games, me, nameOf, streamOf, toast }
export function initAct(o) { A = o; }

const SEND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>';
const node = document.createElement('div');
node.className = 'dr-box ac-box';
node.innerHTML = `<div class="dr-top"><div class="dr-w"></div><b class="dr-sec"></b></div>
  <div class="dr-cv ac-cv"><video autoplay playsinline muted></video><div class="ac-off"></div><div class="ac-hush">${L('말하지 않고 몸으로만', 'No talking, body only')}</div><div class="dr-over"></div></div>
  <div class="dr-bot"><form class="dr-form" hidden><input class="dr-in" maxlength="30" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" placeholder="${L('정답 입력', 'Type your guess')}"><button class="dr-go" aria-label="${L('보내기', 'Send')}">${SEND}</button></form></div>`;
const vid = node.querySelector('video'), off = node.querySelector('.ac-off'), hush = node.querySelector('.ac-hush');
const top = node.querySelector('.dr-w'), sec = node.querySelector('.dr-sec'), over = node.querySelector('.dr-over');
const form = node.querySelector('.dr-form'), inp = node.querySelector('.dr-in');

function submit() {
  const v = inp.value.trim(); if (!v || !A) return;
  A.games.send({ a: 'guess', v }); inp.value = '';
}
form.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); submit(); });
inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!e.isComposing && e.keyCode !== 229) submit(); } });

export function actView() { return '<div class="g-panel g-p-draw g-p-act"><div class="ac-slot"></div></div>'; }

// 설명하는 사람 목소리 끄기: 받는 쪽 audio 요소만(다시 연결돼도 매번 맞춤)
let hushed = null;
function hushVoice(u) {
  if (!A) return;
  for (const p of A.call.peers.values()) if (p.el) { const m = p.uid === u; if (p.el.muted !== m) p.el.muted = m; }
  hushed = u;
}

let mode = '', camRound = '';
export function mount(root, p) {
  const s = p && (p.game === 'act' || p.game === 'shout') && p.s ? p.s : null;
  const playing = !!s && p.phase === 'play' && s.ph === 'act';
  if (s) hush.textContent = p.game === 'shout' ? L('크게 외치세요! 소리는 안 들려요', "Shout it out! They can't hear you") : L('말하지 않고 몸으로만', 'No talking, body only');
  // 목소리: 설명 중이면 그 사람만 끔, 아니면 다시 켬(게임 탭이 아니어도)
  const want = playing && s.cur !== A?.me.uid ? s.cur : null;
  if (want !== hushed || want) hushVoice(want);
  const slot = root && root.querySelector('.ac-slot');
  if (slot && node.parentNode !== slot) slot.appendChild(node);
  if (!s || !A) { mode = ''; if (vid.srcObject) vid.srcObject = null; return; }
  const me = A.me.uid, priv = A.games.st.priv || {}, mine = s.cur === me, isOver = p.phase === 'over' || s.ph === 'end';
  const nm = (u) => esc(p.names?.[u] || A.nameOf(u));
  // 내 차례면 캠을 한 번 켜 줌
  if (!A.mp && mine && !isOver && (s.ph === 'choose' || s.ph === 'act') && camRound !== s.round) {
    camRound = s.round;
    if (!A.call.S.cam) A.call.toggleCam().then((ok) => { if (!ok) A.toast(L('카메라를 켤 수 없어요', "Can't turn on the camera")); });
  }
  // 큰 캠: 설명하는 사람(끝나면 비움)
  const st = !isOver && s.cur ? A.streamOf(s.cur) : null;
  if (vid.srcObject !== st) { vid.srcObject = st; if (st) vid.play().catch(() => {}); }
  vid.classList.toggle('me', mine);
  off.hidden = !!st || isOver || (A.mp && s.ph !== 'act');
  off.innerHTML = s.cur ? `<b>${nm(s.cur)}</b><span>${A.mp ? (mine ? L('말하지 말고 몸으로만 설명하세요', 'Act it out without talking') : L('님을 보세요', 'Watch them')) : L('캠이 꺼져 있어요', 'Camera is off')}</span>` : '';
  hush.hidden = !(playing && mine);
  const actNow = !isOver && s.ph === 'act';
  form.hidden = !(actNow && !mine);
  const got = s.got.includes(me);
  inp.disabled = got; inp.placeholder = got ? L('정답! 다른 사람을 기다려요', 'Correct! Waiting for the others') : L('정답 입력', 'Type your guess');
  if (got && document.activeElement === inp) inp.blur();
  const k = [s.round, s.ph, isOver, mine, s.mask, s.word, (priv.opts || []).join(), priv.word || ''].join('|');
  if (k === mode) return;
  mode = k;
  sec.innerHTML = isOver || s.ph === 'reveal' ? '' : `<span data-until="${s.until}"></span>`;
  if (isOver) top.innerHTML = L('<b>최종 점수</b>', '<b>Final score</b>');
  else if (s.ph === 'act') top.innerHTML = mine ? `<b>${esc(priv.word || '')}</b><span class="dr-tp">${esc(s.topic || '')}</span>` : `<b class="dr-mask">${[...s.mask].map((c) => (c === ' ' ? '<i class="sp"></i>' : `<i>${c === '_' ? '' : esc(c)}</i>`)).join('')}</b><span class="dr-tp">${esc(s.topic || '')}</span>`;
  else top.innerHTML = `<span class="dr-n">${s.n}/${s.total}</span>`;
  if (isOver) {
    const rank = s.order.slice().sort((a, b) => (s.scores[b] || 0) - (s.scores[a] || 0)), best = s.scores[rank[0]] || 0;
    over.innerHTML = `<div class="dr-card dr-rank">${rank.map((u, i) => `<div${best > 0 && (s.scores[u] || 0) === best ? ' class="win"' : ''}><span>${i + 1}</span><b>${nm(u)}</b><i>${s.scores[u] || 0}</i></div>`).join('')}</div>`;
  } else if (s.ph === 'choose') {
    over.innerHTML = mine && priv.opts
      ? `<div class="dr-card"><span class="dr-k">${L(`${p.game === 'shout' ? L('외칠', 'to shout') : L('설명할', 'to act out')} 단어를 골라 주세요`, `Pick a word ${p.game === 'shout' ? L('외칠', 'to shout') : L('설명할', 'to act out')}`)}</span><div class="dr-opts">${priv.opts.map((w, i) => `<button class="dr-opt" data-a="word" data-v="${i}">${esc(w)}</button>`).join('')}</div></div>`
      : `<div class="dr-card"><b class="dr-big">${nm(s.cur)}</b><span class="dr-k">${L('단어 고르는 중', 'Picking a word')}</span></div>`;
  } else if (s.ph === 'reveal') {
    over.innerHTML = `<div class="dr-card"><span class="dr-k">${L('정답', 'Answer')}</span><b class="dr-big">${esc(s.word || '')}</b><span class="dr-k">${s.got.length ? s.got.map(nm).join(', ') : L('아무도 못 맞혔어요', 'No one got it')}</span></div>`;
  } else over.innerHTML = '';
  over.classList.toggle('on', !!over.innerHTML);
}
