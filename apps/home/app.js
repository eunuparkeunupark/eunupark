(function () {
  // SHA-256 of the edit password. Replace with your own hash (see README note in chat).
  var PASS_HASH = '8cb76c930bef4ff5f08c2690f145635f2d62c59960c5f63d8ba229845f824699';
  var KEY = 'eunupark.board.v1';
  var edit = false;
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}

  function persist() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function val(it, f) { var k = it.n + '.' + f; return (saved[k] !== undefined) ? saved[k] : (it[f] || ''); }

  function cell(it) {
    if (!it) return '<div class="col empty"><div class="r1"></div><div class="r2"></div><div class="r3"></div></div>';
    var live = LIVE[it.n];
    var name, sub, memo;
    if (edit) {
      name = live
        ? '<a href="' + live.url + '" target="_blank" rel="noopener"><img src="' + live.logo + '" alt="' + esc(it.n) + '" /></a>'
        : '<span class="ed" data-f="n" data-k="' + esc(it.n) + '" contenteditable="true">' + esc(val(it, 'n') || it.n) + '</span>';
      sub = '<span class="ed" data-f="s" data-k="' + esc(it.n) + '" contenteditable="true">' + esc(val(it, 's')) + '</span>';
      memo = '<span class="ed" data-f="m" data-k="' + esc(it.n) + '" contenteditable="true">' + esc(val(it, 'm')) + '</span>';
      return '<div class="col"><div class="r1">' + name + '</div><div class="r2">' + sub + '</div><div class="r3">' + memo + '</div></div>';
    }
    if (live) {
      return '<div class="col live"><div class="r1"><a href="' + live.url + '" target="_blank" rel="noopener"><img src="' + live.logo + '" alt="' + esc(it.n) + '" /></a></div><div class="r2 grey"></div><div class="r3 grey"></div></div>';
    }
    return '<div class="col"><div class="r1">' + esc(it.n) + '</div><div class="r2 grey"></div><div class="r3 grey"><span>Coming Soon !</span></div></div>';
  }

  function group(g, tint) {
    var h = '<div class="grp" style="--c:' + g.color + '"><div class="label">' + g.name + '</div><div class="cols">';
    for (var i = 0; i < COLS; i++) h += cell(g.items[i]);
    return h + '</div></div>';
  }

  function render() {
    var h = '<div class="side">';
    BOARD.left.forEach(function (g) { h += group(g); });
    h += '</div><div class="side">';
    BOARD.right.forEach(function (g) { h += group(g); });
    h += '</div>';
    var b = document.getElementById('board');
    b.className = 'board' + (edit ? ' editing' : '');
    b.innerHTML = h;
  }

  document.getElementById('board').addEventListener('input', function (e) {
    var t = e.target;
    if (!t.dataset || !t.dataset.f) return;
    saved[t.dataset.k + '.' + t.dataset.f] = t.innerText.replace(/\n$/, '');
    persist();
  });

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
