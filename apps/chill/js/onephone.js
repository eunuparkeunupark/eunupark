// One-Phone: 만나서 폰 하나를 돌려 가며 하는 게임들. 서버·통화를 쓰지 않고 이 화면 안에서만 돈다.
// 게임마다 (R) => void. R = { show(html, {누름: 함수}), later(ms, f), every(ms, f), setup(...), ... }(아래 openOne).
// 버튼은 data-a="<이름>" data-v="<값>" → show 에 준 함수가 받는다. 화면을 떠나면 타이머를 모두 지운다.
// 이름은 이 브라우저 localStorage chill.one.names 에만 기억한다.
import { L } from './i18n.js';
import { esc } from './util.js';
import { sound } from './sound.js';
import { LIAR_TOPICS } from './games/liar-words.js';
import { QUESTIONS } from './games/balance.js';
import { chosung } from './games/chosung.js';
import { TOPICS as BOMB, BOMB_SVG } from './games/bomb.js';
import { wheelSVG, spin } from './games/wheel.js';

const NAMES = 'chill.one.names';
const rnd = (n) => Math.floor(Math.random() * n);
const any = (a) => a[rnd(a.length)];
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = rnd(i + 1); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch {} };
const topicOf = (name) => LIAR_TOPICS.find((t) => t.name === name) || any(LIAR_TOPICS);
const btn = (label, a, cls = '', v = '') => `<button class="g-btn ${cls || 'again'}" data-a="${a}" data-v="${esc(v)}">${label}</button>`;
const acts = (...b) => `<div class="g-end">${b.join('')}</div>`;
const names = (R, list, a, sel) => `<div class="op-names">${list.map((i) => `<button class="lr-chip${sel === i ? ' sel' : ''}" data-a="${a}" data-v="${i}">${esc(R.nm(i))}</button>`).join('')}</div>`;
const rankHTML = (rows) => { // rows: [이름, 점수]
  const r = rows.slice().sort((a, b) => b[1] - a[1]), best = r[0][1];
  return `<div class="dr-card dr-rank op-rank">${r.map(([n, s], i) => `<div${best > 0 && s === best ? ' class="win"' : ''}><span>${i + 1}</span><b>${esc(n)}</b><i>${s}</i></div>`).join('')}</div>`;
};

// n = 게임 카드에 보이는 인원수(각 게임의 R.setup 과 맞출 것, 스피드 퀴즈는 두 명씩 2~6팀)
export const ONE = [
  { key: 'liar', name: L('라이어게임', 'Liar Game'), n: '3-12', run: liar },
  { key: 'yang', name: L('내 게 뭘까?', 'What Am I?'), n: '2-10', run: yang },
  { key: 'speed', name: L('스피드 퀴즈', 'Speed Quiz'), n: '4-12', run: speed },
  { key: 'bomb', name: L('폭탄 돌리기', 'Pass the Bomb'), n: '2-10', run: bomb },
  { key: 'mafia', name: L('마피아', 'Mafia'), n: '4-12', run: mafia },
  { key: 'chosung', name: L('초성퀴즈', 'Initials Quiz'), n: '2-10', run: chosungQuiz },
  { key: 'balance', name: L('밸런스 게임', 'Would You Rather'), n: '2-12', run: balance },
  { key: 'finger', name: L('손가락 뽑기', 'Finger Picker'), n: '2-10', run: finger },
  { key: 'wheel', name: L('돌림판', 'Wheel'), n: '2-10', run: wheel },
];

