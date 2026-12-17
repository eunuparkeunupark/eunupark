// 파티: P = 4m 안 가장 가까운 사람을 바로 초대(없으면 목록), 오른쪽 위 파티 버튼 또는 P → 왼쪽 위 접속자 목록 이름 옆에 + 가 뜨고, 누르면 초대(P2P 'pty' {a:'inv', pid}).
// 다시 P·Esc·버튼으로 닫음(picking). 목록은 main.js 의 drawPeople 이 state(uid) 로 + / ✓ / … 를 그림.
// 받은 사람은 오른쪽 위 프로필 아래 초대 카드에서 Y 수락 / X 거절(20초 뒤 사라짐, 모바일은 버튼).
// 같은 파티 id(P2P 상태 py)인 사람이 파티원(최대 6명): 프로필 아래 큰 얼굴 + 이름, 말하면 테두리 초록.
// 파티원 목소리는 거리와 상관없이 크게(main.js 의 mixAudio 콜백이 isMember 로 1.0). 파티 칸의 × = 나가기.
import { drawHead, faceicon } from './faceicon.js';

const MAX = 6;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// 얼굴은 미니맵·접속자 목록과 같은 아이콘(faceicon.js). 테두리는 CSS(--c = 겉옷 색, 말하면 초록)
export function drawFace(cv, lk, uid) {
  const c = cv.getContext('2d'), W = cv.width; c.clearRect(0, 0, W, W);
  return drawHead(c, W / 2, W / 2, W / 2, lk, uid, { ring: false });
}

