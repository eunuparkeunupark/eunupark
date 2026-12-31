// 같은 집에 있는 사람끼리 만나기. 집 하나 = 방 하나: 접속 표시는 world_homes/{집주인}/here/{나}(그 집에 들어올 수 있는 사람만 읽고 씀, firestore.rules),
// 위치·동작·목소리·채팅은 공원과 같은 연결(net.js, P2P + 릴레이). 채팅은 P2P 로만 오가고 서버에 남지 않는다.
// 가구는 집주인이 저장할 때마다(1.2초) home.js 가 문서를 보고 다시 놓는다.
import * as THREE from 'three';
import { Q } from '../quality.js';
import { lambertize } from '../gfx.js';
import { makeAvatar } from '../avatar.js';
import { createNet } from '../net.js';
import { createChat } from '../chat.js';
import { createBubbles } from '../bubbles.js';
import { paintHead, faceicon } from '../faceicon.js';
import { prefs, onPrefs } from '../settings.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), el = (cls, tag = 'div') => { const e = document.createElement(tag); e.className = cls; return e; };

// A: { store, me(look 포함), room(집주인 uid), open()(남이 올 수 있는 집인가: 아니면 접속 표시를 안 한다), state()(내 위치·동작), scene, camera, ui, mine, sound, say }
export function createMeet(A) {
  const { store, me, scene, camera, ui, sound } = A, room = store.home(A.room), others = new Map(), spoke = new Map(), born = performance.now(), sm = { x: 0, y: 0, z: 0, ry: 0 }, v = new THREE.Vector3();
  const tags = el('hm-tags'), bubs = el('hm-bubs'), side = el('hm-side'), list = el('hm-list2'), box = el('hm-chat'); list.setAttribute('aria-label', '같이 있는 사람');
  box.innerHTML = '<div class="chat-log"></div><form autocomplete="off"><input maxlength="300" placeholder="채팅" aria-label="채팅" enterkeyhint="send"></form>';
  side.append(list, box); tags.append(bubs); ui.prepend(tags); ui.append(side);

  const net = createNet({
    store: { me, players: room.players, setPlayer: (row) => (A.open() ? room.setPlayer(row) : Promise.resolve()), removePlayer: room.removePlayer, signals: store.signals, sendSignal: store.sendSignal, dropSignal: store.dropSignal, relay: store.relay },
    getState: A.state,
    onMessage: (uid, m) => {
      const r = net.remote.get(uid); if (!r || !m) return; // others(그린 캐릭터)로 보면 안 된다: 다른 탭을 보는 동안에는 아직 안 그려져 있어 채팅을 버리게 된다
      if (m.t === 'hc' && typeof m.v === 'string') { const now = Date.now(), t = m.v.trim().slice(0, 300), said = (spoke.get(uid) || []).filter((x) => now - x < 5000); if (!t || said.length >= 6) return; said.push(now); spoke.set(uid, said); line(uid, r.name || '', t); }
      else if (m.t === 'snap') try { sound?.shutter(0, 0, 0); } catch {}
    },
  });

  /* ---------- 채팅 ---------- */
  let rows = [], push = null, n = 0; const logs = []; // logs: 신고할 때 같이 보내는 최근 채팅
  const line = (uid, name, text) => { rows = [...rows, { id: 'h' + ++n, uid, name, text, ts: Date.now() }].slice(-50); logs.push({ uid, text }); if (logs.length > 200) logs.shift(); push?.(rows); };
  const bubbles = createBubbles({ root: bubs, camera });
  const chat = createChat({ root: box, onNew: (m) => bubbles.say(m.uid, m.text), store: { chat: (cb) => { push = cb; cb(rows); }, say: async (t) => { line(me.uid, me.name || '', t); net.broadcast({ t: 'hc', v: t }); } } });

  /* ---------- 같이 있는 사람 목록: 누르면 신고·차단 ---------- */
  let drawn = '';
  function paintList(force) {
    const L = [...others].map(([uid, o]) => ({ uid, name: o.name || '이름 없음', look: o.look })).sort((a, b) => a.name.localeCompare(b.name)), k = JSON.stringify(L); if (k === drawn && !force) return; drawn = k;
    ui.classList.toggle('meet', L.length > 0);
    list.replaceChildren(...L.map((p) => {
      const b = el('', 'button'), c = document.createElement('canvas'), s = document.createElement('span'); b.type = 'button'; b.title = '신고·차단'; s.textContent = p.name; b.append(c, s, el('dots', 'i')); paintHead(c, p.look, p.uid, { css: 28 });
      b.onclick = () => { b.blur(); store.safety?.open({ target: p.uid, name: p.name, ref: 'home', lang: 'ko', sample: logs.filter((m) => m.uid === p.uid).slice(-15).map((m) => m.text).join('\n') }); };
      return b;
    }));
  }
  const offFace = faceicon.onReady(() => paintList(true)), offPrefs = onPrefs((p) => { net.setAudio({ voice: p.voice, micVol: p.micVol, micId: p.micId, nr: p.nr }); });

  const near = (r, x, z) => Math.hypot(r.x - x, r.z - z) < 0.35 && (r.sit || r.pose === 'lie');
  let lam = 0, sob = 0, clap = 0;
  return {
    net, chat, others,
    refresh: () => (A.open() ? net.presence() : room.removePlayer()),
    // 누가 앉거나 누워 있는 자리인가. first = 나보다 먼저인 사람만(동시에 앉으면 uid 큰 쪽이 비켜 준다)
    taken(s, first) { for (const [uid, r] of net.remote) if ((!first || uid < me.uid) && near(r, s.x, s.z)) return true; return false; },
    frame(dt, self) { // self: { x, z, first }
      let sobs = false, claps = false, talk = 0;
      for (const [uid, r] of net.remote) {
        let o = others.get(uid);
        if (!o) {
          const av = makeAvatar({ name: r.name, handle: r.handle, seed: uid, look: r.look }); if (Q.lambert) lambertize(av.g); scene.add(av.g); tags.append(av.label);
          o = { av, x: r.x, z: r.z, y: r.y || 0, ry: r.ry, name: r.name, look: r.look }; others.set(uid, o);
          if (performance.now() - born > 4000) A.say(`${r.name || '누군가'} 님이 왔어요`);
        }
        if (o.name !== r.name) { o.name = r.name; o.av.setName(r.name); } if (o.look !== r.look) { o.look = r.look; o.av.setLook(r.look); lam = 0; }
        // 공원과 같이: P2P 로 받는 사람은 샘플 사이를 이어 그리고, 접속 표시로만 받는 사람은 걷듯이 따라간다
        const s = r.p2p ? net.sample(r, Date.now(), sm) : null, tx = s ? s.x : r.x, tz = s ? s.z : r.z, d = Math.hypot(tx - o.x, tz - o.z), k = s ? Math.min(1, dt * 20) : d > 0.01 ? Math.min(1, 3 * dt / d) : 1;
        o.x += (tx - o.x) * k; o.z += (tz - o.z) * k; o.y += ((s ? s.y : r.y || 0) - o.y) * Math.min(1, dt * 20); o.ry += wrap((s ? s.ry : r.ry) - o.ry) * Math.min(1, dt * 16);
        o.av.g.position.set(o.x, o.y, o.z); o.av.g.rotation.y = o.ry;
        const lie = r.pose === 'lie', sit = !!r.sit && !lie; o.av.update(dt, { moving: r.p2p ? r.moving : d > 0.15, sit, y: sit || lie ? 0 : o.y, hit: 0, level: Math.max(r.lvl || 0, r.heard || 0), pose: r.pose, pitch: 0 });
        if (r.pose === 'emo:cry') sobs = true; if (r.pose === 'emo:clap') claps = true; talk = Math.max(talk, r.heard || 0);
      }
      for (const [uid, o] of others) if (!net.remote.has(uid)) { o.av.dispose(); others.delete(uid); if (performance.now() - born > 4000) A.say(`${o.name || '누군가'} 님이 나갔어요`); }
      if (Q.lambert && (lam -= dt) <= 0) { lam = 2; for (const o of others.values()) lambertize(o.av.g); } // 나중에 받은 머리·옷도
      paintList();
      net.mixAudio(self.x, self.z); const up = (x) => Math.max(0, Math.min(1, (x - 0.06) * 2.2)), a = up(talk), b = up(net.level);
      try {
        sound?.duck?.(Math.max(a, b), b > a);
        if (sobs) { if ((sob -= dt) <= 0) { sob = 1.1; sound?.sob(0, 0, 0); } } else sob = 0.6;
        if (claps) { if ((clap -= dt) <= 0) { clap = 0.26; sound?.clap(0, 0, 0); } } else clap = 0;
      } catch {}
      // 이름표·말풍선
      camera.updateMatrixWorld();
      for (const o of others.values()) {
        o.av.head.getWorldPosition(v); v.y += 0.62; const dist = v.distanceTo(camera.position); v.project(camera); const st = o.av.label.style;
        if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2 || !prefs.tags) { st.display = 'none'; continue; }
        st.display = ''; st.transform = `translate(-50%,-100%) translate(${(v.x * 0.5 + 0.5) * innerWidth}px,${(0.5 - v.y * 0.5) * innerHeight}px)`; st.opacity = String(Math.max(0.35, Math.min(1, 1.6 - dist / 25)));
      }
      bubbles.update((uid) => { if (uid === me.uid) return { head: A.mine.head.getWorldPosition(v), show: !self.first }; const o = others.get(uid); return o ? { head: o.av.head.getWorldPosition(v), show: true } : null; });
    },
    dispose() { offFace(); offPrefs(); chat.dispose(); net.leave(); for (const o of others.values()) o.av.dispose(); others.clear(); try { sound?.duck?.(0); } catch {} },
  };
}