export function openOne(root, key) {
  const g = ONE.find((x) => x.key === key);
  const ts = new Set(); let on = {}, dead = false, wake = null;
  const box = document.createElement('div'); box.className = 'op'; root.replaceChildren(box);
  // 하는 동안 화면이 꺼지지 않게(안 되는 브라우저는 그냥)
  const lock = async () => { try { if (!dead && !document.hidden) wake = await navigator.wakeLock.request('screen'); if (dead) wake.release(); } catch {} };
  lock(); document.addEventListener('visibilitychange', lock);
  const saved = (() => { try { const a = JSON.parse(localStorage.getItem(NAMES) || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch { return []; } })();
  const R = {
    box, names: saved, n: 0,
    nm: (i) => (R.names[i] || '').trim() || L(`${i + 1}번`, `Player ${i + 1}`),
    all: () => Array.from({ length: R.n }, (_, i) => i),
    show(html, handlers = {}, cls = '') { on = handlers; box.className = `op ${cls}`; box.innerHTML = html; root.scrollTop = 0; },
    later(ms, f) { const t = setTimeout(() => { ts.delete(t); f(); }, ms); ts.add(t); return t; },
    every(ms, f) { const t = setInterval(f, ms); ts.add(t); return t; },
    stop(t) { clearTimeout(t); clearInterval(t); ts.delete(t); },
    clear() { for (const t of ts) { clearTimeout(t); clearInterval(t); } ts.clear(); },
    // 준비 화면: 주제(topic) · 사람 수(min~max, named 면 이름 칸) · 고르기 opts [{ k, name, list: [[값, 글자]] }]
    setup({ min, max, def, named = true, topic = false, unit = L('명', ' players'), opts = [] }, start) {
      const st = R.last || { topic: '', n: Math.max(min, Math.min(max, def || min)), ...Object.fromEntries(opts.map((o) => [o.k, o.list[0][0]])) };
      R.last = st;
      const draw = () => {
        R.n = st.n;
        R.show(`<h2 class="op-t">${esc(g.name)}</h2><div class="lr-panel op-set">
          ${topic ? `<div class="lr-chips">${['', ...LIAR_TOPICS.map((t) => t.name)].map((t) => `<button class="lr-chip${st.topic === t ? ' sel' : ''}" data-a="topic" data-v="${esc(t)}">${t ? esc(t) : L('랜덤', 'Random')}</button>`).join('')}</div><div class="lr-line"></div>` : ''}
          ${max ? `<div class="op-step"><button data-a="n" data-v="-1" aria-label="${L('줄이기', 'Less')}" ${st.n <= min ? 'disabled' : ''}>−</button><b>${st.n}<small>${unit}</small></b><button data-a="n" data-v="1" aria-label="${L('늘리기', 'More')}" ${st.n >= max ? 'disabled' : ''}>+</button></div>` : ''}
          ${max && named ? `<div class="op-in">${R.all().map((i) => `<input data-i="${i}" maxlength="10" autocomplete="off" placeholder="${L(`${i + 1}번`, `Player ${i + 1}`)}" value="${esc(R.names[i] || '')}" aria-label="${L(`${i + 1}번 이름`, `Name ${i + 1}`)}">`).join('')}</div>` : ''}
          ${opts.map((o) => `<div class="op-opt"><span>${o.name}</span><div>${o.list.map(([v, t]) => `<button class="lr-chip${st[o.k] === v ? ' sel' : ''}" data-a="opt" data-k="${o.k}" data-v="${v}">${t}</button>`).join('')}</div></div>`).join('')}
        </div>${acts(btn(L('시작', 'Start'), 'go'))}`, {
          topic: (v) => { st.topic = v; draw(); },
          n: (v) => { st.n = Math.max(min, Math.min(max, st.n + +v)); draw(); },
          opt: (v, b) => { const o = opts.find((x) => x.k === b.dataset.k); st[o.k] = o.list.find(([x]) => String(x) === v)[0]; draw(); },
          go: () => { R.n = st.n; start(st); },
        });
      };
      draw();
    },
    // 폰 넘기기: 이름을 크게 보여 주고, 그 사람이 누르면 f
    pass(i, note, f, label = L('보기', 'Look')) { R.show(`<div class="lr-panel op-mid"><span class="lr-k">${note}</span><b class="op-big">${esc(R.nm(i))}</b></div>${acts(btn(label, 'ok'))}`, { ok: f }); },
    again: () => { R.clear(); g.run(R); },
  };
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && on[b.dataset.a]) on[b.dataset.a](b.dataset.v, b); });
  box.addEventListener('input', (e) => { const i = e.target.dataset.i; if (i == null) return; R.names[+i] = e.target.value; for (let k = 0; k < R.names.length; k++) R.names[k] ??= ''; try { localStorage.setItem(NAMES, JSON.stringify(R.names)); } catch {} });
  g.run(R);
  return () => { dead = true; R.clear(); on = {}; document.removeEventListener('visibilitychange', lock); try { wake && wake.release(); } catch {} box.remove(); };
}
const END = (R) => acts(btn(L('다시', 'Again'), 'again'));
const endOn = (R) => ({ again: () => R.again() });

