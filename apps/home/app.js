(function () {
  // 메인(Eunu Park): 왼쪽 위 EUNU PARK 배너 + 오른쪽에 서비스 태그. 서비스 목록은 data.js 에서 링크와 색이 있는 것만.
  // 이름에서 "Why" 는 떼고 대문자로(WhyHot 만 그대로).
  var cfg = { lc: 5, rc: 5, rows: 6 };
  var FIRST = ['WhyStudy', 'WhyHot', 'WhyMemo'];   // 먼저 보일 순서
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function label(n) { return (n === 'WhyHot' ? n : n.replace(/^Why/i, '')).toUpperCase(); }
  // 밝은 배경이면 검은 글자
  function ink(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#fff';
    var v = parseInt(m[1], 16), r = v >> 16, g = (v >> 8) & 255, b = v & 255;
    return (0.299 * r + 0.587 * g + 0.114 * b) > 170 ? '#111' : '#fff';
  }

  var list = [];
  ['left', 'right'].forEach(function (side) {
    var cols = side === 'left' ? cfg.lc : cfg.rc;
    BOARD[side].slice(0, cfg.rows).forEach(function (g) {
      for (var i = 0; i < cols; i++) {
        var it = g.items[i];
        if (it && it.n && it.u && it.c) list.push(it);
      }
    });
  });
  list.sort(function (a, b) {
    var ia = FIRST.indexOf(a.n), ib = FIRST.indexOf(b.n);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });

  document.getElementById('tags').innerHTML = list.map(function (r, i) {
    return '<a class="tag" href="' + esc(r.u) + '" target="_blank" rel="noopener" style="--c:' + esc(r.c) + ';--ink:' + ink(r.c) + ';--i:' + i + '">' +
      '<span>' + esc(label(r.n)) + '</span></a>';
  }).join('');
})();
