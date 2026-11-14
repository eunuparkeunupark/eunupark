import * as THREE from 'three';
import type { Character } from '../entities/Character';

export const BOOK_SPEED = 34;
export const BOOK_RANGE = 60;

let bookGeo: { cover: THREE.BoxGeometry; pages: THREE.BoxGeometry } | null = null;
const coverMats = ['#2c5aa0', '#a8322d', '#2e7d4f', '#7a3fa0'].map((c) => new THREE.MeshLambertMaterial({ color: c }));
const pageMat = new THREE.MeshLambertMaterial({ color: '#f7f3e8' });

export class Book {
  readonly mesh = new THREE.Group();
  readonly velocity: THREE.Vector3;
  traveled = 0;
  dead = false;
  private spin: THREE.Vector3;

  constructor(readonly owner: Character, from: THREE.Vector3, dir: THREE.Vector3) {
    if (!bookGeo) bookGeo = { cover: new THREE.BoxGeometry(0.34, 0.07, 0.26), pages: new THREE.BoxGeometry(0.31, 0.06, 0.25) };
    const cover = new THREE.Mesh(bookGeo.cover, coverMats[Math.floor(Math.random() * coverMats.length)]);
    const pages = new THREE.Mesh(bookGeo.pages, pageMat);
    pages.position.x = 0.02;
    cover.castShadow = true;
    this.mesh.add(cover, pages);
    this.mesh.position.copy(from);
    this.velocity = dir.clone().normalize().multiplyScalar(BOOK_SPEED);
    this.spin = new THREE.Vector3(Math.random() * 4 + 6, Math.random() * 6, Math.random() * 3);
  }

  update(dt: number) {
    const step = this.velocity.clone().multiplyScalar(dt);
    this.mesh.position.add(step);
    this.traveled += step.length();
    this.mesh.rotation.x += this.spin.x * dt;
    this.mesh.rotation.y += this.spin.y * dt;
    this.mesh.rotation.z += this.spin.z * dt;
    if (this.traveled > BOOK_RANGE || this.mesh.position.y < 0.03) this.dead = true;
  }
}
