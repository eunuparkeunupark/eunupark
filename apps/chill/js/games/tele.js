// 텔레스트레이션(2~10명, 그림 전화기): 시작할 때 모드·턴 수·시간·첫 낱말(랜덤/직접)을 고르고(ph 'set') 다 같이 동시에 그리고 적는다. 로봇은 못 그리므로 사람만 돌아간다.
// 책 b 의 s 번째 장은 (b + s) 번째 사람이 한다. 한 장이 그림인지 글인지, 무엇을 보고 하는지는 모드의 step(s, 장 수) 이 정한다:
//   { d: 1 그림 · 0 글, see: 'word' 낱말 · 'pic' 앞 그림 · 'onion' 앞 그림을 비춰 · 'base' 앞 그림 위에 이어 · 'miss' 앞 그림에 구멍 · 'strip' 앞 그림 맨 아래만, lab 할 일, k 시간 배율 }
// 그림은 상태에 싣지 않는다: 그린 사람이 DataChannel 'tdw' 로 모두에게(js/teleui.js). 다른 책의 낱말은 공개 전에 보내지 않는다.
import { L as tr, B } from '../i18n.js';
import { LIAR_TOPICS } from './liar-words.js';
import { esc, isBot, live, humans, newId, norm, go, any, panel, secs } from './kit.js';
const T = { draw: 60000, guess: 35000, first: 45000, vote: 30000, res: 7000, pass: 1300, text: 3000, pic: 4000, hold: 14000 };
const WORDS = LIAR_TOPICS.filter((t) => !['movie', 'country'].includes(t.k)).flatMap((t) => t.words);
// 여럿이 같은 주제로 그리는 모드(다 같이 한 장·명작 대결·애니메이션·이어 그리기)의 주제
const SCENES = tr(['우주에서 라면 먹는 고양이', '회사 가기 싫은 곰', '근육질 붕어빵', '지각한 산타', '바다에 놀러 간 눈사람', '첫 데이트하는 좀비', '다이어트 실패한 용', '노래방에 간 외계인', '비 오는 날의 우산 도둑', '치킨을 두고 싸우는 형제', '번지점프하는 할머니', '목욕하는 강아지', '무대 공포증 있는 호랑이', '김밥이 되고 싶은 밥', '시험 5분 전', '놀이공원에 간 공룡', '로봇의 결혼식', '몰래 야식 먹다 걸린 순간', '감자의 하루', '하늘을 나는 자전거', '무인도에서 배달 시키기', '낚시하다 상어 만난 사람', '세상에서 가장 웃긴 얼굴', '냉장고 속 파티'],
  ['A cat eating noodles in space', 'A bear who hates Mondays', 'A very buff donut', 'Santa running late', 'A snowman at the beach', 'A zombie on a first date', 'A dragon who failed a diet', 'An alien at karaoke', 'An umbrella thief in the rain', 'Brothers fighting over chicken', 'Grandma bungee jumping', 'A dog taking a bath', 'A tiger with stage fright', 'Five minutes before the exam', 'A dinosaur at a theme park', 'A robot wedding', 'Caught eating at midnight', 'A day in the life of a potato', 'A flying bicycle', 'Ordering delivery on a desert island', 'Meeting a shark while fishing', 'The funniest face ever', 'A party inside the fridge']);
const ABOUT = tr(['{n}의 10년 뒤', '화난 {n}', '{n}의 방', '{n}이(가) 요리하는 모습', '아침에 막 일어난 {n}', '{n}이(가) 동물이라면', '춤추는 {n}', '{n}의 이상형', '슈퍼히어로 {n}', '시험 보는 {n}', '{n}이(가) 가장 좋아하는 것', '롤러코스터 탄 {n}', '아기 때의 {n}', '{n}의 비밀', '귀신을 본 {n}', '무인도에 간 {n}'],
  ['{n} in ten years', 'Angry {n}', "{n}'s room", '{n} cooking', '{n} right after waking up', '{n} as an animal', '{n} dancing', "{n}'s dream date", 'Superhero {n}', '{n} taking an exam', "{n}'s favorite thing", '{n} on a roller coaster', 'Baby {n}', "{n}'s secret", '{n} seeing a ghost', '{n} on a desert island']);

