// admin.eunupark.com — 관리자 전용. Manage(가입자 · 정지/밴) / Record(누가 언제 어느 서비스를 썼는지, 서비스별로. World 는 접속 · 온라인 · 채팅 · 신고) / Reports(신고 · 오류) / Plan(서비스 구조 트리 + 서비스 표).
// 로그인은 SSO(auth.eunupark.com). 관리자 여부는 서버(/api/members, /api/memberStatus)와 Firestore 규칙이 다시 확인한다.
import { mountProfile } from '/wae/wae-shell.js';
import { reasonLabel } from '/wae/wae-report.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, signInWithCustomToken } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getFirestore, doc, getDoc, setDoc, deleteDoc, collection, query, orderBy, limit, getDocs, where } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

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
  if (/^\/world/.test(location.pathname)) history.replaceState(null, '', '/record?s=world'); // 옛 World 탭 주소
  const v = (/^\/(plan|record|reports)/.exec(location.pathname) || [])[1] || 'manage';
  if (!/^\/(manage|plan|record|reports)/.test(location.pathname)) history.replaceState(null, '', '/manage');
  document.querySelectorAll('nav.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.v === v));
  $('v-manage').hidden = v !== 'manage';
  $('v-plan').hidden = v !== 'plan';
  $('v-record').hidden = v !== 'record';
  $('v-reports').hidden = v !== 'reports';
  if (v !== 'record') stopOnline();
  document.body.classList.toggle('plan-on', v === 'plan');
  if (v === 'manage') loadMembers();
  else if (v === 'record') openRec();
  else if (v === 'reports') loadP();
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
// 로그인 없이 들어온 손님(임시 계정)은 가입자가 아니라 목록·CSV 에서 뺀다. 정지·밴한 손님은 풀 수 있게 남긴다. rows 에는 그대로 있다(Reports 에서 정지·밴)
const isGuest = (m) => /^guest_/.test(m.uid) || (!m.email && !m.name && !(m.providers || []).length);
const listed = () => rows.filter((m) => m.status || !isGuest(m));
function match(m) {
  if (!filter) return true;
  const q = filter.toLowerCase();
  return [m.name, m.handle && '@' + m.handle, m.email, (m.services || []).join(' ')].some((v) => v && String(v).toLowerCase().includes(q));
}
function statusCell(m) {
  if (m.status === 'banned') return `<span class="badge ban" title="${esc(m.reason)}">밴</span>`;
  if (m.status === 'suspended') return `<span class="badge sus" title="${esc(m.reason)}">정지</span><span class="until">${esc(fmt(new Date(m.until).toISOString(), true))}까지</span>`;
  return '<span class="badge ok">정상</span>';
}
const face = (m) => m.picture ? `<img class="av" src="${esc(m.picture)}" alt="" referrerpolicy="no-referrer">` : `<span class="av t">${esc((m.name || m.email || '?').trim().charAt(0).toUpperCase())}</span>`;
function renderRows() {
  const all = listed(), list = all.filter(match);
  $('count').textContent = filter ? `${list.length} / ${all.length}명` : `${all.length}명`;
  const meUid = session && session.user.uid;
  $('rows').innerHTML = list.map((m, i) => {
    const self = m.uid === meUid;
    const acts = self ? '<span class="me">나</span>' : (m.status
      ? `<button data-a="clear" data-u="${esc(m.uid)}">해제</button>`
      : `<button data-a="suspend" data-u="${esc(m.uid)}">정지</button><button class="danger" data-a="ban" data-u="${esc(m.uid)}">밴</button>`);
    return `<tr><td class="num">${list.length - i}</td><td><button class="who" type="button" data-rec="${esc(m.uid)}" title="Record">${face(m)}${esc(m.name || (isGuest(m) ? '손님' : ''))}</button></td><td>${m.handle ? '@' + esc(m.handle) : ''}</td><td>${esc(m.email || '')}</td><td>${esc(fmt(m.createdAt))}</td><td>${esc(fmt(m.lastLoginAt, true))}</td><td class="num">${m.loginCount || ''}</td><td class="svc">${esc([...new Set((m.services || []).map(short))].join(', '))}</td><td>${statusCell(m)}</td><td><div class="acts">${acts}</div></td></tr>`;
  }).join('');
}
$('q').addEventListener('input', (e) => { filter = e.target.value.trim(); renderRows(); });
$('reload').addEventListener('click', loadMembers);
$('csv').addEventListener('click', () => {
  const head = ['이름', '아이디', '이메일', '가입일', '마지막 로그인', '로그인 횟수', '서비스', '상태', '사유'];
  const q = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = [head.map(q).join(',')].concat(listed().filter(match).map((m) => [m.name, m.handle || '', m.email, fmt(m.createdAt), fmt(m.lastLoginAt, true), m.loginCount, (m.services || []).join(' '), m.status || '', m.reason || ''].map(q).join(',')));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + lines.join('\n')], { type: 'text/csv' }));
  a.download = 'wae-members-' + fmt(new Date().toISOString()) + '.csv';
  document.body.appendChild(a); a.click(); a.remove();
});

