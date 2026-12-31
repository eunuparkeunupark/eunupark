// EP Chill 게임 찾기: 이름을 그대로 안 쳐도(다른 이름·띄어쓰기·초성·오타·치는 중·한영키) 그 게임이 맨 위에
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WORDS, find } from '../../apps/chill/js/gamesearch.js';

const src = readFileSync(new URL('../../apps/chill/js/games.js', import.meta.url), 'utf8');
const NAMES = Object.fromEntries([...src.match(/export const LABEL = \{(.*)\};/)[1].matchAll(/(\w+): L\('([^']+)', '([^']+)'\)/g)].map((m) => [m[1], [m[2], m[3]]]));
const list = (en) => Object.entries(NAMES).map(([key, n]) => ({ key, name: n[en ? 1 : 0] }));
const first = (q, en) => find(q, list(en))[0]?.key;

test('모든 게임에 찾는 말이 있고 제 이름·붙여 쓴 이름으로 맨 위에 나온다', () => {
  assert.ok(Object.keys(NAMES).length >= 39);
  for (const [k, n] of Object.entries(NAMES)) { assert.ok(WORDS[k], `gamesearch.js 의 WORDS 에 ${k} 가 없음`); for (const [i, x] of n.entries()) { assert.equal(first(x, !!i), k, x); assert.equal(first(x.replace(/\s/g, ''), !!i), k, x); } }
});
test('다른 이름·띄어쓰기·오타·초성·치는 중·한영키', () => {
  const T = { 할리갈리: 'bell', '할리 갈리': 'bell', 하리가리: 'bell', 할리갈: 'bell', 할맄: 'bell', '동물 5': 'bell', 동물5: 'bell', 동물파이브: 'bell', 파이브동물: 'bell', 'halli galli': 'bell', haligali: 'bell', gkfflrkffl: 'bell', ㄷㅁㅍㅇㅂ: 'bell', 우노: 'cards', 원카드: 'cards', uno: 'cards', 색갈카드: 'cards', 오징어게임: 'mugung', 무궁화꽃: 'mugung', 무궁하: 'mugung', ㅁㄱㅎ: 'mugung', 캐치마인드: 'draw', 케치마인드: 'draw', 갈틱폰: 'tele', 양세찬: 'yang', 윳노리: 'yut', 야추: 'yacht', 라이아: 'liar', 카트라이더: 'race', 끝말이기: 'wordchain', 커넥트포: 'four', 마피야: 'mafia', '철인3종': 'iron', 철인: 'iron', '우노 하자': 'cards', 'battle ship': 'ship', chess: 'chess', cptm: 'chess' };
  for (const [q, k] of Object.entries(T)) assert.equal(first(q), k, `${q} → ${first(q)}`);
});
test('엉뚱한 말은 안 나오고, 딱 맞는 게 있으면 결과가 많지 않다', () => {
  for (const q of ['asdfgh', '김치찌개', '1234567', '!!!', '   ']) assert.equal(find(q, list()).length, 0, q);
  for (const q of ['할리갈리', '체스', '오목']) assert.ok(find(q, list()).length <= 3, `${q} ${find(q, list()).map((g) => g.key)}`);
});
