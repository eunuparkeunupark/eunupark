// Usage log for the CSAT cheer page. Stored in this browser (localStorage).
(function () {
  var KEY = 'eunupark.cheerlog.v1';
  function all() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function save(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(iso) { var d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }

  var URL_ = function () { return window.CHEER_SHEET_URL || ''; };
  function add(e) {
    var a = all(); a.push(e); save(a);
    if (URL_()) {
      try { fetch(URL_(), { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(e), keepalive: true }).catch(function () {}); } catch (x) {}
    }
  }
  var remote = null;

  function render() {
    var a = (remote || all()).slice().reverse();
    document.getElementById('logNote').textContent = remote ? '구글 시트에 저장된 모든 기록이에요.' : (URL_() ? '시트를 불러오지 못해 이 브라우저의 기록만 보여요.' : '이 브라우저에서 입력된 기록만 보여요. (config.js에 시트 주소를 넣으면 모든 사람 기록이 모여요)');
    document.getElementById('logCount').textContent = '(' + a.length + ')';
    document.querySelector('#logTable tbody').innerHTML = a.length ? a.map(function (r, i) {
      return '<tr><td>' + (a.length - i) + '</td><td>' + esc(fmt(r.t)) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.birth) + '</td><td>' + esc(r.metric) + '</td><td>' + esc(r.pct) + '</td><td>' + esc(r.device || '') + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="empty">아직 기록이 없어요</td></tr>';
  }
  function csv() {
    var rows = [['time', 'name', 'birth', 'metric', 'result', 'device']].concat((remote || all()).map(function (r) { return [fmt(r.t), r.name, r.birth, r.metric, r.pct, r.device || '']; }));
    var s = '﻿' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv;charset=utf-8' }));
    a.download = 'eunupark-cheer-log.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  async function open(pw) {
    remote = null; render(); document.getElementById('logView').hidden = false;
    if (!URL_()) return;
    document.getElementById('logNote').textContent = '시트에서 불러오는 중…';
    try {
      var r = await fetch(URL_() + '?p=' + encodeURIComponent(pw || ''), { cache: 'no-store' });
      var d = await r.json();
      if (d && d.ok) remote = d.rows;
    } catch (e) {}
    render();
  }

  document.getElementById('logClose').addEventListener('click', function () { document.getElementById('logView').hidden = true; });
  document.getElementById('logCsv').addEventListener('click', csv);
  document.getElementById('logClear').addEventListener('click', function () { if (confirm('모든 기록을 삭제할까요?')) { save([]); render(); } });

  window.CHEERLOG = { add: add, all: all, open: open };
})();
