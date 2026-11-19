import * as THREE from 'three';
import { TEAM_COLORS } from '../entities/Character';

/** 기본 평지 맵 */
export function buildArena(scene: THREE.Scene, size: number) {
  scene.background = new THREE.Color('#dfe7ef');
  scene.fog = new THREE.Fog('#dfe7ef', 45, 120);

  const hemi = new THREE.HemisphereLight('#ffffff', '#b9c2cc', 1.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#ffffff', 1.8);
  sun.position.set(18, 30, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = size / 2;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far: 90 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005;
  scene.add(sun);

  // 바닥: 타일 텍스처
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#eef0f3';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#d4d9df';
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 256, 256);
  ctx.strokeStyle = '#e2e6ea';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(128, 0); ctx.lineTo(128, 256);
  ctx.moveTo(0, 128); ctx.lineTo(256, 128);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(size / 4, size / 4);
  tex.anisotropy = 8;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: tex }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 바깥 바닥 (경계 밖)
  const outer = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshLambertMaterial({ color: '#cfd8e1' }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.02;
  scene.add(outer);

  // 외곽 벽
  const wallMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const h = 1.2, t = 0.6;
  for (const [x, z, w, d] of [
    [0, -s, size + t, t], [0, s, size + t, t], [-s, 0, t, size + t], [s, 0, t, size + t],
  ] as const) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    wall.position.set(x, h / 2, z);
    wall.castShadow = wall.receiveShadow = true;
    scene.add(wall);
  }

  // 센터 원 & 스폰 패드
  const line = (r1: number, r2: number, color: string, z: number, op = 0.6) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(r1, r2, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, 0.01, z);
    scene.add(m);
  };
  line(5.8, 6, '#9aa6b2', 0, 0.7);
  line(0, 4, TEAM_COLORS[0], -s + 8, 0.18);
  line(0, 4, TEAM_COLORS[1], s - 8, 0.18);
}

export function spawnPoint(team: 0 | 1, index: number, count: number, size: number) {
  const s = size / 2;
  const z = team === 0 ? -s + 8 : s - 8;
  const spread = 2.4;
  const x = (index - (count - 1) / 2) * spread;
  return new THREE.Vector3(x, 0, z);
}
