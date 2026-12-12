// Fitness 목표 고르기용 사람 그림(앞·뒤). 남색 몸 위에 부위 조각(data-goal = coach.js GOALS id)을 얹는다.
// 고른 부위는 순위 색 + 숫자, 안 고른 부위는 마우스를 대면(.hov) 흰 반투명 + "+".
// window.BODY.svg(goals, view, colors) → <svg> 문자열. view = 'front' | 'back'.
(function () {
  'use strict';
  const n1 = (x) => Math.round(x * 10) / 10;
  const M = (x) => 200 - x; // 왼쪽 → 오른쪽 거울
  // a → b 로 굵기 r0 → r1 인 둥근 막대
  function cap(a, b, r0, r1) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, d = [dx / l, dy / l], nm = [-d[1], d[0]], pts = [], N = 8;
    for (let i = 0; i <= N; i++) { const q = (i / N) * Math.PI; pts.push([b[0] + nm[0] * r1 * Math.cos(q) + d[0] * r1 * Math.sin(q), b[1] + nm[1] * r1 * Math.cos(q) + d[1] * r1 * Math.sin(q)]); }
    for (let i = 0; i <= N; i++) { const q = (i / N) * Math.PI; pts.push([a[0] - nm[0] * r0 * Math.cos(q) - d[0] * r0 * Math.sin(q), a[1] - nm[1] * r0 * Math.cos(q) - d[1] * r0 * Math.sin(q)]); }
    return 'M' + pts.map((p) => n1(p[0]) + ' ' + n1(p[1])).join('L') + 'Z';
  }
  const ell = (cx, cy, rx, ry) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
  const mir = (d) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (m, x, y) => `${n1(M(+x))} ${y}`);
  const both = (d) => [d, mir(d)];
  // 거울에 쓸 수 없는 상대 호(a) 대신 절대 좌표 타원
  const ellPair = (cx, cy, rx, ry) => [ell(cx, cy, rx, ry), ell(M(cx) - 0, cy, rx, ry)];

  // 몸(앞·뒤 같은 실루엣)
  const TORSO = 'M64 74C82 66 118 66 136 74L141 102C140 130 133 150 131 172L135 214C121 228 79 228 65 214L69 172C67 150 60 130 59 102Z';
  const BODY = [
    ell(100, 32, 18, 22),
    cap([100, 48], [100, 72], 9, 11),
    TORSO,
    ...both(cap([65, 84], [55, 158], 14, 10)),
    ...both(cap([55, 158], [47, 226], 10, 7)),
    ...ellPair(45, 240, 8, 13),
    ...both(cap([84, 212], [86, 318], 21, 13)),
    ...both(cap([86, 318], [88, 420], 13, 7)),
    ...ellPair(87, 432, 11, 7),
  ];
  const DELT = both(cap([67, 86], [60, 112], 15, 10));
  const UPPER_ARM = both(cap([61, 116], [56, 152], 10, 8));
  // 부위: goal id → { d: 조각들, at: 숫자·"+" 자리 }
  const FRONT = {
    shoulders: { d: [...DELT, 'M70 76C88 69 112 69 130 76L128 86C110 81 90 81 72 86Z'], at: [[64, 98], [136, 98]] },
    chest: { d: both('M99 90L99 124C88 130 76 128 70 118C68 106 71 95 78 91C86 88 93 88 99 90Z'), at: [[100, 110]] },
    arms: { d: UPPER_ARM, at: [[58, 134], [142, 134]] },
    core: { d: ['M88 134C96 131 104 131 112 134L114 194C108 202 92 202 86 194Z'], at: [[100, 166]] },
    legs: { d: both(cap([84, 230], [86, 304], 17, 11)), at: [[85, 266], [115, 266]] },
    calves: { d: both(cap([86, 336], [87, 392], 10, 6)), at: [[86, 362], [114, 362]] },
  };
  const BACK = {
    shoulders: { d: DELT, at: [[64, 98], [136, 98]] },
    back: { d: both('M99 94L99 178C90 180 80 170 73 150C68 130 66 110 70 98C80 93 90 92 99 94Z'), at: [[84, 132], [116, 132]] },
    arms: { d: UPPER_ARM, at: [[58, 134], [142, 134]] },
    glutes: { d: ellPair(87, 208, 13, 15), at: [[87, 208], [113, 208]] },
    legs: { d: both(cap([84, 240], [86, 306], 16, 11)), at: [[85, 272], [115, 272]] },
    calves: { d: both(cap([86, 330], [87, 388], 11, 7)), at: [[86, 358], [114, 358]] },
  };
  const VIEWS = { front: FRONT, back: BACK };
  const goalsIn = (view) => Object.keys(VIEWS[view] || FRONT);

  function svg(goals, view, colors, full) {
    const V = VIEWS[view] || FRONT, rank = {};
    (goals || []).forEach((g, i) => { rank[g.id] = i; });
    let out = `<svg viewBox="16 6 168 436" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Body, ${view === 'back' ? 'back' : 'front'}">`;
    out += `<g fill="#17213d">${BODY.map((d) => `<path d="${d}"/>`).join('')}</g>`;
    const labels = [];
    for (const id in V) {
      const r = rank[id], on = r != null, R = V[id];
      const cls = 'rg' + (on ? ' on' : full ? ' full' : '');
      const fill = on ? ` style="fill:${colors[r % colors.length]}"` : '';
      R.d.forEach((d) => { out += `<path class="${cls}" data-goal="${id}" d="${d}"${fill}/>`; });
      R.at.forEach(([x, y]) => labels.push(on ? `<text class="bn" x="${x}" y="${y}">${r + 1}</text>` : full ? '' : `<text class="bp" data-goal="${id}" x="${x}" y="${y}">+</text>`));
    }
    return out + labels.join('') + '</svg>';
  }
  window.BODY = { svg, goalsIn };
})();
