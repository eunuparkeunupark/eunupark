import type * as THREE from 'three';
import type { Character } from '../entities/Character';

export type DamageKind = 'book' | 'laser';

/** 킷/컨트롤러가 매치에 접근하는 인터페이스 */
export interface World {
  readonly scene: THREE.Scene;
  readonly characters: Character[];
  readonly time: number;
  spawnBook(owner: Character, from: THREE.Vector3, dir: THREE.Vector3): void;
  /** 레이를 따라 처음 맞는 적 캐릭터 */
  raycastEnemies(owner: Character, origin: THREE.Vector3, dir: THREE.Vector3, range: number, radius: number): { target: Character; dist: number } | null;
  dealDamage(source: Character, target: Character, amount: number, kind: DamageKind): void;
}