// ---- 정지 / 밴 / 해제
const dlg = $('dlg');
let pending = null;
$('rows').addEventListener('click', (e) => {
  const who = e.target.closest('button[data-rec]'); if (who) return openRecord(who.dataset.rec);
  const b = e.target.closest('button[data-a]'); if (!b) return;
  const m = rows.find((x) => x.uid === b.dataset.u); if (m) act(m, b.dataset.a);
});
function act(m, a) {
  if (a === 'clear') return apply({ uid: m.uid, action: 'clear' });
  pending = { uid: m.uid, action: a };
  $('dTitle').textContent = a === 'ban' ? '영구 밴' : '기간 정지';
  $('dSub').textContent = `${m.name || ''} ${m.email || ''}`.trim();
  $('dDurWrap').hidden = a !== 'suspend';
  $('dReason').value = '';
  $('dOk').textContent = a === 'ban' ? '밴 적용' : '정지 적용';
  $('dOk').classList.toggle('dangerbtn', a === 'ban');
  dlg.showModal(); $('dReason').focus();
}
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
    renderRows(); renderP();
    return true;
  } catch { alert('인증 서버에 연결할 수 없어요.'); return false; }
}

// ================= Record =================
// 서비스 이용 기록(auth 서버의 GET /api/record, 관리자만). /record = 모두, ?u=<uid> = 그 사람만, ?s=<서비스> = 그 서비스만(같이 쓸 수 있음). 최신순, 100줄씩.
// ?s=world 는 손님까지 남는 World 자체 기록(아래 World)을 보여 준다. 사람을 고른 채면 다른 서비스처럼 그 사람의 이용 기록.
const SERVICES = ['world', 'chill', 'connect', 'games', 'studio', 'memo', 'pin', 'whyhot', 'study', 'invest', 'fitness', 'group']; // 여기 없는 서비스도 기록에 보이면 뒤에 붙는다
const REC_NAMES = { whyhot: 'WhyHot', tbh: 'TBH', 'world/light': 'World 2D' };
const appName = (svc) => REC_NAMES[svc] || String(svc).split('/').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' · ');
let recs = [], recNext = null, recUid = '', recSvc = '', recSeq = 0;
function openRecord(uid, svc = '') {
  const q = new URLSearchParams(); if (svc) q.set('s', svc); if (uid) q.set('u', uid);
  history.pushState(null, '', '/record' + (q.size ? '?' + q : '')); route(); scrollTo(0, 0);
}
const recAt = () => { const q = new URLSearchParams(location.search); return { u: q.get('u') || '', s: q.get('s') || '' }; };
function renderChips() {
  const { s } = recAt();
  for (const r of recs) { const n = String(r.svc).split('/')[0]; if (!SERVICES.includes(n)) SERVICES.push(n); }
  $('recSvc').innerHTML = [''].concat(SERVICES).map((n) => `<button type="button" data-s="${esc(n)}"${n === s ? ' class="on" aria-current="true"' : ''}>${n ? esc(appName(n)) : '전체'}</button>`).join('');
}
function openRec() {
  const { u, s } = recAt(), world = s === 'world' && !u;
  renderChips();
  $('recSvc').querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('recBox').hidden = world; $('v-world').hidden = !world;
  if (world) { recSeq++; showW(wTab); } else { stopOnline(); loadRecords(); }
}
$('recSvc').addEventListener('click', (e) => { const b = e.target.closest('button[data-s]'); if (b) openRecord(recAt().u, b.dataset.s); });
async function loadRecords(more = false) {
  const seq = ++recSeq, { u, s } = recAt();
  if (!more) { if (u !== recUid || s !== recSvc) { recs = []; $('recList').innerHTML = ''; } recUid = u; recSvc = s; recNext = null; $('recMore').hidden = true; }
  $('recBox').classList.toggle('one', !!u);
  $('recAll').hidden = !u;
  const q = new URLSearchParams();
  if (u) q.set('uid', u);
  if (s) q.set('svc', s);
  if (more) q.set('before', recNext);
  $('recMsg').hidden = true; $('recMore').disabled = true;
  let data = null;
  try {
    const res = await fetch(`${AUTH}/api/record?${q}`, { credentials: 'include', cache: 'no-store' });
    if (res.ok) data = await res.json();
  } catch {}
  if (seq !== recSeq) return; // 그 사이 다른 사람을 눌렀다
  $('recMore').disabled = false;
  if (!data) { $('recMsg').hidden = false; $('recMsg').textContent = '기록을 불러오지 못했어요.'; return; }
  recs = more ? recs.concat(data.records) : data.records;
  recNext = data.next;
  renderChips(); renderRecords();
}
function dayName(ms) {
  const d = new Date(ms), t = new Date(); t.setHours(0, 0, 0, 0);
  const y = new Date(t); y.setDate(y.getDate() - 1);
  return d >= t ? '오늘' : d >= y ? '어제' : d.toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' });
}
function renderRecords() {
  const now = Date.now(), days = [];
  for (const r of recs) {
    const k = dayName(r.at);
    if (!days.length || days[days.length - 1].k !== k) days.push({ k, rows: [] });
    days[days.length - 1].rows.push(r);
  }
  const p = recUid && (recs[0] || rows.find((m) => m.uid === recUid));
  $('recWho').hidden = !p;
  if (p) $('recWho').innerHTML = `${face(p)}<b>${esc(p.name || p.email || p.uid)}</b><span>${esc(p.name ? p.email || '' : '')}</span>`;
  $('recList').innerHTML = days.map((d) => `<h2>${esc(d.k)}</h2><ol>${d.rows.map((r) => {
    const t = new Date(r.at);
    const who = recUid ? '' : `<button class="who" type="button" data-u="${esc(r.uid)}">${face(r)}<span>${esc(r.name || r.email || r.uid)}</span></button>`;
    // 보고 있는 동안 5분마다 알려 오므로, 마지막 소식이 6분 안이면 쓰는 중으로 본다
    return `<li><time datetime="${t.toISOString()}">${pad(t.getHours())}:${pad(t.getMinutes())}</time>${who}<span class="app">${esc(appName(r.svc))}</span><span class="len">${now - r.last < 6 * 60000 ? '<i title="최근 6분 안에 사용"></i>' : ''}${esc(dur(Math.max(0, r.last - r.at)))}</span></li>`;
  }).join('')}</ol>`).join('') || `<div class="rec-none">${recNext ? '최근 기록에는 없어요' : '아직 기록이 없어요'}</div>`;
  $('recMore').hidden = !recNext;
}
$('recList').addEventListener('click', (e) => { const b = e.target.closest('button[data-u]'); if (b) openRecord(b.dataset.u, recSvc); });
$('recAll').addEventListener('click', () => openRecord('', recSvc));
$('recReload').addEventListener('click', () => loadRecords());
$('recMore').addEventListener('click', () => loadRecords(true));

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
    catch { $('v-plan').insertAdjacentHTML('afterbegin', '<div class="state" style="position:absolute;inset:0;background:#f5f5f5"><div><b>Plan을 불러오지 못했어요</b>관리자 권한이나 네트워크를 확인해 주세요.</div></div>'); }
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

