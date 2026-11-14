import * as THREE from 'three';
import { iconDataUrl, SVG } from '../assets/Icons';
import { Character } from '../entities/Character';
import { COMING_SOON, HEROES, type HeroInfo } from '../heroes/roster';
import type { MatchMode } from '../match/Match';
import { onProfileChange, profile } from '../whygames';
import { portrait } from './Portraits';

/** 로비 3D 무대: 가운데 캐릭터, 드래그 회전, 주기적으로 춤(Clapping) */
export class LobbyStage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 100);
  private char: Character | null = null;
  private spin = 0;
  private spinVel = 0;
  private dragging = false;
  private lastX = 0;
  private danceTimer = 6;
  private dancing = 0;
  offsetX = 0; // 화면 기준 캐릭터 가로 위치 (-1..1)

  constructor(private canvas: HTMLCanvasElement) {
    this.scene.background = new THREE.Color('#f8f8f8');
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#d8d8d8', 2.2));
    const key = new THREE.DirectionalLight('#ffffff', 1.4);
    key.position.set(2, 4, 5);
    this.scene.add(key);
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.75, 48),
      new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.1, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(1.1, 0.55, 1);
    shadow.position.y = 0.005;
    this.scene.add(shadow);
    this.camera.position.set(0, 1.15, 6.2);
    this.camera.lookAt(0, 1.0, 0);

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.dragging = true;
      this.lastX = e.clientX;
    });
    addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.spin += dx * 0.012;
      this.spinVel = dx * 0.012 * 60;
    });
    addEventListener('pointerup', () => (this.dragging = false));
  }

  active = false;

  setHero(hero: HeroInfo) {
    if (this.char?.hero.id === hero.id) return;
    if (this.char) this.char.removeFrom(this.scene);
    this.char = new Character(hero, 0, hero.name);
    this.char.ring.visible = false;
    this.char.addTo(this.scene);
    this.dancing = 0;
    this.danceTimer = 5;
  }

  update(dt: number) {
    const c = this.char;
    if (!c) return;
    if (!this.dragging) {
      this.spin += this.spinVel * dt;
      this.spinVel *= Math.pow(0.04, dt);
      // 천천히 정면으로 복귀
      if (Math.abs(this.spinVel) < 0.2) {
        const target = Math.round(this.spin / (Math.PI * 2)) * Math.PI * 2;
        this.spin += (target - this.spin) * Math.min(1, dt * 1.5);
      }
    }
    c.root.rotation.y = this.spin;
    // 춤
    if (this.dancing > 0) {
      this.dancing -= dt;
      if (this.dancing <= 0) c.playBase('Idle', 0.4);
    } else {
      this.danceTimer -= dt;
      if (this.danceTimer <= 0) {
        c.playBase('Clapping', 0.3);
        this.dancing = 3.3;
        this.danceTimer = 8 + Math.random() * 4;
      }
    }
    c.mixer.update(dt);
    c.updateHead();
    // 캐릭터 화면 위치
    const aspect = this.canvas.clientWidth / this.canvas.clientHeight;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const halfW = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 6.2 * aspect;
    c.root.position.x = -this.offsetX * halfW;
  }
}

type Screen = 'home' | 'character';

/** Home / Character 화면 (DOM) */
export class Lobby {
  readonly root = document.createElement('div');
  private screen: Screen = 'home';
  private mode: Exclude<MatchMode, 'practice'> = '2v2';
  private selected: HeroInfo = HEROES.find((h) => h.playable)!;
  sensitivity = 1;
  onStart?: (mode: MatchMode) => void;
  onSensitivity?: (v: number) => void;

  constructor(parent: HTMLElement, private stage: LobbyStage) {
    this.root.className = 'lobby hidden';
    parent.append(this.root);
    try {
      const s = Number(localStorage.getItem('sw.sensitivity'));
      if (s > 0) this.sensitivity = s;
    } catch { /* ignore */ }
    onProfileChange(() => {
      if (!this.root.classList.contains('hidden') && this.screen === 'home') this.render();
    });
  }

  show() {
    this.root.classList.remove('hidden');
    this.stage.active = true;
    this.render();
  }

  hide() {
    this.root.classList.add('hidden');
    this.stage.active = false;
  }