// ── 라이어게임: 한 명씩 단어 보기 → 말로 설명 → 하나 둘 셋에 가리키기 → 공개 ──
function liar(R) {
  R.setup({ min: 3, max: 12, def: 4, topic: true, opts: [{ k: 'mode', name: L('라이어는', 'The liar gets'), list: [['none', L('단어 없음', 'No word')], ['other', L('다른 단어', 'A different word')]] }] }, (o) => {
    const tp = topicOf(o.topic), [word, fake] = shuffle(tp.words), who = rnd(R.n);
    const deal = (i) => {
      if (i >= R.n) { talk(); return; }
      R.pass(i, L('폰을 받아 혼자만 보세요', 'Take the phone and look alone'), () => {
        const no = i === who && o.mode === 'none';
        R.show(`<div class="lr-panel lr-word"><div class="lr-tp">${esc(tp.name)}</div><div class="lr-w">${no ? L('라이어', 'Liar') : esc(i === who ? fake : word)}</div></div>${acts(btn(L('다 봤어요', 'Got it'), 'ok'))}`, { ok: () => deal(i + 1) });
      });
    };
    const talk = () => { const f = rnd(R.n); R.show(`<div class="lr-panel op-mid"><span class="lr-k">${esc(tp.name)}</span><b class="op-big">${esc(R.nm(f))}</b><span class="op-note">${L('부터 돌아가며 한 마디씩 설명해요', 'goes first. Take turns giving one clue each')}</span></div>${acts(btn(L('투표', 'Vote'), 'vote'))}`, { vote: () => vote(null) }); };
    const vote = (sel) => R.show(`<div class="lr-panel op-mid"><b class="op-h">${L('하나, 둘, 셋!', 'One, two, three!')}</b><span class="op-note">${L('라이어 같은 사람을 동시에 가리키고, 가장 많이 받은 사람을 누르세요', 'Point at the liar together, then tap whoever got the most votes')}</span>${names(R, R.all(), 'pick', sel)}</div>${sel == null ? '' : acts(btn(L('공개', 'Reveal'), 'ok'))}`, {
      pick: (v) => vote(+v), ok: () => { if (sel === who && o.mode === 'none') guess(); else end(sel !== who); },
    });
    const guess = () => R.show(`<div class="lr-panel op-mid"><span class="lr-k">${L('라이어', 'Liar')}</span><b class="op-big mf-red">${esc(R.nm(who))}</b><span class="op-note">${L('마지막 기회! 단어를 말해 보세요', 'Last chance! Say the word')}</span></div>${acts(btn(L('단어 보기', 'Show the word'), 'ok'))}`, {
      ok: () => R.show(`<div class="lr-panel op-mid"><span class="lr-k">${L('단어', 'Word')}</span><b class="op-big">${esc(word)}</b><span class="op-note">${L('라이어가 맞혔나요?', 'Did the liar get it?')}</span></div>${acts(btn(L('맞혔어요', 'Correct'), 'y'), btn(L('틀렸어요', 'Wrong'), 'n', 'stop'))}`, { y: () => end(true), n: () => end(false) }),
    });
    const end = (win) => { sound.ok(); R.show(`<div class="lr-panel op-mid"><b class="op-h">${win ? L('라이어 승리!', 'The liar wins!') : L('라이어를 잡았어요!', 'You caught the liar!')}</b><b class="op-big mf-red">${esc(R.nm(who))}</b><div class="lr-words"><span><i>${L('단어', 'Word')}</i><b>${esc(word)}</b></span>${o.mode === 'other' ? `<span><i>${L('라이어 단어', "Liar's word")}</i><b>${esc(fake)}</b></span>` : ''}</div></div>${END(R)}`, endOn(R)); };
    deal(0);
  });
}

