/* WhyGames character: one low-poly avatar shared by the hub and the games.
   ES module, needs an import map for "three" and "three/addons/" (three 0.160).

   import { createCharacter, DEFAULT_LOOK, OPTIONS } from "/shared/character.js";
   const ch = await createCharacter(look);   // look = WhyProfile.data.character || DEFAULT_LOOK
   scene.add(ch.root);  ch.update(dt) every frame;  await ch.apply(newLook);

   Models: Quaternius "Animated Men" (CC0), converted to GLB with an Idle and a Clapping clip. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

const BASE = new URL("../assets/character/", import.meta.url).href;

export const OPTIONS = {
  skin: ["#ffffff", "#f5e6c8", "#fde3d8", "#d6a58a", "#a07457", "#4e3022"],
  hair: [
    { id: "bald", label: "Bald" },
    { id: "afro", label: "Afro" },
    { id: "skinhead", label: "Skin Head" },
    { id: "long", label: "Long Hair" }
  ],
  hairColor: ["#f2f2f2", "#f0c232", "#cc0000", "#a07457", "#4e3022", "#111111"],
  shirt: [
    { id: "none", label: "None" },
    { id: "tshirt", label: "T-Shirts" },
    { id: "tank", label: "Tank top" },
    { id: "long", label: "Long Shirts" },
    { id: "suit", label: "Suit" }
  ],
  shirtColor: ["#cc0000", "#e8913a", "#f2c232", "#6aa84f", "#3d85c6", "#674ea7", "#111111"]
};
export const DEFAULT_LOOK = { skin: "#f5e6c8", hair: "skinhead", hairColor: "#4e3022", shirt: "tshirt", shirtColor: "#3d85c6" };

const MODEL_OF = { none: "casual", tshirt: "casual", tank: "casual", long: "longsleeve", suit: "suit" };
const PANTS = { casual: "#3f3d44", longsleeve: "#2d3550", suit: "#232326" };

export function normalizeLook(l) {
  const o = Object.assign({}, DEFAULT_LOOK, l || {});
  if (!MODEL_OF[o.shirt]) o.shirt = DEFAULT_LOOK.shirt;
  if (!OPTIONS.hair.some(h => h.id === o.hair)) o.hair = DEFAULT_LOOK.hair;
  return o;
}

const cache = {};
function loadModel(name) {
  if (!cache[name]) {
    cache[name] = new GLTFLoader().loadAsync(BASE + "male_" + name + ".glb").then(g => {
      // head box in model space (rest pose), used to fit the extra hair styles
      g.scene.updateMatrixWorld(true);
      const box = new THREE.Box3(), v = new THREE.Vector3();
      g.scene.traverse(c => {
        if (!c.isSkinnedMesh) return;
        const hi = c.skeleton.bones.findIndex(b => b.name === "Head");
        const P = c.geometry.attributes.position, I = c.geometry.attributes.skinIndex, W = c.geometry.attributes.skinWeight;
        for (let i = 0; i < P.count; i++) {
          let best = 0, bw = -1;
          for (let k = 0; k < 4; k++) { const w = W.getComponent(i, k); if (w > bw) { bw = w; best = I.getComponent(i, k); } }
          if (best === hi) box.expandByPoint(v.fromBufferAttribute(P, i).applyMatrix4(c.matrixWorld));
        }
      });
      g.headBox = box;
      return g;
    });
  }
  return cache[name];
}

function hairMaterial(color) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0, flatShading: true, side: THREE.DoubleSide });
}

// Extra hair styles are built in model space around the head, then parented to the Head bone.
function buildHair(style, color, hb) {
  if (style !== "afro" && style !== "long") return null;
  const g = new THREE.Group(), m = hairMaterial(color);
  const c = hb.getCenter(new THREE.Vector3()), s = hb.getSize(new THREE.Vector3());
  const w = s.x;
  if (style === "afro") {
    const R = w * 0.78, n = 26, ball = new THREE.IcosahedronGeometry(w * 0.36, 1);
    const ctr = c.clone().add(new THREE.Vector3(0, s.y * 0.16, -s.z * 0.06));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 1.55, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996;
      const p = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      if (p.z > 0.25 && p.y < 0.45) continue;           // keep the face clear
      const b = new THREE.Mesh(ball, m);
      b.position.copy(ctr).addScaledVector(p, R);
      b.scale.setScalar(0.85 + ((i * 37) % 10) / 30);
      g.add(b);
    }
  } else {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), m);
    cap.scale.set(w * 0.58, s.y * 0.52, s.z * 0.6);
    cap.position.copy(c).add(new THREE.Vector3(0, s.y * 0.06, -s.z * 0.03));
    g.add(cap);
    const back = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.56, w * 0.7, s.y * 1.0, 12, 1, true, Math.PI * 0.32, Math.PI * 1.36), m);
    back.position.copy(c).add(new THREE.Vector3(0, -s.y * 0.28, -s.z * 0.05));
    g.add(back);
  }
  return g;
}

export async function createCharacter(look) {
  const root = new THREE.Group();
  let model = null, modelName = "", mixer = null, extraHair = null, head = null, tpl = null, cur = null;
  const clips = {};

  async function setModel(name) {
    tpl = await loadModel(name);
    if (model) { root.remove(model); mixer && mixer.stopAllAction(); }
    model = cloneSkinned(tpl.scene);
    model.traverse(c => {
      if (c.isMesh) {
        c.material = Array.isArray(c.material) ? c.material.map(x => x.clone()) : c.material.clone();
        c.castShadow = true; c.frustumCulled = false;
      }
      if (c.isBone && c.name === "Head") head = c;
    });
    root.add(model);
    modelName = name; extraHair = null;
    mixer = new THREE.AnimationMixer(model);
    tpl.animations.forEach(a => { clips[a.name] = a; });
    const idle = clips.Idle || tpl.animations[0];
    if (idle) mixer.clipAction(idle).play();
  }

  function paint(l) {
    const shirtless = l.shirt === "none", sleeveless = shirtless || l.shirt === "tank";
    const col = {
      Skin: l.skin, Eyes: "#151515", Socks: "#ffffff", Shoes: "#3a3a3a",
      Hair: l.hair === "bald" ? l.skin : l.hairColor, Hair2: l.hair === "bald" ? l.skin : l.hairColor,
      Shirt: shirtless ? l.skin : l.shirtColor, Shirt2: shirtless ? l.skin : l.shirtColor,
      Sleeve: sleeveless ? l.skin : l.shirtColor,
      Pants: PANTS[modelName], Details: "#f4f4f4", TieTexture: "#f4f4f4"
    };
    model.traverse(c => {
      if (!c.isMesh) return;
      (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => { if (col[m.name]) m.color.set(col[m.name]); });
    });
  }

  async function apply(next) {
    const l = normalizeLook(next);
    const name = MODEL_OF[l.shirt];
    if (name !== modelName) await setModel(name);
    paint(l);
    if (!cur || cur.hair !== l.hair || cur.hairColor !== l.hairColor || !extraHair && (l.hair === "afro" || l.hair === "long") || name !== (cur && MODEL_OF[cur.shirt])) {
      if (extraHair) { extraHair.parent && extraHair.parent.remove(extraHair); extraHair = null; }
      const h = buildHair(l.hair, l.hairColor, tpl.headBox);
      if (h && head) {
        // attach in rest pose so the hair keeps its fit while the idle animation plays
        model.traverse(c => { if (c.isSkinnedMesh) c.skeleton.pose(); });
        root.updateMatrixWorld(true);
        h.applyMatrix4(model.matrixWorld);
        head.attach(h);
        extraHair = h;
      }
    }
    cur = l;
    return l;
  }

  function play(name) {
    if (!mixer || !clips[name]) return;
    const a = mixer.clipAction(clips[name]);
    a.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.15).play();
    a.clampWhenFinished = false;
    const idle = mixer.clipAction(clips.Idle);
    idle.fadeOut(0.15);
    setTimeout(() => { a.fadeOut(0.25); idle.reset().fadeIn(0.25).play(); }, clips[name].duration * 1000 - 250);
  }

  await apply(look);
  return {
    root,
    get look() { return cur; },
    apply,
    play,
    update(dt) { mixer && mixer.update(dt); }
  };
}
