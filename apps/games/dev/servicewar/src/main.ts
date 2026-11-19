import * as THREE from 'three';
import { loadModels } from './assets/Assets';
import { CONFIG } from './config';
import { Input } from './core/Input';
import { Match, type MatchMode } from './match/Match';
import { Hud } from './ui/Hud';
import { Lobby, LobbyStage } from './ui/Lobby';
import { buildPortraits } from './ui/Portraits';
import './ui/style.css';

const canvas = document.getElementById('scene') as HTMLCanvasElement;
const ui = document.getElementById('ui')!;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const input = new Input(canvas);
const stage = new LobbyStage(canvas);
const lobby = new Lobby(ui, stage);
const hud = new Hud(ui);
let match: Match | null = null;

const loading = document.createElement('div');
loading.className = 'loading';
loading.innerHTML = `<div class="logo">Service War</div><div class="by">WhyGames</div><div class="lbar"><div></div></div>`;
ui.append(loading);

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  if (match) {
    match.camera.aspect = innerWidth / innerHeight;
    match.camera.updateProjectionMatrix();
  }
}
addEventListener('resize', resize);
resize();

function startMatch(mode: MatchMode) {
  lobby.hide();
  input.enabled = true;
  match = new Match(mode, input, hud, endMatch);
  match.setSensitivity(CONFIG.mouseSensitivity * lobby.sensitivity);
  resize();
  if (input.noLock) hud.hideOverlay();
}

function endMatch() {
  match?.dispose();
  match = null;
  input.enabled = false;
  input.unlock();
  hud.hide();
  hud.hideOverlay();
  lobby.show();
}

lobby.onStart = startMatch;
lobby.onSensitivity = (v) => match?.setSensitivity(CONFIG.mouseSensitivity * v);
hud.onResume = () => {
  hud.hideOverlay();
  input.lock();
};
hud.onLeave = endMatch;
input.onLockChange = (locked) => {
  if (!match || match.ended) return;
  if (locked) hud.hideOverlay();
  else hud.showPause();
};

const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 1 / 20);
  if (match) {
    match.update(dt);
    renderer.render(match.scene, match.camera);
  } else {
    stage.update(dt);
    renderer.render(stage.scene, stage.camera);
  }
  input.endFrame();
  requestAnimationFrame(frame);
}

loadModels((p) => ((loading.querySelector('.lbar div') as HTMLElement).style.width = `${p * 100}%`))
  .then(() => {
    buildPortraits();
    loading.remove();
    lobby.show();
    const auto = new URLSearchParams(location.search).get('mode') as MatchMode | null;
    if (auto) startMatch(auto);
    frame();
  })
  .catch((e) => {
    loading.innerHTML = `<div class="logo">로딩 실패</div><pre>${String(e)}</pre>`;
    console.error(e);
  });

// 디버그/테스트용 핸들
(window as unknown as { __sw: unknown }).__sw = { get match() { return match; }, startMatch, endMatch };
