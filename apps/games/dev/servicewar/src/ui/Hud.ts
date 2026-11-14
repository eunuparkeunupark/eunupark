import * as THREE from 'three';
import { iconDataUrl, SVG } from '../assets/Icons';
import type { Character } from '../entities/Character';
import { TEAM_COLORS } from '../entities/Character';
import type { WhyStudyKit } from '../heroes/whyStudy';
import { WHY_STUDY } from '../heroes/whyStudy';
import type { Match } from '../match/Match';

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (html) el.innerHTML = html;
  return el;
};

export class Hud {
  readonly root = h('div', 'hud hidden');
  private crosshair = h('div', 'crosshair');
  private hpFill = h('div', 'hp-fill');
  private hpText = h('div', 'hp-text');
  private skillBtn = h('div', 'skill-btn');
  private skillCd = h('div', 'cd-text');
  private ultBtn = h('div', 'ult-btn');
  private ultPct = h('div', 'ult-pct');
  private status = h('div', 'status');
  private statusFill = h('div', 'status-fill');
  private statusLabel = h('div', 'status-label');
  private score = h('div', 'score');
  private feed = h('div', 'killfeed');
  private bars = h('div', 'bars');
  private numbers = h('div', 'numbers');
  private vignette = h('div', 'vignette');
  private overlay = h('div', 'overlay hidden');
  private result = h('div', 'overlay result hidden');
  private spectate = h('div', 'spectate hidden', 'You died — 관전 중');
  private barEls = new Map<Character, HTMLElement>();
  private hitTimer = 0;
  onResume?: () => void;
  onLeave?: () => void;

  constructor(parent: HTMLElement) {
    const study = { icon: iconDataUrl('book', '#f5c518', 96) };
    const hpCard = h('div', 'hp-card');
    hpCard.innerHTML = `<img src="${study.icon}" alt=""><div class="hp-col"><div class="hp-name">WhyStudy</div></div>`;
    const bar = h('div', 'hp-bar');
    bar.append(this.hpFill);
    hpCard.querySelector('.hp-col')!.append(bar, this.hpText);

    this.skillBtn.innerHTML = `<div class="glyph">${SVG.eye}</div>`;
    this.skillBtn.append(this.skillCd, h('div', 'key', '우클릭'));
    this.ultBtn.innerHTML = `<div class="ring"></div><div class="inner"><img class="glyph" src="${import.meta.env.BASE_URL}icons/brain.png" alt=""></div>`;
    this.ultBtn.append(this.ultPct, h('div', 'key', 'Shift'));
    const abilities = h('div', 'abilities');
    abilities.append(this.skillBtn, this.ultBtn);

    this.status.append(this.statusLabel, h('div', 'status-bar'));
    this.status.querySelector('.status-bar')!.append(this.statusFill);

    const help = h('div', 'help', `
      <div><b>WASD</b> 이동 · <b>Space</b> 점프</div>
      <div><b>좌클릭</b> Attack · <b>우클릭</b> 스킬 · <b>Shift</b> 궁(떠서 좌클릭 5번)</div>
      <div><b>Ctrl</b>(또는 V) 3인칭/1인칭 · <b>Esc</b> 메뉴</div>`);

    this.root.append(this.bars, this.numbers, this.vignette, this.crosshair, this.score, this.feed, hpCard, abilities, this.status, help, this.spectate, this.overlay, this.result);
    parent.append(this.root);
  }

  showMatch(match: Match) {
    this.root.classList.remove('hidden');
    this.result.classList.add('hidden');
    this.feed.innerHTML = '';
    this.bars.innerHTML = '';
    this.numbers.innerHTML = '';
    this.barEls.clear();
    for (const c of match.characters) {
      // 상대 체력바는 숨김: 아군만 표시
      if (c === match.player || c.team !== match.player.team) continue;
      const el = h('div', 'ohb', `<div class="ohb-name">${c.name}</div><div class="ohb-bar"><div class="ohb-fill"></div></div>`);
      (el.querySelector('.ohb-fill') as HTMLElement).style.background = TEAM_COLORS[c.team];
      this.bars.append(el);
      this.barEls.set(c, el);
    }
    this.score.classList.toggle('hidden', match.mode === 'practice');
    this.showClickToPlay();
  }

  hide() {
    this.root.classList.add('hidden');
  }

  showClickToPlay() {
    this.overlay.innerHTML = `<div class="panel"><div class="title">Service War</div><p>화면을 클릭하면 시작</p><p class="sub">Esc로 마우스 해제</p></div>`;
    this.overlay.classList.remove('hidden');
    this.overlay.onclick = () => this.onResume?.();
  }

  showPause() {
    this.overlay.innerHTML = '';
    const panel = h('div', 'panel', `<div class="title">Paused</div>`);
    const resume = h('button', 'btn primary', 'Resume');
    const leave = h('button', 'btn', 'Leave match');
    resume.onclick = (e) => { e.stopPropagation(); this.onResume?.(); };
    leave.onclick = (e) => { e.stopPropagation(); this.onLeave?.(); };
    panel.append(resume, leave);
    this.overlay.append(panel);
    this.overlay.onclick = null;
    this.overlay.classList.remove('hidden');
  }

  hideOverlay() {
    this.overlay.classList.add('hidden');
  }

