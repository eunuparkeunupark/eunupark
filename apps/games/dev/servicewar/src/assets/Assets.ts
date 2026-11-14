import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CONFIG } from '../config';

export type ModelId = 'Male_Shirt' | 'Male_Casual' | 'Male_Suit' | 'Male_LongSleeve';
export const MODEL_IDS: ModelId[] = ['Male_Shirt', 'Male_Casual', 'Male_Suit', 'Male_LongSleeve'];

/** 애니메이션 이름: Idle, Walk, Run, Jump, RunningJump, Punch, SwordSlash, Death, Sitting, Standing, Clapping */
export type Clips = Record<string, THREE.AnimationClip>;

interface Loaded {
  object: THREE.Group;
  clips: Clips;
  scale: number;
}

const cache = new Map<ModelId, Loaded>();

const UPPER_BODY = /^(Torso|Shoulder|UpperArm|LowerArm|Palm|MiddleHand|Fingers|Thumb|Neck|Head)/;

export async function loadModels(onProgress?: (p: number) => void): Promise<void> {
  const loader = new FBXLoader();
  let done = 0;
  await Promise.all(
    MODEL_IDS.map(async (id) => {
      const object = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${id}.fbx`);
      const box = new THREE.Box3().setFromObject(object);
      const scale = CONFIG.characterHeight / (box.max.y - box.min.y);
      const clips: Clips = {};
      for (const clip of object.animations) {
        const name = clip.name.replace(/^.*Man_/, '');
        clips[name] = clip;
      }
      // 상체 전용 펀치(던지기) 클립 — 이동 애니와 섞기 위함
      if (clips.Punch) {
        const upper = clips.Punch.clone();
        upper.name = 'PunchUpper';
        upper.tracks = upper.tracks.filter((t) => UPPER_BODY.test(t.name.split('.')[0]));
        clips.PunchUpper = upper;
      }
      object.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) {
          o.castShadow = true;
          o.frustumCulled = false;
        }
      });
      cache.set(id, { object, clips, scale });
      done++;
      onProgress?.(done / MODEL_IDS.length);
    }),
  );
}

export interface ModelInstance {
  model: THREE.Object3D;
  clips: Clips;
}

/** 모델 복제 + 머티리얼 이름 기반 리컬러 */
export function instantiate(id: ModelId, colors: Record<string, string>): ModelInstance {
  const src = cache.get(id);
  if (!src) throw new Error(`model not loaded: ${id}`);
  const model = SkeletonUtils.clone(src.object);
  model.scale.setScalar(src.scale);
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const next = mats.map((m) => {
      const old = m as THREE.MeshPhongMaterial;
      const hex = colors[old.name];
      const mat = new THREE.MeshLambertMaterial({
        name: old.name,
        color: hex ? new THREE.Color(hex) : old.color.clone(),
        flatShading: true,
      });
      return mat;
    });
    mesh.material = Array.isArray(mesh.material) ? next : next[0];
    mesh.castShadow = true;
    mesh.frustumCulled = false;
  });
  return { model, clips: src.clips };
}
