// WAE 가입자 목록 창. 왼쪽 위 점(app.js)을 누르면 열린다.
// auth.eunupark.com/api/members 가 관리자(ADMIN_EMAILS)에게만 목록을 준다. 로그인 안 했거나 관리자가 아니면
// open() 이 false 를 돌려주고, 점은 예전처럼 편집 비밀번호를 묻는다.
var AUTH = 'https://auth.eunupark.com';
var dlg = null, rows = [], filter = '';

function el(tag, attrs, kids) {
  var n = document.createElement(tag);
  for (var k in attrs || {}) {
    if (k === 'text') n.textContent = attrs[k];
    else if (k === 'on') for (var ev in attrs.on) n.addEventListener(ev, attrs.on[ev]);
    else n.setAttribute(k, attrs[k]);
  }
  (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
  return n;
}
var pad = function (n) { return String(n).padStart(2, '0'); };
function fmt(iso, withTime) {
  if (!iso) return '';
  var d = new Date(iso);
  var s = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  return withTime ? s + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) : s;
}
var short = function (host) { return host.replace(/\.eunupark\.com$/, '').replace(/^eunupark\.com$/, 'main'); };

function matches(m) {
  if (!filter) return true;
  var q = filter.toLowerCase();
  return [m.name, m.email, (m.services || []).join(' ')].some(function (v) { return v && String(v).toLowerCase().indexOf(q) !== -1; });
}

function avatar(m) {
  if (m.picture) return el('img', { class: 'mb-av', src: m.picture, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy' });
  return el('span', { class: 'mb-av mb-av-t', text: ((m.name || m.email || '?').trim()[0] || '?').toUpperCase() });
}

function renderRows() {
  var tbody = dlg.querySelector('tbody');
  tbody.innerHTML = '';
  var list = rows.filter(matches);
  list.forEach(function (m, i) {
    tbody.appendChild(el('tr', m.disabled ? { class: 'mb-off' } : {}, [
      el('td', { class: 'mb-num', text: String(i + 1) }),
      el('td', {}, [el('span', { class: 'mb-name' }, [avatar(m), el('span', { text: m.name || '—' })])]),
      el('td', { class: 'mb-mail', text: m.email || '—' }),
      el('td', { text: fmt(m.createdAt) }),
      el('td', { text: fmt(m.lastLoginAt, true) }),
      el('td', { class: 'mb-num', text: m.loginCount ? String(m.loginCount) : '' }),
      el('td', { class: 'mb-svc', text: (m.services || []).map(short).join(', ') }),
    ]));
  });
  dlg.querySelector('.mb-count').textContent = filter ? list.length + ' / ' + rows.length + '명' : rows.length + '명';
  dlg.querySelector('.mb-empty').hidden = list.length > 0;
}

function csv() {
  var head = ['name', 'email', 'joined', 'last_login', 'login_count', 'services', 'uid'];
  var q = function (v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var lines = [head.join(',')].concat(rows.filter(matches).map(function (m) {
    return [m.name, m.email, fmt(m.createdAt), fmt(m.lastLoginAt, true), m.loginCount, (m.services || []).join(' '), m.uid].map(q).join(',');
  }));
  var a = el('a', { href: URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' })), download: 'wae-members-' + fmt(new Date().toISOString()) + '.csv' });
  document.body.appendChild(a); a.click(); a.remove();
}

function build() {
  dlg = el('dialog', { class: 'mb-dlg', 'aria-label': 'WAE 가입자' }, [
    el('div', { class: 'mb-head' }, [
      el('strong', { text: 'WAE 가입자' }),
      el('span', { class: 'mb-count' }),
      el('span', { class: 'mb-sp' }),
      el('button', { type: 'button', class: 'w-btn w-sm w-in', text: 'CSV', on: { click: csv } }),
      el('button', { type: 'button', class: 'w-btn w-sm w-in', text: '편집 모드', on: { click: function () { dlg.close(); window.WAE_EDIT && window.WAE_EDIT(); } } }),
      el('button', { type: 'button', class: 'w-btn w-sm w-ghost', 'aria-label': '닫기', text: '✕', on: { click: function () { dlg.close(); } } }),
    ]),
    el('input', { class: 'w-input mb-q', type: 'search', placeholder: '이름·이메일·서비스 검색', on: { input: function (e) { filter = e.target.value.trim(); renderRows(); } } }),
    el('p', { class: 'mb-msg', hidden: '' }),
    el('div', { class: 'mb-wrap' }, [
      el('table', { class: 'mb-table' }, [
        el('thead', {}, [el('tr', {}, ['#', '이름', '이메일', '가입일', '마지막 로그인', '로그인', '이용 서비스'].map(function (h) { return el('th', { text: h }); }))]),
        el('tbody'),
      ]),
      el('p', { class: 'mb-empty', text: '결과 없음', hidden: '' }),
    ]),
  ]);
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
  document.body.appendChild(dlg);
}

function message(text) {
  var p = dlg.querySelector('.mb-msg');
  p.textContent = text; p.hidden = !text;
  dlg.querySelector('.mb-wrap').hidden = !!text;
  dlg.querySelector('.mb-q').hidden = !!text;
}

/** 목록을 보여줬으면 true. 로그인 안 함·관리자 아님·서버 오류면 false(호출부가 편집 비밀번호로 넘어감). */
async function open() {
  var res, body;
  try {
    res = await fetch(AUTH + '/api/members', { credentials: 'include', cache: 'no-store' });
    body = await res.json().catch(function () { return {}; });
  } catch (e) {
    return false;
  }
  if (!dlg) build();
  if (res.ok) {
    rows = body.members || [];
    message('');
    renderRows();
  } else if (res.status === 403 && body.error === 'admin_not_configured') {
    // 로그인은 했지만 서버에 관리자가 정해지지 않음: 설정 방법을 알려준다(목록은 보이지 않는다)
    message('관리자 이메일이 설정되지 않았어요. Vercel의 auth 프로젝트 환경변수 ADMIN_EMAILS 에 관리자 이메일을 넣고 다시 배포하세요.');
    dlg.querySelector('.mb-count').textContent = '';
  } else {
    return false;
  }
  if (!dlg.open) dlg.showModal();
  return true;
}

window.WAE_MEMBERS = { open: open };