// ================= World (Record 의 World) =================
// 하위 탭(접두사 world_·lightworld_·village_): 현재 온라인(world_players, 35초 안에 갱신한 사람, 10초마다 다시) · 접속 기록(world_visits) · 채팅 기록(world_chat_log) · 신고(world_reports)
// 위 전환: 3D(world_*) / 2D(lightworld_*) / Games Village(village_*). 신고는 3D 에만 있다
let wTab = 'visits', oTimer = null, site = 'world';
const C = (n) => `${site}_${n}`;
function setSite(s) {
  site = s; visits = []; chats = []; vUser = ''; cUser = '';
  document.querySelectorAll('#wsite button').forEach((b) => b.classList.toggle('on', b.dataset.s === s));
  $('wrep').hidden = s !== 'world';
  showW(s !== 'world' && wTab === 'reports' ? 'visits' : wTab);
}
$('wsite').addEventListener('click', (e) => { const b = e.target.closest('button[data-s]'); if (b && b.dataset.s !== site) setSite(b.dataset.s); });
function showW(t) {
  wTab = t;
  document.querySelectorAll('#wsub button').forEach((b) => b.classList.toggle('on', b.dataset.w === t));
  document.querySelectorAll('#v-world .wpane').forEach((p) => { p.hidden = p.dataset.w !== t; });
  stopOnline();
  if (t === 'online') { loadOnline(); oTimer = setInterval(loadOnline, 10000); }
  else if (t === 'visits') loadVisits();
  else if (t === 'reports') loadReports();
  else loadChat();
}
function stopOnline() { if (oTimer) { clearInterval(oTimer); oTimer = null; } }
$('wsub').addEventListener('click', (e) => { const b = e.target.closest('button[data-w]'); if (b) showW(b.dataset.w); });