const D = (see, lab = '', k = 1) => ({ d: 1, see, lab, k }), Wr = (lab = '') => ({ d: 0, see: 'pic', lab, k: 1 });
const DRAW = tr('그리세요', 'Draw it'), WHAT = tr('뭘 그린 걸까요?', 'What is this?'), COPY = tr('똑같이 따라 그리세요', 'Copy this drawing');
const alt = (s) => (s % 2 ? Wr(WHAT) : D('word'));
const BG = [tr('배경을 그리세요', 'Draw the background'), tr('주인공을 그려 넣으세요', 'Add the main character'), tr('소품·말풍선을 그려 넣으세요', 'Add props and speech bubbles')], BODY = [tr('머리', 'Head'), tr('몸통', 'Body'), tr('다리', 'Legs')];
// even = 장 수가 짝수여야 함(마지막은 글) · fix = 장 수 고정 · rounds = 턴 수 대신 판 수 · show = 보여 주는 모양(list 한 장씩 · one 한 장에 쌓기 · anim 움직이기 · body 이어 붙이기) · src 첫 낱말
export const MODES = {
  basic: { n: tr('기본', 'Classic'), t: tr('그림 → 낱말 → 그림', 'Draw, guess, draw again'), even: 1, step: alt, show: 'list', own: 1 },
  copy: { n: tr('따라 그리기', 'Copycat'), t: tr('앞 그림을 따라 그려요. 시간이 점점 줄어요', 'Copy the last drawing. Less time every turn'), step: (s) => (s ? D('pic', COPY, Math.max(0.25, 0.78 ** s)) : D('word')), show: 'list', own: 1 },
  anim: { n: tr('애니메이션', 'Animation'), t: tr('한 장씩 이어 그려서 움직이는 그림', 'Frame by frame into a moving picture'), step: (s) => (s ? D('onion', tr('다음 장면을 그리세요', 'Draw the next frame'), 0.75) : D('word', '', 0.75)), show: 'anim', word: 1, src: 'scene', own: 1 },
  secret: { n: tr('깜깜이', 'Blind Pen'), t: tr('내가 그리는 게 안 보여요', "You can't see what you draw"), even: 1, blind: 1, step: alt, show: 'list', own: 1 },
  friend: { n: tr('친구 그리기', 'About Us'), t: tr('같이 하는 친구들이 주제예요', 'Every prompt is about one of you'), even: 1, step: alt, show: 'list', src: 'about' },
  story: { n: tr('이야기', 'Story'), t: tr('그림을 보고 다음 이야기를 이어 써요', 'Look at the picture and write what happens next'), even: 1, step: (s) => (s % 2 ? Wr(tr('다음에 무슨 일이 생길까요?', 'What happens next?')) : D('word')), show: 'list', src: 'scene', own: 1 },
  add: { n: tr('이어 그리기', 'Add On'), t: tr('한 장에 돌아가며 덧그려요', 'Everyone adds to the same drawing'), step: (s) => (s ? D('base', tr('더 그려 넣으세요', 'Add something'), 0.6) : D('word', '', 0.6)), show: 'one', word: 1, src: 'scene', own: 1 },
  scene: { n: tr('배경과 주인공', 'Scene Builder'), t: tr('배경 → 주인공 → 소품', 'Background, hero, then props'), fix: 3, step: (s) => D(s ? 'base' : 'word', BG[s], 0.8), show: 'one', word: 1, src: 'scene', own: 1 },
  miss: { n: tr('빠진 조각', 'Missing Piece'), t: tr('뻥 뚫린 곳을 채워 그려요', 'Fill in the hole in the drawing'), step: (s) => (s ? D('miss', tr('빈 곳을 채우세요', 'Fill the empty part'), 0.55) : D('word')), show: 'one', src: 'scene', own: 1 },
  body: { n: tr('머리 몸통 다리', 'Head Body Legs'), t: tr('앞 사람 그림 끝만 보고 이어 그려요', 'You only see the edge of the last part'), fix: 3, step: (s) => D(s ? 'strip' : 'none', BODY[s], 0.8), show: 'body', src: 'none' },
  sand: { n: tr('샌드위치', 'Sandwich'), t: tr('처음과 끝만 낱말, 가운데는 모두 따라 그리기', 'Words at both ends, copies in between'), min: 3, step: (s, n) => (s === n - 1 ? Wr(WHAT) : s ? D('pic', COPY, 0.7) : D('word')), show: 'list', own: 1 },
  coop: { n: tr('다 같이 한 장', 'One Canvas'), t: tr('한 도화지에 모두 동시에 그려요', 'Everyone draws on one canvas at once'), fix: 1, rounds: 1, step: () => D('coop', '', 1.3), show: 'one', word: 1, src: 'scene' },
  best: { n: tr('명작 대결', 'Masterpiece'), t: tr('같은 주제로 그리고 투표해요', 'Same prompt, then vote for the best'), fix: 1, rounds: 1, vote: 1, step: () => D('word', '', 1.6), show: 'list', word: 1, src: 'scene' },
};
const SPEED = { fast: 0.6, normal: 1, slow: 1.7 };
const auto = (m, n) => { const M = MODES[m]; if (M.rounds) return 3; if (M.fix) return M.fix; const v = Math.max(4, Math.min(8, n)); return M.even ? v - (v % 2) : Math.max(M.min || 2, v); };
export const steps = (n) => auto('basic', n);
const range = (m) => { const M = MODES[m]; return M.rounds ? [1, 8, 1] : M.fix ? [M.fix, M.fix, 1] : M.even ? [2, 16, 2] : [M.min || 2, 16, 1]; };
let memo = { m: 'basic', t: {}, sp: 'normal', own: false }; // 이 기기가 호스트일 때 마지막으로 고른 설정(다시 할 때 그대로)
const turns = (S) => { const [a, b] = range(S.cfg.m); return Math.max(a, Math.min(b, S.cfg.t[S.cfg.m] || auto(S.cfg.m, S.h.length))); };

