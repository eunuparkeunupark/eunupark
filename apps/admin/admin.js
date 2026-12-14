// admin.eunupark.com — 관리자 전용. Manage(가입자 · 정지/밴) / Plan(서비스 구조 트리 + 서비스 표) / World(EP World 방문 기록).
// 로그인은 SSO(auth.eunupark.com). 관리자 여부는 서버(/api/members, /api/memberStatus)와 Firestore 규칙이 다시 확인한다.
import { mountProfile } from '/wae/wae-shell.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, signInWithCustomToken } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, collection, query, orderBy, limit, getDocs } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const AUTH = 'https://auth.eunupark.com';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const fmt = (iso, time) => {
  if (!iso) return '';
  const d = new Date(iso);
  const s = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return time ? `${s} ${pad(d.getHours())}:${pad(d.getMinutes())}` : s;
};

let sso = null, session = null, rows = [], filter = '', started = false;

function state(html) { $('state').innerHTML = html; $('main').hidden = !!html; }

async function boot() {
  state('<div></div>');
  try { sso = await import(AUTH + '/client.js'); } catch { return state('<div><b>로그인 서버에 연결할 수 없어요</b>잠시 뒤 다시 시도해 주세요.</div>'); }
  const s = await sso.fetchSession(AUTH);
  if (s.error) return state('<div><b>로그인 서버에 연결할 수 없어요</b>잠시 뒤 다시 시도해 주세요.</div>');
  if (!s.user) { if (!s.blocked) sso.goLogin(location.href, AUTH); return; }
  session = s;
  mountProfile($('me'), { user: s.user, onSignOut: async () => { try { await sso.logout({ authOrigin: AUTH }); } catch {} location.assign('https://eunupark.com/'); } });
  if (!s.user.admin) return state('<div><b>관리자만 들어올 수 있어요</b>이 계정에는 권한이 없어요.</div>');
  state('');
  start();
}

// ---- 화면 전환 (Manage / Plan)
function route() {
  const v = /^\/plan/.test(location.pathname) ? 'plan' : /^\/world/.test(location.pathname) ? 'world' : 'manage';
  if (!/^\/(manage|plan|world)/.test(location.pathname)) history.replaceState(null, '', '/manage');
  document.querySelectorAll('nav.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.v === v));
  $('v-manage').hidden = v !== 'manage';
  $('v-plan').hidden = v !== 'plan';
  $('v-world').hidden = v !== 'world';
  document.body.classList.toggle('plan-on', v === 'plan');
  if (v === 'manage') loadMembers();
  else if (v === 'world') loadVisits();
  else openPlan();
}
function start() {
  if (started) return; started = true;
  document.querySelectorAll('nav.tabs a, a.w-logo').forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey) return;
    e.preventDefault(); history.pushState(null, '', a.getAttribute('href')); route();
  }));
  window.addEventListener('popstate', route);
  route();
}

// ================= Manage =================
async function loadMembers() {
  const msg = $('msg'), wrap = $('tablewrap');
  msg.hidden = true; $('count').textContent = '불러오는 중…';
  let res;
  try { res = await fetch(AUTH + '/api/members', { credentials: 'include', cache: 'no-store' }); }
  catch { wrap.hidden = true; msg.hidden = false; msg.textContent = '인증 서버에 연결할 수 없어요.'; $('count').textContent = ''; return; }
  if (!res.ok) {
    wrap.hidden = true; msg.hidden = false; $('count').textContent = '';
    msg.textContent = res.status === 403 ? '관리자 권한이 확인되지 않았어요.' : '가입자 목록을 불러오지 못했어요.';
    return;
  }
  rows = (await res.json()).members || [];
  wrap.hidden = false;
  renderRows();
}