const dur = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? '<1분' : m < 60 ? m + '분' : `${Math.floor(m / 60)}시간 ${m % 60}분`; };
const tm = (ms) => fmt(new Date(ms).toISOString(), true);
const acctOf = (v) => v.email || (v.handle ? '@' + v.handle : v.uid);
const fail = (msgId, wrapId, countIds, col) => { $(wrapId).hidden = true; const m = $(msgId); m.hidden = false; m.textContent = `기록을 불러오지 못했어요. Firestore 규칙(${col})이 게시됐는지 확인해 주세요.`; countIds.forEach((i) => { $(i).textContent = ''; }); };

// ---- 현재 온라인
async function loadOnline() {
  $('omsg').hidden = true;
  try {
    const { db } = await fbInit(), now = Date.now();
    const [ps, vs] = await Promise.all([
      getDocs(query(collection(db, C('players')), where('ts', '>', now - 35000))),
      getDocs(query(collection(db, C('visits')), where('last', '>', now - 3 * 3600000))).catch(() => null),
    ]);
    const visit = new Map(); // uid → 가장 최근 방문 줄(계정·들어온 시각)
    if (vs) for (const d of vs.docs) { const v = d.data(); const o = visit.get(v.uid); if (!o || v.at > o.at) visit.set(v.uid, v); }
    const rows = ps.docs.map((d) => ({ uid: d.id, ...d.data() })).sort((a, b) => String(a.name).localeCompare(String(b.name)));
    $('osum').textContent = `지금 ${rows.length}명 · ${new Date().toLocaleTimeString()} 기준`;
    $('owrap').hidden = false;
    $('orows').innerHTML = rows.length ? rows.map((p) => {
      const v = visit.get(p.uid), at = v?.at;
      const state = p.iv ? '숨김(/invisible)' : p.sit ? '앉음' : '';
      return `<tr><td><span class="dot" title="접속 중"></span>${esc(p.name || 'Guest')}</td><td>${esc(v ? acctOf(v) : (p.handle ? '@' + p.handle : p.uid))}</td><td>${at ? esc(tm(at)) : ''}</td><td class="num">${at ? esc(dur(now - at)) : ''}</td><td class="dim">${Math.round(p.x)}, ${Math.round(p.z)}</td><td class="dim">${esc(state)}</td></tr>`;
    }).join('') : '<tr><td colspan="6" class="dim">지금 아무도 없어요</td></tr>';
  } catch (e) { console.warn('online', e); fail('omsg', 'owrap', ['osum'], C('players')); }
}
$('oreload').addEventListener('click', loadOnline);

// ---- 접속 기록(world_visits): 들어올 때 한 줄(at, 공원 이름), 1분마다 last 를 늘린다. 머문 시간 = last - at.
let visits = [], vUser = '';
async function loadVisits() {
  $('vmsg').hidden = true; $('vcount').textContent = '불러오는 중…';
  try {
    const { db } = await fbInit();
    const snap = await getDocs(query(collection(db, C('visits')), orderBy('at', 'desc'), limit(500)));
    visits = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { console.warn('visits', e); return fail('vmsg', 'vwrap', ['vcount', 'vsum'], C('visits')); }
  $('vwrap').hidden = false;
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
    return `<tr><td>${esc(tm(v.at))}</td><td>${on ? '<span class="dot" title="지금 접속 중"></span>' : ''}${esc(v.name || '')}</td><td><button class="link" data-u="${esc(v.uid)}">${esc(acctOf(v))}</button></td><td class="num">${esc(dur(Math.max(0, (v.last || v.at) - v.at)))}</td></tr>`;
  }).join('');
}
$('vrows').addEventListener('click', (e) => { const b = e.target.closest('button[data-u]'); if (!b) return; vUser = vUser === b.dataset.u ? '' : b.dataset.u; renderVisits(); });
$('vreload').addEventListener('click', loadVisits);

