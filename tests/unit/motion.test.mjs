// 공통 모션(packages/wae-ui/wae.css): 스프링 값이 계산과 같은지, 앱이 쓰는 토큰이 정말 있는지, 동작 줄이기가 되는지
import test from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { spring, lines } from '../../scripts/make-springs.mjs';

const root = new URL('../../', import.meta.url).pathname;
const css = readFileSync(`${root}packages/wae-ui/wae.css`, 'utf8');

test('wae.css 의 스프링은 make-springs.mjs 가 계산한 값', () => { for (const l of lines()) assert.ok(css.includes(l), l); });

test('튕김 0 은 넘치지 않고, 튕김이 있으면 조금 넘쳤다가 1 로 끝난다', () => {
  const pts = (b) => spring(0.4, b).ease.match(/[\d.]+/g).map(Number);
  assert.ok(Math.max(...pts(0)) <= 1); assert.ok(Math.max(...pts(0.3)) > 1.02 && Math.max(...pts(0.3)) < 1.1);
  for (const b of [0, 0.15, 0.3]) { assert.equal(pts(b)[0], 0); assert.equal(pts(b).at(-1), 1); }
});

test('앱이 쓰는 모션 토큰은 모두 wae.css 에 있다(오타면 움직임이 조용히 사라진다)', () => {
  const have = new Set([...css.matchAll(/(--w-[a-z-]+)\s*:/g)].map((m) => m[1]));
  const files = execSync("git ls-files 'apps/**/*.css' 'apps/**/*.html' 'apps/**/*.jsx' 'apps/**/*.tsx'", { cwd: root, encoding: 'utf8' }).trim().split('\n').filter((f) => !/\/wae\//.test(f));
  const bad = [];
  for (const f of files) for (const m of readFileSync(root + f, 'utf8').matchAll(/var\((--w-(?:t|a|ease|spring|snap|bounce|sheet|press|pop|rise|lift)[a-z-]*)/g)) if (!have.has(m[1])) bad.push(`${f}: ${m[1]}`);
  assert.deepEqual(bad.filter((b) => !/--w-(text|tip|app)/.test(b)), []);
});

test("'동작 줄이기'를 켜면 크기·자리가 안 움직인다", () => {
  const r = css.slice(css.lastIndexOf('@media (prefers-reduced-motion: reduce)'));
  for (const t of ['--w-press-s: 1', '--w-press-l: 1', '--w-pop-s: 1', '--w-rise-y: 0px', '--w-lift-y: 0px']) assert.ok(r.includes(t), t);
});
