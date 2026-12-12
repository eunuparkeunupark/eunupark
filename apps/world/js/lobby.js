// 입장 로비: 밤 분수 광장을 배경으로 제목·이름 칸·내 캐릭터(진짜 3D)·캐릭터 수정·입장.
// 로비 동안에는 네트워크를 열지 않는다(main.js 가 입장한 뒤에 net 을 만든다). 캐릭터 수정은 lookui.js.
// 이름·꾸미기는 이 브라우저에 남긴다(localStorage epw.name / epw.look).
import * as THREE from 'three';
import { setHour, tick as dayTick } from './daytime.js';
import { envScale } from './gfx.js';
import { windowsLit } from './facade.js';
import { encode, decode } from './look.js';
import { createLookUI } from './lookui.js';

const KN = 'epw.name', KL = 'epw.look';
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
export const savedLook = () => decode(ls.get(KL));
export const savedName = () => { const n = (ls.get(KN) || '').trim(); return n ? n.slice(0, 16) : null; };

export function runLobby({ renderer, scene, camera, gfx, mine, map, water, city, street, me, resize, hands }) {
  const root = document.getElementById('lobby');
  const de = document.documentElement;
  if (!root || /[?&]enter\b/.test(location.search)) return Promise.resolve();
  de.classList.add('lobby'); root.hidden = false;
  setHour(21);
  const nameIn = root.querySelector('#lbName'), editor = root.querySelector('#lbEditor');
  nameIn.value = me.name || '';
  let look = { ...mine.look };
  const ui = createLookUI({ root: root.querySelector('.lk-panel'), get: () => look, set: (l) => { look = l; mine.setLook(l); ls.set(KL, encode(l)); } });
  let editing = false;
  const setEdit = (v) => { editing = v; editor.hidden = !v; root.classList.toggle('editing', v); if (v) ui.render(); };
  root.querySelector('#lbEdit').addEventListener('click', () => setEdit(true));
  root.querySelector('#lbBack').addEventListener('click', () => setEdit(false));

  // 캐릭터: 분수 앞에 정면으로. 끌면 돌린다
  const FT = map.fountain, ax = FT.x, az = FT.z + 7.2;
  let spin = 0, drag = null;
  const canvas = renderer.domElement;
  const onDown = (e) => { drag = { x: e.clientX, s: spin }; };
  const onMove = (e) => { if (drag) spin = drag.s + (e.clientX - drag.x) * 0.012; };
  const onUp = () => { drag = null; };
  canvas.addEventListener('pointerdown', onDown); addEventListener('pointermove', onMove); addEventListener('pointerup', onUp);
  mine.label.style.display = 'none'; if (hands) hands.group.visible = false;

  return new Promise((resolve) => {
    let done = false, last = performance.now(), t = 0, envK = null, camK = 0;
    const tgt = new THREE.Vector3();
    function go() {
      if (done) return;
      const n = nameIn.value.trim().replace(/\s+/g, ' ').slice(0, 16);
      if (n) { me.name = n; ls.set(KN, n); mine.setName(n, me.handle); }
      ls.set(KL, encode(look));
      done = true;
    }
    root.querySelector('#lbGo').addEventListener('click', go);
    nameIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); go(); } });
    root.addEventListener('pointerdown', (e) => e.stopPropagation());
    const onKey = (e) => { if (e.key === 'Enter' && !editing && document.activeElement !== nameIn) go(); };
    addEventListener('keydown', onKey);

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
      if (done) {
        canvas.removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('keydown', onKey);
        root.hidden = true; de.classList.remove('lobby'); setHour(null); camera.clearViewOffset(); resize(); mine.label.style.display = '';
        resolve(); return;
      }
      const sway = Math.sin(t * 0.18) * 0.22;
      camK += ((editing ? 1 : 0) - camK) * Math.min(1, dt * 5);
      const dist = 3.7 - camK * 1.1, h = 1.55 - camK * 0.45;
      camera.position.set(ax + Math.sin(sway) * dist, h, az + Math.cos(sway) * dist);
      tgt.set(ax, 1.55 - camK * 0.6, az); camera.lookAt(tgt);
      // 수정 화면: 캐릭터가 왼쪽(세로 화면이면 위쪽)에 오도록 보이는 영역을 민다
      const W = innerWidth, H = innerHeight;
      if (camK > 0.01) { if (W >= H) camera.setViewOffset(W, H, W * 0.21 * camK, 0, W, H); else camera.setViewOffset(W, H, 0, H * 0.2 * camK, W, H); }
      else camera.clearViewOffset();
      mine.g.position.set(ax, 0, az); mine.g.rotation.y = sway + spin;
      mine.update(dt, { moving: false, sit: false, y: 0, hit: 0, level: 0, pose: null, pitch: 0 });
      const N = dayTick();
      gfx.setTime(N.h);
      if (Math.abs((envK ?? -1) - N.night) > 0.03) { envK = N.night; envScale(scene, 1 - N.night * 0.8); windowsLit(N.lamp); city.carNight(N.lamp); }
      map.night(N, ax, az, t);
      map.update(t, dt, [{ x: ax, z: az }]);
      gfx.follow(ax, az - 4); gfx.sky(camera);
      water.update(dt, camera); city.update(t, dt); street.update(t, dt, camera);
      renderer.render(scene, camera);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
}
