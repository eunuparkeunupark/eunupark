// The guide: a slab of stone that drops out of the sky with the next thing to do, an arrow over the spot, and how far it is.
import * as THREE from 'three';
import { Lump } from '../low/kit';
import { HOUSES, MINE, floor } from '../low/land';
import type { buildVillage } from '../low/village';
import { KINDS, TOOLS, type Bag, type Good } from './bag';
import { BEASTS, HIDES, SPECIES, hideOf } from '../low/species';
import { armorIcon, goodIcon, scene as pics, toolIcon } from './icons';
import { sound } from './sound';

type Village = ReturnType<typeof buildVillage>;
interface Spot { x: number; z: number; /** height of the arrow over the ground */ up: number }
interface Step { pic: string; title: string; say: string; need?: number; /** counted while the step is up */ on?: (e: Event1) => number; /** or read off my things */ have?: () => number; done?: () => boolean; to: () => Spot | null }
type Event1 = { got: Good; n: number; from: 'tree' | 'mine' | 'farm' | 'turf' | 'animal' } | { sold: true };
const KEY = 'village.guide', $ = (id: string) => document.getElementById(id)!;

export function makeGuide(V: Village, me: { x: number; z: number }, own: Bag, npc: { clerk: Spot; maker: Spot; smith: Spot }, touch: boolean) {
  const box = $('guide'), tap = touch ? '버튼을 꾹 누르세요' : '마우스를 꾹 누르세요', best = () => Math.max(...KINDS.map((k) => own[k]));
  const near = <T extends { x: number; z: number }>(l: T[]) => l.reduce<T | null>((b, v) => (!b || Math.hypot(v.x - me.x, v.z - me.z) < Math.hypot(b.x - me.x, b.z - me.z) ? v : b), null), over = (v: { x: number; z: number } | null, up: number): Spot | null => v && { x: v.x, z: v.z, up };
  const tree = () => over(near(V.woods.trees.filter((t) => !t.back)), 4.3), wood = (k: 'axe' | 'pick' | 'hoe' | 'sword') => () => own.goods.wood < TOOLS[k].wood ? tree() : npc.maker;
  const dig = (only?: string) => () => { const d = Math.hypot(me.x - MINE.x, me.z - MINE.z); return d > MINE.r - 2 ? { x: MINE.x, z: MINE.z + MINE.r, up: 3 } : over(near(V.mine.veins.filter((v) => !v.back && (!only || v.kind === only))), 2); };
  const field = () => { const h = HOUSES.find((v) => v.place === 'farm')!; return Math.hypot(me.x - h.x, me.z - h.z) > 8.5 ? { ...V.farm.gate, up: 3.6 } : over(near(V.farm.beds.filter((b) => b.grown === 1)), 2); };
  const make = (k: 'axe' | 'pick' | 'hoe' | 'sword', title: string): Step => ({ pic: toolIcon(k, 1), title, say: `공방 목수에게 말을 걸고, ${TOOLS[k].name}${TOOLS[k].o} 골라 나무 ${TOOLS[k].wood}개를 넣으세요`, need: TOOLS[k].wood, have: () => own.goods.wood, done: () => own[k] > 0, to: wood(k) });
  const hides = () => Math.max(...SPECIES.map((k) => own.goods[hideOf(k)])), game = () => { const most = hides(), a = V.beasts.closest(me.x, me.z, (k) => (most ? own.goods[hideOf(k)] === most : !BEASTS[k].mad?.near)); return over(a, a ? 2 : 0); };
  const STEPS: Step[] = [
    { pic: pics.tree, title: '나무를 캐세요', say: `가운데 십자가를 나무에 대고 ${tap}`, need: TOOLS.axe.wood, on: (e) => ('got' in e && e.got === 'wood' ? e.n : 0), to: tree },
    make('axe', '공방에서 나무 도끼를 만드세요'),
    { pic: pics.tree, title: '도끼로 나무를 더 캐세요', say: '나무마다 떨어지는 나뭇잎이 달라요', need: 6, have: () => own.goods.wood, done: () => own.pick > 0, to: tree },
    make('pick', '공방에서 나무 곡괭이를 만드세요'),
    { pic: pics.mine, title: '광산에 가서 캐세요', say: '북쪽 눈 덮인 산 속이에요', need: 4, on: (e) => ('got' in e && e.from === 'mine' ? e.n : 0), to: dig() },
    { pic: pics.shop, title: '상점에서 팔아 보세요', say: '앞치마 입은 상점 주인에게 말을 거세요', on: (e) => ('sold' in e ? 1 : 0), need: 1, to: () => npc.clerk },
    make('hoe', '공방에서 괭이를 만드세요'),
    { pic: pics.farm, title: '농장에서 농작물을 캐세요', say: '괭이를 들고 서쪽 농장으로 가세요', need: 4, on: (e) => ('got' in e && e.from === 'farm' ? e.n : 0), to: field },
    { pic: goodIcon('copper'), title: '광산에서 구리를 캐세요', say: '다섯 개면 도구 하나를 바꿀 수 있어요', need: 5, have: () => own.goods.copper, done: () => best() > 1, to: dig('copper') },
    { pic: toolIcon('pick', 2), title: '무기고에서 업그레이드하세요', say: '대장장이에게 도구와 구리 5개를 주세요', done: () => best() > 1, to: () => npc.smith },
    make('sword', '공방에서 나무 칼을 만드세요'),
    { pic: pics.cow, title: '동물을 잡아 가죽을 모으세요', say: '칼을 들고 같은 동물 가죽 세 장을 모으세요. 악어와 곰은 덤벼요', need: HIDES[0], have: hides, done: () => Object.keys(own.armor).length > 0, to: game },
    { pic: armorIcon('frog'), title: '공방에서 가죽갑바를 만드세요', say: '갑바마다 능력이 달라요. 가죽을 더 넣으면 5단계까지 좋아져요', need: HIDES[0], have: hides, done: () => Object.keys(own.armor).length > 0, to: () => (hides() < HIDES[0] ? game() : npc.maker) },
  ];
  // ---------- where we are ----------
  let i = 0, n = 0, state: 'down' | 'up' | 'ok' | 'bye' | 'off' = 'up', wait = 0, seen = '', spot: Spot | null = null, spotT = 0;
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s && Number.isInteger(s.i) && s.i >= 0) { if ((!(s.v >= 2) && s.i >= 10) || (s.v === 2 && s.i >= 12)) s.i = STEPS.length; else if (s.v === 2 && s.i > 10) s.i = 10; /* finished, or sent away, before there were animals, or swords */ i = Math.min(s.i, STEPS.length); n = Number.isFinite(s.n) ? Math.max(0, s.n) : 0; } } catch { /* private window */ } if (i >= STEPS.length) state = 'off';
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ i, n, v: 3 })); } catch { /* private window */ } };
  const count = (s: Step) => s.done?.() ? s.need ?? 0 : Math.min(s.need ?? 0, s.have ? s.have() : n), met = (s: Step) => !!s.done?.() || (!!s.need && !s.title.startsWith('공방') && count(s) >= s.need);
  const show = () => {
    const s = STEPS[i]; seen = ''; box.innerHTML = s ? `<div class="g-p">${s.pic}</div><div class="g-t"><small>튜토리얼 ${i + 1}/${STEPS.length}</small><b>${s.title}</b><p>${s.say}</p><div class="g-b"><i></i></div><span class="g-d"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l8 18-8-5-8 5z"/></svg><em></em></span></div><button type="button" title="튜토리얼 끄기" aria-label="튜토리얼 끄기"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>`
      : `<div class="g-p">${pics.done}</div><div class="g-t"><small>튜토리얼</small><b>다 배웠어요!</b><p>이제 철과 금으로 더 좋은 도구를 만들어 보세요</p></div>`;
    box.classList.remove('ok', 'away'); box.hidden = false; void box.offsetWidth; box.classList.remove('drop'); void box.offsetWidth; box.classList.add('drop'); state = s ? 'down' : 'bye'; wait = s ? 0 : 6; spotT = 0; sound.next();
  };
  const quit = () => { i = STEPS.length; n = 0; save(); state = 'off'; box.hidden = true; spot = null; arrow.visible = false; };
  box.addEventListener('click', (e) => { if ((e.target as Element).closest('button')) quit(); });
  const L = new Lump(91); L.cyl(0.46, 0, 0.62, 4, '#ffcf3a', { at: [0, 0, 0], tint: 0.06 }).cyl(0.2, 0.2, 0.5, 4, '#ffcf3a', { at: [0, 0.62, 0], tint: 0.06 }); const arrow = new THREE.Mesh(L.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })); arrow.castShadow = false; arrow.visible = false; V.scene.add(arrow);
  const paint = (s: Step) => {
    const c = count(s), d = spot ? Math.hypot(spot.x - me.x, spot.z - me.z) : 0, turn = spot ? Math.atan2(spot.x - me.x, -(spot.z - me.z)) + yaw : 0, now = `${c} ${Math.round(d)} ${turn.toFixed(1)}`; if (now === seen) return; seen = now;
    const bar = box.querySelector<HTMLElement>('.g-b')!; bar.hidden = !s.need || s.need === 1; if (!bar.hidden) { bar.style.setProperty('--p', String(c / s.need!)); bar.dataset.n = `${c}/${s.need}`; }
    const w = box.querySelector<HTMLElement>('.g-d')!; w.hidden = !spot; (w.firstElementChild as SVGElement).style.rotate = turn + 'rad'; w.lastElementChild!.textContent = d < 3 ? '여기예요' : `${Math.round(d)}m`;
  };
  let yaw = 0, was = 0;
  return {
    get spot() { return state === 'down' ? spot : null; }, get step() { return state === 'off' ? -1 : i; }, get count() { return n; },
    /** something happened that a step may be waiting for */
    tell(e: Event1) { const s = STEPS[i]; if (!s?.on || state !== 'down') return; const k = s.on(e); if (k) { n += k; save(); } },
    /** from the start again (the settings window) */
    again() { i = n = 0; save(); state = 'up'; wait = 0.2; box.hidden = true; },
    quit,
    update(t: number, playing: boolean, look: number) {
      yaw = look; const past = t - was; was = t; if (state === 'off' || !playing) { arrow.visible = false; return; } if (wait > 0) { wait -= past; if (wait > 0) return; } // real seconds: a frame's dt is capped, so a slow computer waited several times as long
      if (state === 'up') { while (STEPS[i] && STEPS[i].done?.()) i++; save(); show(); return; } if (state === 'bye') { quit(); return; }
      if (state === 'ok') { i++; n = 0; save(); state = 'up'; wait = 0.35; box.classList.remove('drop'); box.classList.add('away'); return; }
      const s = STEPS[i]; if (t > spotT) { spotT = t + 0.4; spot = s.to(); } paint(s);
      arrow.visible = !!spot; if (spot) { arrow.position.set(spot.x, floor(spot.x, spot.z) + spot.up + Math.abs(Math.sin(t * 3)) * 0.35, spot.z); arrow.rotation.y = t * 1.6; }
      if (met(s)) { paint(s); state = 'ok'; wait = 1.1; box.classList.add('ok'); arrow.visible = false; sound.coin(); }
    },
  };
}
