// 끝말잇기(한글): 앞 단어의 끝 글자로 시작하는 명사를 제한 시간 안에. 사전은 data/ko-nouns.txt(hunspell 한국어 사전의 명사,
// 만드는 법은 tools/make-ko-nouns.py). 두음법칙(ㄹ→ㄴ·ㅇ, ㄴ→ㅇ)을 따르고, 이번 판에 쓴 단어와 이을 말이 없는 '한방 단어'는 안 된다.
// 화면은 책상 둘레 머리 위 카드(table.js 의 wcCard). 틀린 단어를 내거나 15초가 지나면 그 사람이 지고 판이 끝난다. 맞으면 0.9초 초록 카드 뒤 다음 사람.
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
const LIMIT = 15000, OK_MS = 900;

// 틀린 단어·시간 초과: 그 사람이 지고 판이 끝난다(나머지가 이김)
function lose(S, uid, w, why, ctx) {
  S.fail = { u: uid, w, why, at: ctx.now() }; S.msg = why; S.msgU = uid; S.bt = null;
  S.over = { win: S.alive.filter((u) => u !== uid), lose: uid }; S.overU = S.over.win[0] || null;
}
// 한 자씩 치는 모습: '차도' → ㅊ, 차, 찯(받침 먼저 붙음), 차ㄷ, 차도
export function stages(w) {
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const pre = w.slice(0, i), c = w.charCodeAt(i) - 0xac00;
    if (c < 0 || c > 11171) { out.push(pre + w[i]); continue; }
    const cho = Math.floor(c / 588), jung = Math.floor((c % 588) / 28), jong = c % 28;
    out.push(pre + 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'[cho]);
    out.push(pre + String.fromCharCode(0xac00 + cho * 588 + jung * 28));
    if (jong) out.push(pre + w[i]);
  }
  return out;
}

