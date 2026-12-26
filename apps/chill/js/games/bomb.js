// 폭탄 돌리기(2~10명): 폭탄을 든 사람이 주제에 맞는 말을 하고 '넘기기' 를 누른다. 언제 터질지 모르고 똑딱 소리가 점점 빨라진다.
// 터질 때 들고 있으면 목숨 하나를 잃고(3명 이하 둘, 그 위는 하나) 없으면 탈락. 마지막 한 명이 이긴다.
// 터질 시각은 호스트만 알고, 다른 기기에는 얼마나 탔는지(f 0~1, 소리 빠르기)만 보낸다. 주제·그림은 폰 하나 판(onephone.js)도 같이 쓴다.
import { esc, isBot, live, humans, newId, go, any, panel, rank } from './kit.js';
export const TOPICS = ['과일 이름', '나라 이름', '라면 이름', '아이스크림 이름', '과자 이름', '동물 이름', '바다에 사는 것', '노란색인 것', '빨간색인 것', '동그란 것', '지하철역 이름', '도시 이름', '가수 이름', '배우 이름', '애니메이션 제목', '영화 제목', '드라마 제목', '스포츠 종목', '악기 이름', '직업', '학교에 있는 것', '냉장고에 있는 것', '화장실에 있는 것', '편의점에서 파는 것', '치킨 브랜드', '카페 메뉴', '분식 메뉴', '중국집 메뉴', '받고 싶은 선물', '비 오는 날 생각나는 것', '여름 하면 생각나는 것', '겨울 하면 생각나는 것', '두 글자 단어', '네 글자 단어', '"가"로 시작하는 말', '"사"로 시작하는 말', '"이"로 끝나는 말', '꽃 이름', '채소 이름', '자동차 브랜드', '게임 이름', '앱 이름', '무서운 것', '냄새 나는 것', '날아다니는 것', '하얀 것', '과목 이름', '영어로 색깔', '몸에 있는 것', '만 원으로 살 수 있는 것'];
export const BOMB_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="45" cy="60" r="32" fill="#434343"/><rect x="58" y="24" width="16" height="13" rx="3" transform="rotate(40 66 30)" fill="#434343"/><path d="M71 25c5-10 12-10 17-4" fill="none" stroke="#999" stroke-width="4" stroke-linecap="round"/><circle class="sp" cx="89" cy="21" r="6" fill="#c00"/><path d="M27 52a20 20 0 0 1 12-12" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"/></svg>';
const T = { show: 3500, boom: 3000, hold: 900 };
const alive = (S) => live(S).filter((u) => S.life[u] > 0);
function pass(S, ctx) { const o = S.order; let i = o.indexOf(S.cur); do i = (i + 1) % o.length; while (!alive(S).includes(o[i])); S.cur = o[i]; S.got = ctx.now(); S.pn++; }
function finish(S) { S.ph = 'end'; S.cur = null; const a = alive(S); S.over = a.length === 1 ? { win: a } : { text: '끝!' }; }
function round(S, ctx) {
  if (alive(S).length < 2) { finish(S); return; }
  S.n++; do S.topic = any(TOPICS, ctx); while (S.used.includes(S.topic) && S.used.length < TOPICS.length); S.used.push(S.topic);
  if (!alive(S).includes(S.cur)) pass(S, ctx); S.lost = null; go(S, 'show', ctx, T.show);
}
export default {
  key: 'bomb', title: '폭탄 돌리기', min: 2, max: 10,
  rules: '주제에 맞는 말을 하고 폭탄을 넘기세요. 터질 때 들고 있으면 져요.',
  init(S, players, ctx) { const l = players.length <= 3 ? 2 : 1; Object.assign(S, { id: newId(), order: players, gone: [], life: Object.fromEntries(players.map((u) => [u, l])), outs: [], used: [], cur: any(players, ctx), n: 0, pn: 0, got: 0 }); round(S, ctx); },
  input(S, uid, m, ctx) { if (!S.over && S.ph === 'play' && uid === S.cur && m.a === 'pass' && ctx.now() - S.got >= T.hold) pass(S, ctx); },
  tick(S, ctx) {
    if (S.over) return false;
    if (S.gone.includes(S.cur) && alive(S).length > 1) { pass(S, ctx); return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'show') { S.got = ctx.now(); S.len = 16000 + ctx.rnd() * 26000; go(S, 'play', ctx, S.len); }
    else if (S.ph === 'play') { S.life[S.cur]--; S.lost = S.cur; if (!S.life[S.cur]) S.outs.push(S.cur); go(S, 'boom', ctx, T.boom); }
    else round(S, ctx);
    return true;
  },
  bot(S, uid, ctx, mem) {
    if (S.over || S.ph !== 'play' || S.cur !== uid) return null;
    if (mem.p !== S.pn) { mem.p = S.pn; mem.at = ctx.now() + 1300 + ctx.rnd() * 3000; return null; }
    return ctx.now() >= mem.at ? { a: 'pass' } : null;
  },
  leave(S, uid, ctx) { if (!S.gone.includes(uid)) S.gone.push(uid); if (!humans(S).length || alive(S).length < 2) finish(S); else if (S.cur === uid) pass(S, ctx); },
  pub: (S, ctx) => ({ id: S.id, order: S.order, gone: S.gone, outs: S.outs, ph: S.ph, left: S.ph === 'play' ? 0 : S.until - ctx.now(), cur: S.cur, n: S.n, pn: S.pn, topic: S.topic, life: S.life, lost: S.lost || null, f: S.ph === 'play' ? Math.min(1, (ctx.now() - S.t0) / S.len) : 0 }),
  status: () => '', badge: (s, u) => (s.life[u] > 0 ? '♥'.repeat(s.life[u]) : ''), isBot,
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') { const o = [...s.order.filter((u) => !s.outs.includes(u)), ...s.outs.slice().reverse()]; return panel(rank(o.map((u, i) => [u, '', !i]), nm)); }
    if (s.ph === 'boom') return panel(`<div class="pt-mid"><b class="pt-boom">펑!</b><b class="pt-h">${nm(s.lost)}</b></div>`, 'boom');
    const my = s.cur === me;
    return panel(`<div class="pt-mid"><b class="pt-big">${esc(s.topic)}</b><div class="op-bomb on">${BOMB_SVG}</div><span class="pt-k">${s.ph === 'show' ? `${my ? '나' : nm(s.cur)}부터 시작해요` : my ? '말하고 넘기세요!' : `${nm(s.cur)} 님이 들고 있어요`}</span></div>${my && s.ph === 'play' ? '<button class="pt-btn" data-a="pass">넘기기</button>' : ''}`, my && s.ph === 'play' ? 'my' : '');
  },
};
