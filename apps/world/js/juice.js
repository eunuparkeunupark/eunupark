// 타격감: 히트스톱(잠깐 멈춤)·슬로모션·카메라 흔들림·1인칭 고개 젖힘·맞은 자리 섬광과 충격 링·화면 가장자리 번쩍·진동.
// main 이 매 프레임 time(실제 dt) 로 세상 시간을 받고, 카메라를 놓은 뒤 apply(camera, 실제 dt) 를 부른다.
import * as THREE from 'three';

function starTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,246,210,.9)'); g.addColorStop(1, 'rgba(255,220,140,0)');
  x.fillStyle = g; x.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, r = i % 2 ? 18 : i % 4 ? 46 : 63; x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); }
  x.closePath(); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createJuice({ scene, flashEl, water }) {
  let stopT = 0, slowT = 0, slowK = 1, trauma = 0, kickYaw = 0, kickPitch = 0, flashV = 0, recoil = 0, seed = Math.random() * 100;
  const tex = starTex();
  const stars = [], rings = [];
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    s.visible = false; s.renderOrder = 20; scene.add(s); stars.push({ s, life: 0, max: 0.14, size: 1 });
    const r = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    r.visible = false; r.renderOrder = 19; scene.add(r); rings.push({ m: r, life: 0, max: 0.22, size: 1 });
  }
  const pick = (arr) => arr.find((o) => o.life <= 0) || arr.reduce((a, b) => (a.life < b.life ? a : b));
  const api = {
    // 세상 시간: 히트스톱 동안 거의 멈추고, 슬로모션 동안 느리게
    time(dt) {
      if (stopT > 0) { stopT -= dt; return dt * 0.04; }
      if (slowT > 0) { slowT -= dt; return dt * slowK; }
      return dt;
    },
    get frozen() { return stopT > 0; },
    get recoil() { return recoil; },
    hitstop(ms) { stopT = Math.max(stopT, ms / 1000); },
    slowmo(sec, k = 0.25) { slowT = Math.max(slowT, sec); slowK = k; },
    shake(a) { trauma = Math.min(1, trauma + a); },
    kick(yaw, pitch) { kickYaw += yaw; kickPitch += pitch; },
    punchBack(a) { recoil = Math.max(recoil, a); },
    flash(a) { flashV = Math.max(flashV, a); },
    vibrate(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch { /* 지원 안 함 */ } },
    // 맞은 자리: 흰 별 섬광 + 퍼지는 링 + 땀방울
    impact(x, y, z, power = 0.5, blocked = false) {
      const st = pick(stars); st.life = st.max = 0.09 + power * 0.1; st.size = 0.45 + power * 1.1; st.s.position.set(x, y, z); st.s.visible = true;
      st.s.material.color.set(blocked ? '#bfe6ff' : '#ffffff'); st.s.material.rotation = Math.random() * Math.PI;
      const rg = pick(rings); rg.life = rg.max = 0.18 + power * 0.14; rg.size = 0.5 + power * 1.3; rg.m.position.set(x, y, z); rg.m.visible = true;
      rg.m.material.color.set(blocked ? '#9fdcff' : '#fff3d0');
      if (water && !blocked) water.burst(x, y, z, Math.round(4 + power * 14), 1.6 + power * 2.4, 0.05);
    },
    // 카메라를 놓은 다음: 흔들림·젖힘을 얹고, 섬광·링을 키우며 흐리게
    apply(camera, dt) {
      if (trauma > 0) {
        seed += dt * 38; const a = trauma * trauma;
        camera.position.x += Math.sin(seed * 1.7) * 0.16 * a; camera.position.y += Math.sin(seed * 2.3 + 1) * 0.12 * a; camera.position.z += Math.sin(seed * 1.9 + 2) * 0.16 * a;
        camera.rotateZ(Math.sin(seed * 2.9 + 3) * 0.06 * a);
        trauma = Math.max(0, trauma - dt * 2.6);
      }
      if (Math.abs(kickYaw) + Math.abs(kickPitch) > 1e-4) {
        camera.rotateY(kickYaw); camera.rotateX(kickPitch);
        const k = Math.exp(-dt * 9); kickYaw *= k; kickPitch *= k;
      }
      recoil *= Math.exp(-dt * (stopT > 0 ? 0 : 10));
      for (const st of stars) {
        if (st.life <= 0) continue; st.life -= dt; const u = 1 - Math.max(0, st.life) / st.max;
        st.s.scale.setScalar(st.size * (0.5 + u * 0.8)); st.s.material.opacity = Math.min(1, (1 - u) * 1.6); if (st.life <= 0) st.s.visible = false;
      }
      for (const r of rings) {
        if (r.life <= 0) continue; r.life -= dt; const u = 1 - Math.max(0, r.life) / r.max;
        r.m.scale.setScalar(r.size * (0.2 + u)); r.m.material.opacity = (1 - u) * 0.85; r.m.quaternion.copy(camera.quaternion); if (r.life <= 0) r.m.visible = false;
      }
      if (flashEl) {
        if (flashV > 0.003) { flashEl.style.opacity = flashV.toFixed(3); flashV *= Math.exp(-dt * 7); }
        else if (flashEl.style.opacity !== '0') { flashV = 0; flashEl.style.opacity = '0'; }
      }
    },
  };
  return api;
}
