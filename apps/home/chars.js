// Low-poly 3D characters (GLB converted from the supplied FBX files) rendered into two corner canvases.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/jsm/loaders/GLTFLoader.js';
import { clone } from './vendor/jsm/utils/SkeletonUtils.js';

var MODELS = {
  Male_Casual: { url: 'models/Male_Casual.glb', idle: 'Man_Idle', dance: 'Man_Jump', clap: 'Man_Clapping' },
  King:        { url: 'models/King.glb',        idle: 'Idle',     dance: 'Wave',     clap: 'Interact' },
  Suit:        { url: 'models/Suit.glb',        idle: 'Idle',     dance: 'Wave',     clap: 'Interact' },
  Spacesuit:   { url: 'models/Spacesuit.glb',   idle: 'Idle',     dance: 'Wave',     clap: 'Interact' }
};
export var NAMES = Object.keys(MODELS);

var loader = new GLTFLoader();
var cache = {};
function load(name) {
  if (!cache[name]) cache[name] = loader.loadAsync(MODELS[name].url);
  return cache[name];
}

export class Char {
  constructor(canvas, side) {
    this.canvas = canvas; this.side = side; this.t = 0; this.state = 'idle';
    this.renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    this.renderer.setClearColor(0x000000, 0);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x9a9aa8, 1.25));
    var d = new THREE.DirectionalLight(0xffffff, 1.8); d.position.set(side === 'left' ? 1.5 : -1.5, 2.5, 3); this.scene.add(d);
    this.camera = new THREE.PerspectiveCamera(28, 0.75, 0.1, 50);
    this.camera.position.set(0, 1.28, 2.15); this.camera.lookAt(0, 1.28, 0);
    this.pivot = new THREE.Group(); this.scene.add(this.pivot);
    this.mixer = null; this.actions = {}; this.cur = null; this.model = null;
    var self = this;
    this.ro = new ResizeObserver(function () { self.resize(); }); this.ro.observe(canvas);
    this.resize();
  }
  resize() {
    var w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // keep the shoulders in frame on narrow canvases
    this.camera.position.z = 2.15 * Math.max(1, 0.78 / (this.camera.aspect * 1.0));
    this.camera.updateProjectionMatrix();
  }
  async setModel(name) {
    var gltf = await load(name), cfg = MODELS[name];
    if (this.model) { this.pivot.remove(this.model); }
    // skinned meshes need their skeleton re-bound on clone
    var m = clone(gltf.scene);
    m.traverse(function (c) {
      if (c.isMesh) {
        (Array.isArray(c.material) ? c.material : [c.material]).forEach(function (mt) { if (mt) { mt.flatShading = true; mt.metalness = 0; mt.roughness = 0.85; mt.needsUpdate = true; } });
        c.frustumCulled = false;
      }
    });
    m.updateMatrixWorld(true);
    m.traverse(function (o) { if (o.isSkinnedMesh) o.skeleton.update(); });
    var box = new THREE.Box3().setFromObject(m, true), h = box.max.y - box.min.y || 1, s = 1.8 / h;
    m.scale.multiplyScalar(s);
    m.updateMatrixWorld(true);
    box.setFromObject(m, true);
    m.position.y -= box.min.y; m.position.x -= (box.min.x + box.max.x) / 2; m.position.z -= (box.min.z + box.max.z) / 2;
    this.pivot.add(m); this.model = m;
    this.pivot.rotation.y = this.side === 'left' ? 0.32 : -0.32;
    this.mixer = new THREE.AnimationMixer(m); this.actions = {}; this.cfg = cfg; this.cur = null;
    var self = this;
    gltf.animations.forEach(function (clip) { self.actions[clip.name] = self.mixer.clipAction(clip); });
    this.name = name;
    this.play(this.state);
  }
  play(state) {
    this.state = state;
    if (!this.mixer) return;
    var clip = this.cfg[state] || this.cfg.idle, next = this.actions[clip] || this.actions[this.cfg.idle];
    if (!next || next === this.cur) return;
    next.reset().setLoop(THREE.LoopRepeat, Infinity).fadeIn(0.25).play();
    if (this.cur) this.cur.fadeOut(0.25);
    this.cur = next;
  }
  update(dt) {
    this.t += dt;
    if (this.mixer) this.mixer.update(dt);
    if (this.model) {
      var dance = this.state === 'dance';
      this.pivot.rotation.z = dance ? Math.sin(this.t * 5) * 0.07 : 0;
      this.pivot.position.y = dance ? Math.abs(Math.sin(this.t * 6)) * 0.035 : 0;
    }
    this.renderer.render(this.scene, this.camera);
  }
  snapshot() { this.renderer.render(this.scene, this.camera); return this.canvas; }
}

export function pickTwo() {
  var a = NAMES.slice(); var out = [];
  while (out.length < 2) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]);
  return out;
}
