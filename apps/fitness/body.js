// Fitness 목표 고르기용 근육 사람 그림(앞·뒤). 남색 몸에 근육마다 흰 선으로 나뉜 조각(data-goal = coach.js GOALS id).
// 고른 근육은 순위 색 + 숫자, 안 고른 근육은 마우스를 대면(.hov) 흰 반투명 + "+".
// window.BODY.svg(goals, view, colors, full) → <svg> 문자열. view = 'front' | 'back'.
// 좌표는 왼쪽 절반(x < 100)만 적고 mirror 로 오른쪽을 만든다(가운데 x = 100).
(function () {
  'use strict';
  const n1 = (x) => Math.round(x * 10) / 10;
  // 닫힌 부드러운 곡선(Catmull-Rom → 베지어)
  function sm(p) {
    const n = p.length, P = (i) => p[(i + n) % n];
    let d = `M${n1(p[0][0])} ${n1(p[0][1])}`;
    for (let i = 0; i < n; i++) {
      const a = P(i - 1), b = P(i), c = P(i + 1), e = P(i + 2);
      d += `C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ${n1(c[0] - (e[0] - b[0]) / 6)} ${n1(c[1] - (e[1] - b[1]) / 6)} ${n1(c[0])} ${n1(c[1])}`;
    }
    return d + 'Z';
  }
  const mir = (p) => p.map(([x, y]) => [200 - x, y]).reverse();
  const two = (p) => [sm(p), sm(mir(p))];
  const ell = (cx, cy, rx, ry) => `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
  const ell2 = (cx, cy, rx, ry) => [ell(cx, cy, rx, ry), ell(200 - cx, cy, rx, ry)];
  const at2 = (x, y) => [[x, y], [200 - x, y]];

  // ---------- 공통 부위(목표 아님) ----------
  const HEAD = ell(100, 25, 14, 18);
  const NECK = sm([[90, 34], [110, 34], [114, 54], [100, 60], [86, 54]]);
  const HANDP = [[44, 176], [55, 178], [56, 194], [51, 206], [43, 204], [40, 190]];
  const HAND = [sm(HANDP), sm(mir(HANDP))];
  const KNEE = ell2(84, 268, 10, 9);
  const FOOT = two([[74, 350], [91, 350], [94, 364], [86, 372], [70, 370]]);
  const DELT = [[72, 58], [84, 64], [80, 82], [74, 98], [57, 102], [53, 86], [59, 68]];
  const UPPER = [[55, 102], [74, 97], [76, 114], [70, 130], [57, 136], [51, 124], [52, 110]];
  const FOREARM = [[51, 134], [70, 129], [69, 148], [61, 168], [56, 180], [43, 178], [42, 160], [46, 146]];

  // ---------- 앞 ----------
  const FRONT = {
    traps: { d: two([[88, 42], [96, 54], [84, 64], [70, 60], [78, 50]]), at: at2(83, 56) },
    shoulders: { d: two(DELT), at: at2(66, 82) },
    chest: { d: two([[99, 62], [99, 98], [90, 104], [78, 102], [72, 92], [78, 72], [86, 63]]), at: at2(87, 84) },
    biceps: { d: two(UPPER), at: at2(63, 116) },
    forearms: { d: two(FOREARM), at: at2(55, 154) },
    core: { d: [sm([[89, 102], [100, 100], [111, 102], [113, 138], [111, 170], [100, 180], [89, 170], [87, 138]])], at: [[100, 126]],
      lines: 'M100 104V176M89 118H111M88 134H112M88 150H112' },
    obliques: { d: two([[72, 96], [88, 104], [87, 140], [89, 168], [78, 164], [72, 146], [69, 120]]), at: at2(79, 134) },
    quads: { d: two([[70, 176], [86, 184], [98, 198], [99, 230], [94, 256], [85, 262], [74, 256], [67, 232], [66, 200]]), at: at2(83, 222) },
    calves: { d: two([[72, 276], [94, 276], [97, 300], [92, 328], [88, 350], [78, 350], [73, 328], [70, 300]]), at: at2(84, 310) },
  };
  const FRONT_REST = [NECK, sm([[72, 150], [88, 172], [100, 184], [112, 172], [128, 150], [131, 178], [116, 196], [100, 202], [84, 196], [69, 178]]), ...HAND, ...KNEE, ...FOOT, HEAD];

  // ---------- 뒤 ----------
  const BACK = {
    traps: { d: [sm([[100, 36], [112, 48], [132, 58], [114, 80], [103, 116], [100, 124], [97, 116], [86, 80], [68, 58], [88, 48]])], at: [[100, 68]] },
    shoulders: { d: two(DELT), at: at2(66, 82) },
    back: { d: two([[86, 80], [98, 118], [99, 146], [90, 158], [78, 150], [70, 128], [67, 104], [71, 86]]), at: at2(83, 118) },
    triceps: { d: two(UPPER), at: at2(63, 116) },
    forearms: { d: two(FOREARM), at: at2(55, 154) },
    glutes: { d: two([[73, 166], [99, 172], [99, 204], [90, 212], [76, 208], [68, 190]]), at: at2(86, 190) },
    hamstrings: { d: two([[68, 206], [88, 212], [99, 218], [96, 250], [91, 262], [79, 262], [72, 250], [67, 228]]), at: at2(83, 236) },
    calves: { d: two([[69, 274], [94, 274], [98, 298], [93, 324], [87, 350], [79, 350], [73, 324], [68, 298]]), at: at2(84, 302) },
  };
  const BACK_REST = [NECK, sm([[78, 148], [100, 140], [122, 148], [126, 170], [100, 176], [74, 170]]), ...HAND, ...KNEE, ...FOOT, HEAD];

  const VIEWS = { front: [FRONT, FRONT_REST], back: [BACK, BACK_REST] };
  const goalsIn = (view) => Object.keys((VIEWS[view] || VIEWS.front)[0]);

  function svg(goals, view, colors, full) {
    const [V, REST] = VIEWS[view] || VIEWS.front, rank = {};
    (goals || []).forEach((g, i) => { rank[g.id] = i; });
    const all = [...REST];
    for (const id in V) all.push(...V[id].d);
    // 밑바탕: 같은 조각을 굵은 남색 테두리로 한 번 더 그려 조각 사이 틈을 메운다
    let out = `<svg viewBox="28 6 144 372" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Body, ${view === 'back' ? 'back' : 'front'}">`;
    out += `<g fill="#17213d" stroke="#17213d" stroke-width="9" stroke-linejoin="round">${all.map((d) => `<path d="${d}"/>`).join('')}</g>`;
    out += `<g class="bd">${REST.map((d) => `<path d="${d}"/>`).join('')}</g>`;
    const labels = [];
    for (const id in V) {
      const r = rank[id], on = r != null, R = V[id];
      const cls = 'rg' + (on ? ' on' : full ? ' full' : '');
      const fill = on ? ` style="fill:${colors[r % colors.length]}"` : '';
      R.d.forEach((d) => { out += `<path class="${cls}" data-goal="${id}" d="${d}"${fill}/>`; });
      if (R.lines) out += `<path class="ln" d="${R.lines}"/>`;
      const pts = R.at.length ? R.at : [];
      pts.forEach(([x, y]) => labels.push(on ? `<text class="bn" x="${x}" y="${y}">${r + 1}</text>` : full ? '' : `<text class="bp" data-goal="${id}" x="${x}" y="${y}">+</text>`));
    }
    return out + labels.join('') + '</svg>';
  }
  window.BODY = { svg, goalsIn };
})();
