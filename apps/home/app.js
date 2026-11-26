(function () {
  // The service list on the landing page, built from data.js. (The mind-map / table editor now lives in WhyMemo.)
  var cfg = { lc: 5, rc: 5, rows: 6 };
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // Colored logo: leading "Why"/"Wae" in black, the rest in the service color.
  function logoHTML(n, c) {
    var m = /^(Why|Wae)(.*)$/i.exec(n);
    var inner = m
      ? '<b>' + esc(m[1]) + '</b><i style="color:' + esc(c) + '">' + esc(m[2]) + '</i>'
      : '<i style="color:' + esc(c) + '">' + esc(n) + '</i>';
    return '<span class="wl" aria-label="' + esc(n) + '">' + inner + '</span>';
  }

  function services() {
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
    return list;
  }

  var list = services(), nav = document.getElementById('links');
  nav.style.setProperty('--n', Math.max(list.length, 1));
  nav.innerHTML = list.map(function (r) {
    return '<a class="row" href="' + esc(r.u) + '" target="_blank" rel="noopener">' +
      logoHTML(r.n, r.c) + '<span class="ar" aria-hidden="true">↗</span></a>';
  }).join('');

  // 왼쪽 위 점: 관리자로 로그인돼 있으면 가입자 목록(members.js).
  document.getElementById('unlock').addEventListener('click', function () {
    if (window.WAE_MEMBERS) window.WAE_MEMBERS.open();
  });
})();