// ── 내 게 뭘까?: 차례인 사람이 폰을 이마에 대면 남들만 단어를 본다. 질문 하나 하고 다음 사람. 자기 단어를 먼저 맞히면 1등 ──
function yang(R) {
  R.setup({ min: 2, max: 10, def: 4, topic: true }, (o) => {
    let pool = []; const word = R.all().map(() => { if (!pool.length) pool = shuffle(topicOf(o.topic).words); return pool.pop(); });
    const done = [];
    const turn = (i) => {
      if (done.length >= R.n - 1) { end(); return; }
      while (done.includes(i)) i = (i + 1) % R.n;
      R.pass(i, L('화면을 보지 말고 이마에 대세요', "Don't look. Hold it to your forehead"), () => {
        let c = 3; R.show(`<div class="op-count"><b>${c}</b></div>`);
        const t = R.every(800, () => {
          if (--c > 0) { R.box.querySelector('b').textContent = c; sound.tick(true, false); return; }
          R.stop(t); sound.ok(); buzz(60);
          R.show(`<button class="op-word" data-a="hide"><b style="--l:${[...word[i]].length}">${esc(word[i])}</b><span>${L('질문이 끝나면 화면을 누르세요', 'Tap the screen when you are done asking')}</span></button>`, { hide: () => ask(i) }, 'full');
        });
      }, L('시작', 'Start'));
    };
    const ask = (i) => R.show(`<div class="lr-panel op-mid"><b class="op-big">${esc(R.nm(i))}</b><span class="op-note">${L('자기 단어를 맞혔나요?', 'Did they guess their word?')}</span></div>${acts(btn(L('맞혔어요', 'Correct'), 'y'), btn(L('다음 사람', 'Next player'), 'n', 'other'))}`, {
      y: () => { done.push(i); sound.ok(); turn((i + 1) % R.n); }, n: () => turn((i + 1) % R.n),
    });
    const end = () => {
      const order = [...done, ...R.all().filter((i) => !done.includes(i))];
      R.show(`<div class="lr-panel op-mid"><b class="op-h">${L(`${esc(R.nm(order[order.length - 1]))} 꼴찌!`, `${esc(R.nm(order[order.length - 1]))} comes last!`)}</b><div class="dr-card dr-rank op-rank">${order.map((i, k) => `<div${k ? '' : ' class="win"'}><span>${k + 1}</span><b>${esc(R.nm(i))}</b><i>${esc(word[i])}</i></div>`).join('')}</div></div>${END(R)}`, endOn(R));
    };
    turn(rnd(R.n));
  });
}

// ── 스피드 퀴즈: 팀마다 정해진 시간 동안 한 사람이 단어를 설명하고 팀이 맞힌다 ──
function speed(R) {
  R.setup({ min: 2, max: 6, def: 2, named: false, unit: L('팀', ' teams'), topic: true, opts: [{ k: 'sec', name: L('시간', 'Time'), list: [[60, L('60초', '60s')], [90, L('90초', '90s')], [120, L('120초', '120s')]] }] }, (o) => {
    const score = R.all().map(() => 0); let pool = [];
    const draw = () => { if (!pool.length) pool = shuffle(o.topic ? topicOf(o.topic).words : LIAR_TOPICS.flatMap((t) => t.words)); return pool.pop(); };
    const team = (i) => {
      if (i >= R.n) { R.show(`<div class="lr-panel op-mid"><b class="op-h">${L('최종 점수', 'Final score')}</b>${rankHTML(score.map((s, k) => [L(`${k + 1}팀`, `Team ${k + 1}`), s]))}</div>${END(R)}`, endOn(R)); return; }
      R.show(`<div class="lr-panel op-mid"><b class="op-big">${L(`${i + 1}팀`, `Team ${i + 1}`)}</b><span class="op-note">${L('한 사람만 화면을 보고 설명해요. 단어를 말하면 안 돼요', "One person looks and explains. Don't say the word")}</span></div>${acts(btn(L('시작', 'Start'), 'ok'))}`, { ok: () => play(i) });
    };
    const play = (i) => {
      const until = Date.now() + o.sec * 1000; let w = draw(), last = 0;
      const t = R.every(100, () => {
        const left = Math.ceil((until - Date.now()) / 1000), el = R.box.querySelector('.op-sec');
        if (left !== last) { last = left; if (el) el.textContent = Math.max(0, left); if (left <= 5 && left > 0) sound.tick(true, true); }
        if (left > 0) return;
        R.stop(t); sound.out(); buzz(300);
        R.show(`<div class="lr-panel op-mid"><span class="lr-k">${L(`${i + 1}팀`, `Team ${i + 1}`)}</span><b class="op-big">${L(`${score[i]}점`, `${score[i]} pts`)}</b></div>${acts(btn(i + 1 < R.n ? L('다음 팀', 'Next team') : L('결과', 'Results'), 'ok'))}`, { ok: () => team(i + 1) });
      });
      const word = () => R.show(`<div class="op-bar"><b>${L(`${score[i]}점`, `${score[i]} pts`)}</b><b class="op-sec">${last || o.sec}</b></div><div class="lr-panel op-mid"><b class="op-big">${esc(w)}</b></div>${acts(btn(L('통과', 'Pass'), 'pass', 'other'), btn(L('정답', 'Answer'), 'ok'))}`, {
        ok: () => { score[i]++; sound.ok(); w = draw(); word(); }, pass: () => { w = draw(); word(); },
      });
      word();
    };
    team(0);
  });
}

