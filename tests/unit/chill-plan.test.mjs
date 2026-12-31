// EP Chill 플랜 탭의 메모장(글 합치기)·그림판(점 줄이기·지우개)·저장 값 정리·유튜브 검색 API
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { build, edit, apply, caret, nextLine, titleOf, short } from '../../apps/chill/js/memotext.js';
import { enc, dec, thin, cut } from '../../apps/chill/js/boardgeo.js';
import { clean } from '../../apps/chill/js/plansync.js';

const rng = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
// 한 사람: 모두의 것(vals)을 들고 있고, 자기 것만 바꾼다
const man = (c) => { const m = { c, vals: new Map(), v: null, txt: '' }; m.val = (u) => m.vals.get(u) || { a: [], x: [] }; m.show = () => { m.v = build([...m.vals].map(([k, v]) => ({ c: k, ...v }))); m.txt = m.v.x; }; m.show(); m.type = (t) => { const op = edit(m.v, t, c, m.val(c)); m.txt = t; if (op) m.vals.set(c, apply(m.val(c), op)); return op; }; m.got = (u, op) => { m.vals.set(u, apply(m.val(u), op)); m.show(); }; return m; };

test('메모: 네 사람이 아무 때나 치고 지우고 늦게 받아도 모두 같은 글이 되고, 각자 화면에 바로 친 그대로 보인다', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const R = rng(seed * 7919), ms = ['a', 'b', 'c', 'd'].map(man), Q = new Map(); for (const x of ms) for (const y of ms) if (x !== y) Q.set(x.c + y.c, []);
    for (let k = 0; k < 160; k++) {
      const m = ms[Math.floor(R() * 4)];
      if (R() < 0.55) { const t = m.txt, i = Math.floor(R() * (t.length + 1)), d = R() < 0.35 ? Math.floor(R() * 6) : 0, n = t.slice(0, i) + (R() < 0.85 ? 'abcdefgh 가나다\n'.slice(Math.floor(R() * 8), 8 + Math.floor(R() * 5)) : '') + t.slice(i + d), op = m.type(n); assert.equal(m.v.x, n); if (op) { assert.equal(build([...m.vals].map(([c, v]) => ({ c, ...v }))).x, n); for (const o of ms) if (o !== m) Q.get(m.c + o.c).push(op); } }
      else for (const o of ms) { const q = Q.get(o.c + m.c); while (q && q.length && R() < 0.5) m.got(o.c, q.shift()); }
    }
    for (const m of ms) for (const o of ms) for (const op of Q.get(o.c + m.c) || []) m.got(o.c, op);
    assert.equal(new Set(ms.map((m) => m.txt)).size, 1, `seed ${seed}`);
  }
});
test('메모: 서로 다른 줄·같은 자리에 동시에 써도 빠지거나 섞이지 않는다', () => {
  const a = man('a'), b = man('b'), o0 = a.type('하나\n둘'); b.got('a', o0); const x = [], y = [];
  for (const k of '가나다') { x.push(a.type(a.txt.replace('\n', `${k}\n`))); y.push(b.type(b.txt + k)); } x.forEach((o) => b.got('a', o)); y.forEach((o) => a.got('b', o)); assert.equal(a.txt, '하나가나다\n둘가나다'); assert.equal(b.txt, a.txt);
  const p = a.type(`${a.txt} hello`), q = b.type(`${b.txt} world`); a.got('b', q); b.got('a', p); assert.equal(a.txt, b.txt); assert.match(a.txt, / hello/); assert.match(a.txt, / world/);
  assert.equal(a.vals.get('a').a.length <= 3, true); // 이어 쓴 글은 한 덩어리로
});
test('메모: 커서는 쓰던 글자 뒤에 그대로, 목록은 이어지고, 이름은 첫 줄', () => {
  const a = man('a'), b = man('b'); b.got('a', a.type('hello world')); const was = a.v; a.got('b', b.type('>> hello world')); assert.equal(caret(was, a.v, 5), 8); assert.equal(caret(was, a.v, 0), 0);
  assert.deepEqual(nextLine('- 물', 3), { x: '- 물\n- ', p: 6 }); assert.deepEqual(nextLine('1. 가', 4), { x: '1. 가\n2. ', p: 8 }); assert.deepEqual(nextLine('- 물\n- ', 6), { x: '- 물\n', p: 4 }); assert.equal(nextLine('그냥', 2), null);
  assert.equal(titleOf('\n  - 회의 \n둘'), '회의'); assert.match(short('u'.repeat(28)), /^[0-9a-z]{6}$/); assert.notEqual(short('ab'), short('ba'));
});
test('그림판: 점을 글자로 줄였다 되돌려도 같고, 지우개는 지나간 곳만 자른다', () => {
  const p = [10, 20, 10.5, 20, -300.5, 4000, 19999, -19999]; assert.deepEqual(dec(enc(p)), p); assert.deepEqual(dec('!!'), []); assert.deepEqual(thin([0, 0, 5, 0, 10, 0, 10, 10], 0.3), [0, 0, 10, 0, 10, 10]);
  const l = cut([0, 0, 100, 0], 50, -20, 50, 20, 10); assert.equal(l.length, 2); assert.ok(l[0].at(-2) <= 41 && l[0].at(-2) >= 36 && l[1][0] >= 59 && l[1][0] <= 64); assert.equal(cut([0, 0, 100, 0], 50, 40, 50, 60, 10), null); assert.deepEqual(cut([5, 5], 0, 0, 10, 10, 4), []);
  assert.ok(enc(Array.from({ length: 400 }, (_, i) => i)).length < 450);
});
test('저장 값 정리: 메모는 줄바꿈을 남기고, 모양이 다른 것은 버린다', () => {
  const m = clean('memo', 't:ab:u1', { a: [[1, '', 0, '가\n나\u0000'], [3, 'abcdef', 9, 'x'], ['x'], [5, 'abcdef', 1, '']], x: [['abcdef', 1, 2], ['<b>', 1, 1]], z: 1 });
  assert.deepEqual(m, { a: [[1, '', 0, '가\n나 ']], x: [['abcdef', 1, 2]] });
  const id = '0abcdefg123', o = [id, 0, 2, 6, 'AABB']; assert.deepEqual(clean('board', 's:a:0:u1', { a: [o, [id, 0, 2, 6, '<x>'], ['bad', 0, 0, 1, 'AA'], [id, 6, 9, 999, [1e9, 2.4, 'hi\n둘']]], x: [id, 'q'] }), { a: [o, [id, 6, 7, 200, [99999, 2, 'hi\n둘']]], x: [id] });
  assert.equal(clean('board', 's:z:0:u1', { a: [], x: [] }), undefined); assert.equal(clean('board', 'c:a', { i: 'nope' }), undefined); assert.equal(clean('memo', 'm:a', 5), undefined);
});
test('유튜브 검색 API: 로그인·한도·키 확인, 결과 모양, 같은 말은 CDN 이 답하게', async () => {
  const api = createRequire(import.meta.url)('../../apps/chill/api/yt.js'), real = globalThis.fetch, log = console.error; let mode = 'ok'; const seen = [];
  const run = async (url, h = {}) => { const r = { h: {}, setHeader(k, v) { r.h[k] = v; }, status(c) { r.code = c; return r; }, json(j) { r.j = j; return r; } }; await api({ method: 'GET', url, headers: h }, r); return r; }, J = (j, ok = true, status = 200) => ({ ok, status, json: async () => j });
  console.error = () => {}; globalThis.fetch = async (u, o) => {
    u = String(u); seen.push([u, o]); if (u.includes('identitytoolkit')) { const t = JSON.parse(o.body).idToken; return t === 'bad' ? J({}, false, 400) : J({ users: [{ localId: t }] }); }
    if (mode === 'quota') return J({ error: { errors: [{ reason: 'quotaExceeded' }] } }, false, 403);
    return u.includes('/search?') ? J({ items: [{ id: { videoId: 'bbbbbbbbbbb' } }, { id: { videoId: 'aaaaaaaaaaa' } }] }) : J({ items: [{ id: 'aaaaaaaaaaa', snippet: { title: 'A & B', channelTitle: 'c' }, contentDetails: { duration: 'PT1H2M3S' }, statistics: { viewCount: '12' } }, { id: 'bbbbbbbbbbb', snippet: { title: 'live', channelTitle: 'd', liveBroadcastContent: 'live' }, contentDetails: { duration: 'P0D' }, statistics: {} }] });
  };
  try {
    delete process.env.YOUTUBE_API_KEY; assert.equal((await run('/api/yt?q=a', { 'x-id-token': 'u' })).j.error, 'off'); process.env.YOUTUBE_API_KEY = 'KEY'; assert.equal((await run('/api/yt?q=')).code, 400); assert.equal((await run('/api/yt?q=a')).code, 401); assert.equal((await run('/api/yt?q=a', { 'x-id-token': 'bad' })).code, 401);
    const r = await run('/api/yt?q=%EC%95%84%EC%9D%B4%EC%9C%A0&l=ko', { 'x-id-token': 'u1' }); assert.equal(r.code, 200); assert.match(r.h['Cache-Control'], /s-maxage=86400/); assert.deepEqual(r.j.items, [{ v: 'bbbbbbbbbbb', x: 'live', c: 'd', d: 0, n: null, live: true }, { v: 'aaaaaaaaaaa', x: 'A & B', c: 'c', d: 3723, n: 12, live: false }]);
    const s = seen.find(([u]) => u.includes('/search?')); assert.match(s[0], /videoEmbeddable=true/); assert.ok(!s[0].includes('KEY')); assert.equal(s[1].headers['X-Goog-Api-Key'], 'KEY');
    mode = 'quota'; const f = await run('/api/yt?q=b', { 'x-id-token': 'u1' }); assert.equal(f.code, 429); assert.equal(f.j.error, 'full'); assert.equal(f.h['Cache-Control'], 'no-store'); mode = 'ok';
    let last; for (let i = 0; i < 25; i++) last = await run(`/api/yt?q=c${i}`, { 'x-id-token': 'u2' }); assert.equal(last.j.error, 'mine');
  } finally { globalThis.fetch = real; console.error = log; }
});