export function createParty({ net, me, nameOf, lookOf, say, blocked, presence, btn, onPick, nearest }) {
  let pid = null, alone = 0, picking = false; const pending = new Map(); // pending: 내가 보낸 초대 uid → {id, at}
  const invites = new Map(); // 받은 초대 uid → {pid, at, el}
  const box = document.createElement('div'); box.id = 'party'; document.body.appendChild(box);
  const list = document.createElement('div'); list.className = 'pt-list'; box.appendChild(list);
  const inv = document.createElement('div'); inv.className = 'pt-inv'; box.appendChild(inv);
  const rows = new Map(); // uid → {el, cv, look}

  const members = () => { if (!pid) return []; const a = []; for (const [uid, r] of net.remote) if (r.py === pid && !r.iv) a.push(uid); return a; };
  const isMember = (uid) => !!pid && net.remote.get(uid)?.py === pid;
  function setPid(v) { pid = v; alone = 0; presence(); }
  function leave() { if (!pid) return; setPid(null); say('Left the party'); }

  function invite(uid) {
    if (!uid || isMember(uid)) return;
    if (members().length + 1 >= MAX) { say('Party is full'); return; }
    const id = pid || me.uid + '-' + Date.now().toString(36);
    pending.set(uid, { id, at: performance.now() }); net.send(uid, { t: 'pty', a: 'inv', pid: id });
    say(`Invited ${nameOf(uid)}`);
  }
  function answer(uid, yes) {
    const v = invites.get(uid); if (!v) return;
    v.el.remove(); invites.delete(uid);
    net.send(uid, { t: 'pty', a: yes ? 'yes' : 'no', pid: v.pid });
    if (yes) { setPid(v.pid); say(`Joined ${nameOf(uid)}'s party`); }
  }
  function showInvite(uid, id) {
    if (invites.has(uid)) invites.get(uid).el.remove();
    const el = document.createElement('div'); el.className = 'pt-card';
    el.innerHTML = `<canvas width="88" height="88"></canvas><div class="pt-txt"><b>${esc(nameOf(uid))}</b><span>Party invite</span></div><button type="button" class="pt-y">Y<small>Accept</small></button><button type="button" class="pt-x">X<small>Decline</small></button>`;
    const cv = el.querySelector('canvas'); drawFace(cv, lookOf(uid), uid);
    const off = faceicon.onReady(() => { if (!el.isConnected) off(); else drawFace(cv, lookOf(uid), uid); }); // 머리 사진이 찍히면 다시
    el.querySelector('.pt-y').onclick = (e) => { e.preventDefault(); answer(uid, true); };
    el.querySelector('.pt-x').onclick = (e) => { e.preventDefault(); answer(uid, false); };
    inv.appendChild(el); invites.set(uid, { pid: id, at: performance.now(), el });
  }
  function onMessage(uid, m) {
    if (m.t !== 'pty' || typeof m.pid !== 'string') return;
    const id = m.pid.slice(0, 64);
    if (m.a === 'inv') { if (pid && pid === id) return; showInvite(uid, id); }
    else if (m.a === 'yes' && pending.get(uid)?.id === id) { pending.delete(uid); if (pid !== id) setPid(id); say(`${nameOf(uid)} joined the party`); }
    else if (m.a === 'no' && pending.get(uid)?.id === id) { pending.delete(uid); say(`${nameOf(uid)} declined`); }
  }
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  addEventListener('keydown', (e) => {
    if (typing() || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (invites.size && (k === 'y' || k === 'x')) { const uid = [...invites.keys()].pop(); answer(uid, k === 'y'); e.preventDefault(); return; }
    if (k === 'escape' && picking) { setPicking(false); return; }
    if (k === 'p' && !e.repeat && (picking || !blocked())) {
      e.preventDefault();
      if (!picking) { const u = nearest && nearest(); if (u && state(u) === 'add') { invite(u); return; } } // 4m 안에 사람이 있으면 바로 그 사람 초대
      setPicking(!picking);
    }
  });
  function setPicking(v) {
    if (picking === v) return; picking = v;
    btn && (btn.classList.toggle('on', v), btn.setAttribute('aria-pressed', String(v)));
    onPick && onPick(v);
  }
  btn && btn.addEventListener('click', (e) => { e.preventDefault(); if (picking || !blocked()) setPicking(!picking); });
  // 목록의 한 줄 상태: 'mem' 파티원 · 'wait' 초대 보냄 · 'add' 초대 가능
  function state(uid) {
    if (!uid || uid === me.uid || String(uid).startsWith('bot:')) return null;
    if (isMember(uid)) return 'mem';
    if (pending.has(uid)) return 'wait';
    return 'add';
  }

  function update(dt) {
    for (const [uid, v] of pending) if (performance.now() - v.at > 20000) pending.delete(uid); // 답이 없는 초대
    if (picking && blocked()) setPicking(false);
    // 초대 카드 20초
    for (const [uid, v] of invites) { v.miss = net.remote.has(uid) ? 0 : (v.miss || 0) + dt; if (performance.now() - v.at > 20000 || v.miss > 3) { v.el.remove(); invites.delete(uid); } } // 나간 사람(잠깐 끊긴 건 봐줌)
    // 혼자 남으면(모두 나감) 8초 뒤 파티 끝
    const ms = members();
    if (pid) { alone = ms.length ? 0 : alone + dt; if (alone > 8) { pid = null; presence(); } }
    // 파티원 얼굴 칸
    for (const [uid, row] of rows) if (!ms.includes(uid)) { row.el.remove(); rows.delete(uid); }
    for (const uid of ms.slice(0, MAX - 1)) {
      let row = rows.get(uid);
      if (!row) {
        const el = document.createElement('div'); el.className = 'pt-mem';
        el.innerHTML = '<canvas width="112" height="112"></canvas><span></span>';
        list.appendChild(el); row = { el, cv: el.querySelector('canvas'), look: null, name: '' }; rows.set(uid, row);
      }
      const r = net.remote.get(uid), lk = r?.look || null, nm = nameOf(uid);
      if (row.look !== lk || row.v !== faceicon.version) { row.look = lk; row.v = faceicon.version; row.el.style.setProperty('--c', drawFace(row.cv, lk, uid)); }
      if (row.name !== nm) { row.name = nm; row.el.querySelector('span').textContent = nm; }
      row.el.classList.toggle('talk', Math.max(r?.heard || 0, r?.lvl || 0) > 0.06);
    }
    if (pid && !list.querySelector('.pt-leave')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pt-leave'; b.title = 'Leave party'; b.textContent = '×'; b.onclick = (e) => { e.preventDefault(); leave(); }; list.prepend(b); }
    if (!pid) list.querySelector('.pt-leave')?.remove();
    box.classList.toggle('on', !!pid || invites.size > 0);
  }
  return { update, onMessage, isMember, get pid() { return pid; }, get members() { return members(); }, get picking() { return picking; }, setPicking, state, invite, leave };
}
