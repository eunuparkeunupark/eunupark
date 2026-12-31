#!/usr/bin/env node
// 공통 모션의 스프링 곡선(packages/wae-ui/wae.css 의 --w-spring·--w-snap·--w-bounce)을 계산해 보여 준다.
// 애플 SwiftUI 와 같은 두 값으로 정한다: duration(느껴지는 길이, 초)·bounce(0 = 안 튐). WWDC23 "Animate with springs".
//   강성 (2π/duration)², 감쇠비 1 - bounce. 1/1000 안으로 들어오는 때까지를 CSS linear() 점으로 바꾼다.
//   node scripts/make-springs.mjs          보기
//   node scripts/make-springs.mjs --check  wae.css 의 값이 이 계산과 같은지(tests/unit/motion.test.mjs)
import { readFileSync } from 'node:fs';

export const SPRINGS = { spring: [0.4, 0], snap: [0.35, 0.15], bounce: [0.4, 0.3] };
export function spring(duration, bounce) {
  const w = (2 * Math.PI) / duration, z = 1 - bounce, d = w * Math.sqrt(Math.max(0, 1 - z * z));
  const x = (t) => (z >= 1 ? 1 - (1 + w * t) * Math.exp(-w * t) : 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t)));
  let end = 0; for (let t = 0; t < 4; t += 0.001) if (Math.abs(x(t) - 1) > 0.001) end = t; // 마지막으로 벗어난 때
  const T = Math.ceil(end * 100) / 100, N = 24;
  const pts = Array.from({ length: N + 1 }, (_, i) => (i === N ? 1 : +x((T * i) / N).toFixed(3)));
  return { time: `${T}s`.replace(/^0/, ''), ease: `linear(${pts.map((p) => String(p).replace(/^0\./, '.')).join(', ')})` };
}
export const lines = () => Object.entries(SPRINGS).flatMap(([k, [d, b]]) => { const s = spring(d, b); return [`--w-${k}-t: ${s.time};`, `--w-${k}: ${s.ease};`]; });

if (process.argv[1]?.endsWith('make-springs.mjs')) {
  if (process.argv.includes('--check')) {
    const css = readFileSync(new URL('../packages/wae-ui/wae.css', import.meta.url), 'utf8');
    const bad = lines().filter((l) => !css.includes(l));
    if (bad.length) { console.log('wae.css 의 스프링 값이 계산과 다름:\n' + bad.join('\n')); process.exit(1); }
  } else console.log(lines().join('\n'));
}
