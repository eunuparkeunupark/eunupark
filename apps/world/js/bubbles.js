// 채팅 말풍선: 채팅이 오면 그 사람 머리 옆에 흰 둥근 말풍선(DOM, 이름표처럼 화면에 투영). 5초 뒤 흐려지며 사라진다.
// 자리: 말풍선이 없으면 오른쪽 위(0), 떠 있는 동안 또 말하면 왼쪽 아래(1) … 비어 있는 자리 먼저, 둘 다 차 있으면 오래된 것 자리.
// 30m 밖·숨은 사람(/invisible)·1인칭의 내 것은 안 보인다. 명령(/…)은 말풍선 없음.
import * as THREE from 'three';

const LIFE = 5000, FADE = 400, FAR = 30;
export function createBubbles({ root, camera }) {
  const per = new Map(); // uid → [{el, t0, slot}]
  const v = new THREE.Vector3();
  function kill(b) { b.el.remove(); b.dead = true; }
  function say(uid, text) {
    if (!uid || !text || text[0] === '/') return;
    const L = (per.get(uid) || []).filter((b) => !b.dead);
    const used = new Set(L.map((b) => b.slot));
    let slot = [0, 1].find((s) => !used.has(s));
    if (slot == null) { const old = L.shift(); slot = old.slot; kill(old); }
    const el = document.createElement('div'); el.className = 'bub s' + slot; el.textContent = text.slice(0, 120);
    root.appendChild(el);
    L.push({ el, t0: performance.now(), slot });
    per.set(uid, L);
  }
  // where(uid) → { head: Vector3(머리 가운데), show } 또는 null
  function update(where) {
    const now = performance.now(), fh = innerHeight / 2 / Math.tan((camera.fov * Math.PI) / 360);
    for (const [uid, L] of per) {
      for (const b of L) if (!b.dead && now - b.t0 > LIFE) kill(b);
      const live = L.filter((b) => !b.dead);
      if (!live.length) { per.delete(uid); continue; }
      per.set(uid, live);
      const w = where(uid);
      let ok = !!(w && w.show);
      let x = 0, y = 0, r = 0, s = 1;
      if (ok) {
        v.copy(w.head); const dist = v.distanceTo(camera.position);
        v.project(camera);
        if (v.z > 1 || dist > FAR || Math.abs(v.x) > 1.3 || Math.abs(v.y) > 1.3) ok = false;
        else { x = (v.x * 0.5 + 0.5) * innerWidth; y = (-v.y * 0.5 + 0.5) * innerHeight; r = (0.42 * fh) / Math.max(0.5, dist); s = Math.max(0.5, Math.min(1, 8 / dist)); } // r: 화면에서 머리 반지름(px)
      }
      for (const b of live) {
        if (!ok) { b.el.style.display = 'none'; continue; }
        b.el.style.display = '';
        const a = now - b.t0, op = a > LIFE - FADE ? (LIFE - a) / FADE : Math.min(1, a / 120);
        b.el.style.opacity = String(Math.max(0, op));
        // 0: 머리 오른쪽 위(왼쪽 아래 모서리가 머리 쪽), 1: 머리 왼쪽 아래(오른쪽 위 모서리가 머리 쪽)
        b.el.style.transform = b.slot === 0
          ? `translate(${x + r * 1.05}px,${y - r * 0.6}px) translate(0,-100%) scale(${s})` // 머리 오른쪽 바깥 위(얼굴을 안 가림)
          : `translate(${x - r * 1.1}px,${y + r * 0.35}px) translate(-100%,0) scale(${s})`; // 머리 왼쪽 바깥, 눈보다 아래
      }
    }
  }
  return { say, update };
}
