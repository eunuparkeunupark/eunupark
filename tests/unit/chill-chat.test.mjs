// EP Chill: 남이 보낸 사진 조각·채팅 글을 받는 입구
import test from 'node:test';
import assert from 'node:assert/strict';
import { photoParts, shareTime, MAX_N } from '../../apps/chill/js/photoparts.js';

test('사진 조각: 순서가 섞여도 모으고, 이상한 조각 수·순서·길이는 버린다', () => {
  const add = photoParts(), m = (i, d, o) => ({ id: 'p', at: 5, i, n: 3, d, ...o });
  for (const bad of [{ n: 1e9 }, { n: MAX_N + 1 }, { n: -1 }, { n: 1.5 }, { n: '3' }, { i: 3 }, { i: -1 }, { d: '' }, { d: 7 }, { d: 'x'.repeat(16001) }, { id: {} }]) assert.equal(add('a', m(0, 'A', bad)), null, JSON.stringify(bad).slice(0, 40));
  assert.equal(add('a', m(2, 'C')), null); assert.equal(add('a', m(0, 'A')), null);
  assert.equal(add('a', m(0, 'Z')), null, '같은 조각 두 번'); assert.equal(add('a', m(1, 'B', { n: 2 })), null, '조각 수가 바뀜');
  assert.equal(add('b', m(1, 'X')), null, '다른 사람 것과 섞이지 않음');
  assert.deepEqual(add('a', m(1, 'B')), { id: 'p', at: 5, url: 'ABC' });
});
test('공유 시각은 먼 앞날이 될 수 없다', () => {
  assert.ok(shareTime(1e300) <= Date.now() + 60000); assert.equal(shareTime('x'), 0); assert.equal(shareTime(NaN), 0); assert.equal(shareTime(9), 9);
});