  showResult(win: boolean, onDone: () => void) {
    this.hideOverlay();
    this.result.innerHTML = `<div class="panel"><div class="title ${win ? 'win' : 'lose'}">${win ? 'Victory' : 'Defeat'}</div></div>`;
    const btn = h('button', 'btn primary', 'Home으로');
    btn.onclick = onDone;
    this.result.querySelector('.panel')!.append(btn);
    this.result.classList.remove('hidden');
  }

  hitMarker(kill: boolean) {
    this.crosshair.classList.remove('hit', 'kill');
    void this.crosshair.offsetWidth;
    this.crosshair.classList.add(kill ? 'kill' : 'hit');
    this.hitTimer = 0.15;
  }

  damageFlash() {
    this.vignette.classList.remove('flash');
    void this.vignette.offsetWidth;
    this.vignette.classList.add('flash');
  }

  killFeed(src: Character, tgt: Character) {
    const row = h('div', 'kf', `<span style="color:${TEAM_COLORS[src.team]}">${src.name}</span> <span class="kf-icon">📖</span> <span style="color:${TEAM_COLORS[tgt.team]}">${tgt.name}</span>`);
    this.feed.prepend(row);
    setTimeout(() => row.remove(), 5000);
  }

  damageNumber(world: THREE.Vector3, camera: THREE.Camera, value: number) {
    const p = world.clone().project(camera);
    if (p.z > 1) return;
    const el = h('div', 'dmg', value < 1 ? value.toFixed(1) : String(Math.round(value)));
    el.style.left = `${(p.x * 0.5 + 0.5) * innerWidth + (Math.random() - 0.5) * 30}px`;
    el.style.top = `${(-p.y * 0.5 + 0.5) * innerHeight}px`;
    this.numbers.append(el);
    setTimeout(() => el.remove(), 800);
  }

  updateMatch(match: Match, follow: Character, aim: Character | null) {
    const p = follow;
    const kit = p.kit as WhyStudyKit;
    const hud = kit.hud();
    this.hpFill.style.width = `${(p.hp / p.maxHp) * 100}%`;
    this.hpFill.classList.toggle('low', p.hp < p.maxHp * 0.3);
    this.hpText.textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;

    // 스킬
    const onCd = hud.skillCd > 0 && hud.skillActive <= 0;
    this.skillBtn.classList.toggle('cooldown', onCd);
    this.skillBtn.classList.toggle('active', hud.skillActive > 0);
    this.skillCd.textContent = hud.skillActive > 0 ? '' : onCd ? Math.ceil(hud.skillCd).toString() : '';

    // 궁
    const pct = Math.floor(hud.ultCharge);
    const ready = hud.ultCharge >= 100;
    (this.ultBtn.querySelector('.ring') as HTMLElement).style.background =
      hud.ultActive > 0
        ? `conic-gradient(#ff7a00 ${(hud.ultActive / WHY_STUDY.ultDuration) * 360}deg, rgba(0,0,0,0.12) 0)`
        : `conic-gradient(${ready ? '#ff7a00' : '#f08c1e'} ${pct * 3.6}deg, rgba(0,0,0,0.12) 0)`;
    this.ultBtn.classList.toggle('ready', ready);
    this.ultPct.textContent = hud.ultActive > 0 ? '●'.repeat(hud.ultShots) + '○'.repeat(WHY_STUDY.ultShots - hud.ultShots) : ready ? 'READY' : `${pct}%`;

    // 지속시간 바
    if (hud.skillActive > 0) {
      this.status.classList.remove('hidden');
      this.statusLabel.textContent = `Remind · 받는 피해 -${Math.round(WHY_STUDY.remindReduction * 100)}% · ${hud.skillActive.toFixed(1)}s`;
      this.statusFill.style.width = `${(hud.skillActive / WHY_STUDY.remindDuration) * 100}%`;
    } else if (hud.ultActive > 0) {
      this.status.classList.remove('hidden');
      this.statusLabel.textContent = `Respect of Studying · 좌클릭 레이저 ${hud.ultShots}발 남음`;
      this.statusFill.style.width = `${(hud.ultShots / WHY_STUDY.ultShots) * 100}%`;
    } else this.status.classList.add('hidden');

    // 조준 대상 표시
    this.crosshair.classList.toggle('on-enemy', !!aim);
    if (this.hitTimer > 0) {
      this.hitTimer -= 1 / 60;
      if (this.hitTimer <= 0) this.crosshair.classList.remove('hit', 'kill');
    }

    // 점수
    if (match.mode !== 'practice') {
      const a = match.characters.filter((c) => c.team === 0 && c.alive).length;
      const b = match.characters.filter((c) => c.team === 1 && c.alive).length;
      this.score.innerHTML = `<span class="t0">${a}</span><span class="mode">${match.mode}</span><span class="t1">${b}</span>`;
    }
    this.spectate.classList.toggle('hidden', match.player.alive || match.ended);

    // 머리 위 HP바
    const cam = match.camera;
    const v = new THREE.Vector3();
    for (const [c, el] of this.barEls) {
      v.copy(c.position);
      v.y += 2.25;
      const dist = v.distanceTo(cam.position);
      v.project(cam);
      const show = c.alive && v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1 && dist < 60;
      el.style.display = show ? '' : 'none';
      if (!show) continue;
      el.style.transform = `translate(${(v.x * 0.5 + 0.5) * innerWidth}px, ${(-v.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, -100%)`;
      (el.querySelector('.ohb-fill') as HTMLElement).style.width = `${(c.hp / c.maxHp) * 100}%`;
      el.classList.toggle('shielded', !!c.kit && c.kit.damageTakenMultiplier() < 1);
    }
  }
}
