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
  var EKEY = 'eunupark.cheerevents.v1';
  function eall() { try { return JSON.parse(localStorage.getItem(EKEY) || '[]'); } catch (e) { return []; } }
  function track(event, detail, name) {
    var e = { t: new Date().toISOString(), event: event, detail: detail || '', name: name || '', device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop' };
    try { var a = eall(); a.push(e); localStorage.setItem(EKEY, JSON.stringify(a)); } catch (x) {}
    if (URL_()) {
      var p = { kind: 'event' }; for (var k in e) p[k] = e[k];
      try { fetch(URL_(), { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p), keepalive: true }).catch(function () {}); } catch (x) {}
    }
  }
  var FKEY = 'eunupark.cheerfeedback.v1';
  function fall() { try { return JSON.parse(localStorage.getItem(FKEY) || '[]'); } catch (e) { return []; } }
  function feedback(message, name) {
    var e = { t: new Date().toISOString(), message: message, name: name || '', device: /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop' };
    try { var a = fall(); a.push(e); localStorage.setItem(FKEY, JSON.stringify(a)); } catch (x) {}
    if (URL_()) {
      var p = { kind: 'feedback' }; for (var k in e) p[k] = e[k];
      try { fetch(URL_(), { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(p), keepalive: true }).catch(function () {}); } catch (x) {}
    }
  }
  var remote = null, remoteEv = null, remoteFb = null;

  var EVNAME = { share: '공유하기', save: '사진 저장', more: 'Other Wae Services 열기', service: '서비스 클릭' };
  function renderEvents() {
    var a = (remoteEv || eall()).slice().reverse(), cnt = {};
    a.forEach(function (r) { var k = r.event === 'service' ? '서비스: ' + r.detail : (EVNAME[r.event] || r.event); cnt[k] = (cnt[k] || 0) + 1; });
    document.getElementById('evSummary').innerHTML = Object.keys(cnt).sort(function (x, y) { return cnt[y] - cnt[x]; }).map(function (k) { return '<span class="chip">' + esc(k) + ' <b>' + cnt[k] + '</b></span>'; }).join('') || '<span class="ovnote">아직 클릭 기록이 없어요</span>';
    document.getElementById('evCount').textContent = '(' + a.length + ')';
    document.querySelector('#evTable tbody').innerHTML = a.length ? a.map(function (r) {
      return '<tr><td>' + esc(fmt(r.t)) + '</td><td>' + esc(EVNAME[r.event] || r.event) + '</td><td>' + esc(r.detail || '') + '</td><td>' + esc(r.name || '') + '</td><td>' + esc(r.device || '') + '</td></tr>';
    }).join('') : '<tr><td colspan="5" class="empty">아직 기록이 없어요</td></tr>';
  }
  function renderFeedback() {
    var a = (remoteFb || fall()).slice().reverse();
    document.getElementById('fbCount').textContent = '(' + a.length + ')';
    document.querySelector('#fbTable tbody').innerHTML = a.length ? a.map(function (r) {
      return '<tr><td>' + esc(fmt(r.t)) + '</td><td class="wrap">' + esc(r.message) + '</td><td>' + esc(r.name || '') + '</td><td>' + esc(r.device || '') + '</td></tr>';
    }).join('') : '<tr><td colspan="4" class="empty">아직 피드백이 없어요</td></tr>';
  }
  function render() {
    renderEvents(); renderFeedback();
    var a = (remote || all()).slice().reverse();
    document.getElementById('logNote').textContent = remote ? '구글 시트에 저장된 모든 기록이에요.' : (URL_() ? '시트를 불러오지 못해 이 브라우저의 기록만 보여요.' : '이 브라우저에서 입력된 기록만 보여요. (config.js에 시트 주소를 넣으면 모든 사람 기록이 모여요)');
    document.getElementById('logCount').textContent = '(' + a.length + ')';
    document.querySelector('#logTable tbody').innerHTML = a.length ? a.map(function (r, i) {
      return '<tr><td>' + (a.length - i) + '</td><td>' + esc(fmt(r.t)) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.birth) + '</td><td>' + esc(r.metric) + '</td><td>' + esc(r.pct) + '</td><td>' + esc(r.device || '') + '</td></tr>';
    }).join('') : '<tr><td colspan="7" class="empty">아직 기록이 없어요</td></tr>';
  }
  function csv() {
    var rows = [['time', 'name', 'birth', 'metric', 'result', 'device']].concat((remote || all()).map(function (r) { return [fmt(r.t), r.name, r.birth, r.metric, r.pct, r.device || '']; }));
    rows.push([]); rows.push(['time', 'event', 'detail', 'name', 'device']);
    (remoteEv || eall()).forEach(function (r) { rows.push([fmt(r.t), EVNAME[r.event] || r.event, r.detail || '', r.name || '', r.device || '']); });
    var s = '﻿' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv;charset=utf-8' }));
    a.download = 'eunupark-cheer-log.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  async function open(pw) {
    remote = null; remoteEv = null; remoteFb = null; render(); document.getElementById('logView').hidden = false;
    if (!URL_()) return;
    document.getElementById('logNote').textContent = '시트에서 불러오는 중…';
    try {
      var r = await fetch(URL_() + '?p=' + encodeURIComponent(pw || ''), { cache: 'no-store' });
      var d = await r.json();
      if (d && d.ok) { remote = d.rows; remoteEv = d.events || []; remoteFb = d.feedback || []; }
    } catch (e) {}
    render();
  }

  document.getElementById('logClose').addEventListener('click', function () { document.getElementById('logView').hidden = true; });
  document.getElementById('logCsv').addEventListener('click', csv);
  document.getElementById('logClear').addEventListener('click', function () { if (confirm('모든 기록을 삭제할까요?')) { save([]); render(); } });

  window.CHEERLOG = { add: add, all: all, open: open, track: track, feedback: feedback };
})();