// ── 폭탄 돌리기: 주제에 맞는 말을 하고 넘긴다. 언제 터질지 모르고 똑딱 소리가 점점 빨라진다 ──
function bomb(R) {
  R.show(`<h2 class="op-t">${L('폭탄 돌리기', 'Pass the Bomb')}</h2><div class="lr-panel op-mid"><div class="op-bomb">${BOMB_SVG}</div><span class="op-note">${L('주제에 맞는 말을 하고 옆 사람에게 넘기세요. 터질 때 들고 있으면 져요', 'Say something that fits the topic and pass it on. Hold it when it blows and you lose')}</span></div>${acts(btn(L('시작', 'Start'), 'ok'))}`, { ok: () => {
    const t0 = Date.now(), len = 18000 + rnd(32000); let next = 0, hi = false, n = 0;
    R.show(`<div class="lr-panel op-mid op-tap"><span class="lr-k">${esc(L('한 명씩 말하고 넘기기', 'Say one, then pass'))}</span><b class="op-big">${esc(any(BOMB))}</b><div class="op-bomb on">${BOMB_SVG}</div></div>`);
    const t = R.every(40, () => {
      const el = Date.now() - t0;
      if (el >= len) {
        R.stop(t); sound.fire(); sound.out(); buzz([400, 80, 400]);
        R.show(`<div class="op-boom"><b>${L('펑!', 'Boom!')}</b><span>${L('지금 들고 있는 사람이 졌어요', 'Whoever is holding it loses')}</span></div>${END(R)}`, endOn(R), 'boom'); return;
      }
      if (el < next) return;
      const k = el / len; next = el + 900 - 720 * k * k; hi = !hi; n++;
      sound.tick(hi, k > 0.75); const b = R.box.querySelector('.op-bomb'); if (b) b.style.transform = `scale(${n % 2 ? 1.06 : 1})`;
    });
  } });
}

