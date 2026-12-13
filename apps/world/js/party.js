// 파티: 사람을 바라보고 P 를 0.6초 꾹(모바일은 그 사람을 길게 누르기) → 초대(P2P 'pty' {a:'inv', pid}).
// 받은 사람은 오른쪽 위 프로필 아래 초대 카드에서 Y 수락 / X 거절(20초 뒤 사라짐, 모바일은 버튼).
// 같은 파티 id(P2P 상태 py)인 사람이 파티원(최대 6명): 프로필 아래 큰 얼굴 + 이름, 말하면 테두리 초록.
// 파티원 목소리는 거리와 상관없이 크게(main.js 의 mixAudio 콜백이 isMember 로 1.0). 파티 칸의 × 또는 사람을 안 보고 P 꾹 = 나가기.
import { decode, defaultLook, HAIR_COLORS, topColor } from './look.js';

const HOLD = 0.6, MAX = 6, SKIN = '#f2c9a0';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function drawFace(cv, lk, uid) {
  const c = cv.getContext('2d'), W = cv.width, r = W * 0.5, L = decode(lk) || defaultLook(uid || '');
  c.clearRect(0, 0, W, W);
  c.fillStyle = SKIN; c.beginPath(); c.arc(r, r, r, 0, Math.PI * 2); c.fill();
  if (L.hs) { c.save(); c.beginPath(); c.arc(r, r, r, 0, Math.PI * 2); c.clip(); c.fillStyle = HAIR_COLORS[L.hc] || '#452A0D'; c.beginPath(); c.ellipse(r, r * 0.32, r * 1.15, r * 0.62, 0, 0, Math.PI * 2); c.fill(); c.restore(); }
  c.fillStyle = '#16181d'; for (const sx of [-1, 1]) { c.beginPath(); c.arc(r + sx * r * 0.36, r * 1.08, r * 0.11, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,.85)'; for (const sx of [-1, 1]) { c.beginPath(); c.arc(r + sx * r * 0.36 + r * 0.03, r * 1.04, r * 0.035, 0, Math.PI * 2); c.fill(); }
  return topColor(L);
}

export function createParty({ net, me, nameOf, lookOf, pickTarget, say, blocked, presence }) {
  let pid = null, alone = 0, holdT = 0, holdTo = null, pending = new Map(); // pending: 내가 보낸 초대 uid → pid
  const invites = new Map(); // 받은 초대 uid → {pid, at, el}
  const box = document.createElement('div'); box.id = 'party'; document.body.appendChild(box);
  const list = document.createElement('div'); list.className = 'pt-list'; box.appendChild(list);
  const inv = document.createElement('div'); inv.className = 'pt-inv'; box.appendChild(inv);
  const ring = document.createElement('div'); ring.id = 'ptHold'; ring.hidden = true; document.body.appendChild(ring);
  const rows = new Map(); // uid → {el, cv, look}

  const members = () => { if (!pid) return []; const a = []; for (const [uid, r] of net.remote) if (r.py === pid && !r.iv) a.push(uid); return a; };
  const isMember = (uid) => !!pid && net.remote.get(uid)?.py === pid;
  function setPid(v) { pid = v; alone = 0; presence(); }
  function leave() { if (!pid) return; setPid(null); say('Left the party'); }

  function invite(uid) {
    if (!uid || isMember(uid)) return;
    if (members().length + 1 >= MAX) { say('Party is full'); return; }
    const id = pid || me.uid + '-' + Date.now().toString(36);
    pending.set(uid, id); net.send(uid, { t: 'pty', a: 'inv', pid: id });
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
    drawFace(el.querySelector('canvas'), lookOf(uid), uid);
    el.querySelector('.pt-y').onclick = (e) => { e.preventDefault(); answer(uid, true); };
    el.querySelector('.pt-x').onclick = (e) => { e.preventDefault(); answer(uid, false); };
    inv.appendChild(el); invites.set(uid, { pid: id, at: performance.now(), el });
  }
  function onMessage(uid, m) {
    if (m.t !== 'pty' || typeof m.pid !== 'string') return;
    const id = m.pid.slice(0, 64);
    if (m.a === 'inv') { if (pid && pid === id) return; showInvite(uid, id); }
    else if (m.a === 'yes' && pending.get(uid) === id) { pending.delete(uid); if (pid !== id) setPid(id); say(`${nameOf(uid)} joined the party`); }
    else if (m.a === 'no' && pending.get(uid) === id) { pending.delete(uid); say(`${nameOf(uid)} declined`); }
  }
  const typing = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
  addEventListener('keydown', (e) => {
    if (typing() || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (invites.size && (k === 'y' || k === 'x')) { const uid = [...invites.keys()].pop(); answer(uid, k === 'y'); e.preventDefault(); return; }
    if (k === 'p' && !e.repeat && !blocked()) { holdT = 0.0001; holdTo = pickTarget(null); }
  });
  addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'p') { holdT = 0; ring.hidden = true; } });
  // 모바일: 사람을 길게 누르기
  let touch = null;
  addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch' || e.target.tagName !== 'CANVAS' || blocked()) return; const u = pickTarget({ x: e.clientX, y: e.clientY }); if (u) touch = { id: e.pointerId, x: e.clientX, y: e.clientY, uid: u, t: performance.now() }; });
  addEventListener('pointermove', (e) => { if (touch && e.pointerId === touch.id && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > 14) touch = null; });
  addEventListener('pointerup', (e) => { if (touch && e.pointerId === touch.id) touch = null; });

  function update(dt) {
    // P 꾹 누르기
    if (holdT > 0) {
      holdT += dt; const u = holdTo; ring.hidden = false; ring.style.setProperty('--p', Math.min(1, holdT / HOLD)); ring.classList.toggle('leave', !u && !!pid);
      if (holdT >= HOLD) { holdT = 0; ring.hidden = true; if (u) invite(u); else if (pid) leave(); else say('Look at someone and hold P'); }
    }
    if (touch && performance.now() - touch.t > HOLD * 1000) { const u = touch.uid; touch = null; invite(u); }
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
      if (row.look !== lk) { row.look = lk; row.el.style.setProperty('--c', drawFace(row.cv, lk, uid)); }
      if (row.name !== nm) { row.name = nm; row.el.querySelector('span').textContent = nm; }
      row.el.classList.toggle('talk', Math.max(r?.heard || 0, r?.lvl || 0) > 0.06);
    }
    if (pid && !list.querySelector('.pt-leave')) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pt-leave'; b.title = 'Leave party'; b.textContent = '×'; b.onclick = (e) => { e.preventDefault(); leave(); }; list.prepend(b); }
    if (!pid) list.querySelector('.pt-leave')?.remove();
    box.classList.toggle('on', !!pid || invites.size > 0);
  }
  return { update, onMessage, isMember, get pid() { return pid; }, get members() { return members(); }, invite, leave };
}
