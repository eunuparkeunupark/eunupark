(function () {
  // SHA-256 of the edit password.
  var PASS_HASH = '8cb76c930bef4ff5f08c2690f145635f2d62c59960c5f63d8ba229845f824699';
  var KEY = 'eunupark.board.v2';
  var edit = false;
  var st = { cfg: { lc: 5, rc: 5, rows: 6 }, v: {} };
  try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) st = s; } catch (e) {}

  function persist() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function val(k, f, d) { var x = st.v[k + '|' + f]; return x !== undefined ? x : (d || ''); }

  function groupsFor(side) {
    var base = BOARD[side].slice();
    for (var i = base.length; i < st.cfg.rows; i++) {
      base.push({ id: side[0] + (i + 1), name: '', color: '#e9e9e9', items: [] });
    }
    return base.slice(0, st.cfg.rows);
  }

  function cell(g, i, side) {
    var k = g.id + ':' + i, it = g.items[i] || {};
    var n = val(k, 'n', it.n), live = LIVE[n];
    if (edit) {
      var name = live
        ? '<a href="' + live.url + '" target="_blank" rel="noopener"><img src="' + live.logo + '" alt="' + esc(n) + '" /></a>'
        : '<span class="ed" data-k="' + k + '" data-f="n" contenteditable="true">' + esc(n) + '</span>';
      return '<div class="col"><div class="r1">' + name + '</div>' +
        '<div class="r2"><span class="ed" data-k="' + k + '" data-f="s" contenteditable="true">' + esc(val(k, 's', it.s)) + '</span></div>' +
        '<div class="r3"><span class="ed" data-k="' + k + '" data-f="m" contenteditable="true">' + esc(val(k, 'm', it.m)) + '</span></div></div>';
    }
    if (!n) return '<div class="col empty"><div class="r1"></div><div class="r2"></div><div class="r3"></div></div>';
    if (live) return '<div class="col live"><div class="r1"><a href="' + live.url + '" target="_blank" rel="noopener"><img src="' + live.logo + '" alt="' + esc(n) + '" /></a></div><div class="r2 grey"></div><div class="r3 grey"></div></div>';
    return '<div class="col"><div class="r1">' + esc(n) + '</div><div class="r2 grey"></div><div class="r3 grey"><span>Coming Soon !</span></div></div>';
  }

  function group(g, side, n) {
    var lk = g.id + ':label';
    var label = val(lk, 'n', g.name);
    var lab = edit
      ? '<span class="ed" data-k="' + lk + '" data-f="n" contenteditable="true">' + esc(label) + '</span>'
      : esc(label);
    var blank = !label && !edit;
    var h = '<div class="grp" style="--c:' + (blank ? '#e6e6e6' : g.color) + ';--n:' + n + '"><div class="label">' + lab + '</div><div class="cols">';
    for (var i = 0; i < n; i++) h += cell(g, i, side);
    return h + '</div></div>';
  }

  function setMode() {
    document.body.classList.toggle('tableview', edit);
    document.getElementById('stage').hidden = !edit;
    document.getElementById('links').hidden = edit;
  }

  function render() {
    setMode();
    var rows = st.cfg.rows;
    var h = '';
    [['left', st.cfg.lc], ['right', st.cfg.rc]].forEach(function (s) {
      h += '<div class="side" style="grid-template-rows:repeat(' + rows + ',minmax(0,1fr))">';
      groupsFor(s[0]).forEach(function (g) { h += group(g, s[0], s[1]); });
      h += '</div>';
    });
    var b = document.getElementById('board');
    b.className = 'board' + (edit ? ' editing' : '');
    b.style.gridTemplateColumns = 'minmax(0,' + (st.cfg.lc + 1) + 'fr) minmax(0,' + (st.cfg.rc + 1) + 'fr)';
    b.innerHTML = h;
    ['adders','ctlL','ctlR'].forEach(function (id) { document.getElementById(id).hidden = !edit; });
  }

  document.getElementById('board').addEventListener('input', function (e) {
    var t = e.target;
    if (!t.dataset || !t.dataset.f) return;
    st.v[t.dataset.k + '|' + t.dataset.f] = t.innerText.replace(/\n$/, '');
    persist();
  });

  document.getElementById('addL').addEventListener('click', function () { if (st.cfg.lc < 8) { st.cfg.lc++; persist(); render(); } });
  document.getElementById('addR').addEventListener('click', function () { if (st.cfg.rc < 8) { st.cfg.rc++; persist(); render(); } });
  document.getElementById('addB').addEventListener('click', function () { if (st.cfg.rows < 10) { st.cfg.rows++; persist(); render(); } });

  function bump(key, d, min, max) {
    var v = st.cfg[key] + d;
    if (v < min || v > max) return;
    st.cfg[key] = v; persist(); render();
  }
  document.getElementById('subL').addEventListener('click', function () { bump('lc', -1, 1, 8); });
  document.getElementById('subR').addEventListener('click', function () { bump('rc', -1, 1, 8); });
  document.getElementById('subB').addEventListener('click', function () { bump('rows', -1, 1, 10); });

  async function sha(s) {
    var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return Array.from(new Uint8Array(buf)).map(function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  document.getElementById('unlock').addEventListener('click', async function () {
    if (edit) { edit = false; render(); return; }
    var p = prompt('Password');
    if (!p) return;
    if ((await sha(p)) === PASS_HASH) { edit = true; render(); } else { alert('Wrong password'); }
  });

  render();
})();
