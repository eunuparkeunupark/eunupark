// 공원의 초록 원 '집 가기'(스폰 앞 분수 광장): 올라서면 집 가기 창(js/home/door.js)이 열린다. 한 번 열리면 원에서 나갔다 와야 다시 열린다.
import * as THREE from 'three';
import { canvasTex } from './gfx.js';

export const HOME_PAD = { x: 1.9, z: -8.3, r: 0.85 };
export function createHomePad({ scene, onOpen }) {
  const g = new THREE.Group(), { x, z, r } = HOME_PAD; g.position.set(x, 0.045, z); // 광장 돌바닥이 polygonOffset 층 14(map.js floor)라 그 위층 16
  const flat = (geo, o, y) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -16, polygonOffsetUnits: -64, toneMapped: false, ...o })); m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 2 + y * 100; g.add(m); return m; };
  const disc = flat(new THREE.CircleGeometry(r, 48), { color: '#2fc46b', opacity: 0.62 }, 0), ring = flat(new THREE.RingGeometry(r - 0.09, r, 64), { color: '#1fae55' }, 0.004);
  const icon = canvasTex(256, 256, (c) => { // 바닥 집 그림
    c.clearRect(0, 0, 256, 256); c.strokeStyle = '#fff'; c.lineWidth = 17; c.lineJoin = c.lineCap = 'round';
    c.beginPath(); c.moveTo(56, 128); c.lineTo(128, 60); c.lineTo(200, 128); c.moveTo(76, 112); c.lineTo(76, 196); c.lineTo(180, 196); c.lineTo(180, 112); c.stroke();
  });
  flat(new THREE.PlaneGeometry(r * 1.6, r * 1.6), { map: icon }, 0.008);
  // 원 위에 뜬 팻말: 늘 나를 보고 있어 멀리서도 읽힌다
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(384, 144, (c) => {
    c.clearRect(0, 0, 384, 144); c.fillStyle = '#1fae55'; c.lineJoin = 'miter'; c.beginPath(); for (const [a, b] of [[34, 12], [210, 22], [352, 10], [374, 58], [362, 122], [214, 132], [44, 124], [12, 84]]) c.lineTo(a, b); c.closePath(); c.fill(); c.save(); c.clip(); c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(250, 0); c.lineTo(120, 144); c.lineTo(0, 144); c.fill(); c.fillStyle = 'rgba(0,0,0,.1)'; c.beginPath(); c.moveTo(384, 30); c.lineTo(384, 144); c.lineTo(230, 144); c.fill(); c.restore(); // 깨진 돌 모양(shards.css 와 같은 결)
    c.fillStyle = '#fff'; c.font = '800 68px "Asta Sans", Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('집 가기', 192, 76);
  }), transparent: true, depthWrite: false, toneMapped: false, fog: false }));
  tag.scale.set(1.2, 0.45, 1); g.add(tag);
  scene.add(g);
  let armed = false, on = 0;
  // P: 내 자리, free: 서 있고 다른 일을 하고 있지 않음
  function update(dt, t, P, free) {
    const d = Math.hypot(P.x - x, P.z - z), k = 0.5 + 0.5 * Math.sin(t * 2.4);
    disc.material.opacity = 0.72 + k * 0.18; tag.position.y = 1.32 + k * 0.05; tag.visible = d > r + 0.3; /* 올라서면 얼굴을 가리지 않게 */ ring.scale.setScalar(1 + k * 0.05);
    if (d > r + 0.35) armed = true;
    on = armed && free && d < r ? on + dt : 0;
    if (on > 0.25) { on = 0; armed = false; onOpen(); }
  }
  return { update, g };
}
