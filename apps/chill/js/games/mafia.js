// 마피아(4명): 마피아 1·의사 1·시민 2. 역할은 각자에게만.
// 밤(20초): 마피아는 죽일 사람, 의사는 살릴 사람(자기도 됨)을 고른다 → 아침 발표(4초) → 토론(60초, 음성·채팅. 모두 Ready 면 바로) →
// 투표(20초, 과반이면 처형하고 역할 공개, 동점·과반 미달이면 없음) → 결과(4초) → 다시 밤.
// 마피아가 죽으면 시민 승, 살아 있는 마피아 수가 나머지 이상이면 마피아 승. 죽은 사람은 구경만.
import { L, B } from '../i18n.js';
const T = { night: 20000, day: 4000, talk: 60000, vote: 20000, result: 4000 };
const ROLE = { mafia: L('마피아', 'Mafia'), doctor: L('의사', 'Doctor'), citizen: L('시민', 'Citizen') };
const KO = { mafia: L('마피아', 'Mafia'), doctor: L('의사', 'Doctor'), citizen: L('시민', 'Citizen') };
const alive = (S) => S.order.filter((u) => !S.dead.includes(u));
function phase(S, p, ctx) { S.ph = p; S.until = ctx.now() + T[p]; S.pick = {}; }
function win(S) {
  const a = alive(S), m = a.filter((u) => S.role[u] === 'mafia').length;
  if (!m) S.over = { text: B('시민 승리', 'Citizens win'), win: S.order.filter((u) => S.role[u] !== 'mafia') };
  else if (m >= a.length - m) S.over = { text: B('마피아 승리', 'Mafia wins'), win: S.order.filter((u) => S.role[u] === 'mafia') };
  if (S.over) S.reveal = true;
  return !!S.over;
}
function endNight(S, ctx) {
  const maf = S.order.find((u) => S.role[u] === 'mafia' && !S.dead.includes(u)), doc = S.order.find((u) => S.role[u] === 'doctor' && !S.dead.includes(u));
  const t = maf && S.pick[maf], save = doc && S.pick[doc];
  if (t && t !== save) { S.dead.push(t); S.news = { k: 'killed', u: t }; } else S.news = { k: t ? 'saved' : 'quiet' };
  S.day++; if (!win(S)) phase(S, 'day', ctx);
}
function endVote(S, ctx) {
  const a = alive(S), tally = {};
  for (const u of a) { const v = S.pick[u]; if (v && v !== 'skip') tally[v] = (tally[v] || 0) + 1; }
  const top = Object.entries(tally).sort((x, y) => y[1] - x[1])[0];
  if (top && top[1] > a.length / 2) { S.dead.push(top[0]); S.news = { k: 'voted', u: top[0], role: S.role[top[0]] }; } else S.news = { k: 'novote' };
  S.tally = tally; if (!win(S)) phase(S, 'result', ctx);
}