const short = (h) => h.replace(/\.eunupark\.com$/, '').replace(/^eunupark\.com$/, 'main').replace(/^why(?!hot$)(?=[a-z0-9])/, '');   // 옛 why<앱> 기록도 현재 이름으로
function match(m) {
  if (!filter) return true;
  const q = filter.toLowerCase();
  return [m.name, m.email, (m.services || []).join(' ')].some((v) => v && String(v).toLowerCase().includes(q));
}
function statusCell(m) {
  if (m.status === 'banned') return `<span class="badge ban" title="${esc(m.reason)}">밴</span>`;
  if (m.status === 'suspended') return `<span class="badge sus" title="${esc(m.reason)}">정지</span><span class="until">${esc(fmt(new Date(m.until).toISOString(), true))}까지</span>`;
  return '<span class="badge ok">정상</span>';
}
function renderRows() {
  const list = rows.filter(match);
  $('count').textContent = filter ? `${list.length} / ${rows.length}명` : `${rows.length}명`;
  const meUid = session && session.user.uid;
  $('rows').innerHTML = list.map((m, i) => {
    const av = m.picture ? `<img class="av" src="${esc(m.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="av t">${esc((m.name || m.email || '?').trim().charAt(0).toUpperCase())}</span>`;
    const self = m.uid === meUid;
    const acts = self ? '<span class="me">나</span>' : (m.status
      ? `<button data-a="clear" data-u="${esc(m.uid)}">해제</button>`
      : `<button data-a="suspend" data-u="${esc(m.uid)}">정지</button><button class="danger" data-a="ban" data-u="${esc(m.uid)}">밴</button>`);
    return `<tr><td class="num">${list.length - i}</td><td><span class="who">${av}${esc(m.name || '')}</span></td><td>${esc(m.email || '')}</td><td>${esc(fmt(m.createdAt))}</td><td>${esc(fmt(m.lastLoginAt, true))}</td><td class="num">${m.loginCount || ''}</td><td class="svc">${esc([...new Set((m.services || []).map(short))].join(', '))}</td><td>${statusCell(m)}</td><td><div class="acts">${acts}</div></td></tr>`;
  }).join('');
}
$('q').addEventListener('input', (e) => { filter = e.target.value.trim(); renderRows(); });
$('reload').addEventListener('click', loadMembers);
$('csv').addEventListener('click', () => {
  const head = ['이름', '이메일', '가입일', '마지막 로그인', '로그인 횟수', '서비스', '상태', '사유'];
  const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = [head.map(q).join(',')].concat(rows.filter(match).map((m) => [m.name, m.email, fmt(m.createdAt), fmt(m.lastLoginAt, true), m.loginCount, (m.services || []).join(' '), m.status || '', m.reason || ''].map(q).join(',')));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' }));
  a.download = 'wae-members-' + fmt(new Date().toISOString()) + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
});

// ---- 정지 / 밴 / 해제
const dlg = $('dlg');
let pending = null;
$('rows').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const m = rows.find((x) => x.uid === b.dataset.u); if (!m) return;
  const a = b.dataset.a;
  if (a === 'clear') return apply({ uid: m.uid, action: 'clear' });
  pending = { uid: m.uid, action: a };
  $('dTitle').textContent = a === 'ban' ? '영구 밴' : '기간 정지';
  $('dSub').textContent = `${m.name || ''} ${m.email || ''}`.trim();
  $('dDurWrap').hidden = a !== 'suspend';
  $('dReason').value = '';
  $('dOk').textContent = a === 'ban' ? '밴 적용' : '정지 적용';
  $('dOk').classList.toggle('dangerbtn', a === 'ban');
  dlg.showModal(); $('dReason').focus();
});
$('dCancel').addEventListener('click', () => dlg.close());
$('dOk').addEventListener('click', async () => {
  const reason = $('dReason').value.trim();
  if (!reason) { $('dReason').focus(); return; }
  const body = { ...pending, reason };
  if (pending.action === 'suspend') body.hours = Number($('dDur').value);
  $('dOk').disabled = true;
  const ok = await apply(body);
  $('dOk').disabled = false;
  if (ok) dlg.close();
});
async function apply(body) {
  try {
    const res = await fetch(AUTH + '/api/memberStatus', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { alert(({ cannot_target_admin: '관리자는 제한할 수 없어요.', cannot_target_self: '자기 자신은 제한할 수 없어요.', reason_required: '사유를 적어 주세요.' })[data.error] || '적용하지 못했어요: ' + (data.error || res.status)); return false; }
    const m = rows.find((x) => x.uid === body.uid);
    if (m) { m.status = data.status; m.reason = data.reason || ''; m.until = data.until; }
    renderRows();
    return true;
  } catch { alert('인증 서버에 연결할 수 없어요.'); return false; }
}

// ================= Plan =================
// 편집기(plan/)는 iframe. 상태는 Firestore wae_plan/main 에 저장한다(관리자만 읽고 쓰는 규칙).
// 처음 열 때 저장된 게 없으면, 예전에 Memo 에 만들어 둔 "Wae" 트리 메모(users/{uid}/memos/wae-tree)를 가져온다.
let fb = null, planUser = null, frameReady = false, planState = null, planLoaded = false, saveT = null;
const frame = $('planFrame');

async function fbInit() {
  if (fb) return fb;
  const cfg = await (await fetch(AUTH + '/api/config')).json();
  const app = initializeApp(cfg);
  const auth = getAuth(app);
  if (auth.authStateReady) await auth.authStateReady();
  const s = await sso.fetchSession(AUTH);
  if (!s.user) throw new Error('no_session');
  if (!auth.currentUser || auth.currentUser.uid !== s.user.uid) await signInWithCustomToken(auth, s.customToken);
  fb = { auth, db: getFirestore(app), uid: auth.currentUser.uid };
  return fb;
}
async function loadPlan() {
  const { db, uid } = await fbInit();
  const cur = await getDoc(doc(db, 'wae_plan', 'main'));
  if (cur.exists()) { try { return JSON.parse(cur.data().state); } catch {} }
  try {   // 예전 Memo 의 Wae 트리 메모에서 이어받기
    const old = await getDoc(doc(db, 'users', uid, 'memos', 'wae-tree'));
    if (old.exists()) { const t = JSON.parse(old.data().tree || 'null'); if (t && t.tree) return t; }
  } catch {}
  return null;
}
function sendInit() {
  if (!frameReady || !planLoaded) return;
  frame.contentWindow.postMessage({ t: 'init', state: planState, title: 'Wae', tpl: 'wae' }, location.origin);
  setTimeout(() => { if (planState) save(); }, 1500);   // 메인 태그 목록(pub)을 지금 표로 맞춰 둔다
}
async function openPlan() {
  if (!frame.getAttribute('data-src')) {
    frame.setAttribute('data-src', '1');
    frame.src = '/editor/index.html';
    try { planState = await loadPlan(); planLoaded = true; sendInit(); }
    catch { $('v-plan').insertAdjacentHTML('afterbegin', '<div class="state" style="position:absolute;inset:0;background:#fafafa"><div><b>Plan을 불러오지 못했어요</b>관리자 권한이나 네트워크를 확인해 주세요.</div></div>'); }
  }
}
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== frame.contentWindow) return;
  const d = e.data || {};
  if (d.t === 'ready') { frameReady = true; sendInit(); }
  else if (d.t === 'state' && planLoaded) {
    planState = d.state;
    clearTimeout(saveT);
    saveT = setTimeout(save, 600);
  }
});
// 메인(eunupark.com) 태그용: 링크·색이 정해진 서비스만 [{n,u,c}].
// pub = Public(누구나 보는 목록), priv = Private(관리자 세션에서만 /api/services?private=1 로 내려간다).
function serviceLists() {
  const pub = [], priv = [];
  try {
    for (const g of frame.contentWindow.APP.table()) for (const it of g.items) {
      if (!it.n || !it.u) continue;
      if (it.c) pub.push({ n: it.n, u: it.u, c: it.c });
      else if (it.q) priv.push({ n: it.n, u: it.u, c: it.q });
    }
  } catch {}
  return { pub, priv };
}
async function save() {
  try {
    const { db } = await fbInit();
    const { pub, priv } = serviceLists();
    await setDoc(doc(db, 'wae_plan', 'main'), { state: JSON.stringify(planState), pub: JSON.stringify(pub), priv: JSON.stringify(priv), updated: Date.now() });
  } catch { /* 다음 변경 때 다시 시도 */ }
}
window.addEventListener('pagehide', () => { if (saveT) { clearTimeout(saveT); save(); } });

