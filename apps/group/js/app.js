// Group 화면. store(store-fire.js 또는 store-local.js)만 통해 데이터를 읽고 쓴다.
import { $, esc, avatar, initial, timeLabel, ymd, pad, COLORS, I } from './util.js';
import { createCall, FRESH_MS } from './call.js';

const LAST = 'wae-group-last';
const ROLE = { owner: ['Owner', 'r-owner'], member: ['Member', 'r-member'] };

export function start(store) {
  const me = store.me;
  const st = {
    groups: [], gid: null, view: 'chat', cid: null,
    channels: [], msgs: [], plans: [], logs: [], callRows: [], reads: {}, unread: {},
    month: (() => { const d = new Date(); d.setDate(1); return d; })(),
    focus: null, pop: null, drawer: false, loaded: false,
  };
  try { Object.assign(st, JSON.parse(localStorage.getItem(LAST) || '{}')); st.month = new Date(st.month || Date.now()); st.month.setDate(1); } catch {}
  st.loaded = false; st.pop = null; st.drawer = false;
  const remember = () => { try { localStorage.setItem(LAST, JSON.stringify({ gid: st.gid, view: st.view, cid: st.cid })); } catch {} };
  const G = () => st.groups.find((g) => g.id === st.gid) || null;
  const isOwner = () => G()?.ownerUid === me.uid;
  const person = (uid) => G()?.members?.[uid] || (uid === me.uid ? { name: me.name, photo: me.photo, role: 'member' } : { name: 'Former member', photo: '', role: '' });
  const color = () => (/^#[0-9a-f]{6}$/i.test(G()?.color || '') ? G().color : '#cc0000');

  // ── 구독 ──
  let gsubs = [], csub = null, usubs = {}, eng = null, engGid = null, engSub = null;
  const offAll = () => { gsubs.forEach((f) => f && f()); gsubs = []; if (csub) csub(); csub = null; Object.values(usubs).forEach((f) => f()); usubs = {}; };

  store.myGroups((rows) => {
    st.groups = rows; st.loaded = true;
    if (!rows.find((g) => g.id === st.gid)) selectGroup(rows[0]?.id || null);
    else { renderRail(); renderSide(); if (st.view === 'call') renderMain(); }
    if (!rows.length) renderMain();
  });

  function selectGroup(gid) {
    if (st.gid === gid && gsubs.length) return;
    offAll();
    st.gid = gid; st.channels = []; st.msgs = []; st.plans = []; st.logs = []; st.callRows = []; st.reads = {}; st.unread = {};
    remember(); renderRail(); renderSide(); renderMain();
    if (!gid) return;
    gsubs.push(store.channels(gid, (rows) => {
      st.channels = rows;
      if (!rows.find((c) => c.id === st.cid)) { st.cid = rows[0]?.id || null; if (st.view === 'chat') openChannel(); }
      syncUnread(); renderSide();
      if (st.view === 'chat') renderChatHead();
    }));
    gsubs.push(store.reads(gid, (r) => { st.reads = r; syncUnread(); }));
    gsubs.push(store.plans(gid, (rows) => { st.plans = rows; if (st.view === 'plan') renderPlan(); }));
    gsubs.push(store.logs(gid, (rows) => { st.logs = rows; if (st.view === 'log') renderLog(); }));
    let callRaw = [];
    const onCall = (rows) => {
      callRaw = rows; rows = rows.filter((r) => !store.safety.has(r.id)); // 차단한 사람은 통화에서도 안 보이고 안 들림
      st.callRows = rows;
      if (eng && engGid === gid) eng.setMembers(rows);
      renderSide(); if (st.view === 'call') renderCall();
    };
    gsubs.push(store.callMembers(gid, onCall));
    gsubs.push(store.safety.on(() => { onCall(callRaw); if (st.view === 'chat') renderMessages(); }));
    if (st.view === 'chat') openChannel();
  }
  // 채널마다 "마지막으로 본 뒤 남이 쓴 메시지" 수
  function syncUnread() {
    const gid = st.gid;
    for (const c of st.channels) {
      const since = st.reads[c.id] || 0;
      const key = c.id + ':' + since;
      if (usubs[c.id]?.key === key) continue;
      if (usubs[c.id]) usubs[c.id]();
      const off = store.unread(gid, c.id, since, (n) => { st.unread[c.id] = n; renderSide(); });
      const f = () => off(); f.key = key; usubs[c.id] = f;
    }
  }
  function openChannel() {
    if (csub) csub(); csub = null; st.msgs = [];
    renderMain();
    if (!st.gid || !st.cid) return;
    const gid = st.gid, cid = st.cid;
    csub = store.messages(gid, cid, (rows) => {
      st.msgs = rows; renderMessages();
      if (!document.hidden) store.markRead(gid, cid);
    });
    store.markRead(gid, cid);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && st.view === 'chat' && st.cid) store.markRead(st.gid, st.cid); });

  function go(view, cid) {
    st.view = view; if (cid) st.cid = cid; st.drawer = false; st.pop = null;
    remember(); renderSide();
    if (view === 'chat') openChannel(); else { if (csub) csub(); csub = null; renderMain(); }
  }

  // ── 레일 ──
  function renderRail() {
    $('rail').innerHTML = st.groups.map((g) => `<button class="rail-g${g.id === st.gid ? ' on' : ''}" data-g="${esc(g.id)}" title="${esc(g.name)}">${avatar(g.name, g.photo, g.color, 'av-rail')}</button>`).join('')
      + `<button class="rail-add" id="railAdd" title="New group">${I.plus}</button>`;
  }
  $('rail').addEventListener('click', (e) => {
    const b = e.target.closest('[data-g]'); if (b) { selectGroup(b.dataset.g); st.drawer = false; document.body.classList.remove('drawer'); return; }
    if (e.target.closest('#railAdd')) newGroupModal();
  });

  // ── 사이드바 ──
  function renderSide() {
    const g = G();
    document.body.classList.toggle('drawer', st.drawer);
    if (!g) { $('side').innerHTML = ''; $('side').hidden = true; return; }
    $('side').hidden = false;
    const live = st.callRows.filter((r) => Date.now() - (r.ts || 0) < FRESH_MS);
    const item = (v, label, extra = '') => `<button class="nav${st.view === v ? ' on' : ''}" data-v="${v}"><span>${label}</span>${extra}</button>`;
    $('side').innerHTML = `
      <div class="side-head"><b>${esc(g.name)}</b></div>
      <nav class="side-nav">
        ${item('log', 'Log')}
        <div class="nav-group${st.view === 'chat' ? ' on' : ''}">
          <div class="nav-title"><span>Chat</span>${isOwner() ? `<button class="mini" id="addCh" title="New channel">${I.plus}</button>` : ''}</div>
          ${st.channels.map((c) => {
            const n = st.unread[c.id] || 0;
            const on = st.view === 'chat' && st.cid === c.id;
            return `<button class="ch${on ? ' on' : ''}${n ? ' unread' : ''}" data-c="${esc(c.id)}"><span class="ch-n">${esc(c.name)}</span>${n && !on ? `<i class="badge">${n > 99 ? '99+' : n}</i>` : ''}</button>`;
          }).join('')}
        </div>
        ${item('call', 'Call', live.length ? `<span class="live"><i class="dot"></i>${live.length}</span>` : '')}
        ${item('plan', 'Plan')}
      </nav>
      <div class="side-foot">
        <button class="foot" id="inviteBtn">Invite</button>
        <button class="foot red" id="manageBtn">${isOwner() ? 'Manage' : 'Members'}</button>
      </div>`;
  }
  $('side').addEventListener('click', (e) => {
    const v = e.target.closest('[data-v]'); if (v) return go(v.dataset.v);
    const c = e.target.closest('[data-c]'); if (c) return go('chat', c.dataset.c);
    if (e.target.closest('#addCh')) return channelModal();
    if (e.target.closest('#inviteBtn')) return inviteModal();
    if (e.target.closest('#manageBtn')) return manageModal();
  });

  // ── 본문 ──
  function renderMain() {
    const m = $('main');
    m.className = 'main v-' + st.view;
    if (!st.loaded) { m.innerHTML = ''; return; }
    if (!G()) {
      m.className = 'main v-empty';
      m.innerHTML = `<div class="empty">
        <div class="empty-mark">${I.plus}</div>
        <h2>Start a group</h2>
        <div class="row"><button class="w-btn w-primary" id="eNew">Create group</button><button class="w-btn" id="eJoin">Join with code</button></div>
      </div>`;
      $('eNew').onclick = () => newGroupModal('create');
      $('eJoin').onclick = () => newGroupModal('join');
      return;
    }
    if (st.view === 'chat') {
      m.innerHTML = `<header class="m-head"><button class="icon only-m" data-drawer>${I.menu}</button><h1 id="chTitle"></h1></header>
        <div class="msgs" id="msgs"></div>
        <form class="composer" id="composer" autocomplete="off">
          <input id="msgIn" maxlength="4000" placeholder="Message">
          <button class="send" title="Send">${I.send}</button>
        </form>`;
      renderChatHead(); renderMessages();
      $('composer').onsubmit = (e) => {
        e.preventDefault();
        const t = $('msgIn').value.trim(); if (!t || !st.cid) return;
        $('msgIn').value = '';
        store.send(st.gid, st.cid, t).catch(() => toast('Message not sent'));
      };
      if (matchMedia('(pointer:fine)').matches) $('msgIn').focus();
    } else if (st.view === 'call') { m.innerHTML = '<div id="callBox" class="call"></div>'; renderCall(); }
    else if (st.view === 'plan') { m.innerHTML = '<div id="planBox" class="plan"></div>'; renderPlan(); }
    else if (st.view === 'log') { m.innerHTML = `<header class="m-head"><button class="icon only-m" data-drawer>${I.menu}</button><h1>Log</h1></header><div id="logBox" class="log"></div>`; renderLog(); }
  }
  $('main').addEventListener('click', (e) => { if (e.target.closest('[data-drawer]')) { st.drawer = true; document.body.classList.add('drawer'); } });
  $('scrim').addEventListener('click', () => { st.drawer = false; document.body.classList.remove('drawer'); });

  // ── Chat ──
  function renderChatHead() {
    const c = st.channels.find((x) => x.id === st.cid);
    if ($('chTitle')) $('chTitle').textContent = c ? c.name : '';
    if ($('msgIn')) $('msgIn').placeholder = c ? `Message ${c.name}` : 'Message';
  }
  function renderMessages() {
    const box = $('msgs'); if (!box) return;
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    let html = '', prev = null;
    for (const m of st.msgs) {
      if (store.safety.has(m.uid)) continue; // 차단한 사람의 말은 숨긴다
      const p = person(m.uid);
      const grouped = prev && prev.uid === m.uid && m.ts - prev.ts < 5 * 60e3;
      const mine = m.uid === me.uid || isOwner();
      const del = mine ? `<button class="m-del" data-del="${esc(m.id)}" title="Delete">${I.trash}</button>` : '';
      const rep = m.uid !== me.uid ? `<button class="m-rep" data-rep="${esc(m.id)}" title="Report or block" aria-label="Report or block">⋯</button>` : '';
      if (grouped) html += `<div class="msg cont">${rep}${del}<div class="m-text">${esc(m.text)}</div></div>`;
      else {
        const [label, cls] = ROLE[p.role] || ['', ''];
        html += `<div class="msg">${rep}${del}${avatar(p.name, p.photo, color(), 'av-msg')}<div class="m-body"><div class="m-meta"><b>${esc(p.name || 'Unknown')}</b>${label ? `<span class="role ${cls}">${label}</span>` : ''}<time>${esc(timeLabel(m.ts))}</time></div><div class="m-text">${esc(m.text)}</div></div></div>`;
      }
      prev = m;
    }
    box.innerHTML = html || `<div class="quiet">No messages yet</div>`;
    if (near || !box.dataset.ready) box.scrollTop = box.scrollHeight;
    box.dataset.ready = '1';
  }
  const reportUser = (uid, o = {}) => store.safety.open({ target: uid, name: person(uid).name || 'User', ref: `group ${st.gid}`, ...o });
  $('main').addEventListener('click', (e) => {
    const r = e.target.closest('[data-rep]'), m = r && st.msgs.find((x) => x.id === r.dataset.rep);
    if (m) { reportUser(m.uid, { kind: 'content', ref: `group ${st.gid}/${st.cid}/${m.id}`, sample: m.text }); return; }
    const d = e.target.closest('[data-del]'); if (!d) return;
    store.deleteMessage(st.gid, st.cid, d.dataset.del).catch(() => toast('Could not delete'));
  });

  // ── Call ──
  const videoEls = new Map();
  const vEl = (key, stream, mirror) => {
    let v = videoEls.get(key);
    if (!v) { v = document.createElement('video'); v.autoplay = true; v.playsInline = true; v.muted = true; videoEls.set(key, v); }
    if (v.srcObject !== stream) { v.srcObject = stream; v.play().catch(() => {}); }
    v.classList.toggle('mirror', !!mirror);
    return v;
  };
  function ensureEngine() {
    if (eng && engGid === st.gid) return eng;
    if (eng) { eng.destroy(); }
    engGid = st.gid;
    eng = createCall({ store, gid: engGid, onChange: () => { renderSide(); if (st.view === 'call' && st.gid === engGid) renderCall(); }, onSpeaking: paintSpeaking });
    eng.setMembers(st.callRows);
    return eng;
  }
  function paintSpeaking(set) {
    document.querySelectorAll('.tile[data-uid]').forEach((t) => t.classList.toggle('speaking', set.has(t.dataset.uid)));
  }
  function renderCall() {
    const box = $('callBox'); if (!box) return;
    const here = eng && engGid === st.gid && eng.S.joined;
    const live = st.callRows.filter((r) => Date.now() - (r.ts || 0) < FRESH_MS);
    if (!here) {
      const inOther = eng && eng.S.joined && engGid !== st.gid;
      box.innerHTML = `<header class="m-head"><button class="icon only-m" data-drawer>${I.menu}</button><h1>Call</h1></header>
        <div class="stage idle">
          <div class="tiles big">${live.map((r) => tileHTML(r.id, r, false)).join('') || ''}</div>
          <p class="quiet">${live.length ? `${live.length} in call` : 'No one is here yet'}</p>
          ${inOther ? `<p class="quiet">You are in a call in ${esc(st.groups.find((g) => g.id === engGid)?.name || 'another group')}</p>` : ''}
        </div>
        <div class="bar"><button class="cb join" id="cJoin" title="Join call">${I.phone}<span>Join</span></button></div>`;
      $('cJoin').onclick = async () => {
        if (eng && eng.S.joined) await eng.leave();
        ensureEngine().join().catch(() => toast('Could not join the call'));
      };
      return;
    }
    const S = eng.S;
    // 참가자: 나는 가운데(짝수면 가운데 오른쪽)
    const others = live.filter((r) => r.id !== me.uid);
    const meRow = { id: me.uid, name: me.name, photo: me.photo, mic: S.mic, cam: S.cam, screen: S.screen };
    const order = [...others]; order.splice(Math.floor((others.length + 1) / 2), 0, meRow);
    // 영상: 화면 공유 > 카메라. 누른 사람이 있으면 그 사람
    const vids = order.filter((r) => (r.id === me.uid ? !!eng.localVideo : (r.cam || r.screen) && eng.peers.get(r.id)?.video));
    const focus = vids.find((r) => r.id === st.focus) || vids.find((r) => r.screen) || vids[0] || null;
    const stream = (r) => (r.id === me.uid ? eng.localVideo : eng.peers.get(r.id)?.video);
    box.innerHTML = `<header class="m-head"><button class="icon only-m" data-drawer>${I.menu}</button><h1>Call</h1></header>
      <div class="stage${focus ? ' has-video' : ''}">
        ${focus ? `<div class="focus" id="focusV"><button class="icon fs" id="fsBtn" title="Full screen">${I.expand}</button></div>` : ''}
        <div class="tiles${focus ? ' small' : ' big'}">${order.map((r) => tileHTML(r.id, r, true, focus && focus.id === r.id)).join('')}</div>
      </div>
      <div class="bar">
        <button class="cb leave" id="cLeave" title="Leave call">${I.hang}</button>
        <div class="cb-wrap"><button class="cb${S.deaf ? ' off' : ''}" id="cVol" title="Speaker">${S.deaf ? I.volOff : I.vol}</button>
          ${st.pop === 'master' ? `<div class="vpop"><input type="range" min="0" max="1" step="0.05" value="${S.master}" orient="vertical" id="masterVol"><button class="mini" id="cDeaf">${S.deaf ? 'Unmute' : 'Mute'}</button></div>` : ''}</div>
        <button class="cb${S.mic ? '' : ' off'}" id="cMic" title="${S.noMic ? 'No microphone' : 'Microphone'}" ${S.noMic ? 'disabled' : ''}>${S.mic ? I.mic : I.micOff}</button>
        <button class="cb${S.screen ? ' active' : ''}" id="cScreen" title="Share screen">${I.screen}</button>
        <button class="cb${S.cam ? ' active' : ''}" id="cCam" title="Camera">${S.cam ? I.cam : I.camOff}</button>
      </div>`;
    if (focus) {
      const v = vEl('focus', stream(focus), focus.id === me.uid && S.cam);
      $('focusV').prepend(v);
      $('fsBtn').onclick = () => $('focusV').requestFullscreen?.();
    }
    for (const r of order) {
      if (!(r.id === me.uid ? S.cam : r.cam) || (focus && focus.id === r.id)) continue;
      const slot = box.querySelector(`.tile[data-uid="${CSS.escape(r.id)}"] .av-call`);
      const s = stream(r); if (slot && s) { slot.innerHTML = ''; slot.appendChild(vEl('t:' + r.id, s, r.id === me.uid)); }
    }
    paintSpeaking(eng.speaking);
    $('cLeave').onclick = () => { st.focus = null; eng.leave(); };
    $('cMic').onclick = () => eng.toggleMic();
    $('cCam').onclick = () => eng.toggleCam();
    $('cScreen').onclick = () => eng.toggleScreen();
    $('cVol').onclick = (e) => { e.stopPropagation(); st.pop = st.pop === 'master' ? null : 'master'; renderCall(); };
    if ($('masterVol')) { $('masterVol').oninput = (e) => { eng.S.master = +e.target.value; }; $('masterVol').onchange = (e) => eng.setMaster(+e.target.value); }
    if ($('cDeaf')) $('cDeaf').onclick = () => eng.toggleDeaf();
  }
  function tileHTML(uid, r, joined, focused) {
    const isMe = uid === me.uid;
    const p = G()?.members?.[uid] || r;
    const mic = r.mic === false ? I.micOff : I.mic;
    const vol = eng ? (eng.vols.get(uid) ?? 1) : 1;
    const pop = st.pop === uid && joined && !isMe;
    return `<div class="tile${focused ? ' focused' : ''}" data-uid="${esc(uid)}">
      <button class="av-call" data-focus="${esc(uid)}" style="background:${color()}">${p.photo ? `<img src="${esc(p.photo)}" alt="" referrerpolicy="no-referrer">` : esc(initial(p.name))}</button>
      <div class="t-name">${esc(isMe ? 'You' : (p.name || 'Guest'))}</div>
      <div class="t-icons"><span class="${r.mic === false ? 'off' : ''}" title="${r.mic === false ? 'Muted' : 'Mic on'}">${mic}</span>${!isMe && joined ? `<button class="t-vol${vol === 0 ? ' off' : ''}" data-pvol="${esc(uid)}" title="Volume">${vol === 0 ? I.volOff : I.vol}</button>` : ''}${r.screen ? `<span title="Sharing screen">${I.screen}</span>` : r.cam ? `<span title="Camera on">${I.cam}</span>` : ''}</div>
      ${pop ? `<div class="vpop tpop"><input type="range" min="0" max="1" step="0.05" value="${vol}" data-pv="${esc(uid)}"></div>` : ''}
    </div>`;
  }
  $('main').addEventListener('click', (e) => {
    if (st.view !== 'call') return;
    const pv = e.target.closest('[data-pvol]');
    if (pv) { e.stopPropagation(); st.pop = st.pop === pv.dataset.pvol ? null : pv.dataset.pvol; renderCall(); return; }
    const f = e.target.closest('[data-focus]');
    if (f && eng && eng.S.joined) { st.focus = f.dataset.focus; renderCall(); return; }
    if (st.pop && !e.target.closest('.vpop')) { st.pop = null; renderCall(); }
  });
  $('main').addEventListener('input', (e) => {
    const r = e.target.closest('[data-pv]'); if (r && eng) { eng.vols.set(r.dataset.pv, +r.value); const p = eng.peers.get(r.dataset.pv); if (p?.el) p.el.volume = +r.value * eng.S.master; }
  });
  $('main').addEventListener('change', (e) => { const r = e.target.closest('[data-pv]'); if (r && eng) eng.setPeerVolume(r.dataset.pv, +r.value); });

  // ── Plan ──
  function renderPlan() {
    const box = $('planBox'); if (!box) return;
    const m = st.month, y = m.getFullYear(), mo = m.getMonth();
    const first = new Date(y, mo, 1).getDay(), days = new Date(y, mo + 1, 0).getDate();
    const today = ymd(new Date());
    const by = {};
    for (const p of st.plans) (by[p.date] = by[p.date] || []).push(p);
    let cells = '';
    for (let i = 0; i < first; i++) cells += '<div class="day blank"></div>';
    for (let d = 1; d <= days; d++) {
      const key = `${y}-${pad(mo + 1)}-${pad(d)}`;
      const ps = (by[key] || []).sort((a, b) => a.ts - b.ts);
      cells += `<button class="day${ps.length ? ' has' : ''}${key === today ? ' today' : ''}" data-day="${key}">
        <span class="num">${d}</span>
        ${ps.length ? `<span class="ptitle">${esc(ps[0].title)}</span>${ps.length > 1 ? `<span class="pmore">+${ps.length - 1}</span>` : ''}` : '<span class="padd">+</span>'}
      </button>`;
    }
    box.innerHTML = `<header class="plan-head">
        <button class="icon only-m" data-drawer>${I.menu}</button>
        <button class="arrow" id="pPrev" title="Previous month">${I.left}</button>
        <div class="month"><span class="m-num">${mo + 1}</span><span class="m-year">${y}</span></div>
        <button class="arrow" id="pNext" title="Next month">${I.right}</button>
      </header>
      <div class="cal">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => `<div class="wd">${w}</div>`).join('')}${cells}</div>`;
    $('pPrev').onclick = () => { st.month = new Date(y, mo - 1, 1); renderPlan(); };
    $('pNext').onclick = () => { st.month = new Date(y, mo + 1, 1); renderPlan(); };
  }
  $('main').addEventListener('click', (e) => { const d = e.target.closest('[data-day]'); if (d) dayModal(d.dataset.day); });

  function dayModal(date, editId) {
    const ps = st.plans.filter((p) => p.date === date).sort((a, b) => a.ts - b.ts);
    const ed = ps.find((p) => p.id === editId);
    const [yy, mm, dd] = date.split('-').map(Number);
    const label = new Date(yy, mm - 1, dd).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    modal(`<h2>${esc(label)}</h2>
      ${ps.length ? `<ul class="plist">${ps.map((p) => `<li><div><b>${esc(p.title)}</b>${p.note ? `<p>${esc(p.note)}</p>` : ''}<small>${esc(person(p.uid).name || '')}</small></div>
        <div class="row"><button class="mini" data-pedit="${esc(p.id)}">Edit</button><button class="mini" data-pdel="${esc(p.id)}">${I.trash}</button></div></li>`).join('')}</ul>` : ''}
      <form id="pForm" class="form">
        <input id="pTitle" maxlength="80" placeholder="Plan" required value="${esc(ed?.title || '')}">
        <textarea id="pNote" maxlength="2000" rows="3" placeholder="Note">${esc(ed?.note || '')}</textarea>
        <div class="row end"><button type="button" class="w-btn w-in" data-close>Cancel</button><button class="w-btn w-primary">${ed ? 'Save' : 'Add plan'}</button></div>
      </form>`, (box, close) => {
      box.querySelector('#pTitle').focus();
      box.querySelector('#pForm').onsubmit = async (e) => {
        e.preventDefault();
        const title = box.querySelector('#pTitle').value.trim(); if (!title) return;
        try { await store.savePlan(st.gid, ed?.id || null, { date, title, note: box.querySelector('#pNote').value.trim() }); close(); } catch { toast('Could not save'); }
      };
      box.onclick = async (e) => {
        const ePlan = e.target.closest('[data-pedit]'); if (ePlan) { close(); dayModal(date, ePlan.dataset.pedit); return; }
        const dPlan = e.target.closest('[data-pdel]'); if (dPlan) { await store.deletePlan(st.gid, dPlan.dataset.pdel).catch(() => toast('Could not delete')); close(); dayModal(date); }
      };
    });
  }

  // ── Log ──
  function renderLog() {
    const box = $('logBox'); if (!box) return;
    box.innerHTML = st.logs.length ? st.logs.map((l) => {
      const p = person(l.uid);
      return `<div class="lrow">${avatar(p.name, p.photo, color(), 'av-sm')}<div><b>${esc(p.name || 'Someone')}</b> ${esc(l.text)}</div><time>${esc(timeLabel(l.ts))}</time></div>`;
    }).join('') : '<div class="quiet">Nothing yet</div>';
  }

  // ── 모달들 ──
  function modal(html, mount) {
    const wrap = document.createElement('div');
    wrap.className = 'modal';
    wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="icon x" data-close title="Close">${I.close}</button>${html}</div>`;
    document.body.appendChild(wrap);
    const close = () => { wrap.classList.add('w-leave'); wrap.inert = true; setTimeout(() => wrap.remove(), 150); removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', onKey);
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
    mount && mount(wrap.querySelector('.sheet'), close);
    return close;
  }
  const swatches = (cur) => `<div class="swatches">${COLORS.map((c) => `<button type="button" class="sw${c === cur ? ' on' : ''}" data-color="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>`;
  const pickColor = (box) => { let c = box.querySelector('.sw.on')?.dataset.color; box.querySelector('.swatches').onclick = (e) => { const b = e.target.closest('[data-color]'); if (!b) return; box.querySelectorAll('.sw').forEach((x) => x.classList.toggle('on', x === b)); c = b.dataset.color; }; return () => c; };

  function newGroupModal(tab = 'create') {
    modal(`<div class="tabs w-slide"><button class="tab${tab === 'create' ? ' on' : ''}" data-tab="create">Create</button><button class="tab${tab === 'join' ? ' on' : ''}" data-tab="join">Join</button></div>
      <form id="fCreate" class="form"${tab === 'create' ? '' : ' hidden'}>
        <input id="gName" maxlength="60" placeholder="Group name" required>
        ${swatches(COLORS[0])}
        <div class="row end"><button class="w-btn w-primary">Create group</button></div>
      </form>
      <form id="fJoin" class="form"${tab === 'join' ? '' : ' hidden'}>
        <input id="jCode" placeholder="Invite code or link" required>
        <div class="row end"><button class="w-btn w-primary">Join</button></div>
      </form>`, (box, close) => {
      const color = pickColor(box);
      const show = (t) => { box.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === t)); box.querySelector('#fCreate').hidden = t !== 'create'; box.querySelector('#fJoin').hidden = t !== 'join'; box.querySelector(t === 'create' ? '#gName' : '#jCode').focus(); };
      box.querySelector('.tabs').onclick = (e) => { const t = e.target.closest('[data-tab]'); if (t) show(t.dataset.tab); };
      show(tab);
      box.querySelector('#fCreate').onsubmit = async (e) => {
        e.preventDefault();
        const name = box.querySelector('#gName').value.trim(); if (!name) return;
        try { const gid = await store.createGroup(name, color()); close(); st.view = 'chat'; selectGroupSoon(gid); } catch (err) { console.warn(err); toast('Could not create the group'); }
      };
      box.querySelector('#fJoin').onsubmit = async (e) => {
        e.preventDefault();
        try { const gid = await store.joinByCode(parseCode(box.querySelector('#jCode').value)); close(); st.view = 'chat'; selectGroupSoon(gid); } catch (err) { toast(err.message || 'Could not join'); }
      };
    });
  }
  // 새 그룹은 목록 구독이 받은 뒤에 고른다
  function selectGroupSoon(gid) {
    let n = 0;
    const t = setInterval(() => { if (st.groups.find((g) => g.id === gid) || ++n > 40) { clearInterval(t); if (st.groups.find((g) => g.id === gid)) selectGroup(gid); } }, 100);
  }
  function parseCode(v) {
    v = String(v || '').trim();
    try { const u = new URL(v); return u.searchParams.get('join') || v; } catch { return v.replace(/^.*join=/, ''); }
  }
  const inviteLink = (g) => `${location.origin}${location.pathname}?join=${encodeURIComponent(g.inviteCode)}`;

  function inviteModal() {
    const g = G(); if (!g) return;
    modal(`<h2>Invite to ${esc(g.name)}</h2>
      <div class="copyrow"><input readonly value="${esc(inviteLink(g))}" id="invLink"><button class="w-btn w-primary" id="invCopy">${I.copy}Copy</button></div>
      <p class="quiet left">Code <b class="code">${esc(g.inviteCode)}</b></p>`, (box) => {
      box.querySelector('#invCopy').onclick = async () => {
        const inp = box.querySelector('#invLink');
        try { await navigator.clipboard.writeText(inp.value); } catch { inp.select(); document.execCommand?.('copy'); }
        box.querySelector('#invCopy').lastChild.textContent = 'Copied';
      };
    });
  }

  function channelModal() {
    modal(`<h2>New channel</h2><form id="chF" class="form"><input id="chName" maxlength="40" placeholder="Channel name" required><div class="row end"><button class="w-btn w-primary">Add</button></div></form>`, (box, close) => {
      box.querySelector('#chName').focus();
      box.querySelector('#chF').onsubmit = async (e) => {
        e.preventDefault();
        const n = box.querySelector('#chName').value.trim(); if (!n) return;
        try { const cid = await store.addChannel(st.gid, n); close(); go('chat', cid); } catch { toast('Could not add the channel'); }
      };
    });
  }

  function manageModal() {
    const g = G(); if (!g) return;
    const own = isOwner();
    const mem = Object.entries(g.members || {}).sort((a, b) => (a[1].role === 'owner' ? -1 : b[1].role === 'owner' ? 1 : (a[1].name || '').localeCompare(b[1].name || '')));
    modal(`<h2>${own ? 'Manage' : 'Members'}</h2>
      ${own ? `<form id="mF" class="form"><label>Name</label><input id="mName" maxlength="60" value="${esc(g.name)}" required>${swatches(g.color)}<div class="row end"><button class="w-btn w-primary">Save</button></div></form>` : ''}
      <h3>Members <span class="quiet">${mem.length}</span></h3>
      <ul class="mlist">${mem.map(([uid, p]) => { const [label, cls] = ROLE[p.role] || ['', '']; return `<li>${avatar(p.name, p.photo, g.color, 'av-sm')}<b>${esc(p.name || 'Unknown')}${uid === me.uid ? ' <span class="quiet">(you)</span>' : ''}</b><span class="role ${cls}">${label}</span>${uid !== me.uid ? `<button class="mini" data-block="${esc(uid)}">${store.safety.has(uid) ? 'Unblock' : 'Report / Block'}</button>` : ''}${own && uid !== me.uid ? `<button class="mini" data-kick="${esc(uid)}">Remove</button>` : ''}</li>`; }).join('')}</ul>
      ${own ? `<h3>Channels</h3><ul class="mlist">${st.channels.map((c) => `<li><b>${esc(c.name)}</b>${st.channels.length > 1 ? `<button class="mini" data-chdel="${esc(c.id)}">Delete</button>` : ''}</li>`).join('')}</ul>
        <h3>Invite code</h3><div class="row"><b class="code">${esc(g.inviteCode)}</b><button class="mini" id="regen">New code</button></div>
        <div class="danger"><button class="w-btn w-in red" id="delG">Delete group</button></div>`
      : `<div class="danger"><button class="w-btn w-in red" id="leaveG">Leave group</button></div>`}`, (box, close) => {
      const colorOf = own ? pickColor(box) : null;
      if (own) box.querySelector('#mF').onsubmit = async (e) => {
        e.preventDefault();
        const name = box.querySelector('#mName').value.trim(); if (!name) return;
        try { await store.updateGroup(g.id, { name, color: colorOf() }); close(); } catch { toast('Could not save'); }
      };
      box.onclick = async (e) => {
        const bl = e.target.closest('[data-block]');
        if (bl) { const u = bl.dataset.block; close(); if (store.safety.has(u)) store.safety.set(u, false).then(() => toast('Unblocked'), () => toast('Could not unblock')); else reportUser(u); return; }
        const k = e.target.closest('[data-kick]');
        if (k && confirm(`Remove ${g.members[k.dataset.kick]?.name || 'this member'}?`)) { await store.kick(g.id, k.dataset.kick).catch(() => toast('Could not remove')); close(); manageModal(); }
        const cd = e.target.closest('[data-chdel]');
        if (cd && confirm('Delete this channel?')) { await store.deleteChannel(g.id, cd.dataset.chdel).catch(() => toast('Could not delete')); close(); manageModal(); }
        if (e.target.closest('#regen')) { await store.regenCode(g).catch(() => toast('Could not make a new code')); close(); setTimeout(manageModal, 300); }
        if (e.target.closest('#delG') && confirm(`Delete ${g.name}? This cannot be undone.`)) { await store.deleteGroup(g).catch(() => toast('Could not delete')); close(); }
        if (e.target.closest('#leaveG') && confirm(`Leave ${g.name}?`)) { if (eng && engGid === g.id) await eng.leave(); await store.leaveGroup(g.id).catch(() => toast('Could not leave')); close(); }
      };
    });
  }

  let toastT;
  function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, 2600); }

  // 초대 링크로 들어온 경우
  const join = new URLSearchParams(location.search).get('join');
  if (join) {
    history.replaceState(null, '', location.pathname);
    store.joinByCode(join).then((gid) => { st.view = 'chat'; selectGroupSoon(gid); }).catch((e) => toast(e.message || 'Could not join'));
  }
  renderRail(); renderSide(); renderMain();
  window.__group = { st, store, get eng() { return eng; } }; // 테스트·디버그용
}