const who = (S, b, s) => S.h[(b + s) % S.h.length];
const bookOf = (S, u, s = S.s) => { const n = S.h.length, i = S.h.indexOf(u); return i < 0 ? -1 : (((i - s) % n) + n) % n; };
const text = (S, b, s) => { for (let k = s - 1; k >= 0; k--) if (S.t[b][k]) return S.t[b][k]; return S.w[b]; }; // s 장을 하는 사람이 받을 글
const todo = (S) => S.h.filter((u) => !S.gone.includes(u) && !S.done.includes(u));
const st = (S, s = S.s) => MODES[S.mode].step(s, S.total);
function step(S, ctx) { S.done = []; const q = st(S); go(S, q.d ? 'draw' : 'guess', ctx, (q.d ? T.draw : T.guess) * q.k * SPEED[S.sp]); }
function pickWord(S, ctx, src) {
  if (src === 'none') return '';
  if (src === 'about') return any(ABOUT, ctx).replace('{n}', (ctx.name && ctx.name(any(S.h, ctx))) || tr('친구', 'A friend'));
  const L = S.words || (src === 'scene' ? SCENES : WORDS); let w, i = 0; do w = any(L, ctx); while (S.used.includes(w) && i++ < 60); S.used.push(w); return w;
}
function round(S, ctx) {
  const M = MODES[S.mode]; S.n++; S.h = humans(S); S.s = 0; S.round = `${S.id}:${S.n}`; S.t = S.h.map(() => []); S.votes = {};
  if (M.rounds) { const w = pickWord(S, ctx, 'scene'); S.w = S.h.map(() => w); } else S.w = S.h.map(() => pickWord(S, ctx, M.src || 'word'));
  if (M.own && S.own) { S.done = []; go(S, 'first', ctx, T.first * SPEED[S.sp]); } else step(S, ctx);
}
function begin(S, ctx) {
  const M = MODES[S.cfg.m]; S.mode = S.cfg.m; S.sp = S.cfg.sp; S.own = !!(M.own && S.cfg.own); const v = turns(S); S.total = M.rounds ? 1 : v; S.rounds = M.rounds ? v : 1; S.scores = {};
  memo = { m: S.cfg.m, t: { ...S.cfg.t }, sp: S.cfg.sp, own: S.cfg.own }; round(S, ctx);
}
function turn(S, ctx) { // 다음 장 → 책을 다 돌았으면 공개(명작 대결은 투표)
  if (S.first) { S.first = false; step(S, ctx); return; }
  if (++S.s < S.total) { step(S, ctx); return; }
  const M = MODES[S.mode], books = S.mode === 'coop' ? [{ r: S.round, b: 0, o: null, w: S.w[0], m: S.mode, p: S.h.map((u, i) => ({ u, d: 1, b: i })) }]
    : S.h.map((o, b) => ({ r: S.round, b, o, w: S.w[b], m: S.mode, p: Array.from({ length: S.total }, (_, s) => (st(S, s).d ? { u: who(S, b, s), d: 1 } : { u: who(S, b, s), t: S.t[b][s] || '' })) }));
  S.all.push(...books); S.rb = S.all.length - books.length;
  if (M.vote) { go(S, 'vote', ctx, T.vote); return; }
  open(S, ctx);
}
function open(S, ctx) { const all = MODES[S.mode].show === 'anim' || S.mode === 'coop'; S.rp = all ? S.all[S.rb].p.length : 0; go(S, 'reveal', ctx, all ? T.hold : T.text); }
function next(S, ctx) { if (S.n < S.rounds && humans(S).length > 1) { round(S, ctx); return; } finish(S); }
function page(S, ctx) {
  const n = S.all[S.rb].p.length;
  if (S.rp < n) { S.rp++; go(S, 'reveal', ctx, S.rp >= n ? T.hold : S.all[S.rb].p[S.rp - 1].d ? T.pic : T.text); return; }
  if (++S.rb < S.all.length) { open(S, ctx); return; }
  next(S, ctx);
}
function finish(S) {
  S.ph = 'end'; const top = Math.max(0, ...Object.values(S.scores));
  if (MODES[S.mode].vote && top > 0) { S.over = { win: S.order.filter((u) => S.scores[u] === top) }; return; }
  if (['basic', 'secret', 'friend', 'sand'].includes(S.mode)) { const ok = S.all.filter(same).length; S.over = { text: ok ? B(`${S.all.length}개 중 ${ok}개가 끝까지 살아남았어요`, `${ok} of ${S.all.length} made it to the end`) : B('하나도 못 살아남았어요', 'None made it to the end') }; } else S.over = { text: B('작품 완성!', 'All done!') };
}
function count(S, ctx) { // 투표 결과
  S.got = {}; for (const [u, b] of Object.entries(S.votes)) if (S.h[b] && S.h[b] !== u) S.got[S.h[b]] = (S.got[S.h[b]] || 0) + 1;
  for (const u in S.got) S.scores[u] = (S.scores[u] || 0) + S.got[u]; go(S, 'res', ctx, T.res);
}
export const same = (b) => { const l = b.p[b.p.length - 1]; return !!l.t && norm(l.t) === norm(b.w); };
const tight = ['basic', 'secret', 'friend', 'sand']; // 마지막 낱말이 처음과 같은지 보는 모드
const pic = (r, b, s, m = '', n = 0) => `<div class="tl-pic${m === 'body' ? ' tall' : ''}"><canvas data-tl="${r}:${b}:${s}"${m ? ` data-m="${m}" data-n="${n}"` : ''}></canvas></div>`;
export function bookHTML(B, n, nm) {
  const M = MODES[B.m] || MODES.basic, w = B.w ? `<div class="tl-p w"><span>${B.o && !M.rounds ? tr(`${nm(B.o)}의 ${M.src ? '주제' : '낱말'}`, `${nm(B.o)}'s ${M.src ? 'prompt' : 'word'}`) : tr('주제', 'Prompt')}</span><b>${esc(B.w)}</b></div>` : '';
  if (M.show !== 'list') { // 한 화면에 큰 그림 하나
    const k = Math.min(n, B.p.length), us = (B.m === 'coop' || M.show === 'anim' ? B.p : B.p.slice(Math.max(0, k - 1), k)).map((p) => nm(p.u));
    return `<div class="tl-book one">${w}${k ? `<div class="tl-p">${pic(B.r, B.b, k - 1, B.m, B.p.length)}<span>${k === B.p.length && M.show !== 'anim' && B.m !== 'coop' ? [...new Set(B.p.map((p) => nm(p.u)))].join(' · ') : [...new Set(us)].join(' · ')}</span></div>` : ''}</div>`;
  }
  let h = w;
  for (let i = 0; i < Math.min(n, B.p.length); i++) { const p = B.p[i]; h += p.d ? `<div class="tl-p"><span>${nm(p.u)}</span>${pic(B.r, B.b, i)}</div>` : `<div class="tl-p t"><span>${nm(p.u)}</span><b${i === B.p.length - 1 && tight.includes(B.m) ? ` class="${same(B) ? 'ok' : 'no'}"` : ''}>${p.t ? esc(p.t) : '…'}</b></div>`; }
  return `<div class="tl-book">${h}</div>`;
}
const SAVE = (b) => `<button class="pt-btn gray tl-save" data-save="${b.r}:${b.b}">${MODES[b.m]?.show === 'anim' ? tr('GIF 저장', 'Save GIF') : tr('저장', 'Save')}</button>`;
// 모드마다 작은 그림(고르는 화면)
const I = (d) => `<svg viewBox="0 0 48 36" aria-hidden="true">${d}</svg>`, pg = (x, y, w = 17, h = 13) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2.5"/>`;
const ICON = {
  basic: I(pg(3, 5) + '<path d="M24 11h8M29 7l4 4-4 4M8 14l3-4 3 3 2-1"/><path d="M27 27h16M27 32h10"/>'), copy: I(pg(4, 8, 18, 20) + pg(26, 8, 18, 20) + '<circle cx="13" cy="18" r="4"/><circle cx="35" cy="18" r="4"/>'), anim: I('<rect x="4" y="6" width="40" height="24" rx="3"/><path d="M4 12h40M4 24h40M12 6v6M20 6v6M28 6v6M36 6v6M12 24v6M20 24v6M28 24v6M36 24v6"/><path class="f" d="M21 14.5l7 3.5-7 3.5z"/>'),
  secret: I('<path d="M6 18q18-20 36 0q-18 20-36 0z"/><circle cx="24" cy="18" r="5"/><path d="M8 32L40 4"/>'), friend: I('<circle cx="17" cy="12" r="6"/><path d="M6 31q0-11 11-11t11 11"/><circle cx="34" cy="14" r="5"/><path d="M32 22q10-1 10 9"/>'), story: I('<path d="M24 8q-8-5-19-3v23q11-2 19 3q8-5 19-3V5q-11-2-19 3zM24 8v23M10 12h8M10 18h8M30 12h8M30 18h8"/>'),
  add: I(pg(5, 4, 38, 28) + '<path d="M12 25l7-9 6 6 4-5 7 8M33 8v8M29 12h8"/>'), scene: I(pg(5, 4, 38, 28) + '<path d="M5 24q9-9 18-3t20-3"/><circle cx="35" cy="11" r="3"/><circle cx="20" cy="14" r="4"/><path d="M20 18v7"/>'), miss: I('<path d="M43 14V7a3 3 0 0 0-3-3H8a3 3 0 0 0-3 3v22a3 3 0 0 0 3 3h32a3 3 0 0 0 3-3v-4"/><rect x="28" y="12" width="17" height="13" rx="2" stroke-dasharray="3 3"/>'),
  body: I('<rect x="13" y="2" width="22" height="32" rx="3"/><path d="M13 12.5h22M13 23.5h22" stroke-dasharray="3 2.5"/><circle cx="24" cy="7.5" r="2.6"/><path d="M24 13v8M19 16h10M24 24v3l-3 5M24 27l3 5"/>'), sand: I('<path d="M6 13q0-9 18-9t18 9zM6 24h36q0 8-6 8H12q-6 0-6-8z"/><path d="M5 18.5q4-3 8 0t8 0 8 0 8 0 6 0"/>'), coop: I(pg(12, 9, 24, 18) + '<path d="M3 5l7 6M45 5l-7 6M3 32l7-6M45 32l-7-6"/>'), best: I('<path d="M15 5h18v9q0 8-9 8t-9-8zM15 8H8q0 8 8 8M33 8h7q0 8-8 8M24 22v6M17 31h14"/>'),
};
function setup(s) {
  const c = s.cfg, M = MODES[c.m], [a, b] = s.range, seg = (k, v, l) => `<button class="${String(c[k]) === v ? 'on' : ''}" data-a="set" data-k="${k}" data-v="${v}">${l}</button>`;
  return panel(`<div class="tl-modes">${Object.entries(MODES).map(([k, m]) => `<button class="tl-mode${k === c.m ? ' on' : ''}" data-a="set" data-k="m" data-v="${k}">${ICON[k]}<b>${m.n}</b></button>`).join('')}</div>
    <div class="tl-desc"><b>${M.n}</b><span>${M.t}</span></div>
    <div class="tl-opts"><div><span>${M.rounds ? tr('판', 'Rounds') : tr('턴', 'Turns')}</span><div class="tl-step"><button data-a="set" data-k="t" data-v="-1" ${s.turns <= a ? 'disabled' : ''} aria-label="${tr('줄이기', 'Less')}">−</button><b>${s.turns}</b><button data-a="set" data-k="t" data-v="1" ${s.turns >= b ? 'disabled' : ''} aria-label="${tr('늘리기', 'More')}">+</button></div></div>
      <div><span>${tr('시간', 'Time')}</span><div class="seg">${seg('sp', 'fast', tr('짧게', 'Short'))}${seg('sp', 'normal', tr('보통', 'Normal'))}${seg('sp', 'slow', tr('길게', 'Long'))}</div></div>
      ${M.own ? `<div><span>${M.src ? tr('첫 주제', 'First prompt') : tr('첫 낱말', 'First word')}</span><div class="seg">${seg('own', 'false', tr('랜덤', 'Random'))}${seg('own', 'true', tr('직접 쓰기', 'Write it'))}</div></div>` : ''}</div>
    <button class="pt-btn" data-a="go">${tr('시작', 'Start')}</button>`, 'tl-set');
}
export default {
  key: 'tele', title: tr('텔레스트레이션', 'Sketch & Pass'), min: 2, max: 10,
  rules: tr('낱말을 그리면 옆 사람이 보고 낱말로 적고, 그걸 또 그려요. 따라 그리기·애니메이션·명작 대결 같은 모드도 고를 수 있어요.', 'Draw a word, the next player writes what they see, and it gets drawn again. Pick a mode like Copycat, Animation or Masterpiece.'),
  init(S, players, ctx) {
    Object.assign(S, { id: newId(), order: players, gone: [], n: 0, used: [], all: [], done: [], words: ctx.pack ? ctx.pack.items : null, scores: {}, votes: {}, t: [], w: [], total: 0, s: 0, round: '', mode: 'basic', cfg: { ...memo, t: { ...memo.t } } });
    S.h = humans(S); go(S, S.h.length < 2 ? 'none' : 'set', ctx, 0);
  },
  input(S, uid, m, ctx) {
    if (S.over || S.gone.includes(uid) || isBot(uid)) return;
    if (S.ph === 'set') {
      const c = S.cfg;
      if (m.a === 'go') begin(S, ctx);
      else if (m.a === 'set' && m.k === 'm' && Object.hasOwn(MODES, m.v)) c.m = m.v;
      else if (m.a === 'set' && m.k === 'sp' && Object.hasOwn(SPEED, m.v)) c.sp = m.v;
      else if (m.a === 'set' && m.k === 'own') c.own = String(m.v) === 'true';
      else if (m.a === 'set' && m.k === 't') { const [a, b, g] = range(c.m); c.t[c.m] = Math.max(a, Math.min(b, turns(S) + (+m.v > 0 ? g : -g))); }
      return;
    }
    if (S.ph === 'reveal') { if (m.a === 'next' && S.rp >= S.all[S.rb].p.length) page(S, ctx); return; }
    if (S.ph === 'vote') { const b = +m.v; if (m.a === 'vote' && S.h[b] && S.h[b] !== uid && S.h.includes(uid)) { S.votes[uid] = b; if (S.h.every((u) => S.gone.includes(u) || S.votes[u] != null)) count(S, ctx); } return; }
    const i = S.h.indexOf(uid); if (i < 0) return;
    const clean = (v, n) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, n), first = S.ph === 'first' || S.first;
    if (m.a === 'say' && first) { const v = clean(m.v, 40); if (!v || (m.r && m.r !== `${S.round}:f`)) return; S.w[i] = v; }
    else if (first || S.ph === 'res') return;
    else if (m.a === 'drawn' && st(S).d && m.r === `${S.round}:${S.s}`) { /* 그림은 DataChannel 로 */ }
    else if (m.a === 'say' && !st(S).d) { const v = clean(m.v, 40); if (!v || (m.r && m.r !== `${S.round}:${S.s}`)) return; S.t[bookOf(S, uid)][S.s] = v; }
    else return;
    if (!S.done.includes(uid)) S.done.push(uid);
    if (S.ph !== 'pass' && !todo(S).length) pass(S, ctx, 500);
  },
  tick(S, ctx) {
    if (S.over || S.ph === 'set') return false;
    if (S.ph === 'none') { S.ph = 'end'; S.over = { text: B('사람이 두 명은 있어야 해요', 'You need at least two people') }; return true; }
    if (ctx.now() < S.until) return false;
    if (S.ph === 'reveal') page(S, ctx); else if (S.ph === 'pass') turn(S, ctx); else if (S.ph === 'vote') count(S, ctx); else if (S.ph === 'res') next(S, ctx); else pass(S, ctx, T.pass);
    return true;
  },
  bot: () => null,
  leave(S, uid, ctx) {
    if (!S.gone.includes(uid)) S.gone.push(uid); if (S.over) return;
    if (humans(S).length < (S.ph === 'reveal' ? 1 : 2)) { S.ph = 'end'; S.over = { text: B('사람이 두 명은 있어야 해요', 'You need at least two people') }; return; }
    if (S.ph === 'set') S.h = humans(S); else if (['draw', 'guess', 'first'].includes(S.ph) && !todo(S).length) pass(S, ctx, 500);
  },
  pub(S, ctx) {
    const o = { id: S.id, order: S.order, gone: S.gone, round: S.round, ph: S.ph, mode: S.mode, left: S.ph === 'set' ? 0 : Math.max(0, S.until - ctx.now()), n: S.n, rounds: S.rounds, s: S.s, total: S.total, h: S.h, done: S.done, scores: S.scores, first: !!S.first, all: S.over || S.ph === 'end' ? S.all : [] };
    if (S.ph === 'set') Object.assign(o, { cfg: S.cfg, turns: turns(S), range: range(S.cfg.m) });
    if (S.ph === 'reveal') Object.assign(o, { book: { ...S.all[S.rb], p: S.all[S.rb].p.slice(0, S.rp) }, len: S.all[S.rb].p.length, rp: S.rp, bi: S.rb + 1, bn: MODES[S.mode].rounds ? S.rounds : S.all.length });
    if (S.ph === 'vote' || S.ph === 'res') Object.assign(o, { word: S.w[0], voted: Object.keys(S.votes), got: S.ph === 'res' ? S.got : null });
    return o;
  },
  priv(S, u) {
    if (S.over || !['draw', 'guess', 'pass'].includes(S.ph) || S.first) return S.ph === 'vote' ? { v: S.votes[u] ?? null } : null;
    const b = bookOf(S, u); if (b < 0) return null; const M = MODES[S.mode], q = st(S);
    return { k: `${S.round}:${S.s}`, b, see: q.see, lab: q.lab, ...(q.see === 'word' || (M.word && q.d) ? { w: text(S, b, S.s) } : {}), ...(!q.d || ['pic', 'onion', 'base', 'miss', 'strip'].includes(q.see) ? { pic: S.s - 1 } : {}) };
  },
  status: (s) => (s.ph === 'set' ? tr('어떤 모드로 할까요?', 'Pick a mode') : s.mode && s.ph !== 'end' ? MODES[s.mode].n : ''), isBot,
  badge: (s, u) => (s.mode === 'best' && s.ph !== 'set' ? String(s.scores[u] || 0) : ''),
  under: (s, u) => ((['draw', 'guess', 'pass', 'first'].includes(s.ph) && s.done.includes(u)) || (s.ph === 'vote' && s.voted.includes(u)) ? tr('<span class="dr-ok">완료</span>', '<span class="dr-ok">Done</span>') : ''),
  view(s, priv, me, nm, ui, over) {
    if (over || s.ph === 'end') {
      if (!s.all.length) return ''; const i = Math.min(s.all.length - 1, +ui.b || 0), b = s.all[i], M = MODES[b.m];
      return panel(`<div class="tl-tabs">${s.all.map((x, k) => `<button class="${k === i ? 'on' : ''}" data-a="ui" data-k="b" data-v="${k}">${esc(M.vote || !x.w ? nm(x.o) : x.w)}</button>`).join('')}</div>${bookHTML(b, 99, nm)}${SAVE(b)}`, 'tl-panel tl-rev');
    }
    if (s.ph === 'set') return setup(s);
    if (s.ph === 'none') return '';
    if (s.ph === 'reveal') return panel(`<div class="dr-top"><div class="dr-w"><span class="dr-n">${s.bi}/${s.bn}</span></div></div>${bookHTML({ ...s.book, p: s.book.p.length < s.len ? [...s.book.p, null] : s.book.p }, s.rp, nm)}${s.rp >= s.len ? `<div class="tl-btns">${SAVE(s.book)}${tr('<button class="pt-btn" data-a="next">다음</button>', '<button class="pt-btn" data-a="next">Next</button>')}</div>` : ''}`, 'tl-panel tl-rev');
    if (s.ph === 'vote' || s.ph === 'res') {
      const res = s.ph === 'res', top = res ? Math.max(1, ...Object.values(s.got)) : 0, v = priv ? priv.v : null;
      return panel(`<div class="dr-top"><div class="dr-w"><b>${esc(s.word)}</b><span class="dr-n">${res ? '' : tr('가장 잘 그린 그림은?', 'Which one is best?')}</span></div>${res ? '' : secs(s)}</div><div class="tl-gal" style="--c:${Math.ceil(Math.sqrt(s.h.length * 1.3))}">${s.h.map((u, b) => `<button class="tl-g${v === b && !res ? ' on' : ''}${res && s.got[u] === top ? ' win' : ''}" ${res || u === me ? 'disabled' : `data-a="vote" data-v="${b}"`}>${pic(s.round, b, 0)}<span>${res ? `${nm(u)} <b>+${s.got[u] || 0}</b>` : u === me ? tr('내 그림', 'Mine') : ''}</span></button>`).join('')}</div>`, 'tl-panel tl-vote');
    }
    const M = MODES[s.mode], cnt = `<span class="dr-n">${M.rounds ? `${s.n}/${s.rounds}` : `${s.s + 1}/${s.total}`}</span>`, top = (t, c = cnt) => `<div class="dr-top"><div class="dr-w"><b>${t}</b>${c}</div>${s.ph === 'pass' ? '' : secs(s)}</div>`, wait = tr('<span class="pt-k">다른 사람을 기다려요</span>', '<span class="pt-k">Waiting for the others</span>');
    const ask = (hint) => (s.done.includes(me) ? wait : `<form class="dr-form" data-a="say"><input class="dr-in" name="tl-say" maxlength="40" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="send" autofocus placeholder="${hint}"><button class="pt-btn tl-go">${tr('완료', 'Done')}</button></form>`);
    if (!s.h.includes(me)) return panel(`${top('')}<div class="pt-mid"><b class="pt-h">${s.ph === 'draw' ? tr('그리는 중', 'Drawing') : tr('적는 중', 'Writing')}</b></div>`);
    if (s.ph === 'first' || s.first) return panel(`${top(M.src ? tr('첫 주제를 써 주세요', 'Write the first prompt') : tr('첫 낱말을 써 주세요', 'Write the first word'), '')}<div class="pt-mid"><span class="pt-k">${tr('옆 사람이 그릴 거예요. 웃길수록 좋아요', 'Someone will have to draw it. The sillier the better')}</span></div>${ask(M.src ? tr('예: 우주에서 라면 먹는 고양이', 'e.g. A cat eating noodles in space') : tr('예: 화난 붕어빵', 'e.g. An angry donut'))}`);
    const P = priv && priv.k === `${s.round}:${s.s}` ? priv : null; if (!P) return panel(`${top('')}<div class="pt-mid"></div>`);
    if (P.see === 'pic' && !M.step(s.s, s.total).d) return panel(`${top(P.lab)}${pic(s.round, P.b, P.pic)}${ask(s.mode === 'story' ? tr('다음 이야기', 'What happens next') : tr('보이는 대로 적기', 'Write what you see'))}`, 'tl-panel');
    return panel(`${top(P.w ? `${esc(P.w)}${P.lab ? `<i class="tl-lab">${P.lab}</i>` : ''}` : P.lab || DRAW)}<div class="tl-draw${P.see === 'pic' ? ' two' : ''}">${P.see === 'pic' ? pic(s.round, P.b, P.pic) : ''}<div class="tl-slot" data-k="${P.k}:${P.b}" data-see="${P.see}"${M.blind ? ' data-blind="1"' : ''}${s.done.includes(me) ? ' data-done="1"' : ''}></div></div>`, 'tl-panel tl-dw');
  },
};
function pass(S, ctx, ms) { if (S.ph === 'first') S.first = true; go(S, 'pass', ctx, ms); } // 첫 글을 다 썼으면 그다음 turn() 이 그리기부터
