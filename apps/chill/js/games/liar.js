// 라이어게임(3~4명, Games 라이어 방식): 아무나 주제를 누르면 시작. 모두 같은 제시어를 받고 라이어 한 명만
// 같은 주제의 다른 단어를 받는다(자기가 라이어인지 모름). 통화로 차례대로 설명(한 사람 20초, Next) →
// 정한 바퀴 수(2·3·4)만큼 돌면 투표(30초) → 가장 많이 받은 사람이 라이어면 나머지 승, 아니면(동점 포함) 라이어 승.
import { L, B } from '../i18n.js';
import { LIAR_TOPICS } from './liar-words.js';
import { icon } from '../util.js';
const T = { talk: 20000, vote: 30000 };
const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const live = (S) => S.order.filter((u) => !(S.gone || []).includes(u));

// 주제: 내 팩(packs.js)이 있으면 맨 앞
const topicsOf = (S) => (S.pack ? [S.pack, ...LIAR_TOPICS] : LIAR_TOPICS);

export default {
  key: 'liar', title: L('라이어게임', 'Liar Game'), sub: L('라이어게임', 'Liar game'), min: 3, max: 4,
  rules: L('주제를 고르면 모두 제시어를 받아요. 라이어만 다른 단어를 받고 자기가 라이어인지 몰라요. 차례대로 말로 설명하고 투표로 라이어를 찾아요.', "Pick a topic and everyone gets a word. The liar gets a different one and doesn't know it. Describe it in turn, then vote."),
  init(S, players, ctx) {
    Object.assign(S, { order: players, ph: 'topic', rounds: 2, round: 0, turn: 0, until: 0, liar: players[Math.floor(ctx.rnd() * players.length)], topic: null, word: null, lword: null, votes: {}, pack: ctx.pack ? { name: ctx.pack.name, words: ctx.pack.items } : null, lim: !!ctx.free });
  },
  input(S, uid, m, ctx) {
    if (S.over) return;
    if (S.ph === 'topic') {
      // S.lim(무료 제한): 주제는 무작위, 바퀴 수는 2 그대로
      if (m.a === 'rounds' && !S.lim) S.rounds = S.rounds >= 4 ? 2 : S.rounds + 1;
      else if (m.a === 'topic') {
        const all = topicsOf(S), tp = S.lim ? all[Math.floor(ctx.rnd() * all.length)] : all.find((t) => t.name === m.v); if (!tp) return;
        const any = () => tp.words[Math.floor(ctx.rnd() * tp.words.length)];
        S.topic = tp.name; S.word = any(); do S.lword = any(); while (S.lword === S.word);
        S.ph = 'talk'; S.turn = 0; S.round = 0;
        if ((S.gone || []).includes(S.order[0])) this.next(S, ctx); else S.until = ctx.now() + T.talk;
      }
    } else if (S.ph === 'talk' && m.a === 'next' && S.order[S.turn] === uid) this.next(S, ctx);
    else if (S.ph === 'vote' && m.a === 'vote' && S.order.includes(m.v) && m.v !== uid && !(S.gone || []).includes(uid)) {
      S.votes[uid] = m.v;
      if (live(S).every((u) => S.votes[u])) this.endVote(S);
    }
  },
  next(S, ctx) {
    do { S.turn++; if (S.turn >= S.order.length) { S.turn = 0; S.round++; } } while (S.round < S.rounds && (S.gone || []).includes(S.order[S.turn]));
    if (S.round >= S.rounds) { S.ph = 'vote'; S.until = ctx.now() + T.vote; } else S.until = ctx.now() + T.talk;
  },
  endVote(S) {
    const tally = {}; for (const v of Object.values(S.votes)) tally[v] = (tally[v] || 0) + 1;
    const top = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    const caught = top.length && (top.length === 1 || top[0][1] > top[1][1]) ? top[0][0] : null;
    S.ph = 'end';
    S.over = caught === S.liar ? { text: B('라이어를 잡았어요', 'The liar was caught'), win: S.order.filter((u) => u !== S.liar) }
      : { text: caught ? B('다른 사람을 골랐어요. 라이어 승리', 'Wrong person: the liar wins') : B('아무도 못 잡았어요. 라이어 승리', 'No one was caught: the liar wins'), win: [S.liar] };
  },
  tick(S, ctx) {
    if (S.over || S.ph === 'topic' || ctx.now() < S.until) return false;
    if (S.ph === 'talk') this.next(S, ctx); else if (S.ph === 'vote') this.endVote(S);
    return true;
  },
  // 로봇: 주제는 3초 뒤 아무거나, 자기 차례는 말을 못 하니 잠깐 뒤 Next, 투표는 아무나
  bot(S, uid, ctx, mem) {
    if (S.over) return null;
    const key = S.ph + S.turn + S.round;
    if (mem.key !== key) { mem.key = key; mem.at = ctx.now() + 3000 + ctx.rnd() * 2500; return null; }
    if (ctx.now() < mem.at) return null;
    mem.at = Infinity;
    const any = (xs) => xs[Math.floor(ctx.rnd() * xs.length)];
    if (S.ph === 'topic') return { a: 'topic', v: any(topicsOf(S)).name };
    if (S.ph === 'talk' && S.order[S.turn] === uid) return { a: 'next' };
    if (S.ph === 'vote' && !S.votes[uid]) return { a: 'vote', v: any(live(S).filter((u) => u !== uid)) };
    return null;
  },
  leave(S, uid) {
    (S.gone ||= []).push(uid);
    if (uid === S.liar) S.over = { text: B('라이어가 나갔어요', 'The liar left'), win: S.order.filter((u) => u !== uid) };
    else if (live(S).length < 3) S.over = { text: B('사람이 모자라요', 'Not enough players') };
  },
  pub(S) {
    const end = S.ph === 'end';
    return { order: S.order, ph: S.ph, pack: S.pack ? S.pack.name : null, lim: S.lim, rounds: S.rounds, round: S.round, topic: S.topic, cur: S.ph === 'vote' || end ? null : S.order[S.turn], until: S.until, voted: Object.keys(S.votes), gone: S.gone || [], liar: end ? S.liar : null, word: end ? S.word : null, lword: end ? S.lword : null, votes: end ? S.votes : null };
  },
  priv(S, uid) { return S.word ? { topic: S.topic, word: uid === S.liar ? S.lword : S.word, vote: S.votes[uid] || null } : { vote: null }; },
  status(s, me, nm) {
    if (s.ph === 'topic') return L('주제를 골라 주세요', 'Pick a topic');
    if (s.ph === 'talk') return L(`${s.cur === me ? L('내가 설명할 차례', 'Your turn to describe') : L(`${nm(s.cur)} 설명 중`, `${nm(s.cur)} is describing`)} · ${s.round + 1}/${s.rounds}`, `${s.cur === me ? L('내가 설명할 차례', 'Your turn to describe') : L(`${nm(s.cur)} 설명 중`, `${nm(s.cur)} is describing`)} · ${s.round + 1}/${s.rounds}`);
    if (s.ph === 'vote') return L('라이어는 누구일까요?', 'Who is the liar?');
    return '';
  },
  badge(s, u) { return s.ph === 'vote' && s.voted.includes(u) ? L('투표함', 'Voted') : ''; },
  // 투표: 칸 아래 ✓ 버튼(내 칸은 숨김)
  under(s, u, me, priv, over) {
    if (s.ph !== 'vote' || over || u === me) return '';
    return `<button class="lr-v${priv && priv.vote === u ? ' sel' : ''}" data-a="vote" data-v="${esc(u)}" aria-label="${L('투표', 'Vote')}">&#10003;</button>`;
  },
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') {
      const tally = {}; for (const v of Object.values(s.votes || {})) tally[v] = (tally[v] || 0) + 1;
      return `<div class="lr-panel lr-end"><div class="lr-k">${L('라이어', 'Liar')}</div><div class="lr-who">${s.liar ? nm(s.liar) : ''}</div>
        ${s.word ? `<div class="lr-words"><span><i>${L('단어', 'Word')}</i><b>${esc(s.word)}</b></span><span><i>${L('라이어 단어', "Liar's word")}</i><b>${esc(s.lword)}</b></span></div>` : ''}
        <div class="lr-tally">${s.order.map((u) => `<span${u === s.liar ? ' class="on"' : ''}>${nm(u)} <b>${tally[u] || 0}</b></span>`).join('')}</div></div>`;
    }
    if (s.ph === 'topic' && s.lim) return `<div class="lr-panel lr-topic"><div class="lr-chips"><button class="lr-chip" data-a="topic" data-v="?">${L('랜덤 주제', 'Random topic')}</button></div></div>`;
    if (s.ph === 'topic') {
      return `<div class="lr-panel lr-topic"><div class="lr-chips">${s.pack ? `<button class="lr-chip mine" data-a="topic" data-v="${esc(s.pack)}">${esc(s.pack)}</button>` : ''}${LIAR_TOPICS.map((t) => `<button class="lr-chip" data-a="topic" data-v="${esc(t.name)}">${esc(t.name)}</button>`).join('')}</div>
        <div class="lr-line"></div>
        <button class="lr-rounds" data-a="rounds" title="${L('투표 전에 도는 바퀴 수', 'Rounds before the vote')}" aria-label="${L(`${s.rounds}바퀴`, `Rounds: ${s.rounds}`)}"><b>${s.rounds}</b>${icon('cycle')}</button></div>`;
    }
    if (s.ph === 'talk') {
      const my = s.cur === me;
      return `<div class="lr-panel lr-word"><div class="lr-tp">${esc(priv?.topic || s.topic || '')}</div><div class="lr-w">${esc(priv?.word || '')}</div>
        <div class="lr-foot"><span class="lr-t" data-until="${s.until}"></span><span>${s.round + 1}/${s.rounds}</span>${my ? L('<button class="tb-btn sm" data-a="next">다음</button>', '<button class="tb-btn sm" data-a="next">Next</button>') : ''}</div></div>`;
    }
    return ''; // 투표는 캠 칸 + 아래 ✓ (app.js 가 패널로 묶음)
  },
};
