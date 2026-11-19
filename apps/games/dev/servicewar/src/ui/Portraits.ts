import * as THREE from 'three';
import { Character } from '../entities/Character';
import { COMING_SOON, HEROES, type HeroInfo } from '../heroes/roster';

/** 각 캐릭터 3D 상반신을 정면에서 찍어 카드 프로필 이미지로 (투명 배경 PNG dataURL) */
const cache = new Map<string, string>();

export function portrait(id: string): string {
  return cache.get(id) ?? '';
}

export function buildPortraits() {
  const W = 220, H = 200;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(2);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#ffffff', '#d8d8d8', 2.2));
  const key = new THREE.DirectionalLight('#ffffff', 1.4);
  key.position.set(1.5, 3, 4);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(26, W / H, 0.1, 20);
  camera.position.set(0, 1.66, 1.8);
  camera.lookAt(0, 1.56, 0);

  const shoot = (hero: HeroInfo, key: string) => {
    const c = new Character(hero, 0, hero.name);
    c.ring.visible = false;
    c.addTo(scene);
    c.mixer.update(0.5);
    c.updateHead();
    renderer.render(scene, camera);
    cache.set(key, renderer.domElement.toDataURL('image/png'));
    c.removeFrom(scene);
  };
  for (const h of HEROES) shoot(h, h.id);
  // Coming Soon: 검은 실루엣 + 검은 머리
  const base = HEROES.find((h) => h.playable)!;
  const black = Object.fromEntries(Object.keys(base.colors).map((k) => [k, '#0a0a0a']));
  shoot({ ...base, id: COMING_SOON.id, color: '#000000', icon: COMING_SOON.icon, colors: black }, COMING_SOON.id);
  renderer.dispose();
  renderer.forceContextLoss();
}