// ================= World =================
// EP World 방문 기록(world_visits): 들어올 때 한 줄(at, 공원 이름), 1분마다 last 를 늘린다. 머문 시간 = last - at.
let visits = [], vUser = '';
const dur = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? '<1분' : m < 60 ? m + '분' : `${Math.floor(m / 60)}시간 ${m % 60}분`; };
async function loadVisits() {
  const msg = $('vmsg'), wrap = $('vwrap');
  msg.hidden = true; $('vcount').textContent = '불러오는 중…';
  try {
    const { db } = await fbInit();
    const snap = await getDocs(query(collection(db, 'world_visits'), orderBy('at', 'desc'), limit(500)));
    visits = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.warn('visits', e);
    wrap.hidden = true; msg.hidden = false; $('vcount').textContent = ''; $('vsum').textContent = '';
    msg.textContent = '기록을 불러오지 못했어요. Firestore 규칙(world_visits)이 게시됐는지 확인해 주세요.';
    return;
  }
  wrap.hidden = false;
  renderVisits();
}
function renderVisits() {
  const now = Date.now(), d0 = new Date(); d0.setHours(0, 0, 0, 0);
  const today = visits.filter((v) => v.at >= d0.getTime());
  $('vsum').textContent = `오늘 방문 ${today.length}번 · ${new Set(today.map((v) => v.uid)).size}명 · 총 ${dur(today.reduce((a, v) => a + Math.max(0, (v.last || v.at) - v.at), 0))}`;
  const list = vUser ? visits.filter((v) => v.uid === vUser) : visits;
  $('vcount').textContent = vUser ? `${list.length}번 (이 사람만, 다시 누르면 전체)` : `최근 ${visits.length}번`;
  $('vrows').innerHTML = list.map((v) => {
    const on = now - (v.last || 0) < 120000;
    const acct = v.email || (v.handle ? '@' + v.handle : v.uid);
    return `<tr><td>${esc(fmt(new Date(v.at).toISOString(), true))}</td><td>${on ? '<span class="dot" title="지금 접속 중"></span>' : ''}${esc(v.name || '')}</td><td><button class="link" data-u="${esc(v.uid)}">${esc(acct)}</button></td><td class="num">${esc(dur(Math.max(0, (v.last || v.at) - v.at)))}</td></tr>`;
  }).join('');
}
$('vrows').addEventListener('click', (e) => { const b = e.target.closest('button[data-u]'); if (!b) return; vUser = vUser === b.dataset.u ? '' : b.dataset.u; renderVisits(); });
$('vreload').addEventListener('click', loadVisits);

boot();