// ── 마피아: 사회자 없이. 밤마다 살아 있는 모두가 폰을 돌려 한 번씩 고르므로(시민도) 누가 역할인지 티가 안 난다 ──
const ROLE = { m: L('마피아', 'Mafia'), d: L('의사', 'Doctor'), p: L('경찰', 'Police'), c: L('시민', 'Citizen') };
function mafia(R) {
  R.setup({ min: 4, max: 12, def: 6 }, () => {
    const k = R.n <= 5 ? 1 : R.n <= 8 ? 2 : 3;
    const role = shuffle([...Array(k).fill('m'), 'd', ...(R.n >= 5 ? ['p'] : []), ...Array(R.n).fill('c')].slice(0, R.n));
    const dead = new Set(), alive = () => R.all().filter((i) => !dead.has(i));
    const mates = (i) => R.all().filter((j) => j !== i && role[j] === 'm').map((j) => esc(R.nm(j))).join(', ');
    const deal = (i) => {
      if (i >= R.n) { night(1); return; }
      R.pass(i, L('폰을 받아 혼자만 보세요', 'Take the phone and look alone'), () => R.show(`<div class="lr-panel op-mid"><span class="lr-k">${L('나는', 'You are')}</span><b class="op-big">${ROLE[role[i]]}</b>${role[i] === 'm' && mates(i) ? `<span class="op-note">${L(`같은 편: ${mates(i)}`, `Your team: ${mates(i)}`)}</span>` : ''}</div>${acts(btn(L('다 봤어요', 'Got it'), 'ok'))}`, { ok: () => deal(i + 1) }));
    };
    const night = (n) => {
      const hit = [], who = alive(); let save = null;
      const step = (x) => {
        if (x >= who.length) { morning(n, hit, save); return; }
        const i = who[x], r = role[i];
        R.pass(i, L(`${n}번째 밤 · 혼자만 보세요`, `Night ${n} · look alone`), () => {
          const list = who.filter((j) => (r === 'm' ? role[j] !== 'm' : r === 'd' ? true : j !== i));
          const q = { m: L('누구를 없앨까요?', 'Who do you want to take out?'), d: L('누구를 살릴까요?', 'Who do you want to save?'), p: L('누구를 조사할까요?', 'Who do you want to check?'), c: L('누가 마피아 같아요?', 'Who seems like mafia?') }[r];
          const pick = (sel) => R.show(`<div class="lr-panel op-mid"><span class="lr-k">${ROLE[r]}</span><b class="op-h">${q}</b>${names(R, list, 'pick', sel)}</div>${sel == null ? '' : acts(btn(L('확인', 'OK'), 'ok'))}`, {
            pick: (v) => pick(+v),
            ok: () => {
              if (r === 'm') hit.push(sel); if (r === 'd') save = sel;
              if (r !== 'p') { step(x + 1); return; }
              R.show(`<div class="lr-panel op-mid"><b class="op-big">${esc(R.nm(sel))}</b><b class="op-h${role[sel] === 'm' ? ' mf-red' : ''}">${role[sel] === 'm' ? L('마피아예요', 'Is mafia') : L('마피아가 아니에요', 'Is not mafia')}</b></div>${acts(btn(L('다 봤어요', 'Got it'), 'ok'))}`, { ok: () => step(x + 1) });
            },
          });
          pick(null);
        });
      };
      step(0);
    };
    const morning = (n, hit, save) => {
      // 마피아끼리 다르게 골랐으면 많이 고른 쪽(같으면 나중에 고른 쪽)
      const cnt = (v) => hit.filter((h) => h === v).length;
      const t = hit.reduce((a, b) => (a == null || cnt(b) >= cnt(a) ? b : a), null), out = t != null && t !== save ? t : null;
      if (out != null) dead.add(out);
      sound.bell();
      R.show(`<div class="lr-panel op-mid"><span class="lr-k">${L('아침이 됐어요. 폰을 가운데에 두세요', 'Morning. Put the phone in the middle')}</span>${out == null ? L('<b class="op-h">아무도 죽지 않았어요</b>', '<b class="op-h">No one died</b>') : `<b class="op-big">${esc(R.nm(out))}</b><b class="op-h">${L('밤사이 죽었어요', 'died last night')}</b>`}</div>${acts(btn(over() ? L('결과', 'Results') : L('토론하고 투표', 'Talk and vote'), 'ok'))}`, { ok: () => (over() ? end() : vote(n, null)) });
    };
    const vote = (n, sel) => R.show(`<div class="lr-panel op-mid"><b class="op-h">${L('하나, 둘, 셋!', 'One, two, three!')}</b><span class="op-note">${L('가장 많이 받은 사람을 누르세요', 'Tap whoever got the most votes')}</span>${names(R, alive(), 'pick', sel)}</div>${acts(btn(L('아무도 안 죽임', 'No one'), 'skip', 'other'), ...(sel == null ? [] : [btn(L('처형', 'Vote out'), 'ok', 'stop')]))}`, {
      pick: (v) => vote(n, +v), skip: () => night(n + 1),
      ok: () => { dead.add(sel); R.show(`<div class="lr-panel op-mid"><b class="op-big">${esc(R.nm(sel))}</b><b class="op-h${role[sel] === 'm' ? ' mf-red' : ''}">${role[sel] === 'm' ? L('마피아였어요', 'Was mafia') : L('마피아가 아니었어요', 'Was not mafia')}</b></div>${acts(btn(over() ? L('결과', 'Results') : L('밤으로', 'To night'), 'ok'))}`, { ok: () => (over() ? end() : night(n + 1)) }); },
    });
    const left = () => alive().filter((i) => role[i] === 'm').length;
    const over = () => left() === 0 || left() * 2 >= alive().length;
    const end = () => R.show(`<div class="lr-panel op-mid"><b class="op-big${left() ? ' mf-red' : ''}">${left() ? L('마피아 승리!', 'Mafia wins!') : L('시민 승리!', 'Citizens win!')}</b><div class="lr-tally">${R.all().map((i) => `<span${role[i] === 'm' ? ' class="on"' : ''}>${esc(R.nm(i))} ${ROLE[role[i]]}</span>`).join('')}</div></div>${END(R)}`, endOn(R));
    deal(0);
  });
}