// ---- 채팅 기록(world_chat_log): 보낼 때 한 줄씩, 지우지 않음. 최근 1000줄, 검색·계정 누르면 그 사람만
let chats = [], cUser = '', cq = '';
async function loadChat() {
  $('cmsg').hidden = true; $('ccount').textContent = '불러오는 중…';
  try {
    const { db } = await fbInit();
    const snap = await getDocs(query(collection(db, C('chat_log')), orderBy('ts', 'desc'), limit(1000)));
    chats = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { console.warn('chat log', e); return fail('cmsg', 'cwrap', ['ccount'], C('chat_log')); }
  $('cwrap').hidden = false;
  renderChat();
}
function renderChat() {
  const q = cq.trim().toLowerCase();
  const list = chats.filter((c) => (!cUser || c.uid === cUser) && (!q || [c.text, c.name, c.email, c.handle].some((v) => String(v || '').toLowerCase().includes(q))));
  $('ccount').textContent = cUser ? `${list.length}줄 (이 사람만, 다시 누르면 전체)` : `${list.length}줄${q ? ` / 최근 ${chats.length}줄` : ''}`;
  $('crows').innerHTML = list.length ? list.map((c) => `<tr><td>${esc(tm(c.ts))}</td><td>${esc(c.name || '')}</td><td><button class="link" data-u="${esc(c.uid)}">${esc(acctOf(c))}</button></td><td class="txt">${esc(c.text)}</td></tr>`).join('') : '<tr><td colspan="4" class="dim">채팅 기록이 없어요</td></tr>';
}
$('crows').addEventListener('click', (e) => { const b = e.target.closest('button[data-u]'); if (!b) return; cUser = cUser === b.dataset.u ? '' : b.dataset.u; renderChat(); });
$('cq').addEventListener('input', (e) => { cq = e.target.value; renderChat(); });
$('creload').addEventListener('click', loadChat);

// ---- 신고(world_reports): 경찰청 안내 데스크에서 넣은 신고. 최근 300건, 신고된 사람을 누르면 채팅 기록에서 그 사람만, 처리하면 지움
let reports = [];
async function loadReports() {
  $('rmsg').hidden = true; $('rcount').textContent = '불러오는 중…';
  try {
    const { db } = await fbInit();
    const snap = await getDocs(query(collection(db, 'world_reports'), orderBy('ts', 'desc'), limit(300)));
    reports = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { console.warn('reports', e); return fail('rmsg', 'rwrap', ['rcount'], 'world_reports'); }
  $('rwrap').hidden = false;
  renderReports();
}
function renderReports() {
  const n = new Map(); for (const r of reports) n.set(r.target, (n.get(r.target) || 0) + 1);
  $('rcount').textContent = `${reports.length}건`;
  $('rrows').innerHTML = reports.length ? reports.map((r) => {
    const lines = (Array.isArray(r.lines) ? r.lines : []).map((l) => `<div class="dim">“${esc(l.t || '')}” <span>${l.at ? esc(tm(l.at)) : ''}</span></div>`).join('');
    return `<tr><td>${esc(tm(r.ts))}</td><td>${esc(r.name || '')}<div class="dim">${esc(r.uid)}</div></td><td><button class="link" data-u="${esc(r.target)}">${esc(r.tname || 'Guest')}</button>${n.get(r.target) > 1 ? ` <b>×${n.get(r.target)}</b>` : ''}<div class="dim">${esc(r.target)}</div></td><td>${esc(r.cat || '')}</td><td class="txt">${esc(r.detail || '')}${lines}</td><td><button class="link" data-del="${esc(r.id)}">처리 완료</button></td></tr>`;
  }).join('') : '<tr><td colspan="6" class="dim">신고가 없어요</td></tr>';
}
$('rrows').addEventListener('click', async (e) => {
  const d = e.target.closest('button[data-del]');
  if (d) { if (!confirm('이 신고를 처리 완료로 지울까요?')) return; try { const { db } = await fbInit(); await deleteDoc(doc(db, 'world_reports', d.dataset.del)); reports = reports.filter((r) => r.id !== d.dataset.del); renderReports(); } catch (err) { alert('지우지 못했어요'); } return; }
  const b = e.target.closest('button[data-u]'); if (!b) return; cUser = b.dataset.u; cq = ''; $('cq').value = ''; showW('chat');
});
$('rreload').addEventListener('click', loadReports);

// ================= Reports =================
// 신고: 모든 앱의 신고(wae_reports, 공통 wae-report.js). World 경찰청 신고는 Record 의 World. 오류: 화면 오류를 종류별로 센 것(wae_errors, auth 서버 lib/errors.js)
let pTab = 'reports', pRows = [];
const P_HEAD = { reports: ['시각', '서비스', '신고한 사람', '신고된 사람', '이유', '내용', ''], errors: ['마지막', '서비스', '횟수', '오류', ''] };
const member = (uid) => rows.find((m) => m.uid === uid);
async function loadP() {
  document.querySelectorAll('#psub button').forEach((b) => b.classList.toggle('on', b.dataset.p === pTab));
  $('phead').innerHTML = `<tr>${P_HEAD[pTab].map((t) => `<th>${t}</th>`).join('')}</tr>`;
  $('pmsg').hidden = true; $('pcount').textContent = '불러오는 중…';
  const tab = pTab, col = tab === 'reports' ? 'wae_reports' : 'wae_errors';
  try {
    const { db } = await fbInit();
    const [snap] = await Promise.all([getDocs(query(collection(db, col), orderBy(tab === 'reports' ? 'ts' : 'last', 'desc'), limit(300))), tab === 'reports' && !rows.length ? loadMembers() : null]);
    if (tab !== pTab) return;
    pRows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { console.warn(col, e); return fail('pmsg', 'pwrap', ['pcount'], col); }
  $('pwrap').hidden = false;
  renderP();
}
function renderP() {
  const n = new Map(); for (const r of pRows) n.set(r.target, (n.get(r.target) || 0) + 1);
  $('pcount').textContent = pTab === 'reports' ? `${pRows.length}건` : `${pRows.length}종류`;
  const who = (uid, name) => { const m = member(uid); return `${esc(m?.name || name || (uid ? 'Guest' : '계정 삭제됨'))}<div class="dim">${esc(m?.email || uid)}</div>`; };
  $('prows').innerHTML = !pRows.length ? `<tr><td colspan="${P_HEAD[pTab].length}" class="dim">${pTab === 'reports' ? '신고가 없어요' : '오류가 없어요'}</td></tr>`
    : pTab === 'reports' ? pRows.map((r) => {
      const m = member(r.target);
      return `<tr><td>${esc(tm(r.ts?.toMillis ? r.ts.toMillis() : r.ts))}</td><td>${esc(appName(r.app))}<div class="dim">${esc(r.ref)}</div></td><td>${who(r.from)}</td><td>${who(r.target, r.tname)}${n.get(r.target) > 1 ? ` <b>×${n.get(r.target)}</b>` : ''}</td><td>${esc(reasonLabel(r.reason))}</td>`
        + `<td class="txt">${esc(r.note)}${r.sample ? `<div class="dim" style="white-space:pre-wrap">“${esc(r.sample)}”</div>` : ''}</td><td class="acts">${m && !m.status ? `<button data-a="suspend" data-u="${esc(m.uid)}">정지</button><button class="danger" data-a="ban" data-u="${esc(m.uid)}">밴</button>` : m ? statusCell(m) : ''}<button data-done="${esc(r.id)}">완료</button></td></tr>`;
    }).join('')
      : pRows.map((r) => `<tr><td>${esc(tm(r.last))}<div class="dim">처음 ${esc(tm(r.first))}</div></td><td>${esc(appName(r.svc))}</td><td class="num">${esc(r.n)}</td><td class="txt">${esc(r.m)}<div class="dim" style="white-space:pre-wrap">${esc(r.s)}</div></td><td class="acts"><button data-done="${esc(r.id)}">완료</button></td></tr>`).join('');
}
$('psub').addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'); if (b) { pTab = b.dataset.p; loadP(); } });
$('preload').addEventListener('click', loadP);
$('prows').addEventListener('click', async (e) => {
  const a = e.target.closest('button[data-a]'); if (a) { const m = member(a.dataset.u); if (m) act(m, a.dataset.a); return; }
  const d = e.target.closest('button[data-done]'); if (!d) return;
  if (pTab === 'reports' && !confirm('이 신고를 처리 완료로 지울까요?')) return;
  try { const { db } = await fbInit(); await deleteDoc(doc(db, pTab === 'reports' ? 'wae_reports' : 'wae_errors', d.dataset.done)); pRows = pRows.filter((r) => r.id !== d.dataset.done); renderP(); } catch { alert('지우지 못했어요'); }
});

boot();