  private toast(msg: string) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = msg;
    this.root.append(t);
    setTimeout(() => t.remove(), 1600);
  }

  private nav() {
    return `<nav class="topnav">
      <button data-nav="home" class="${this.screen === 'home' ? 'on' : ''}">Home</button>
      <button data-nav="character" class="${this.screen === 'character' ? 'on' : ''}">Character</button>
      <button data-nav="friends">Friends</button>
    </nav>`;
  }

  private heroLabel(name: string) {
    const suffix = name.replace(/^Why/, '');
    return `<span><span class="why">Why</span>${suffix}</span>`;
  }

  render() {
    if (this.screen === 'home') this.renderHome();
    else this.renderCharacter();
    this.root.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((b) => {
      b.onclick = () => {
        const n = b.dataset.nav!;
        if (n === 'friends') return this.toast('Friends — Coming soon');
        this.screen = n as Screen;
        this.render();
      };
    });
  }

  private renderHome() {
    const playable = HEROES.find((h) => h.playable)!;
    this.stage.setHero(this.selected.playable ? this.selected : playable);
    this.stage.offsetX = 0;
    const pf = profile();
    this.root.innerHTML = `
      ${this.nav()}
      <div class="profile card">
        ${pf.picture ? `<img class="avatar" src="${pf.picture}" alt="" referrerpolicy="no-referrer">` : `<div class="avatar">Why<br>Google<br>Profile</div>`}
        <div><div class="pname"></div><div class="prank"><b style="color:${pf.tier.color}">${pf.tier.name}</b> ${pf.trophies} 🏆</div></div>
      </div>
      <div class="hint">드래그로 회전</div>
      <div class="corner-left">
        <a class="pill" href="../#games">← WhyGames</a>
        <button class="pill" data-soon="Records">Records</button>
        <button class="pill" data-act="settings">Settings</button>
      </div>
      <div class="corner-right">
        <button class="pill practice" data-act="practice">Practice</button>
        <div class="play card">
          <div class="modes">
            ${(['1v1', '2v2', '5v5'] as const).map((m) => `<button data-mode="${m}" class="${m === this.mode ? 'on' : ''}">${m}</button>`).join('')}
          </div>
          <button class="play-btn" data-act="play">Play</button>
        </div>
      </div>`;
    this.root.querySelector('.pname')!.textContent = pf.name;
    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => {
      b.onclick = () => {
        this.mode = b.dataset.mode as typeof this.mode;
        this.render();
      };
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-soon]').forEach((b) => (b.onclick = () => this.toast(`${b.dataset.soon} — Coming soon`)));
    this.root.querySelector<HTMLButtonElement>('[data-act="practice"]')!.onclick = () => this.onStart?.('practice');
    this.root.querySelector<HTMLButtonElement>('[data-act="play"]')!.onclick = () => this.onStart?.(this.mode);
    this.root.querySelector<HTMLButtonElement>('[data-act="settings"]')!.onclick = () => this.openSettings();
  }

  private renderCharacter() {
    this.stage.setHero(this.selected);
    this.stage.offsetX = -0.02;
    const cards = HEROES.map(
      (h) => `<button class="hero-card ${h.id === this.selected.id ? 'on' : ''}" data-hero="${h.id}">
        <img class="hc-portrait" src="${portrait(h.id)}" alt="">
        <div class="hc-name">${this.heroLabel(h.name)}<img class="hc-badge" src="${iconDataUrl(h.icon, h.color, 48)}" alt=""></div>
      </button>`,
    ).join('');
    const soon = `<div class="hero-card soon"><img class="hc-portrait" src="${portrait(COMING_SOON.id)}" alt=""></div>`;
    const abilities = this.selected.abilities.length
      ? this.selected.abilities
          .map(
            (a) => `<div class="ability">
              <div class="ab-icon card"><div class="ab-glyph">${a.icon === 'eye' ? SVG.eye : `<img src="${import.meta.env.BASE_URL}icons/${a.icon === 'brain' ? 'brain' : 'book'}.png" alt="">`}</div><div class="ab-slot">${a.slot}</div></div>
              <div class="ab-text card"><div class="ab-name">${a.name}</div><p>${a.desc}</p>${a.stats.map((s) => `<div class="ab-stat">${s}</div>`).join('')}<div class="ab-key">${a.key}</div></div>
            </div>`,
          )
          .join('')
      : `<div class="ability-soon card"><div class="ab-name">${this.selected.name}</div><p>스킬 준비 중 — Coming soon</p></div>`;
    this.root.innerHTML = `${this.nav()}
      <div class="hero-grid">${cards}${soon}</div>
      <div class="abilities-panel">${abilities}</div>`;
    this.root.querySelectorAll<HTMLButtonElement>('[data-hero]').forEach((b) => {
      b.onclick = () => {
        this.selected = HEROES.find((h) => h.id === b.dataset.hero)!;
        this.render();
      };
    });
  }

  private openSettings() {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="card modal-body">
      <div class="ab-name">Settings</div>
      <label>마우스 감도 <span class="sv">${this.sensitivity.toFixed(2)}</span>
        <input type="range" min="0.2" max="3" step="0.05" value="${this.sensitivity}">
      </label>
      <button class="pill">닫기</button></div>`;
    const input = m.querySelector('input')!;
    input.oninput = () => {
      this.sensitivity = Number(input.value);
      m.querySelector('.sv')!.textContent = this.sensitivity.toFixed(2);
      try { localStorage.setItem('sw.sensitivity', String(this.sensitivity)); } catch { /* ignore */ }
      this.onSensitivity?.(this.sensitivity);
    };
    m.querySelector('button')!.onclick = () => m.remove();
    m.onclick = (e) => { if (e.target === m) m.remove(); };
    this.root.append(m);
  }
}