// ── 초성퀴즈: 폰을 가운데 두고 먼저 말한 사람 이름을 누른다. 10문제 ──
function chosungQuiz(R) {
  R.setup({ min: 2, max: 10, def: 4, topic: true }, (o) => {
    const score = R.all().map(() => 0), used = new Set();
    const next = (n) => {
      if (n > 10) { R.show(`<div class="lr-panel op-mid"><b class="op-h">${L('최종 점수', 'Final score')}</b>${rankHTML(R.all().map((i) => [R.nm(i), score[i]]))}</div>${END(R)}`, endOn(R)); return; }
      let tp, w; do { tp = topicOf(o.topic); w = any(tp.words); } while (used.has(w) || [...w].length < 2); used.add(w);
      const cs = [...chosung(w)], open = new Set(); const hide = shuffle([...w].map((c, i) => i).filter((i) => cs[i] !== w[i]));
      const letters = (all) => `<div class="cs-l">${[...w].map((c, i) => (c === ' ' ? '<i class="sp"></i>' : `<i class="${open.has(i) && !all ? 'open' : ''}">${esc(all || open.has(i) ? c : cs[i])}</i>`)).join('')}</div>`;
      const q = () => R.show(`<div class="op-bar"><b>${n}/10</b></div><div class="lr-panel op-mid"><span class="lr-k">${esc(tp.name)}</span>${letters(false)}<span class="op-note">${L('먼저 맞힌 사람을 누르세요', 'Tap whoever got it first')}</span>${names(R, R.all(), 'got')}</div>${acts(...(open.size < hide.length - 1 ? [btn(L('힌트', 'Hint'), 'hint', 'other')] : []), btn(L('정답 보기', 'Show answer'), 'none', 'other'))}`, {
        hint: () => { open.add(hide[open.size]); q(); }, none: () => ans(null), got: (v) => ans(+v),
      });
      const ans = (i) => { if (i != null) { score[i]++; sound.ok(); } R.show(`<div class="op-bar"><b>${n}/10</b></div><div class="lr-panel op-mid op-ok"><span class="lr-k">${esc(tp.name)}</span>${letters(true)}<b class="op-h">${i == null ? L('아무도 못 맞혔어요', 'No one got it') : `${esc(R.nm(i))} +1`}</b></div>${acts(btn(n < 10 ? L('다음', 'Next') : L('결과', 'Results'), 'ok'))}`, { ok: () => next(n + 1) }); };
      q();
    };
    next(1);
  });
}

// ── 밸런스 게임: 폰을 돌리며 몰래 하나씩 고르고, 다 고르면 비율 공개(시간 제한·점수 없음, 질문이 다 떨어질 때까지) ──
function balance(R) {
  R.setup({ min: 2, max: 12, def: 4, named: false }, () => {
    const qs = shuffle(QUESTIONS);
    const ask = (q) => {
      if (q >= qs.length) { R.show(`<div class="lr-panel op-mid"><b class="op-big">${L('끝!', 'Time!')}</b></div>${END(R)}`, endOn(R)); return; }
      const v = [0, 0], side = (k, rev) => { const p = Math.round((v[k] / R.n) * 100); return rev ? `<div class="bl-opt rev${v[k] > v[1 - k] ? ' maj' : ''}"><b>${esc(qs[q][k])}</b><span class="bl-pct">${p}%</span><i class="bl-bar" style="--p:${p}%"></i></div>` : `<button class="bl-opt" data-a="pick" data-v="${k}"><b>${esc(qs[q][k])}</b></button>`; };
      const draw = () => {
        const n = v[0] + v[1], rev = n >= R.n;
        R.show(`<div class="op-bar"><b>${q + 1}</b><b>${rev ? '' : L(`${n + 1}번째 사람`, `Person ${n + 1}`)}</b></div><div class="lr-panel op-bal"><div class="bl-row">${side(0, rev)}<span class="bl-vs">VS</span>${side(1, rev)}</div></div>${rev ? acts(btn(L('다음 질문', 'Next question'), 'ok')) : L('<p class="op-note">몰래 고르고 옆 사람에게 넘기세요</p>', '<p class="op-note">Pick in secret and pass it on</p>')}`, {
          pick: (k) => { v[+k]++; sound.slap(); if (v[0] + v[1] < R.n) { const el = R.box.querySelector('.op-bal'); el.classList.add('wait'); el.inert = true; R.later(700, draw); } else draw(); }, ok: () => ask(q + 1),
        });
      };
      draw();
    };
    ask(0);
  });
}

