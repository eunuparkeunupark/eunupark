/* WhyGames character for ES-module pages (three 0.160 via import map). The shared logic lives in
   character-core.js, which Basketball and Badminton (r128, classic scripts) load directly.

   import { createCharacter, kit, DEFAULT_LOOK, OPTIONS } from "/shared/character.js";
   const ch = await createCharacter(look);   scene.add(ch.root);   ch.update(dt);   await ch.apply(newLook); */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import "./character-core.js";

export const kit = window.WhyCharacterKit(THREE, GLTFLoader, clone, new URL("../assets/character/", import.meta.url).href);
export const OPTIONS = kit.OPTIONS;
export const DEFAULT_LOOK = kit.DEFAULT_LOOK;
export const normalizeLook = kit.normalizeLook;

export async function createCharacter(look, opts) {
  const a = kit.create(look, opts);
  await a.ready;
  return a;
}