export default {
  key: 'mafia', title: L('마피아', 'Mafia'), sub: L('마피아 · 4명', 'Mafia · 4 players'), min: 4, max: 4,
  rules: L('마피아 1·의사 1·시민 2. 밤에는 마피아가 한 명을 노리고 의사가 한 명을 지켜요. 낮에는 이야기하고 투표로 한 명을 내보내요.', '1 mafia, 1 doctor, 2 citizens. At night the mafia targets one player and the doctor protects one. By day, talk and vote someone out.'),
  init(S, players, ctx) {
    const roles = ['mafia', 'doctor', 'citizen', 'citizen'].sort(() => ctx.rnd() - 0.5);
    Object.assign(S, { order: players, role: Object.fromEntries(players.map((u, i) => [u, roles[i]])), dead: [], day: 1, news: null, tally: null, reveal: false });
    phase(S, 'night', ctx);
  },
  input(S, uid, m, ctx) {
    if (S.over || S.dead.includes(uid)) return;
    const a = alive(S);
    if (S.ph === 'night' && m.a === 'pick') {
      const r = S.role[uid]; if (r === 'citizen' || !a.includes(m.v)) return;
      if (r === 'mafia' && m.v === uid) return;
      S.pick[uid] = m.v;
      const need = a.filter((u) => S.role[u] !== 'citizen'); if (need.every((u) => S.pick[u])) endNight(S, ctx);
    } else if (S.ph === 'talk' && m.a === 'ready') { S.pick[uid] = 1; if (a.every((u) => S.pick[u])) phase(S, 'vote', ctx); }
    else if (S.ph === 'vote' && m.a === 'vote') {
      if (m.v !== 'skip' && (!a.includes(m.v) || m.v === uid)) return;
      S.pick[uid] = m.v; if (a.every((u) => S.pick[u])) endVote(S, ctx);
    }
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    if (S.ph === 'night') endNight(S, ctx);
    else if (S.ph === 'day') phase(S, 'talk', ctx);
    else if (S.ph === 'talk') phase(S, 'vote', ctx);
    else if (S.ph === 'vote') endVote(S, ctx);
    else if (S.ph === 'result') phase(S, 'night', ctx);
    return true;
  },
  // 로봇: 밤에는 아무나(마피아는 자기 빼고), 토론은 몇 초 뒤 Ready, 투표는 아무나(가끔 Skip)
  bot(S, uid, ctx, mem) {
    if (S.over || S.dead.includes(uid) || S.pick[uid]) return null;
    const key = S.ph + S.day; if (mem.key !== key) { mem.key = key; mem.at = ctx.now() + (S.ph === 'talk' ? 4000 + ctx.rnd() * 6000 : 1500 + ctx.rnd() * 3000); return null; }
    if (ctx.now() < mem.at) return null;
    const a = alive(S), any = (xs) => xs[Math.floor(ctx.rnd() * xs.length)];
    const r = S.role[uid];
    if (S.ph === 'night' && r !== 'citizen') return { a: 'pick', v: any(r === 'mafia' ? a.filter((u) => u !== uid && S.role[u] !== 'mafia') : a) };
    if (S.ph === 'talk') return { a: 'ready' };
    if (S.ph === 'vote') return { a: 'vote', v: ctx.rnd() < 0.2 ? 'skip' : any(a.filter((u) => u !== uid && !(r === 'mafia' && S.role[u] === 'mafia'))) };
    return null;
  },
  leave(S, uid) { if (!S.dead.includes(uid)) S.dead.push(uid); win(S); },
  pub(S, ctx) {
    const a = alive(S);
    return { order: S.order, dead: S.dead, gone: S.dead, ph: S.ph, day: S.day, news: S.news, left: S.until - ctx.now(),
      done: S.ph === 'talk' || S.ph === 'vote' ? a.filter((u) => S.pick[u]) : [], votes: S.ph === 'result' ? S.tally : null,
      roles: S.reveal ? S.role : Object.fromEntries(S.dead.map((u) => [u, S.role[u]])) };
  },
  priv(S, uid) { const r = S.role[uid]; return { role: r, pick: S.pick[uid] || null, mate: null }; },
  status(s) { const n = s.order.length - s.dead.length; return L(`${s.day}일째 · ${n}명 생존`, `Day ${s.day} · ${n} alive`); },
  // 캠 칸 구석: 공개된 역할(죽은 사람·끝) / 토론 Ready / 투표 Voted
  badge(s, u) { if (s.roles[u]) return KO[s.roles[u]]; if (s.dead.includes(u)) return L('사망', 'Dead'); return s.done.includes(u) ? (s.ph === 'talk' ? L('준비', 'Ready') : L('투표함', 'Voted')) : ''; },
  // 칸 아래 ✓: 밤에는 마피아(나 빼고)·의사(나 포함)가 고르고, 투표는 살아 있는 사람이(나 빼고)
  under(s, u, me, priv, over) {
    priv = priv || {}; const role = priv.role;
    if (over || !role || s.dead.includes(me) || s.dead.includes(u)) return '';
    const ok = s.ph === 'night' ? (role === 'doctor' || (role === 'mafia' && u !== me)) : s.ph === 'vote' ? u !== me : false;
    if (!ok) return '';
    const a = s.ph === 'night' ? 'pick' : 'vote';
    return `<button class="lr-v${priv.pick === u ? ' sel' : ''}" data-a="${a}" data-v="${u}" aria-label="${L('고르기', 'Choose')}">✓</button>`;
  },
  view(s, priv, me, nm, ui, over) {
    priv = priv || {}; const role = priv.role, dead = s.dead.includes(me);
    const news = !s.news ? '' : s.news.k === 'killed' ? L(`밤사이 ${nm(s.news.u)} 님이 죽었어요.`, `${nm(s.news.u)} was killed last night.`) : s.news.k === 'saved' ? L('의사가 밤사이 한 명을 살렸어요.', 'The doctor saved someone last night.') : s.news.k === 'quiet' ? L('아무 일도 없었어요.', 'Nobody was attacked.') : s.news.k === 'voted' ? L(`${nm(s.news.u)} 님이 투표로 나갔어요(${KO[s.news.role]}).`, `${nm(s.news.u)} was voted out (${KO[s.news.role]}).`) : L('투표로 나간 사람이 없어요.', 'No one was voted out.');
    if (over) {
      return `<div class="lr-panel lr-end mf-end"><span class="lr-k">${s.order.some((u) => s.roles[u] === 'mafia' && !s.dead.includes(u)) ? L('마피아', 'Mafia') : L('시민', 'Citizens')}</span><b class="lr-who">${L('승리', 'win')}</b>
        <div class="lr-tally">${s.order.map((u) => `<span class="${s.roles[u] === 'mafia' ? 'on' : ''}">${nm(u)} · ${KO[s.roles[u]] || '?'}</span>`).join('')}</div>${news ? `<div class="mf-news">${news}</div>` : ''}</div>`;
    }
    const PH = { night: L(`${s.day}번째 밤`, `Night ${s.day}`), day: L(`${s.day}번째 아침`, `Morning ${s.day}`), talk: L('이야기', 'Talk'), vote: L('투표', 'Vote'), result: L('결과', 'Result') };
    let say = news;
    if (!dead) {
      if (s.ph === 'night') say = role === 'mafia' ? L('없앨 사람을 고르세요', 'Choose who to attack') : role === 'doctor' ? L('지킬 사람을 고르세요', 'Choose who to protect') : L('눈을 감고 기다리세요', 'Close your eyes and wait');
      else if (s.ph === 'vote') say = L('내보낼 사람에게 투표하세요', 'Vote someone out');
    } else if (s.ph === 'night') say = L('밤', 'Night');
    let btn = '';
    if (!dead && s.ph === 'talk') btn = `<button class="tb-btn sm${priv.pick ? ' sel' : ''}" data-a="ready">${L('준비', 'Ready')}</button>`;
    else if (!dead && s.ph === 'vote') btn = `<button class="tb-btn sm${priv.pick === 'skip' ? ' sel' : ''}" data-a="vote" data-v="skip">${L('건너뛰기', 'Skip')}</button>`;
    return `<div class="lr-panel lr-word mf">
      <span class="lr-tp">${PH[s.ph] || ''}</span>
      <b class="lr-w${role === 'mafia' ? ' mf-red' : ''}">${dead ? L('관전', 'Watching') : KO[role] || ''}</b>
      <div class="mf-news">${say}</div>
      <div class="lr-foot"><span class="lr-t" data-until="${s.until}"></span>${btn}</div></div>`;
  },
};
