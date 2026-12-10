(function () {
  // 메인(Eunu Park): 왼쪽 위 EUNU PARK 배너 + 오른쪽에 서비스 태그. 서비스 목록은 data.js 에서 링크와 색이 있는 것만.
  // 이름에서 "Why" 는 떼고 대문자로(WhyHot 만 그대로).
  var cfg = { lc: 5, rc: 5, rows: 6 };
  var FIRST = ['Study', 'WhyHot', 'Memo'];   // 먼저 보일 순서
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function label(n) { return (n === 'WhyHot' ? n : n.replace(/^Why/i, '')).toUpperCase(); }

  // 목록은 관리자 화면 Plan 에 저장된 표에서 온다(auth.eunupark.com/api/services). 못 받으면 data.js 의 기본 표.
  var CACHE = 'ep_services';
  function paint(list) {
    list = list.slice().sort(function (a, b) {
      var ia = FIRST.indexOf(a.n), ib = FIRST.indexOf(b.n);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    document.getElementById('tags').innerHTML = list.map(function (r, i) {
      return '<a class="tag' + (r.priv ? ' priv' : '') + '" href="' + esc(r.u) + '" target="_blank" rel="noopener" style="--c:' + esc(r.c) + ';--ink:#fff;--i:' + i + '">' +
        '<span>' + esc(label(r.n)) + '</span></a>';
    }).join('');
    fit();
  }
  // 서비스가 많아지면 태그를 줄여서 한 화면에 다 들어오게 한다(--k: 1 → 작게).
  function fit() {
    var t = document.getElementById('tags'); if (!t || !t.children.length) return;
    t.style.setProperty('--k', 1);
    for (var n = 0; n < 6; n++) {
      var r = t.getBoundingClientRect(), last = t.lastElementChild.getBoundingClientRect();
      var room = window.innerHeight - r.top - 16, need = last.bottom - r.top;
      var k = parseFloat(t.style.getPropertyValue('--k')) || 1;
      if (need <= room + 0.5) break;
      t.style.setProperty('--k', Math.max(0.25, k * room / need).toFixed(4));
    }
  }
  window.addEventListener('resize', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  var shown = '', pubList = [], privList = [];
  function show(list) { var k = JSON.stringify(list); if (k !== shown) { shown = k; paint(list); } }
  // 공개 서비스 + (관리자 로그인 중일 때만) 비공개 서비스. 비공개는 캐시하지 않는다.
  function refresh() {
    show(pubList.concat(privList.map(function (s) { return { n: s.n, u: s.u, c: s.c, priv: true }; })));
  }
  try { var c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (Array.isArray(c) && c.length) { pubList = c; refresh(); } } catch (e) {}
  var fallback = setTimeout(function () { if (!shown) { pubList = defaults(); refresh(); } }, 2500);
  fetch('https://auth.eunupark.com/api/services').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    clearTimeout(fallback);
    if (d && Array.isArray(d.services) && d.services.length) {
      pubList = d.services; refresh();
      try { localStorage.setItem(CACHE, JSON.stringify(d.services)); } catch (e) {}
    } else if (!shown) { pubList = defaults(); refresh(); }
  }).catch(function () { clearTimeout(fallback); if (!shown) { pubList = defaults(); refresh(); } });
  fetch('https://auth.eunupark.com/api/services?private=1', { credentials: 'include' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (d && Array.isArray(d.services)) { privList = d.services; refresh(); } })
    .catch(function () {});

  function defaults() {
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
})();