// ── 손가락 뽑기: 모두 손가락을 올리고 2.5초 기다리면 한 명을 뽑거나 두 팀으로 나눈다 ──
const FC = ['#c00', '#e69138', '#f2c200', '#6aa84f', '#3d85c6', '#0b5394', '#674ea7', '#d5538f', '#434343', '#2aa198'];
function finger(R) {
  let mode = R.mode || 'one', t = 0, done = false; const pts = new Map();
  R.show(`<div class="op-opt op-fm"><button class="lr-chip" data-a="mode" data-v="one">${L('한 명', 'One person')}</button><button class="lr-chip" data-a="mode" data-v="team">${L('두 팀', 'Two teams')}</button></div><div class="lr-panel op-pad"><span class="op-note">${L('모두 손가락을 하나씩 올리고 기다리세요', 'Everyone put one finger down and wait')}</span></div>`, { mode: (v) => { mode = R.mode = v; paint(); } }, 'fill');
  const pad = R.box.querySelector('.op-pad'), note = pad.querySelector('.op-note');
  const paint = () => { for (const b of R.box.querySelectorAll('[data-a=mode]')) b.classList.toggle('sel', b.dataset.v === mode); };
  paint();
  const arm = () => {
    R.stop(t); note.hidden = pts.size > 0;
    if (done || pts.size < 2) return;
    t = R.later(2500, () => {
      done = true; const ids = shuffle([...pts.keys()]);
      if (mode === 'one') for (const id of pts.keys()) pts.get(id).el.classList.add(id === ids[0] ? 'win' : 'lose');
      else ids.forEach((id, i) => { const el = pts.get(id).el; el.style.setProperty('--c', i % 2 ? '#3d85c6' : '#c00'); el.classList.add('win'); });
      sound.bell(); buzz(250);
    });
  };
  const at = (p, e) => { const r = pad.getBoundingClientRect(); p.el.style.left = `${e.clientX - r.left}px`; p.el.style.top = `${e.clientY - r.top}px`; };
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  pad.addEventListener('pointerdown', (e) => {
    if (done && [...pts.values()].some((p) => !p.up)) return; // 결과를 보는 중(손을 다 떼면 새로)
    if (done) { for (const p of pts.values()) p.el.remove(); pts.clear(); done = false; }
    try { pad.setPointerCapture(e.pointerId); } catch {}
    const el = document.createElement('i'); el.className = 'op-dot';
    const used = new Set([...pts.values()].map((p) => p.c)), c = FC.find((x) => !used.has(x)) || any(FC);
    el.style.setProperty('--c', c); const p = { el, c, up: false }; pts.set(e.pointerId, p); pad.appendChild(el); at(p, e); sound.tick(true, false); arm();
  });
  pad.addEventListener('pointermove', (e) => { const p = pts.get(e.pointerId); if (p && !p.up) at(p, e); });
  const up = (e) => { const p = pts.get(e.pointerId); if (!p) return; if (done) { p.up = true; return; } p.el.remove(); pts.delete(e.pointerId); arm(); };
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
}

// ── 돌림판: 이름을 넣고 돌리면 한 명이 걸린다 ──
function wheel(R) {
  R.setup({ min: 2, max: 10, def: 4 }, () => {
    const ns = R.all().map((i) => R.nm(i)), who = rnd(R.n), jit = Math.random();
    R.show(`<div class="lr-panel op-mid">${wheelSVG(ns)}<b class="op-big">&nbsp;</b></div>`);
    const w = R.box.querySelector('.wh-r'), t0 = Date.now();
    const t = R.every(16, () => {
      if (!spin(w, R.n, who, jit, (Date.now() - t0) / 5000)) return;
      R.stop(t); sound.fanfare(); buzz(200);
      R.show(`<div class="lr-panel op-mid">${wheelSVG(ns)}<b class="op-big">${L(`${esc(ns[who])} 당첨!`, `${esc(ns[who])} wins!`)}</b></div>${END(R)}`, endOn(R)); spin(R.box.querySelector('.wh-r'), R.n, who, jit, 1);
    });
  });
}
