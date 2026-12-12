// 끝말잇기(한글): 앞 단어의 끝 글자로 시작하는 명사를 제한 시간 안에. 사전은 data/ko-nouns.txt(hunspell 한국어 사전의 명사,
// 만드는 법은 tools/make-ko-nouns.py). 두음법칙(ㄹ→ㄴ·ㅇ, ㄴ→ㅇ)을 따르고, 이번 판에 쓴 단어와 이을 말이 없는 '한방 단어'는 안 된다.
// 틀린 단어는 다시 쓸 수 있고, 시간이 다 되면 탈락. 마지막 한 명이 이긴다. 제한 시간은 12초에서 판이 갈수록 7초까지 준다.
let WORDS = null, BY = null, loading = null;
export function loadDict() {
  if (WORDS) return Promise.resolve();
  return (loading ||= fetch(new URL('../../data/ko-nouns.txt', import.meta.url)).then((r) => r.text()).then((t) => {
    WORDS = new Set(t.split('\n').filter(Boolean)); BY = new Map();
    for (const w of WORDS) { const f = w[0]; if (!BY.has(f)) BY.set(f, []); BY.get(f).push(w); }
  }).catch(() => { loading = null; }));
}
// 두음법칙: 끝 글자 L 로 시작할 수 있는 첫 글자들
export function starts(L) {
  const c = L.charCodeAt(0) - 0xac00; if (c < 0 || c > 11171) return [L];
  const cho = Math.floor(c / 588), jung = Math.floor((c % 588) / 28), jong = c % 28, out = [L];
  const mk = (ch) => String.fromCharCode(0xac00 + ch * 588 + jung * 28 + jong);
  if (cho === 5) { if ([2, 6, 7, 12, 17, 20].includes(jung)) out.push(mk(11)); else if ([0, 1, 8, 11, 13, 18].includes(jung)) out.push(mk(2)); }
  else if (cho === 2 && [6, 12, 17, 20].includes(jung)) out.push(mk(11));
  return out;
}
const follow = (w, used) => starts(w[w.length - 1]).some((s) => (BY.get(s) || []).some((x) => !used.includes(x)));
const limit = (n) => Math.max(7, 12 - Math.floor(n / 4)) * 1000;

export default {
  key: 'wordchain', title: '끝말잇기', sub: 'Korean word chain', min: 2, max: 4,
  rules: '앞 단어의 끝 글자로 시작하는 명사를 시간 안에 써요. 두음법칙 OK, 한 번 쓴 단어·한방 단어는 안 돼요.',
  prepare: loadDict, ready: () => !!WORDS,
  init(S, players, ctx) {
    let w = '';
    const all = [...WORDS];
    for (let i = 0; i < 200; i++) { w = all[Math.floor(ctx.rnd() * all.length)]; if (w.length >= 2 && w.length <= 4 && starts(w[w.length - 1]).reduce((n, s) => n + (BY.get(s) || []).length, 0) >= 30) break; }
    Object.assign(S, { order: players, alive: players.slice(), turn: 0, word: w, used: [w], log: [{ u: null, w }], n: 0, until: ctx.now() + limit(0), msg: '' });
  },
  input(S, uid, m, ctx) {
    if (m.a !== 'word' || S.over || S.alive[S.turn] !== uid) return;
    const v = String(m.v || '').trim().normalize('NFC');
    const fail = (t) => { S.msg = t; S.msgU = uid; };
    if (!/^[가-힣]{2,}$/.test(v)) return fail('한글 두 글자 이상');
    if (!starts(S.word[S.word.length - 1]).includes(v[0])) return fail(`'${starts(S.word[S.word.length - 1]).join("' / '")}'(으)로 시작해야 해요`);
    if (S.used.includes(v)) return fail('이미 나온 단어');
    if (!WORDS.has(v)) return fail(`'${v}' 은(는) 사전에 없어요`);
    if (!follow(v, [...S.used, v])) return fail('한방 단어는 안 돼요');
    S.word = v; S.used.push(v); S.log.push({ u: uid, w: v }); if (S.log.length > 6) S.log.shift();
    S.n++; S.turn = (S.turn + 1) % S.alive.length; S.until = ctx.now() + limit(S.n); S.msg = '';
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    const out = S.alive[S.turn]; S.alive.splice(S.turn, 1); S.msg = 'OUT'; S.msgU = out; S.outU = out;
    if (S.alive.length <= 1) { S.over = { win: S.alive.slice() }; S.overU = S.alive[0] || null; return true; }
    S.turn %= S.alive.length; S.until = ctx.now() + limit(S.n); return true;
  },
  // 로봇: 이을 수 있는 사전 단어(두음 포함, 안 쓴 것, 한방 아님)를 2~4초 뒤에. 열 번에 한 번은 못 찾는다(시간 초과)
  bot(S, uid, ctx, mem) {
    if (S.over || S.alive[S.turn] !== uid) return null;
    if (mem.n !== S.n) { mem.n = S.n; mem.at = ctx.now() + 2000 + ctx.rnd() * 2000; mem.give = ctx.rnd() < 0.1; return null; }
    if (ctx.now() < mem.at || mem.give) return null;
    mem.at = Infinity;
    const L = S.word[S.word.length - 1], c = [];
    for (const st of starts(L)) for (const w of BY.get(st) || []) if (w.length <= 5 && !S.used.includes(w)) c.push(w);
    for (let k = 0; k < 40 && c.length; k++) { const i = Math.floor(ctx.rnd() * c.length), w = c[i]; if (follow(w, [...S.used, w])) return { a: 'word', v: w }; c.splice(i, 1); }
    return null;
  },
  leave(S, uid) {
    const i = S.alive.indexOf(uid); if (i < 0) return;
    S.alive.splice(i, 1); if (i < S.turn) S.turn--; S.turn = Math.max(0, S.turn % Math.max(1, S.alive.length));
    if (S.alive.length <= 1) { S.over = { win: S.alive.slice() }; S.overU = S.alive[0] || null; }
  },
  pub(S, ctx) { return { order: S.order, alive: S.alive, cur: S.alive[S.turn], word: S.word, log: S.log, n: S.n, left: S.until - ctx.now(), msg: S.msg, msgU: S.msgU, overU: S.overU }; },
  view(s, priv, me, nm, ui, over) {
    const L = s.word[s.word.length - 1], st = starts(L);
    const mine = !over && s.cur === me;
    return `<div class="tb-row">${s.order.map((u) => `<span class="tb-p${u === s.cur && !over ? ' on' : ''}${s.alive.includes(u) ? '' : ' out'}${over && u === s.overU ? ' win' : ''}">${nm(u)}</span>`).join('')}${over ? '' : `<span class="tb-t" data-until="${s.until}"></span>`}</div>
      <div class="wc-log">${s.log.map((x, i) => `<span class="${i === s.log.length - 1 ? 'last' : ''}">${x.w}</span>`).join('<i>→</i>')}</div>
      ${over ? '' : `<div class="wc-next">다음 글자 <b>${st.join(' / ')}</b></div>`}
      ${s.msg && !over ? `<div class="tb-msg">${s.msgU ? nm(s.msgU) + ': ' : ''}${s.msg}</div>` : ''}
      ${over ? '' : `<form class="tb-form" data-a="word"><input name="w" autocomplete="off" maxlength="12" placeholder="${mine ? `${st[0]}…` : `${nm(s.cur)} 차례`}" ${mine ? 'autofocus' : 'disabled'}><button class="tb-btn sm" ${mine ? '' : 'disabled'}>Enter</button></form>`}`;
  },
};
