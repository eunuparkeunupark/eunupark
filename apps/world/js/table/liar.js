// 라이어게임(3~4명): 모두 같은 제시어를 받고 라이어 한 명만 주제만 받는다(주제·제시어는 liar-words.js, Games 라이어에서 옮김).
// 차례대로 설명 한 줄(25초, 두 바퀴) → 투표(20초, 가장 많이 받은 사람. 동점이면 못 찾음) →
// 라이어를 찾으면 라이어가 제시어를 맞힐 기회(20초). 못 찾거나 라이어가 맞히면 라이어 승.
import { LIAR_TOPICS } from './liar-words.js';
const T = { hint: 25000, vote: 20000, guess: 20000 };
const norm = (s) => String(s || '').replace(/\s+/g, '').toLowerCase();

export default {
  key: 'liar', title: '라이어게임', sub: 'Liar game', min: 3, max: 4,
  rules: '라이어만 제시어를 몰라요. 한 줄씩 설명하고 투표로 라이어를 찾아요. 들킨 라이어는 제시어를 맞히면 이겨요.',
  init(S, players, ctx) {
    const tp = LIAR_TOPICS[Math.floor(ctx.rnd() * LIAR_TOPICS.length)], word = tp.words[Math.floor(ctx.rnd() * tp.words.length)];
    Object.assign(S, { order: players, topic: tp.name, word, liar: players[Math.floor(ctx.rnd() * players.length)], hints: [], turn: 0, round: 0, ph: 'hint', until: ctx.now() + T.hint, votes: {}, caught: null, guess: null });
  },
  input(S, uid, m, ctx) {
    if (S.over) return;
    if (S.ph === 'hint' && m.a === 'hint' && S.order[S.turn] === uid) { S.hints.push({ u: uid, t: String(m.v).slice(0, 60) }); this.nextHint(S, ctx); }
    else if (S.ph === 'vote' && m.a === 'vote' && S.order.includes(m.v) && m.v !== uid) { S.votes[uid] = m.v; if (S.order.every((u) => S.votes[u] || (S.gone || []).includes(u))) this.endVote(S, ctx); }
    else if (S.ph === 'guess' && m.a === 'guess' && uid === S.liar) { S.guess = String(m.v).slice(0, 30); this.endGuess(S); }
  },
  nextHint(S, ctx) {
    do { S.turn++; if (S.turn >= S.order.length) { S.turn = 0; S.round++; } } while (S.round < 2 && (S.gone || []).includes(S.order[S.turn]));
    if (S.round >= 2) { S.ph = 'vote'; S.until = ctx.now() + T.vote; } else S.until = ctx.now() + T.hint;
  },
  endVote(S, ctx) {
    const tally = {}; for (const v of Object.values(S.votes)) tally[v] = (tally[v] || 0) + 1;
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    S.caught = top.length && (top.length === 1 || top[0][1] > top[1][1]) ? top[0][0] : null;
    if (S.caught === S.liar) { S.ph = 'guess'; S.until = ctx.now() + T.guess; }
    else { S.ph = 'end'; S.over = { text: S.caught ? 'Wrong person: the liar wins' : 'No one was caught: the liar wins', win: [S.liar] }; }
  },
  endGuess(S) {
    const ok = S.guess && norm(S.guess) === norm(S.word);
    S.ph = 'end'; S.over = ok ? { text: 'The liar guessed the word', win: [S.liar] } : { text: 'Caught! Everyone else wins', win: S.order.filter((u) => u !== S.liar) };
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'hint') { S.hints.push({ u: S.order[S.turn], t: '(pass)' }); this.nextHint(S, ctx); }
    else if (S.ph === 'vote') this.endVote(S, ctx);
    else if (S.ph === 'guess') this.endGuess(S);
    return true;
  },
  // 로봇: 설명은 같은 주제의 다른 단어 하나(라이어면 주제 이름), 투표는 아무나, 라이어로 들키면 주제 단어 하나를 찍는다
  bot(S, uid, ctx, mem) {
    if (S.over) return null;
    const key = S.ph + S.turn + S.round + S.hints.length;
    if (mem.key !== key) { mem.key = key; mem.at = ctx.now() + 2500 + ctx.rnd() * 3000; return null; }
    if (ctx.now() < mem.at) return null;
    mem.at = Infinity;
    const tp = LIAR_TOPICS.find((t) => t.name === S.topic), any = (xs) => xs[Math.floor(ctx.rnd() * xs.length)];
    if (S.ph === 'hint' && S.order[S.turn] === uid) return { a: 'hint', v: uid === S.liar ? S.topic : any(tp.words.filter((w) => w !== S.word)) };
    if (S.ph === 'vote' && !S.votes[uid]) return { a: 'vote', v: any(S.order.filter((u) => u !== uid && !(S.gone || []).includes(u))) };
    if (S.ph === 'guess' && uid === S.liar) return { a: 'guess', v: any(tp.words) };
    return null;
  },
  leave(S, uid) { (S.gone ||= []).push(uid); if (uid === S.liar) S.over = { text: 'The liar left', win: S.order.filter((u) => u !== uid) }; else if (S.order.length - S.gone.length < 3) S.over = { text: 'Not enough players' }; },
  pub(S, ctx) {
    const end = S.ph === 'end';
    return { order: S.order, topic: S.topic, hints: S.hints, cur: S.order[S.turn], ph: S.ph, round: S.round, left: S.until - ctx.now(), voted: Object.keys(S.votes), caught: S.caught, liar: end || S.ph === 'guess' ? S.liar : null, word: end ? S.word : null, guess: end ? S.guess : null, tally: end || S.ph === 'guess' ? S.votes : null };
  },
  priv(S, uid) { return uid === S.liar ? { liar: true, topic: S.topic } : { topic: S.topic, word: S.word, vote: S.votes[uid] || null }; },
  view(s, priv, me, nm, ui, over) {
    const my = !over && s.ph === 'hint' && s.cur === me;
    let acts = '';
    if (!over && s.ph === 'hint') acts = `<form class="tb-form" data-a="hint"><input name="h" autocomplete="off" maxlength="60" placeholder="${my ? 'Describe it in one line' : `${nm(s.cur)}'s turn`}" ${my ? 'autofocus' : 'disabled'}><button class="tb-btn sm" ${my ? '' : 'disabled'}>Send</button></form>`;
    else if (!over && s.ph === 'vote') acts = `<div class="tb-sub">Who is the liar?</div><div class="tb-acts">${s.order.filter((u) => u !== me).map((u) => `<button class="tb-btn sm${priv && priv.vote === u ? ' sel' : ''}" data-a="vote" data-v="${u}">${nm(u)}</button>`).join('')}</div>`;
    else if (!over && s.ph === 'guess') acts = priv && priv.liar ? `<form class="tb-form" data-a="guess"><input name="g" autocomplete="off" maxlength="30" placeholder="Guess the word" autofocus><button class="tb-btn sm">Guess</button></form>` : `<div class="tb-sub">${nm(s.liar)} is the liar. Waiting for the guess…</div>`;
    return `<div class="tb-row"><span class="mf-ph">${s.topic}</span>${over ? '' : `<span class="tb-t" data-until="${s.until}"></span>`}</div>
      ${priv ? `<div class="mf-role${priv.liar ? ' mf-mafia' : ''}">${priv.liar ? 'You are the <b>liar</b>' : `Word: <b>${priv.word}</b>`}</div>` : ''}
      ${over && s.word ? `<div class="tb-sub">Word: <b>${s.word}</b> · Liar: ${nm(s.liar)}${s.guess ? ` · Guess: ${s.guess.replace(/[<>&]/g, '')}` : ''}</div>` : ''}
      <div class="lr-hints">${s.hints.map((h) => `<div><b>${nm(h.u)}</b> ${h.t.replace(/[<>&]/g, '')}</div>`).join('') || '<div class="tb-sub">Hints appear here.</div>'}</div>
      <div class="tb-row">${s.order.map((u) => `<span class="tb-p${u === s.cur && s.ph === 'hint' && !over ? ' on' : ''}${s.voted.includes(u) && s.ph === 'vote' ? ' on' : ''}">${nm(u)}</span>`).join('')}</div>${acts}`;
  },
};
