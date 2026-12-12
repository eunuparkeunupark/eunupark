// 끝말잇기 카드(디자인 슬라이드 15~18): 차례인 사람 머리 위의 흰 둥근 카드에 남은 초·앞 단어·지금 치는 글자.
// 내 차례면 화면 위 가운데에 고정하고 숨긴 입력칸에 친다(조합 중인 글자도 그대로 보임). 친 글자는 0.15초마다
// 같은 책상 사람에게 P2P 'tbld' 로 보낸다(표시용). 맞으면 0.9초 초록 카드, 틀리거나 시간 초과면 빨간 카드 + 삐삐.
import * as THREE from 'three';
import * as sound from '../sound.js';
import { stages } from './wordchain.js';

const OK_MS = 900, FAIL_MS = 2600;

export function createWcCard({ camera, me, net, seatPos }) {
  const el = document.createElement('div'); el.id = 'wcCard'; el.hidden = true;
  el.innerHTML = '<i class="wc-t"></i><b class="wc-p"></b><span class="wc-w"></span><input class="wc-in" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="12" enterkeyhint="send">';
  document.body.appendChild(el);
  const fit = () => el.style.setProperty('--k', Math.min(1, innerWidth / 1200, innerHeight / 700).toFixed(3)); fit(); addEventListener('resize', fit);
  const $t = el.querySelector('.wc-t'), $p = el.querySelector('.wc-p'), $w = el.querySelector('.wc-w'), inp = el.querySelector('.wc-in');
  const typing = new Map(); // uid → { v, at } (다른 사람이 치는 글자)
  const v3 = new THREE.Vector3();
  let onSubmit = null, mineOn = false, sentV = '', sentAt = 0, seenOk = '', seenFail = '';

  const submit = () => { const v = inp.value.trim(); if (!v || !mineOn) return; inp.value = ''; onSubmit && onSubmit(v); };
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); setTimeout(submit, 0); } // 한글 조합 중 Enter 는 조합을 끝낸 뒤 낸다
    else if (e.key === 'Escape') inp.blur();
  });
  inp.addEventListener('keyup', (e) => e.stopPropagation());
  el.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (mineOn) setTimeout(() => inp.focus(), 0); });

  function set(cls, t, p, w) {
    if (el.className !== cls) el.className = cls;
    if ($t.textContent !== t) $t.textContent = t;
    if ($p.textContent !== p) $p.textContent = p;
    if ($w.textContent !== w) $w.textContent = w;
    const n = [...w].length; el.style.setProperty('--wl', n > 4 ? 4 / n : 1); // 긴 글자는 작게
  }
  function place(u) {
    if (u === me) { el.style.left = el.style.top = ''; return true; }
    const q = seatPos(u); if (!q) return false;
    v3.set(q.x, 1.95, q.z).project(camera);
    let x = v3.x, y = v3.y;
    if (v3.z > 1) { x = x > 0 ? -1.5 : 1.5; y = Math.max(y, 0); } // 등 뒤면 가까운 쪽 화면 끝
    // 화면 밖이면 가장자리에 붙인다(옆자리 사람 카드도 보이게)
    const w = el.offsetWidth || 260, h = el.offsetHeight || 140, W = innerWidth, H = innerHeight;
    el.style.left = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, ((x + 1) / 2) * W)) + 'px';
    el.style.top = Math.max(h + 70, Math.min(H - 8, ((1 - y) / 2) * H)) + 'px';
    return true;
  }
  // 매 프레임: d = 내 책상, p = 그 책상 공개 상태, seated = 같은 책상의 사람 uid(로봇 제외)
  function update(d, p, seated, send) {
    const s = p && p.game === 'wordchain' && p.s;
    const now = Date.now();
    if (!s || !(p.phase === 'play' || (p.phase === 'over' && s.fail && now - s.fail.at < FAIL_MS))) { hide(); return; }
    onSubmit = (v) => send({ a: 'word', v });
    let u, cls, t = '', pw = '', w = '';
    if (s.fail) {
      u = s.fail.u; cls = 'fail'; pw = s.word; w = s.fail.w || s.fail.why;
      const k = s.fail.u + ':' + s.n + ':' + s.fail.w; if (seenFail !== k) { seenFail = k; sound.beep(); }
    } else if (s.ok && now - s.ok.at < OK_MS) {
      u = s.ok.u; cls = 'ok'; pw = s.ok.p; w = s.ok.w;
      const k = s.ok.u + ':' + s.n; if (seenOk !== k) { seenOk = k; if (now - s.ok.at < 400) sound.ding(); }
    } else {
      u = s.cur; cls = ''; pw = s.word;
      const left = Math.max(0, Math.min(15, Math.ceil((s.until - now) / 1000))); t = String(left); if (left <= 10) cls = 'low';
      if (u === me) w = inp.value;
      else if (s.bt && s.bt.u === u) { const st = stages(s.bt.w), k = (now - s.bt.t0) / Math.max(1, s.bt.t1 - s.bt.t0); w = k <= 0 ? '' : st[Math.min(st.length - 1, Math.floor(k * st.length))]; }
      else { const ty = typing.get(u); w = ty && now - ty.at < 3000 && ty.n === s.n ? ty.v : ''; }
    }
    const mine = u === me && !cls.startsWith('ok') && !s.fail && p.phase === 'play';
    if (mine !== mineOn) { mineOn = mine; if (!mine) { inp.value = ''; inp.blur(); } }
    if (mineOn && (document.activeElement === document.body || !document.activeElement) && !('ontouchstart' in window)) inp.focus();
    set(cls + (u === me ? ' mine' : ''), t, pw, w);
    el.hidden = false;
    if (!place(u)) { el.hidden = true; return; }
    // 내가 치는 글자를 같은 책상 사람에게(바뀌었을 때만, 0.15초 간격)
    if (mineOn && inp.value !== sentV && now - sentAt > 150) {
      sentV = inp.value; sentAt = now;
      for (const x of seated) if (x !== me) net.send(x, { t: 'tbld', d, v: sentV.slice(0, 12), n: s.n });
    }
  }
  function hide() { if (!el.hidden) el.hidden = true; if (mineOn) { mineOn = false; inp.value = ''; inp.blur(); } }
  function onTyping(uid, m) { typing.set(uid, { v: String(m.v || '').slice(0, 12), n: m.n, at: Date.now() }); }
  return { update, onTyping, hide };
}