export default {
  key: 'wordchain', title: '끝말잇기', sub: 'Korean word chain', min: 2, max: 10,
  rules: '앞 단어의 끝 글자로 시작하는 명사를 15초 안에 써요. 틀리거나 시간이 지나면 끝. 두음법칙 OK, 한 번 쓴 단어·한방 단어는 안 돼요.',
  three: true, card: true, // 패널 대신 머리 위 카드(table.js)
  prepare: loadDict, ready: () => !!WORDS,
  init(S, players, ctx) {
    let w = '';
    const all = [...WORDS];
    for (let i = 0; i < 200; i++) { w = all[Math.floor(ctx.rnd() * all.length)]; if (w.length >= 2 && w.length <= 4 && starts(w[w.length - 1]).reduce((n, s) => n + (BY.get(s) || []).length, 0) >= 30) break; }
    Object.assign(S, { order: players, alive: players.slice(), turn: 0, word: w, used: [w], log: [{ u: null, w }], n: 0, until: ctx.now() + LIMIT, msg: '', ok: null, fail: null, bt: null });
  },
  input(S, uid, m, ctx) {
    if (S.over || S.alive[S.turn] !== uid) return;
    if (m.a === 'bt') { S.bt = { u: uid, w: String(m.w || '').slice(0, 12), t0: +m.t0 || 0, t1: +m.t1 || 0 }; return; } // 로봇이 치는 모습(표시용)
    if (m.a !== 'word') return;
    const v = String(m.v || '').trim().normalize('NFC').slice(0, 12);
    const L = S.word[S.word.length - 1];
    const why = !/^[가-힣]{2,}$/.test(v) ? '한글 두 글자 이상' : !starts(L).includes(v[0]) ? `'${starts(L).join("' / '")}'(으)로 시작해야 해요` : S.used.includes(v) ? '이미 나온 단어' : !WORDS.has(v) ? '사전에 없는 단어' : !follow(v, [...S.used, v]) ? '한방 단어' : '';
    if (why) return lose(S, uid, v, why, ctx);
    S.ok = { u: uid, w: v, p: S.word, at: ctx.now() }; S.bt = null;
    S.word = v; S.used.push(v); S.log.push({ u: uid, w: v }); if (S.log.length > 6) S.log.shift();
    S.n++; S.turn = (S.turn + 1) % S.alive.length; S.until = ctx.now() + OK_MS + LIMIT; S.msg = '';
  },
  tick(S, ctx) {
    if (S.over || ctx.now() < S.until) return false;
    lose(S, S.alive[S.turn], '', '시간 초과', ctx); return true;
  },
  // 로봇: 이을 수 있는 사전 단어(두음 포함, 안 쓴 것, 한방 아님)를 고르고 한 자씩 친 뒤 낸다. 스무 번에 한 번은 틀린 단어
  bot(S, uid, ctx, mem) {
    if (S.over || S.alive[S.turn] !== uid) return null;
    if (mem.n !== S.n) {
      mem.n = S.n; mem.sent = false;
      const L = S.word[S.word.length - 1], c = [];
      for (const st of starts(L)) for (const w of BY.get(st) || []) if (w.length <= 5 && !S.used.includes(w)) c.push(w);
      let w = null;
      for (let k = 0; k < 40 && c.length; k++) { const i = Math.floor(ctx.rnd() * c.length); if (follow(c[i], [...S.used, c[i]])) { w = c[i]; break; } c.splice(i, 1); }
      if (!w || ctx.rnd() < 0.05) { const all = [...WORDS]; for (let k = 0; k < 50; k++) { const x = all[Math.floor(ctx.rnd() * all.length)]; if (x.length <= 4 && !starts(L).includes(x[0])) { w = x; break; } } }
      if (!w) { mem.w = null; return null; }
      const t0 = Math.max(ctx.now(), S.until - LIMIT) + 700 + ctx.rnd() * 1500;
      mem.w = w; mem.t1 = t0 + stages(w).length * (170 + ctx.rnd() * 90);
      return { a: 'bt', w, t0, t1: mem.t1 };
    }
    if (!mem.w || mem.sent || ctx.now() < mem.t1 + 300) return null;
    mem.sent = true; return { a: 'word', v: mem.w };
  },
  leave(S, uid) {
    const i = S.alive.indexOf(uid); if (i < 0) return;
    S.alive.splice(i, 1); if (i < S.turn) S.turn--; S.turn = Math.max(0, S.turn % Math.max(1, S.alive.length));
    if (S.alive.length <= 1) { S.over = { win: S.alive.slice() }; S.overU = S.alive[0] || null; }
  },
  pub(S, ctx) {
    const t = ctx.now(), rel = (o, ...k) => o && Object.assign({ ...o }, ...k.map((x) => ({ [x]: o[x] - t }))); // 시각은 남은 ms 로(시계 차이 무시)
    return { order: S.order, alive: S.alive, cur: S.alive[S.turn], word: S.word, log: S.log, n: S.n, left: S.until - t, msg: S.msg, msgU: S.msgU, overU: S.overU, ok: rel(S.ok, 'at'), fail: rel(S.fail, 'at'), bt: rel(S.bt, 't0', 't1') };
  },
  view(s, priv, me, nm, ui, over) {
    const L = s.word[s.word.length - 1], st = starts(L);
    const mine = !over && s.cur === me;
    return `<div class="tb-row">${s.order.map((u) => `<span class="tb-p${u === s.cur && !over ? ' on' : ''}${s.alive.includes(u) ? '' : ' out'}${over && u === s.overU ? ' win' : ''}">${nm(u)}</span>`).join('')}${over ? '' : `<span class="tb-t" data-until="${s.until}"></span>`}</div>
      <div class="wc-log">${s.log.map((x, i) => `<span class="${i === s.log.length - 1 ? 'last' : ''}">${x.w}</span>`).join('<i>→</i>')}</div>
      ${over ? '' : `<div class="wc-next">다음 글자 <b>${st.join(' / ')}</b></div>`}
      ${s.msg ? `<div class="tb-msg">${s.msgU ? nm(s.msgU) + ': ' : ''}${s.msg}</div>` : ''}
      ${over ? '' : `<form class="tb-form" data-a="word"><input name="w" autocomplete="off" maxlength="12" placeholder="${mine ? `${st[0]}…` : `${nm(s.cur)} 차례`}" ${mine ? 'autofocus' : 'disabled'}><button class="tb-btn sm" ${mine ? '' : 'disabled'}>Enter</button></form>`}`;
  },
};
