// 나중에 짓는 건물: 짓기 전에는 빈 껍데기(부르면 null, 자리 없음), 다 지으면 진짜로 바뀌는 대역 + 오래 걸리는 짓기를 조금씩 나눠 하는 도구.
// 오픈월드 게임의 스트리밍과 같은 생각: 가까운 곳만 짓고 먼저 들어가게 하고, 나머지는 걷는 동안 프레임마다 몇 ms 씩 짓는다.

// defs = 짓기 전에 돌려줄 값(없는 이름은 null 을 주는 빈 함수). main 이 미리 넣은 값(spa.onExit = …)은 모아 두었다가 진짜에 옮긴다
export function later(defs = {}) {
  let real = null; const sets = {}, waits = [], none = () => null;
  const p = new Proxy({}, {
    get: (_, k) => (real ? real[k] : k in sets ? sets[k] : k in defs ? defs[k] : typeof k === 'symbol' || k === 'then' ? undefined : none),
    set: (_, k, v) => { if (real) real[k] = v; else sets[k] = v; return true; },
    has: (_, k) => (real ? k in real : k in sets || k in defs),
  });
  return {
    p, get real() { return real; },
    fill(r) { Object.assign(r, sets); real = r; for (const f of waits.splice(0)) f(r); },
    ready(f) { if (real) f(real); else waits.push(f); }, // 다 지으면(이미 지었으면 바로) 부른다
  };
}

// 끝까지 한 번에(나눌 필요가 없는 곳)
export function runAll(g) { let r = g.next(); while (!r.done) r = g.next(); return r.value; }

// generator 를 한 번에 ms() 만큼만 돌리고 rest() 로 한 프레임 쉰다. onSlice(쓴 ms) 는 기록용
export async function runSliced(g, ms, rest, onSlice) {
  for (;;) {
    const t0 = performance.now(), lim = ms(); let r;
    do r = g.next(); while (!r.done && performance.now() - t0 < lim);
    onSlice?.(performance.now() - t0);
    if (r.done) return r.value;
    await rest();
  }
}
