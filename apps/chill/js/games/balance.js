// 밸런스 게임(2~10명): 둘 중 하나를 고르는 질문 10개. 한 질문 20초 동안 각자 A·B 를 고르고(누가 골랐는지만 보이고 뭘 골랐는지는 공개 때까지 숨김),
// 모두 고르거나 시간이 다 되면 공개(8초): 양쪽 비율 막대 + 고른 사람 이름. 많이 고른 쪽(다수)을 고른 사람이 1점, 반반이면 아무도 없음.
// 공개 중 아무나 Next 로 넘김. 통화로 서로 왜 골랐는지 얘기하는 게 재미. 질문은 직접 쓴 것(QUESTIONS).
const T = { vote: 20000, reveal: 8000 };
const ROUNDS = 10;
export const QUESTIONS = [
  ['평생 여름', '평생 겨울'], ['평생 라면 금지', '평생 치킨 금지'], ['투명 인간 되기', '하늘 날기'], ['과거로 가기', '미래로 가기'],
  ['10억 받고 무인도 1년', '그냥 지금처럼 살기'], ['모든 언어 하기', '모든 악기 연주하기'], ['평생 휴대폰 없이', '평생 친구 없이'],
  ['아침형 인간', '저녁형 인간'], ['짜장면', '짬뽕'], ['부먹', '찍먹'], ['민트초코 좋아', '민트초코 싫어'], ['물냉면', '비빔냉면'],
  ['산', '바다'], ['고양이', '강아지'], ['혼자 여행', '친구랑 여행'], ['영화관', '집에서 넷플릭스'], ['떡볶이 평생 무료', '치킨 평생 무료'],
  ['잠 안 자도 되는 몸', '안 먹어도 되는 몸'], ['말이 너무 많은 친구', '말이 하나도 없는 친구'], ['답장 1분 만에', '답장 하루 뒤에'],
  ['좋아하는 일 + 적은 월급', '싫어하는 일 + 많은 월급'], ['매일 1시간 일찍 일어나기', '매일 1시간 늦게 자기'], ['깻잎 떼 줘도 됨', '깻잎 떼 주면 안 됨'],
  ['여름에 히터 없는 방', '겨울에 에어컨 없는 방'], ['평생 엘리베이터 금지', '평생 에스컬레이터 금지'], ['생각이 다 들리는 능력', '미래가 10초 보이는 능력'],
  ['유명하지만 가난', '무명이지만 부자'], ['기억력 두 배', '체력 두 배'], ['첫 만남에 반말', '1년 지나도 존댓말'], ['새벽 4시 기상', '새벽 4시 취침'],
  ['노래방 100점', '춤 실력 만렙'], ['비 오는 날 집콕', '맑은 날 외출'], ['콜라', '사이다'], ['붕어빵 머리부터', '붕어빵 꼬리부터'],
  ['탕수육 소스 부어서', '탕수육 소스 찍어서'], ['단톡방 알림 999+', '읽씹 당하기'], ['평생 같은 옷', '평생 같은 음식'],
  ['카톡 프사 없음', '카톡 프사 매일 바뀜'], ['멀리 사는 절친', '가까이 사는 그냥 친구'], ['지금 기억 갖고 초등학생으로', '지금 그대로 살기'],
  ['로또 1등 한 번', '평생 월 300 보장'], ['우주 여행', '심해 여행'], ['무서운 영화', '슬픈 영화'], ['고백하고 후회', '고백 안 하고 후회'],
  ['피자 끝 빵 먹기', '피자 끝 빵 남기기'], ['게임 만렙', '공부 만렙'], ['일주일 내내 비', '일주일 내내 폭염'], ['순대 소금', '순대 쌈장'],
  ['라면에 계란', '라면에 치즈'], ['10분 일찍 도착', '1분 늦게 도착'], ['모르는 사람과 엘리베이터 1시간', '아는 사람과 침묵 10분'],
  ['평생 와이파이 없음', '평생 에어컨 없음'], ['좀비 세상 리더', '평화로운 세상 평범한 사람'], ['동물과 대화', '식물과 대화'],
  ['비밀이 없는 친구', '비밀이 많은 친구'], ['한 달 동안 말 못 하기', '한 달 동안 못 듣기'], ['키 10cm 더', '수명 10년 더'],
];
const esc = (s) => String(s ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
const isBot = (u) => String(u).startsWith('bot:');
const live = (S) => S.order.filter((u) => !(S.gone || []).includes(u));

function go(S, ph, ctx, ms) { S.ph = ph; S.t0 = ctx.now(); S.until = S.t0 + ms; }
function next(S, ctx) {
  S.n++;
  if (S.n > S.total) { finish(S); return; }
  const Q = S.qs || QUESTIONS;
  let q; do q = Math.floor(ctx.rnd() * Q.length); while (S.used.includes(q));
  S.used.push(q); S.q = q; S.votes = {}; S.round = `${S.id}:${S.n}`;
  go(S, 'vote', ctx, T.vote);
}
function reveal(S, ctx) {
  const a = Object.values(S.votes).filter((v) => v === 0).length, b = Object.values(S.votes).filter((v) => v === 1).length;
  S.maj = a > b ? 0 : b > a ? 1 : -1;
  if (S.maj >= 0) for (const [u, v] of Object.entries(S.votes)) if (v === S.maj) S.scores[u] = (S.scores[u] || 0) + 1;
  go(S, 'reveal', ctx, T.reveal);
}
function finish(S) {
  S.ph = 'end';
  const top = Math.max(0, ...S.order.map((u) => S.scores[u] || 0));
  S.over = top > 0 ? { win: S.order.filter((u) => (S.scores[u] || 0) === top) } : { text: 'No one scored' };
}

export default {
  key: 'balance', title: '밸런스 게임', min: 2, max: 10,
  rules: '둘 중 하나를 골라요. 많이 고른 쪽을 고르면 1점. 왜 골랐는지 얘기해 보세요.',
  init(S, players, ctx) {
    Object.assign(S, { id: Math.random().toString(36).slice(2, 8), order: players, n: 0, used: [], scores: {}, gone: [], qs: ctx.pack ? ctx.pack.items.map((x) => [x.a, x.b]) : null }); // qs = 내 팩(packs.js)
    S.total = Math.min(ROUNDS, S.qs ? S.qs.length : ROUNDS);
    next(S, ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over || (S.gone || []).includes(uid)) return;
    if (m.a === 'pick' && S.ph === 'vote') {
      S.votes[uid] = +m.v === 1 ? 1 : 0;
      if (live(S).every((u) => u in S.votes)) reveal(S, ctx);
    } else if (m.a === 'next' && S.ph === 'reveal' && ctx.now() - S.t0 > 1000) next(S, ctx);
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'vote') reveal(S, ctx); else next(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'vote' || uid in S.votes) return null;
    if (mem.r !== S.round) { mem.r = S.round; mem.at = ctx.now() + 2000 + ctx.rnd() * 7000; return null; }
    return ctx.now() < mem.at ? null : { a: 'pick', v: ctx.rnd() < 0.5 ? 0 : 1 };
  },
  leave(S, uid, ctx) {
    (S.gone ||= []).push(uid); delete S.votes?.[uid];
    if (live(S).filter((u) => !isBot(u)).length < 1 || live(S).length < 2) { finish(S); return; }
    if (S.ph === 'vote' && live(S).every((u) => u in S.votes)) reveal(S, ctx);
  },
  pub(S) {
    const open = S.ph !== 'vote';
    return {
      id: S.id, round: S.round, order: S.order, ph: S.ph, until: S.until, n: Math.min(S.n, S.total), total: S.total,
      q: (S.qs || QUESTIONS)[S.q] || ['', ''], voted: Object.keys(S.votes || {}), votes: open ? S.votes : null, maj: open ? S.maj : null,
      scores: S.scores, gone: S.gone || [],
    };
  },
  priv(S, uid) { return S.ph === 'vote' && uid in (S.votes || {}) ? { pick: S.votes[uid] } : {}; },
  status(s) { return s.ph === 'vote' ? '둘 중 하나를 골라 주세요' : s.ph === 'reveal' ? (s.maj < 0 ? '반반이에요' : '많이 고른 쪽 +1') : ''; },
  badge(s, u) { return String(s.scores[u] || 0); },
  under(s, u) {
    if (s.ph === 'vote') return s.voted.includes(u) ? '<span class="dr-ok">골랐어요</span>' : '';
    if (s.ph === 'reveal' && s.votes && u in s.votes) return `<span class="bl-tag bl-${s.votes[u] ? 'b' : 'a'}">${esc(s.q[s.votes[u]])}</span>`;
    return '';
  },
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') {
      const rank = s.order.slice().sort((a, b) => (s.scores[b] || 0) - (s.scores[a] || 0)), best = s.scores[rank[0]] || 0;
      return `<div class="g-panel cs-panel"><div class="dr-top"><div class="dr-w"><b>최종 점수</b></div></div><div class="dr-card dr-rank cs-rank">${rank.map((u, i) => `<div${best > 0 && (s.scores[u] || 0) === best ? ' class="win"' : ''}><span>${i + 1}</span><b>${nm(u)}</b><i>${s.scores[u] || 0}</i></div>`).join('')}</div></div>`;
    }
    const rev = s.ph === 'reveal', mine = rev ? s.votes?.[me] : priv?.pick;
    const n = rev ? [0, 1].map((k) => Object.values(s.votes).filter((v) => v === k).length) : [0, 0], tot = n[0] + n[1];
    const side = (k) => {
      const pct = tot ? Math.round((n[k] / tot) * 100) : 0;
      const who = rev ? Object.keys(s.votes).filter((u) => s.votes[u] === k).map(nm).join(', ') : '';
      const cls = `bl-opt bl-${k ? 'b' : 'a'}${mine === k ? ' sel' : ''}${rev && s.maj === k ? ' maj' : ''}${rev ? ' rev' : ''}`;
      const body = `<b>${esc(s.q[k])}</b>${rev ? `<span class="bl-pct">${pct}%</span><span class="bl-who">${who || '&nbsp;'}</span><i class="bl-bar" style="--p:${pct}%"></i>` : ''}`;
      return rev ? `<div class="${cls}">${body}</div>` : `<button class="${cls}" data-a="pick" data-v="${k}">${body}</button>`;
    };
    return `<div class="g-panel bl-panel"><div class="dr-top"><div class="dr-w"><span class="dr-n">${s.n}/${s.total}</span></div><b class="dr-sec"><span data-until="${s.until}"></span></b></div>
      <div class="bl-row">${side(0)}<span class="bl-vs">VS</span>${side(1)}</div>${rev ? '<div class="bl-foot"><button class="tb-btn sm" data-a="next">Next</button></div>' : ''}</div>`;
  },
};
