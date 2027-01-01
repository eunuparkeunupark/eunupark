// EP World: 보스턴 공원 같은 곳을 걸어 다니며 친구들과 노는 메타버스(Games 로비를 대신한다).
// 시점은 마인크래프트처럼 뒤(기본) → 앞 → 1인칭(Tab), 마우스로 바라보기(포인터 락), 벤치에 앉기(Shift), 마이크(말하면 머리가 커진다), 채팅(Enter), 설정(Tab), 전체화면(F).
// 동쪽 스포츠 구역: 농구·배드민턴·복싱(발판에 서면 혼자 연습, 둘이면 1v1). 울타리 밖 차도·빌딩은 보기만.
import { Q } from './quality.js';
import * as THREE from 'three';
import { setupLook, bake, bakeSteps, envScale, stream, lambertize, drainLazy, uploadDropped, sortFrontToBack, freezeFlat } from './gfx.js';
import { tick as dayTick, NOW } from './daytime.js';
import { windowsLit } from './facade.js';
import * as sound from './sound.js';
import { buildAmuse } from './amuse.js';
import { amW, amRectW } from './amlayout.js';
import { buildMap, WALK, FUTSAL, LOOP } from './map.js';
import { createBikes, SEAT_Y, RIDER_Z, PASS_Y, PASS_Z } from './bikes.js';
import { buildFlood } from './flood.js';
import { COURT } from './court.js';
import { buildCity } from './city.js';
import { buildAquarium, CITY_WALK } from './aquarium.js';
import { buildStudios, createEasels } from './studio.js';
import { buildRestaurant } from './restaurant.js';
import { buildStateHouse } from './statehouse.js';
import { buildLibrary } from './library.js';
import { createCafe } from './cafe.js';
import { buildFlorist, createFlorist } from './florist.js';
import { buildBowling, createBowling } from './bowling.js';
import { buildArcade, createArcade } from './arcade.js';
import { buildPolice, createPolice } from './police.js';
import { buildSpa } from './spa.js';
import { createStreet } from './street.js';
import { createCritters } from './critters.js';
import { createFruit } from './fruit.js';
import { makeAvatar, SWELL_PARTS } from './avatar.js';
import { encode } from './look.js';
import { runLobby, savedLook, savedName, micPref, setMicPref } from './lobby.js';
import { createControls } from './controls.js';
import { createNet } from './net.js';
import { createChat } from './chat.js';
import { createMinimap } from './minimap.js';
import { paintHead, PARTY_RING, faceicon } from './faceicon.js';
import { createBots, isAdmin } from './bots.js';
import { createPanel, h as hEl } from './panel.js';
import { createHomePad, HOME_PAD } from './homepad.js';
import { createBooks } from './books.js';
import { createRadios } from './radio.js';
import { buildNotice, createNotice, BOARD as NOTICE_AT } from './notice.js';
import { createBubbles } from './bubbles.js';
import { buildBoards, createBoards, BOARDS } from './board.js';
import { createEmote } from './emote.js';
import { createCapture } from './capture.js';
import { createWin } from './win.js';
import { createParty } from './party.js';
import { createCats, CAT_FEED_R, PET_S } from './cat.js';
import { createHands } from './hands.js';
import { createWater } from './water.js';
import { createJuice } from './juice.js';
import { prefs, onPrefs, createSettings } from './settings.js';
import { createPerf } from './perf.js';
import { createTable } from './table/table.js';
import { createBasketball } from './games/basketball.js';
import { buildBadminton, createBadminton } from './games/badminton.js';
import { buildBoxing, createBoxing, ringGround } from './games/boxing.js';
import { buildConcert, createConcert, concertGround, camLimit, SPOT, CONCERT } from './concert.js';
import { buildPlayground, createSwings } from './swings.js';
import { buildGolf, createGolf } from './golf.js';
import { initLights, updateLights } from './lightpool.js';
import { later, runSliced } from './later.js';
import { FRONT_X, FRONT_Z, lotMid } from './lots.js';

const SPEED = 5.2, GRAV = 15, JUMP = 5.4, HIT_S = 0.38, SIT_RANGE = 2.4, R = 0.42;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mobile = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
const lowFx = mobile || Q.tier === 'low'; // 생물·별 같은 장식은 하에서 모바일만큼

// 로딩 화면(index.html #loadUI) 진행률. 맵 짓기는 한 번에 막히므로 단계 사이에 한 프레임 양보해 막대가 그려지게 한다
// 단계별 시간은 window.__loadTimes 에 남는다(?perf 면 콘솔 표 + 성능 표시 맨 아래 줄)
const LOAD_T0 = performance.now(); let loadLast = LOAD_T0;
const loadTimes = (window.__loadTimes = []);
const loadMark = (name) => { const n = performance.now(); loadTimes.push({ step: name, ms: Math.round(n - loadLast), at: Math.round(n - LOAD_T0) }); loadLast = n; };
const LOAD_NAMES = { 0.2: 'boot', 0.3: 'renderer', 0.5: 'map', 0.72: 'props', 0.84: 'bake' };
const reportLoad = () => { if (/[?&]perf\b/.test(location.search)) console.table(loadTimes); };
const loadStep = (p) => { if (LOAD_NAMES[p]) loadMark(LOAD_NAMES[p]); window.__load?.(p); return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); };

// 공원 짓기(렌더러 ~ 로비 동안 짓는 건물 큐). 로그인(index.html)을 기다리는 동안 미리 시작한다(prewarm): 네트워크를 기다리며 CPU 가 놀지 않게
let PRE = null;
export function prewarm() { return (PRE ||= buildWorld()); }
async function buildWorld() {
  await loadStep(0.2);

  const canvas = document.getElementById('c');
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: Q.aa, stencil: false, powerPreference: 'high-performance' }); // 스텐실은 안 쓴다(three 0.160 기본은 켜짐)
    if (/\.eunupark\.com$/.test(location.hostname)) renderer.debug.checkShaderErrors = false; // 셰이더마다 컴파일이 끝나길 기다려 오류를 묻지 않게(MDN WebGL 지침). 개발 주소에서는 켠 채
  }
  catch (e) {
    console.warn('world: no WebGL', e);
    const m = document.getElementById('nogl'); if (m) m.hidden = false; window.__load?.hide();
    return null;
  }
  // 휴대폰은 합친 정적 메시의 JS 사본을 버리므로(gfx.js dropCpu) WebGL 이 끊기면 다시 올릴 수 없다 → 그 자리에서 다시 불러온다(그래픽 바꿀 때와 같은 이어하기)
  canvas.addEventListener('webglcontextlost', (e) => {
    if (!Q.touch) return;
    e.preventDefault();
    const go = () => {
      const W = window.__world, u = new URL(location.href);
      if (W) { try { sessionStorage.setItem('epw.resume', JSON.stringify({ x: W.P.x, z: W.P.z, ry: W.P.ry, yaw: W.camYaw, pitch: W.camPitch, view: W.view, t: Date.now() })); } catch {} u.searchParams.set('enter', ''); }
      location.replace(u.href);
    };
    if (document.hidden) document.addEventListener('visibilitychange', () => { if (!document.hidden) go(); }); else go();
  }, { once: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.dpr));
  const scene = new THREE.Scene(); scene.matrixAutoUpdate = false; // 장면은 원점 그대로: 자식 갱신을 강제하지 않게(아래 frame 의 숨긴 묶음 건너뛰기)
  const look = setupLook(renderer, scene);
  initLights(scene); // 실제 PointLight 는 정해진 개수만(lightpool.js)
  const camera = new THREE.PerspectiveCamera(70, 1, 0.15, Q.far); sortFrontToBack(renderer, camera);
  const post = Q.post ? await import('./post.js').then((m) => m.createPost(renderer, scene, camera)).catch((e) => (console.warn('world: post', e), null)) : null;
  const draw = () => (post ? post.render() : renderer.render(scene, camera));
  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight; camera.fov = prefs.fov + (camera.aspect < 1 ? 14 : 0); camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize); resize();

  // ── 맵 ──
  await loadStep(0.3);
  const map = buildMap(scene);
  await loadStep(0.5);
  // 걸어 들어가는 큰 건물(아쿠아리움·카페/공방·레스토랑·꽃집·볼링장·놀이공원·찜질방·오락실·경찰청·State House·도서관)은
  // 로딩 막대 단계에서 짓지 않고 로비가 떠 있는 동안 한 채씩 짓는다(아래 buildHouses). 로비 동안엔 frame 이 돌지 않으므로
  // 걸어 들어가는 건물마다 대역(later.js): 짓기 전에는 빈 껍데기라 매 프레임 코드는 그대로 돌고, 다 지으면 진짜로 바뀐다
  const none0 = { seats: [], labels: [], rects: [], colliders: [] }, bump0 = later().p;
  const L = { state: later(none0), rest: later(none0), florist: later(none0), aq: later({ ...none0, room: { visible: false }, ceil: 9 }), spa: later({ ...none0, showerLevel: 0 }), studio: later(none0),
    library: later(none0), bowling: later(none0), arcade: later(none0), police: later(none0), amuse: later({ ...none0, rushK: 0, bumper: bump0 }) };
  const B = {}; // 로비 동안 짓는 경기장·도시·조명탑·자전거 …(아래 jobs)
  const indoor = new THREE.HemisphereLight('#fff4e4', '#c8b8a0', 0); indoor.name = 'live-indoor'; look.addHemi(indoor);
  for (const n of ['live-amwarm', 'live-spalight', 'live-shlight']) { const l = new THREE.HemisphereLight('#ffffff', '#ffffff', 0); l.name = n; look.addHemi(l); } // 건물 빛 자리(amuse·spa·statehouse 가 받아 씀): 장면에는 합친 반구광 하나만(gfx.js mixHemi)
  map.colliders.push(...map.court.colliders);
  const ntBuilt = buildNotice(map.statics, scene, map.colliders); // 공지판·건의함(notice.js) — 스폰 바로 앞이라 로비 전에
  const brBuilt = buildBoards(map.statics, scene, map.colliders); // 칠판(board.js)
  await loadStep(0.72);
  const baked = bake(map.statics, scene); scene.remove(map.statics);
  const streamer = stream([baked], Q.view); // 칸 스트리밍: 내 주변 Q.view m 안의 칸만 그린다
  if (Q.lambert) lambertize(scene); // 하: Lambert 재질
  await loadStep(0.84);
  // 셰이더 미리 컴파일(1): 지금 보이는 것만(로비 첫 그림). 숨긴 칸·건물 안은 건물을 다 지은 뒤 로비 동안 compileAsync(아래)
  if (renderer.compileAsync) {
    let pr = null; try { pr = renderer.compileAsync(scene, camera); } catch (e) { console.warn('world precompile', e); }
    if (pr) await Promise.race([pr.catch(() => {}), new Promise((r) => setTimeout(r, 3000))]);
  }
  loadMark('compile');
  // 짓기 큐. 먼저 경기장·도시·행인(core), 그다음 건물을 나와 가까운 순서로. 한 채는 짓기 → 합치기 → 셰이더 → GPU 올리기를 장면 밖(stage)에서 몇 ms 씩 하고 다 되면 한 번에 나타난다.
  // 휴대폰(보는 거리가 짧은 단계)은 core 까지만 기다렸다 입장하고 나머지는 걷는 동안 짓는다(스폰에서 건물까지 100m 넘어 안개에 가려 안 보임). PC·상 단계는 모두 짓고 입장
  const prep = { p: 0, done: false, all: false, pos: { x: 0, z: 0 }, slices: [] }; // done = 입장할 수 있음, all = 모두 지음, pos = 내 자리(start 가 P 로 바꿈)
  const LATE = Q.touch && Q.view > 0;
  // start() 가 로비를 준비하는 동안은 큐를 멈춘다(로그인 기다리는 동안만 미리 짓고, 로비가 뜨면 다시)
  const gate = { hold: null, open: () => {} };
  let fT = 0, fDt = 16; // 프레임 간격(부드럽게)
  const rest1 = () => new Promise((r) => requestAnimationFrame((t) => { if (fT) fDt += (Math.min(200, t - fT) - fDt) * 0.1; fT = t; setTimeout(r, 0); }));
  let nearB = Infinity; // 아직 안 지은 가장 가까운 건물까지
  const slice = () => (!prep.playing ? (prep.hurry ? 160 : 40) : Math.max(6, Math.min(nearB < 45 || prep.still?.() ? 14 : 10, fDt * 0.35))); // 한 프레임에 쓸 ms: 로비·로딩 중에는 넉넉히, 노는 동안에는 프레임의 3분의 1까지(가만히 있거나 가까이 왔으면 조금 더)
  const run = async (name, g) => {
    let ms = 0; const v = await runSliced(g, slice, rest1, (t) => { ms += t; if (prep.playing) prep.slices.push(Math.round(t)); });
    loadTimes.push({ step: 'job:' + name, ms: Math.round(ms), at: Math.round(performance.now() - LOAD_T0) }); return v;
  };
  const compile = async (o, max) => { // 숨긴 것까지 켠 채로 셰이더를 미리 만든다
    if (!renderer.compileAsync) return;
    const hid = []; o.traverse((q) => { if (!q.visible && !q.userData.never) { hid.push(q); q.visible = true; } });
    let pr = null; try { pr = renderer.compileAsync(o, camera, o === scene ? null : scene); } catch (e) { console.warn('world precompile', e); }
    for (const q of hid) q.visible = false;
    if (pr) await Promise.race([pr.catch(() => {}), new Promise((r) => setTimeout(r, max))]);
  };
  // 경기장·도시처럼 바로 보여도 되는 묶음은 지은 즉시 따로 합쳐(bake) 칸 스트리밍에 넣는다 → 로비 배경에 짓는 대로 나타남
  function* place(g) { const b = yield* bakeSteps(g, scene); streamer.add(b); if (Q.lambert) lambertize(b); }
  const side = (r, m = 1.1, e = 0.6) => ({ ...r, towers: [[r.x0 - m, r.z0 + e], [r.x0 - m, r.z1 - e], [r.x1 + m, r.z0 + e], [r.x1 + m, r.z1 - e]] });
  const corner = (r, m = 1.3) => ({ ...r, towers: [[r.x0 - m, r.z0 - m], [r.x0 - m, r.z1 + m], [r.x1 + m, r.z0 - m], [r.x1 + m, r.z1 + m]] });
  const CORE = [
    ['courts', function* () { // 경기장·콘서트·그네·골프
      const g = new THREE.Group();
      B.bd = buildBadminton(scene, g); yield; B.bx = buildBoxing(scene, g); yield; B.cc = buildConcert(g, scene); yield; B.pg = buildPlayground(g, scene); yield; B.gf = buildGolf(scene, g); yield;
      map.colliders.push(...B.bd.colliders, ...B.bx.colliders, ...B.cc.colliders, ...B.pg.colliders);
      map.rects.push({ ...B.bd.rect, tag: 'bd' }, { ...B.bx.rect, tag: 'bx' }, ...B.cc.rects);
      yield* place(g);
    }],
    ['city', function* () { const g = new THREE.Group(), c = yield* buildCity(scene, g); map.colliders.push(...c.colliders); yield* place(g); B.city = c; }], // 도시(차도·건물 줄·차)
    ['street', function* () { B.street = createStreet({ scene, city: B.city, mobile }); }], // 행인·점원
    ['flood', function* () { // 경기장·콘서트장 조명탑(flood.js): 코트 긴 변 모서리 바깥 4개(문·발판이 있는 쪽을 피해), 콘서트는 관객석 양옆 2개
      const g = new THREE.Group();
      B.flood = buildFlood(scene, g, [
        side(COURT.fence), side(B.bd.rect), corner(B.bx.rect),
        side({ x0: FUTSAL.x - FUTSAL.w / 2, x1: FUTSAL.x + FUTSAL.w / 2, z0: FUTSAL.z - FUTSAL.l / 2, z1: FUTSAL.z + FUTSAL.l / 2 }, 1.4, 1),
        { x0: CONCERT.x - 8, x1: CONCERT.x + 8, z0: CONCERT.z + CONCERT.d / 2 + 1, z1: CONCERT.z + CONCERT.d / 2 + 13, towers: [[CONCERT.x - 10.5, CONCERT.z + CONCERT.d / 2 + 4], [CONCERT.x + 10.5, CONCERT.z + CONCERT.d / 2 + 4]] },
        // 놀이공원(amlayout POS, local → 세계 amRectW/amW): 바이킹·대관람차·자이로드롭 양옆
        ...[{ x0: 228, x1: 252, z0: -72, z1: -56, towers: [[225, -57], [255, -57]] }, { x0: 326, x1: 350, z0: -16, z1: 16, towers: [[324, -19], [324, 19]] }, { x0: 312, x1: 332, z0: 56, z1: 76, towers: [[309, 58], [335, 58]] }]
          .map((r) => ({ ...amRectW(r), towers: r.towers.map(([x, z]) => { const q = amW(x, z); return [q.x, q.z]; }) })),
      ], mobile); yield;
      map.colliders.push(...B.flood.colliders); yield* place(g);
      B.bikes = createBikes({ scene, map, mobile, loop: LOOP }); // 길가·둘레길 자전거
    }],
  ];
  // 건물: [이름, 짓는 함수, 앞면 가운데(가까운 순서를 정함)]
  const HOUSES = [
    ['state', buildStateHouse, 0, -FRONT_Z], ['studio', buildStudios, -51.5, -FRONT_Z], ['rest', buildRestaurant, lotMid('restaurant'), -FRONT_Z], ['spa', buildSpa, lotMid('spa'), -FRONT_Z],
    ['bowling', buildBowling, lotMid('bowling'), -FRONT_Z], ['aq', buildAquarium, lotMid('aquarium'), -FRONT_Z], ['library', buildLibrary, lotMid('library'), -FRONT_Z], ['florist', buildFlorist, lotMid('florist'), -FRONT_Z],
    ['arcade', buildArcade, -FRONT_X, lotMid('arcade')], ['police', buildPolice, -FRONT_X, lotMid('police')], ['amuse', buildAmuse, 0, FRONT_Z + 4],
  ];
  // 한 채: 장면 밖 stage 에 모두 준비한 뒤 자식을 장면으로 옮긴다. 이름 있는 빛은 장면에서 찾게 한다
  async function buildHouse([name, make]) {
    const hst = new THREE.Group(), stage = new THREE.Group(), find = stage.getObjectByName.bind(stage); hst.name = 'house-statics'; stage.getObjectByName = (n) => scene.getObjectByName(n) || find(n);
    const groups = [];
    const r = await run(name, (function* () {
      const out = yield* make(hst, stage); yield; groups.push(yield* bakeSteps(hst, stage)); stage.remove(hst); const am = find('amuse-root'); if (am) groups.push(am); // 선로·울타리 칸(amuse.js splitAllStill)도 거리로 끔
      yield; freezeFlat(stage); yield; if (Q.lambert) lambertize(stage); return out;
    })());
    if (prep.done) await compile(stage, 3000); // 모두 짓고 입장할 때는 마지막에 한 번에
    if (Q.touch) for (;;) { await rest1(); if (!uploadDropped(renderer, camera, prep.playing ? 6e5 : 6e6)) break; } // 휴대폰: 합친 정적 메시를 GPU 에 올리고 JS 사본을 놓는다(gfx.js dropCpu)
    for (const o of [...stage.children]) scene.add(o);
    for (const g of groups) streamer.add(g);
    if (r.colliders) map.colliders.push(...r.colliders); if (r.rects) map.rects.push(...r.rects);
    L[name].fill(r);
  }
  let coreOk; const coreP = new Promise((r) => { coreOk = r; });
  const queue = (async () => {
    const total = LATE ? CORE.length + 1 : CORE.length + HOUSES.length + 1; let n = 0;
    const step = () => { prep.p = Math.min(1, ++n / total); };
    for (const [name, f] of CORE) {
      if (gate.hold) await gate.hold;

      await run(name, f()); step(); await rest1();
    }
    const opened = async () => {
      if (Q.lambert) lambertize(scene);
      await rest1(); await compile(scene, 6000);
      if (Q.touch) { await rest1(); uploadDropped(renderer, camera); }
      loadMark('ready'); prep.p = 1; prep.done = true; coreOk();
    };
    if (LATE && !prep.wantAll) await opened();
    const left = [...HOUSES];
    while (left.length) {
      if (gate.hold) await gate.hold;
      const d = ([, , x, z]) => Math.hypot(x - prep.pos.x, z - prep.pos.z);
      left.sort((a, b) => d(a) - d(b)); nearB = d(left[0]);
      try { await buildHouse(left.shift()); } catch (e) { console.error('world: building', e); } step(); await rest1();
    }
    if (!prep.done) await opened();
    prep.all = true; loadMark('all');
  })();
  return { renderer, scene, camera, look, post, draw, resize, map, streamer, indoor, ntBuilt, brBuilt, prep, gate, coreP, allP: queue, L, B };
}

export async function start(store) {
  const me = store.me;
  // ── 전체화면(오른쪽 위, 프로필 왼쪽). 로비에서도 보이게 맨 먼저 ──
  let toggleFs = () => {}; // F 키도 이걸 부름
  const fsBtn = document.getElementById('fs'), de = document.documentElement;
  const fsReq = de.requestFullscreen || de.webkitRequestFullscreen;
  if (fsReq && (document.fullscreenEnabled || document.webkitFullscreenEnabled)) {
    fsBtn.hidden = false;
    const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
    toggleFs = () => { if (fsEl()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { const r = fsReq.call(de); r && r.catch && r.catch(() => {}); } };
    fsBtn.addEventListener('click', () => toggleFs());
    const paintFs = () => { const on = !!fsEl(); fsBtn.classList.toggle('on', on); fsBtn.title = on ? 'Exit full screen (F)' : 'Full screen (F)'; };
    document.addEventListener('fullscreenchange', paintFs); document.addEventListener('webkitfullscreenchange', paintFs);
  }

  const canvas = document.getElementById('c');
  const W0 = await prewarm(); if (!W0) return;
  const { renderer, scene, camera, look, post, draw, resize, map, streamer, indoor, ntBuilt, brBuilt, prep, gate, coreP, allP, L, B } = W0;
  gate.hold = new Promise((r) => { gate.open = () => { gate.hold = null; r(); }; });
  // 건물은 대역(later.js)으로 시작해 다 지으면 진짜로 바꿔 끼운다. 순서: [State House, 도서관, 꽃집, 볼링장, 놀이공원, 찜질방, 오락실, 경찰청]
  let aq = L.aq.p, studio = L.studio.p, rest = L.rest.p, flShop = L.florist.p, bwShop = L.bowling.p, amuse = L.amuse.p, spa = L.spa.p, arShop = L.arcade.p, poShop = L.police.p;
  const houses = [L.state.p, L.library.p, flShop, bwShop, amuse, spa, arShop, poShop];
  L.aq.ready((r) => { aq = r; }); L.studio.ready((r) => { studio = r; }); L.rest.ready((r) => { rest = r; }); L.state.ready((r) => { houses[0] = r; }); L.library.ready((r) => { houses[1] = r; });
  L.florist.ready((r) => { flShop = houses[2] = r; }); L.bowling.ready((r) => { bwShop = houses[3] = r; }); L.amuse.ready((r) => { amuse = houses[4] = r; }); L.spa.ready((r) => { spa = houses[5] = r; }); L.arcade.ready((r) => { arShop = houses[6] = r; }); L.police.ready((r) => { poShop = houses[7] = r; });
  let city, street, flood, bikes, bdBuilt, bxBuilt, ccBuilt, pgBuilt, gfBuilt; // 로비 동안 짓는 것들: 입장(await coreP) 뒤에 채운다
  // 실내 채움 빛: 꽃집·도서관·볼링장·카페/공방·레스토랑 안에 있으면 밤에도 낮처럼 환하게(State House·찜질방은 각자 빛이 있음)
  const indoorAt = (x, z) => houses[1].inside(x, z) || flShop.inside(x, z) || bwShop.inside(x, z) || studio.inside(x, z) || rest.inside(x, z) || poShop.inside(x, z); // 걸어 들어가는 건물(statehouse.js …): clampWalk·camBox·ground·seats
  let libHit = null; // 마지막으로 조준한 도서관 책장(side: ko|en)
  const houseGround = (x, z) => { let g = 0; for (const h of houses) if (h.ground) g += h.ground(x, z); return g; };
  // 애벌레를 든 손: 1인칭이면 화면의 오른손, 아니면 아바타 오른손
  const handPos = (uid, out) => {
    if (uid === me.uid && view === 'first') { camera.updateMatrixWorld(); return (P.eatT > 0 ? out.set(0.03, -0.1, -0.3) : holdFood() ? out.set(0.12, -0.2, -0.45) : out.set(0.28, -0.2, -0.6)).applyMatrix4(camera.matrixWorld); }
    const av = uid === me.uid ? mine : others.get(uid)?.av;
    return av ? av.handR.getWorldPosition(out) : null;
  };
  // 던진 애벌레가 부딪힌 것: 사람(몸통) → 고양이 → 나무·가로등 기둥 → 펜스·울타리
  const hitTest = (x, y, z) => {
    for (const [uid, o] of others) {
      const oy = o.y || 0, dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz);
      if (d < 0.42 && y > oy + 0.25 && y < oy + 1.85) { const k = 0.3 / (d || 1); return { kind: 'person', uid, x, y, z, o: [dx * k, y - oy, dz * k] }; }
    }
    for (const c of cat.cats) { const V = c.pos, dx = x - V.x, dz = z - V.z, d = Math.hypot(dx, dz); if (d < 0.38 && y < 0.75) { const k = 0.27 / (d || 1); return { kind: 'cat', ci: c.k, x, y, z, o: [dx * k, Math.max(0.25, y), dz * k] }; } }
    for (const c of map.colliders) {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz);
      if (d < c.r + 0.06 && y < 3.2) { const k = (c.r + 0.04) / (d || 1); return { kind: 'tree', x: c.x + dx * k, y, z: c.z + dz * k }; }
    }
    for (const f of map.rects) if (x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && y < 2.8) {
      const opts = [[f.x0 - 0.03, z], [f.x1 + 0.03, z], [x, f.z0 - 0.03], [x, f.z1 + 0.03]].sort((p, q) => Math.hypot(p[0] - x, p[1] - z) - Math.hypot(q[0] - x, q[1] - z));
      return { kind: 'wall', x: opts[0][0], y, z: opts[0][1] };
    }
    const PK = CITY_WALK, m = 0.1; // 건물 앞면
    if (y < 6 && (x < PK.x0 - m || x > PK.x1 + m || z < PK.z0 - m || z > PK.z1 + m) && !amuse.inWalk(x, z)) return { kind: 'wall', x: Math.max(PK.x0, Math.min(PK.x1, x)), y, z: Math.max(PK.z0, Math.min(PK.z1, z)) };
    return null;
  };
  // 붙은 대상의 지금 위치(+오프셋)
  const anchor = (st, out) => {
    const o = st.o || [0, 1, 0];
    if (st.kind === 'cat') { const c = cat.cats[st.ci]; return c ? out.set(c.pos.x + o[0], o[1], c.pos.z + o[2]) : null; }
    if (st.kind === 'person') {
      if (st.uid === me.uid) return out.set(P.x + o[0], P.y + o[1], P.z + o[2]);
      const r = others.get(st.uid); return r ? out.set(r.x + o[0], (r.y || 0) + o[1], r.z + o[2]) : null;
    }
    return null;
  };
  // 화난 벌이 노리는 머리 위치
  const headOf = (uid, out) => { const av = uid === me.uid ? mine : others.get(uid)?.av; return av ? av.head.getWorldPosition(out) : null; };
  // 쏘였다(나만 판정): 랜덤 부위가 붓고, 화면 가장자리가 잠깐 붉어진다
  const stingFx = document.getElementById('stingFx');
  function stung(k) {
    const part = SWELL_PARTS[Math.floor(Math.random() * SWELL_PARTS.length)], side = Math.random() < 0.5 ? -1 : 1;
    mine.swell(part, side); critters.calm(k); sound.sting(P.x, P.y + 1.4, P.z);
    if (stingFx) { stingFx.classList.remove('on'); void stingFx.offsetWidth; stingFx.classList.add('on'); }
    net.broadcast({ t: 'crit', a: 'sting', k, uid: me.uid, part, side });
  }
  const critters = createCritters({ scene, map, mobile: lowFx, handPos, hitTest, anchor, meUid: me.uid, camera, headOf, onSting: (k) => stung(k),
    onStick: (k, st) => net.broadcast({ t: 'crit', k, a: 'stick', kind: st.kind, uid: st.uid, ci: st.ci, p: [st.x, st.y, st.z].map((v) => Math.round(v * 1000) / 1000), o: st.o && st.o.map((v) => Math.round(v * 1000) / 1000) }) });
  // 나무 흔들기·과일(net 은 아래에서 만들어지므로 늦게 부른다)
  const fruit = createFruit({ scene, map, handPos, hitTest, meUid: me.uid, yawOf: (uid) => uid === me.uid ? (view === 'first' ? camYaw + Math.PI : P.ry) : others.get(uid)?.ry ?? null, hideHeld: (uid) => !!(uid === me.uid ? mine : others.get(uid)?.av)?.reading, mobile, net: { broadcast: (m) => net.broadcast(m) } });

  // 3인칭 카메라가 나뭇잎 속으로 들어가지 않게(가까이 당긴다)
  const canopies = map.trees.map((g) => ({ x: g.position.x, z: g.position.z, r2: g.userData.r ** 2, bot: g.userData.bot, top: g.userData.top }));
  const inLeaves = (x, y, z) => canopies.some((c) => y > c.bot - 0.4 && y < c.top && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r2);
  let camDist = 5.6;
  const HEAD_Y = 1.24; // 서 있을 때 머리 가운데 높이(3인칭 카메라가 도는 중심)
  const tags = document.getElementById('tags');
  const sp = map.spawn();
  const P = { x: sp.x, z: sp.z, y: 0, vy: 0, ry: sp.ry, sit: null, bike: null, back: null, hit: 0, hitT: 0, moving: false, feedT: 0, fed: false, petT: 0, eatT: 0, ground: 0 };
  let camYaw = sp.ry, camPitch = -0.05, view = 'back', t3view = null;
  // 그래픽 단계를 바꿔 다시 불러온 경우(settings.js 가 남긴 epw.resume): 그 자리·그 시점에서 이어서(서 있는 상태로)
  try {
    const r = JSON.parse(sessionStorage.getItem('epw.resume') || 'null'); sessionStorage.removeItem('epw.resume');
    if (r && Date.now() - r.t < 60000 && Number.isFinite(r.x) && Number.isFinite(r.z)) {
      P.x = r.x; P.z = r.z; P.ry = r.ry || 0; camYaw = r.yaw ?? P.ry; camPitch = r.pitch ?? camPitch;
      if (['back', 'front', 'first'].includes(r.view)) view = r.view;
    }
  } catch {}
  const VIEWS = ['back', 'front', 'first'];

  const sn = savedName(); if (sn) me.name = sn;
  const mine = makeAvatar({ name: me.name, handle: me.handle, seed: me.uid, look: savedLook() });
  me.look = encode(mine.look);
  scene.add(camera);
  const hands = createHands(camera);
  hands.setLook(mine.look);
  const water = createWater(scene, { fountain: map.fountain });
  const juice = createJuice({ scene, flashEl: document.getElementById('hitFlash'), water });
  // 분수: 테두리를 점프로 넘어 들어가고 나온다. 안은 얕은 물(젖음), 나와서 땅에 닿으면 몸을 턴다
  const FT = map.fountain;
  const fountainGround = (x, z) => { const d = Math.hypot(x - FT.x, z - FT.z); return d < FT.rIn ? FT.floor : d < FT.rim ? FT.top : 0; };
  // 연못: 돌 테두리(0.3m)는 점프로만 넘는다. 안은 깊은 물(수영, 어깨까지 잠김). 나오기는 가장자리 가까이에서 Space
  const PD = map.pond;
  const pondGround = (x, z) => { const q = PD.dist(x, z); return q.e < 0 ? PD.depth : q.e < PD.rim ? PD.top : 0; };
  const waterGround = (x, z) => fountainGround(x, z) + pondGround(x, z);
  const groundAt = (x, z) => ringGround(x, z) + waterGround(x, z) + concertGround(x, z) + houseGround(x, z);
  const feetGround = (x, z) => waterGround(x, z) + concertGround(x, z) + houseGround(x, z); // 발 높이를 이어 가는 바닥(계단·무대에서 떨어지면 낙하)
  P.wet = 0; P.shake = 0; P.shakeT = 0; P.inWater = false; P.wasIn = false; P.swim = false; P.bump = null;
  scene.add(mine.g); tags.appendChild(mine.label); mine.label.classList.add('me');
  const others = new Map(); // uid → {av, x, z, y, ry, hitSeen, hitT}
  const bkRiders = new Map(); // 자전거 번호 → 남이 타고 있는 자리(매 프레임)
  // 접속한 사람 목록(왼쪽 위). 로비에서도 쓴다
  const pEl = document.getElementById('people'), people = { el: pEl, list: pEl.querySelector('.list'), more: pEl.querySelector('.more'), key: '' };
  const escH = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // pick(uid) → 'add'|'wait'|'mem'|null: 파티 고르기 중이면 이름 옆에 + / … / ✓
  const PICK_TXT = { add: '+', wait: '…', mem: '✓' };
  function drawPeople(all, open, pick) {
    const shown = open || pick ? all : all.slice(0, 5), extra = all.length - shown.length;
    people.el.classList.toggle('open', !!(open || pick)); people.el.classList.toggle('picking', !!pick);
    const st = shown.map((p) => (pick ? pick(p.uid) : null));
    const key = (open ? 'o' : 'c') + shown.map((p, i) => p.uid + p.name + (p.handle || '') + p.look + (p.party ? 'P' : '') + (st[i] || '')).join('|') + extra + 'v' + faceicon.version;
    if (key === people.key) return; people.key = key;
    people.list.innerHTML = shown.map((p, i) => `<div class="pp${p.me ? ' me' : ''}"><canvas class="face"></canvas><span>${escH(p.name)}${p.handle ? `<small>@${escH(p.handle)}</small>` : ''}</span>${st[i] ? `<button type="button" class="pp-add ${st[i]}" data-s="${st[i]}" data-uid="${escH(p.uid)}" title="${st[i] === 'add' ? 'Invite to party' : st[i] === 'mem' ? 'In your party' : 'Invited'}">${PICK_TXT[st[i]]}</button>` : open && !p.me && store.safety && !String(p.uid).startsWith('bot:') ? `<button type="button" class="pp-rp" data-uid="${escH(p.uid)}" title="신고 · 차단" aria-label="신고 · 차단">⋯</button>` : ''}</div>`).join('');
    // 얼굴은 미니맵과 같은 아이콘(faceicon.js): 머리 모양·머리색, 테두리 = 겉옷 색(나는 흰색, 파티원 초록)
    people.list.querySelectorAll('canvas.face').forEach((cv, i) => { const p = shown[i]; paintHead(cv, p.look, p.uid, { css: 26, ring: p.party ? PARTY_RING : p.me ? '#ffffff' : undefined }); });
    people.more.hidden = extra <= 0; people.more.textContent = `+${extra} more...`;
  }
  // 입장 로비(이름·캐릭터 수정). 입장하면 그때부터 네트워크·조작을 연다
  // 로딩 화면은 로비(또는 ?enter 면 공원)의 첫 그림이 그려진 다음 프레임에 걷어 낸다
  // ?enter(그래픽 바꿈 재시작)는 로비가 없으니 건물을 다 지을 때까지 로딩 화면을 둔다
  prep.pos = P;
  if (/[?&]enter\b/.test(location.search)) { prep.wantAll = true; gate.open(); while (!prep.all) { window.__load?.(0.84 + prep.p * 0.1); await new Promise((r) => setTimeout(r, 100)); } }
  window.__load?.(0.94);
  requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => { window.__load?.(1); loadMark('lobby'); gate.open(); })));
  await runLobby({ renderer, scene, camera, gfx: look, mine, map, water, get city() { return B.city; }, get street() { return B.street; }, me, resize, hands, store, drawPeople, sound, prep, streamer });
  await coreP; prep.playing = true; prep.pos = P; prep.still = () => !P.moving; loadMark('enter'); if (prep.all) reportLoad(); else allP.then(reportLoad);
  ({ city, street, flood, bikes } = B);
  ({ bd: bdBuilt, bx: bxBuilt, cc: ccBuilt, pg: pgBuilt, gf: gfBuilt } = B);
  scene.updateMatrixWorld(true); // 처음부터 숨어 있던 것도 행렬을 한 번은 갖게(frame 은 숨긴 맨 위 묶음의 갱신을 건너뛴다)
  L.amuse.ready((r) => { r.setFx({ water, sound }); }); // 후룹라이드 물보라·기구 소리
  amuse.onWet = (b, x, z, k = 1) => { if (amuse.boatOf(P.sit) === b || (!P.sit && Math.hypot(P.x - x, P.z - z) < 10 * k)) P.wet = 1; }; // 후룹라이드 물보라(낙하마다): 탄 배·(10m × 세기) 안이면 젖음
  // 범퍼카(bumper.js): 내 차가 다른 사람 차를 밀면 그 사람에게 'bump' 로 미는 힘
  const bumpAt = new Map();
  L.amuse.ready((r) => r.bumper.onBump((to, vx, vz) => { const n = Date.now(); if (n - (bumpAt.get(to) || 0) < 300) return; bumpAt.set(to, n); net.broadcast({ t: 'bump', to, vx: Math.round(vx * 100) / 100, vz: Math.round(vz * 100) / 100 }); }));
  const bumpTaken = () => { const s = new Set(); for (const r of net.remote.values()) if (Array.isArray(r.bu)) s.add(r.bu[0]); return s; };
  function enterBumper(n) { const q = amuse.bumper.enter(n, me.uid); P.bump = n; P.x = q.x; P.z = q.z; P.ry = q.ry; camYaw = q.ry; P.sit = null; P.ground = 0; P.fly = null; P.vy = 0; P.y = 0; net.presence(); }
  function leaveBumper() { const q = amuse.bumper.leave(); P.bump = null; if (q) { P.x = q.x; P.z = q.z; P.ry = q.ry; } net.presence(); }
  spa.people = others; // 샤워·커튼·미닫이·회전문은 근처 사람 모두를 본다
  me.look = encode(mine.look); hands.setLook(mine.look);
  // 방문 기록(관리자 화면 admin.eunupark.com/world): 들어온 시각·이름, 1분마다·탭을 숨길 때 마지막 시각
  if (store.visitStart) {
    store.visitStart(me.name);
    setInterval(() => store.visitTouch(), 60000);
    addEventListener('pagehide', () => store.visitTouch());
    document.addEventListener('visibilitychange', () => { if (document.hidden) store.visitTouch(); });
  }

  // ── 벤치 ──
  const allSeats = map.benches.flatMap((b) => b.seats).concat(pgBuilt.seats);
  for (const k of ['studio', 'rest', 'state', 'library', 'florist', 'bowling', 'amuse', 'spa', 'arcade', 'police']) L[k].ready((r) => { if (r.seats) allSeats.push(...r.seats); }); // 건물 자리는 지어지는 대로
  let swings = null; // 아래에서 만든다
  const onSwing = () => !!(P.sit && swings && swings.isSwing(P.sit));
  const taken = () => { const s = table ? table.lockedSeats() : new Set(); for (const r of net.remote.values()) if (r.sit) s.add(r.sit); if (bots) for (const b of bots.seated()) s.add(b.seat); if (P.sit) s.delete(P.sit); return s; };
  const deskOfSeat = new Map(); (map.desks || []).forEach((d, i) => d.seats.forEach((id) => deskOfSeat.set(id, i)));
  function nearSeat() {
    const used = taken(); let best = null, bd = SIT_RANGE;
    for (const s of allSeats) { if (used.has(s.id)) continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < bd) { bd = d; best = s; } }
    return best;
  }
  // 놀이기구(amuse.js): 탑승 원에서 Shift → 빈 자리, 운행 중엔 못 내림, 끝나면 내려 줌
  const onRide = () => !!(P.sit && amuse.isRide(P.sit));
  const rPos = new THREE.Vector3(), rQuat = new THREE.Quaternion(), rEye = new THREE.Vector3(), rq2 = new THREE.Quaternion(), rEul = new THREE.Euler(0, 0, 0, 'YXZ');
  let rideMsgAt = 0, rideView = null, rideCool = 0;
  function boardRide() {
    const now = Date.now(); if (now < rideCool && amuse.station(P.x, P.z)) return true; // 막 내린 뒤 3초는 다시 타지 않음(내리려고 누른 Shift 로 또 타서 갇히던 것)
    const r = amuse.board(P.x, P.z, now, taken()); if (!r) return false;
    if (r.msg) { if (now - rideMsgAt > 1500) { ui.say(r.msg); rideMsgAt = now; } return true; }
    P.sit = r.id; P.rideAt = now; P.ground = 0; P.fly = null; P.vy = 0;
    if (r.id.startsWith('am:dt:') && view !== 'first') { rideView = view; view = 'first'; document.documentElement.dataset.view = view; } // 자이로드롭은 탑 쪽을 등지고 앉아 1인칭으로
    amuse.mountOf(P.sit, now, rPos, rQuat); rEul.setFromQuaternion(rQuat); camYaw = P.ry = rEul.y; P.rideYaw = camYaw; camPitch = -0.08;
    net.presence(); return true;
  }
  // 탑승 대기: 화면 위 가운데 큰 카운트다운(출발까지 N초 → 3·2·1 → 출발!)
  let rcdEl = null, rcdTxt = '', rcdGo = 0;
  function rideCountdown() {
    if (!rcdEl) { rcdEl = document.createElement('div'); rcdEl.id = 'rideCD'; document.body.appendChild(rcdEl); }
    const now = Date.now(), w = onRide() ? amuse.wait(P.sit, now) : null;
    let txt = '';
    if (w && w.wait) { rcdGo = now + 1300; txt = w.wait <= 3 ? `<b class="n">${w.wait}</b><span>출발까지</span>` : `<span>출발까지</span><b>${w.wait}초</b><i>${amuse.canLeave(P.sit, now, P.rideAt) ? (controls.I.touch ? 'Sit 버튼으로 내리기' : 'Shift 로 내리기') : '곧 출발해요'}</i>`; }
    else if (w && w.run != null && now < rcdGo) txt = '<b class="go">출발!</b>';
    else rcdGo = 0;
    if (txt !== rcdTxt) { rcdTxt = txt; rcdEl.innerHTML = txt; rcdEl.className = txt ? 'on' + (txt.includes('class="n"') ? ' big' : '') : ''; }
  }
  function rideExit() {
    const flumeWet = amuse.isFlume(P.sit) && P.wet > 0; // 후룹라이드에서 젖은 채 내리면 몸을 턴다
    const e = amuse.exit(P.sit); P.sit = null; P.rideAt = 0; P.y = 0; P.vy = 0; rideCool = Date.now() + 3000;
    if (flumeWet) { P.shake++; P.shakeT = 1.2; }
    if (rideView) { view = rideView; rideView = null; document.documentElement.dataset.view = view; }
    if (e) { P.x = e.x; P.z = e.z; P.ry = e.ry; camYaw = e.ry; }
    mine.g.rotation.set(0, P.ry, 0); net.presence();
  }
  // ── 놀이기구 실감: 내 자리의 실제 움직임(위치를 프레임마다 미분)으로 속도·가속도를 재서 몸이 느끼는 힘(g)을 자리 기준으로 나눔
  //  위(gy: 1 = 평소, 3 넘으면 눌림, 0 아래면 붕 뜸)·옆(gx)·앞(gz). 그걸로
  //  바람 소리(속도² + 펄럭임) · 덜컹 흔들림(속도·옆 g·눌림) · 머리 쏠림(힘 반대쪽으로 고개가 밀림, 옆 g 면 기울어짐)
  //  · 시야(FOV) 넓어짐(빠를수록) · 눌림 g 가 크면 눈앞이 어두워짐(그레이아웃), 크게 뜨면 위로 붕 + 비명·휙 · 순간 큰 g 면 쿵·진동
  const RF = { p: new THREE.Vector3(), v: new THREE.Vector3(), a: new THREE.Vector3(), head: new THREE.Vector3(), roll: 0, fov: 0, on: false, sp: 0, gy: 1, gx: 0, gz: 0, airT: 0, airCD: 0, thumpCD: 0, vig: null };
  const rfT = new THREE.Vector3(), rfU = new THREE.Vector3(), rfR = new THREE.Vector3(), rfF = new THREE.Vector3();
  function rideFeel(dt) {
    const riding = onRide() && dt > 0;
    if (!RF.vig) { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;background:radial-gradient(ellipse at center, rgba(0,0,0,0) 32%, rgba(0,0,0,.92) 100%);transition:none'; document.body.appendChild(d); RF.vig = d; }
    let windK = 0, rate = 0, vig = 0;
    if (riding) {
      const nowW = performance.now(), wdt = Math.max(0.004, Math.min(0.25, (nowW - (RF.w || nowW)) / 1000)); RF.w = nowW; // 기구는 Date.now 로 움직이니 실제 경과 시간으로 미분
      if (!RF.on) { RF.p.copy(rPos); RF.v.set(0, 0, 0); RF.a.set(0, 0, 0); RF.on = true; }
      else {
        rfT.subVectors(rPos, RF.p).divideScalar(wdt); if (rfT.length() > 160) rfT.copy(RF.v); // 순간이동(자리 바뀜)은 무시
        const k1 = 1 - Math.exp(-wdt * 14), k2 = 1 - Math.exp(-wdt * 7);
        const ax = (rfT.x - RF.v.x) / wdt, ay = (rfT.y - RF.v.y) / wdt, az = (rfT.z - RF.v.z) / wdt;
        RF.v.lerp(rfT, k1); RF.a.lerp(rfF.set(ax, ay, az).clampLength(0, 120), k2); RF.p.copy(rPos);
      }
      rfU.set(0, 1, 0).applyQuaternion(rQuat); rfR.set(1, 0, 0).applyQuaternion(rQuat); rfF.set(0, 0, 1).applyQuaternion(rQuat);
      rfT.copy(RF.a); rfT.y += 9.8; // 몸이 받는 힘 = 가속도 - 중력
      RF.gy = rfT.dot(rfU) / 9.8; RF.gx = rfT.dot(rfR) / 9.8; RF.gz = rfT.dot(rfF) / 9.8; RF.sp = RF.v.length();
      windK = Math.min(1, Math.max(0, (RF.sp - 4) / 38));
      const rk = amuse.rushK || 0; // 기구가 직접 주는 세기(드롭 낙하·바이킹 각속도)
      windK = Math.max(windK, rk * 0.9);
      rate = 1.1 * windK * windK + 0.9 * Math.min(1, Math.abs(RF.gx) / 2.5) + 1.2 * Math.min(1, Math.max(0, RF.gy - 2.2) / 3) + (RF.gy < 0.3 ? 0.5 : 0) + rk * 0.8;
      if (rate > 0.02) juice.shake(rate * dt);
      vig = Math.min(0.8, Math.max(0, (RF.gy - 3.6) / 2.4)) + Math.min(0.5, Math.max(0, (-RF.gy - 0.8) / 2));
      // 머리: 힘 반대쪽으로 밀림(1인칭), 옆 g 면 고개가 기울어짐
      const hy = -Math.max(-0.1, Math.min(0.16, (RF.gy - 1) * 0.04)), hx = -Math.max(-0.14, Math.min(0.14, RF.gx * 0.05)), hz = -Math.max(-0.12, Math.min(0.12, RF.gz * 0.04));
      rfT.set(0, 0, 0).addScaledVector(rfU, hy).addScaledVector(rfR, hx).addScaledVector(rfF, hz); RF.head.lerp(rfT, 1 - Math.exp(-dt * 10));
      RF.roll += (Math.max(-0.12, Math.min(0.12, -RF.gx * 0.035)) - RF.roll) * (1 - Math.exp(-dt * 6));
      // 붕 뜨는 순간: 휙 + 비명(2.5초에 한 번), 큰 g 가 갑자기 오면 쿵 + 진동
      RF.airT = RF.gy < 0.25 ? RF.airT + dt : 0; RF.airCD -= dt; RF.thumpCD -= dt;
      if (RF.airT > 0.12 && RF.airCD <= 0) { RF.airCD = 2.5; sound.whoosh?.(rEye.x, rEye.y, rEye.z, true); sound.screams?.(rEye.x, rEye.y, rEye.z, 3, 1.1); juice.vibrate(40); }
      if (RF.gy > 3.4 && RF.thumpCD <= 0) { RF.thumpCD = 3; sound.koThump?.(rEye.x, rEye.y - 1, rEye.z); juice.shake(0.25); juice.vibrate(60); }
    } else { RF.on = false; RF.head.multiplyScalar(Math.exp(-dt * 8)); RF.roll *= Math.exp(-dt * 8); RF.sp = 0; RF.gy = 1; RF.gx = RF.gz = 0; }
    sound.rush?.(riding ? windK : 0, riding ? Math.min(1, RF.sp / 45) : 0);
    // 시야: 빠를수록 넓게(최고 +16°), 붕 뜨면 조금 더
    const fT = riding && view === 'first' ? Math.min(16, RF.sp * 0.3) + (RF.gy < 0.3 ? 4 : 0) : 0;
    const nf = RF.fov + (fT - RF.fov) * (1 - Math.exp(-dt * 3));
    if (Math.abs(nf - RF.fov) > 0.02 || (fT === 0 && RF.fov > 0 && nf < 0.05)) { RF.fov = nf < 0.05 && fT === 0 ? 0 : nf; camera.fov = prefs.fov + (camera.aspect < 1 ? 14 : 0) + RF.fov; camera.updateProjectionMatrix(); }
    const vo = riding && view === 'first' ? vig : 0; if (Math.abs((+RF.vig.style.opacity || 0) - vo) > 0.01) RF.vig.style.opacity = vo.toFixed(2);
  }
  function standUp() {
    if (!P.sit) return;
    if (onRide()) { const now = Date.now(); if (amuse.canLeave(P.sit, now, P.rideAt)) rideExit(); else if (now - rideMsgAt > 2500) { ui.say('운행 중에는 내릴 수 없어요'); rideMsgAt = now; } return; }
    const s = allSeats.find((q) => q.id === P.sit);
    if (s && s.rig) { // 그네·흔들의자: 빨리 움직이고 있었으면 그 속도로 뛰어내린다
      const v = swings.leave(); P.sit = null; mine.g.rotation.x = 0;
      if (v) { flyOff(v); net.presence(); return; }
    }
    P.sit = null;
    if (s) { const k = s.out ?? 0.95; P.x = s.x + Math.sin(s.ry) * k; P.z = s.z + Math.cos(s.ry) * k; P.y = 0; P.vy = 0; }
    net.presence();
  }
  function toggleSit() {
    if (P.sit) { standUp(); return; }
    const s = nearSeat(); if (!s) return;
    if (s.id.startsWith('spa:tb:') && spa.blockTub()) { ui.say(tubMsg()); return; } // 사우나 탕: 씻어야 들어감
    if (P.frozenT > 0) return;
    P.sit = s.id; P.x = s.x; P.z = s.z; P.ry = s.ry; P.y = 0; P.vy = 0; P.fly = null;
    if (s.rig) swings.sit(s.id);
    camYaw = s.ry;
  }
  // 자전거(bikes.js): Shift 로 타고 내린다
  const bikeNear = () => P.bike == null && !P.sit && !P.ground && !P.swim && P.y < 0.05 && !active() ? bikes.near(P.x, P.z, new Set()) : null;
  function getOnBike(b) {
    const q = bikes.mount(b, me.uid); P.bike = b.id; P.x = q.x; P.z = q.z; P.ry = q.ry; P.sit = null; P.ground = 0; P.fly = null; P.vy = 0;
    camYaw = q.ry; net.presence();
  }
  // 뒷자리: 누가 탄 자전거 옆에서 Shift
  const backTaken = () => { const s = new Set(); for (const r of net.remote.values()) if (r.bp != null) s.add(r.bp); return s; };
  const backNear = () => P.bike == null && P.back == null && !P.sit && !P.ground && !P.swim && P.y < 0.05 && !active() ? bikes.nearBack(P.x, P.z, me.uid, backTaken()) : null;
  function getOnBack(b) { P.back = b.id; P.backLost = 0; P.x = b.x; P.z = b.z; P.ry = b.ry; P.sit = null; P.ground = 0; P.fly = null; P.vy = 0; P.y = 0; camYaw = b.ry; net.presence(); }
  function getOffBack() { const b = bikes.list[P.back]; P.back = null; mine.g.rotation.z = 0; if (b) { P.x = b.x + Math.cos(b.ry) * 0.75; P.z = b.z - Math.sin(b.ry) * 0.75; } net.presence(); }
  function getOffBike() {
    const d = bikes.dismount(); P.bike = null; mine.g.rotation.z = 0; if (!d) return;
    P.x = d.out.x; P.z = d.out.z;
    net.broadcast({ t: 'bike', id: d.id, x: Math.round(d.x * 100) / 100, z: Math.round(d.z * 100) / 100, ry: Math.round(d.ry * 100) / 100 });
    net.presence();
  }
  // 그네에서 날아가기: 받은 속도로 포물선, 몸은 빙글빙글, 떨어지면 쿵 하고 눕는다
  function flyOff(v) {
    const gy = groundAt(P.x, P.z);
    P.sit = null; P.ground = 0; P.vy = v.vy; P.fly = { vx: v.vx, vz: v.vz, spin: v.spin ?? -4, a: 0, t: 0, stun: v.stun || 3.5, bounce: 0 };
    sound.whoosh(P.x, P.y + gy + 1, P.z, true); setTimeout(() => sound.whoosh(P.x, P.y + 1, P.z, true), 160);
    net.presence();
  }

  // ── 미니게임 화면 ──
  const $ = (id) => document.getElementById(id);
  const ui = { score: $('bbScore'), gauge: $('bbGauge'), fill: $('bbFill'), msg: $('bbMsg') };
  let msgT = 0;
  ui.say = (t) => { ui.msg.textContent = t; ui.msg.hidden = false; clearTimeout(msgT); msgT = setTimeout(() => (ui.msg.hidden = true), 1800); };

  let arenas = [], golf = null, golfRel = false;
  let concert = null; // 콘서트장(js/concert.js), 아래에서 만든다
  let cafeSit = null, restSit = null;
  let radios = null, easels = null, cafe = null, flor = null, bowl = null, bowlRel = false, bwView = null, arcade = null, police = null, arcView = null, arcRel = false; const chatLog = []; // 라디오(radio.js)·이젤 그리기(studio.js)
  let books = null, party = null, capture = null, panel = null, notice = null, boards = null, emote = null, bubbles = null; // 아래에서 만든다
  const active = () => arenas.find((a) => a.playing) || null;

  // ── 입력 ──
  const hint = $('hint');
  const touchRoot = $('touch');
  // 앞에 고양이가 있으면 Hit·클릭은 쓰다듬기
  // 사우나: 옷걸이 클릭 = 사우나복(저장 안 함, 다시 클릭·건물을 나가면 원래 옷), 드라이기 = 말리기
  const spaRc = new THREE.Raycaster();
  const spaRay = () => { spaRc.setFromCamera(aimNdc(), camera); return spaRc.ray; };
  function applyLook(L) { mine.setLook(L); me.look = encode(mine.look); hands.setLook(mine.look); net.presence?.(); }
  function spaClick(t) {
    if (t.kind === 'dryer') { P.wet = 0; P.shakeT = 0; spa.dry(t); sound.dryer(2); ui.say('뽀송뽀송 말랐어요'); return; }
    if (t.kind === 'buy') { if (fruit.heldBy(me.uid)) { ui.say('손에 든 걸 먼저 먹거나 내려놓아 주세요'); return; } fruit.give(t.item, [P.x, 1.2, P.z]); sound.tap?.(P.x, 1, P.z, 0.6); ui.say(`${t.name} 나왔어요! Shift 로 한 입씩`); return; } // 찜질방 매점
    if (t.kind === 'soap') { P.foam = 1; P.washed = false; P.showerT = 0; sound.tap?.(P.x, 1, P.z, 0.5); ui.say('보글보글 거품 가득! 샤워기를 눌러 씻어내세요'); return; }
    if (t.kind === 'shower') { if (!spa.showerSpot(P.x, P.z)) { ui.say('샤워 칸 의자 앞에서 눌러 주세요'); return; } P.showerT = 6; ui.say(P.foam > 0 ? '쏴아~ 거품을 씻어내는 중…' : '쏴아~'); return; }
    if (spaMode === 'sauna') { spaDress('naked'); ui.say('사우나복을 벗었어요'); return; }
    spaDress('sauna'); ui.say('사우나복 입고 양머리 완성!');
  }
  // ── 사우나 상태: 옷(탈의실·목욕탕 알몸, 홀 사우나복, 건물 밖은 원래 옷), 비누 거품·샤워, 방 열기·냉기 ──
  P.foam = 0; P.washed = false; P.showerT = 0; P.heat = 0; P.cold = 0; P.frozenT = 0;
  let spaOrig = null, spaMode = null, spaArea = null, blockSayT = 0; const spaSaid = {};
  function spaDress(mode) {
    if (mode === spaMode) return;
    if (!mode) { if (spaOrig) applyLook(spaOrig); spaOrig = null; spaMode = null; return; }
    if (!spaOrig) spaOrig = { ...mine.look }; spaMode = mode;
    const o = spaOrig, c = spa.sideAt(P.x, P.z) < 0 ? 13 : 14;
    applyLook(mode === 'naked' ? { ...o, top: 4, bot: 2, ow: 0, ew: 0, ch: 0, wt: 0 } : { ...o, top: 0, tc: c, bot: 5, bc: c, ow: 0, ew: 5, ch: 0, wt: 0 });
  }
  // 홀 출구: 초록 원에 3초 서 있으면 회전문 앞으로(spa update 가 부름)
  spa.onExit = () => { const e = spa.exitPos; P.x = e.x; P.z = e.z; P.y = 0; P.vy = 0; P.ry = e.ry; camYaw = e.ry; spaArea = null; spaDress(null); P.washed = false; P.foam = 0; P.heat = 0; P.cold = 0; net.presence?.(); ui.say('찜질방에서 나왔어요'); };
  spa.onGate = (k) => ui.say(k === 'naked' ? '발가벗고는 홀에 못 들어가요! 오른쪽 행거에서 사우나복을 골라 입어 주세요' : '홀에서는 문으로 못 돌아가요. 오른쪽 벽 출구의 초록 원에 3초 서 있으면 나가요');
  spa.blockTub = () => P.foam > 0.02 || !P.washed;
  const tubMsg = () => (P.foam > 0.02 ? '샤워기를 눌러서 거품을 씻어내세요!' : '샤워 칸에서 비누를 눌러 씻고 오세요!');
  spa.onBlock = () => { const t = performance.now(); if (t > blockSayT) { blockSayT = t + 2200; ui.say(tubMsg()); } };
  const once = (k, txt) => { if (!spaSaid[k]) { spaSaid[k] = 1; ui.say(txt); } };
  function spaStep(dt) {
    const area = spa.area(P.x, P.z);
    if (area !== spaArea) {
      spaArea = area;
      if (!area) { spaDress(null); P.washed = false; P.foam = 0; for (const k in spaSaid) delete spaSaid[k]; }
      else if (area === 'lk' || area === 'bt') { if (spaMode !== 'naked') { spaDress('naked'); ui.say('탈의실: 옷과 장신구를 모두 벗었어요'); } }
      else if (area === 'lob' || area === 'cor') spaDress(null);
    }
    // 샤워: 샤워기를 누르면 6초 동안 물, 그 칸을 떠나면 꺼짐. 비누 거품이 있으면 씻겨 나감
    if (P.showerT > 0) {
      if (!spa.showerSpot(P.x, P.z)) P.showerT = 0;
      else { P.showerT -= dt; if (P.foam > 0 && spa.showerAt(P.x, P.z)) { P.foam = Math.max(0, P.foam - dt / 1.6); if (P.foam === 0) { P.washed = true; ui.say('깨끗해졌어요! 이제 탕에 들어갈 수 있어요'); } } }
    }
    // 방 열기·냉기: 황토방은 천천히 0.72 까지, 불가마는 빠르게 1 까지(얼굴이 빨개지고 땀), 얼음방은 덜덜 떨다 얼어붙음
    const rm = spa.roomAt(P.x, P.z), tgt = rm === 'kiln' ? 1 : rm === 'clay' ? 0.72 : 0;
    if (tgt > P.heat) P.heat = Math.min(tgt, P.heat + dt / (rm === 'kiln' ? 14 : 40)); else P.heat = Math.max(tgt, P.heat - dt / 25);
    if (rm === 'kiln' && P.heat > 0.6) once('kiln', '너무 뜨거워요! 땀이 비 오듯 쏟아져요');
    else if (rm === 'clay' && P.heat > 0.45) once('clay', '얼굴이 빨개지고 땀이 줄줄…');
    if (rm === 'ice') { P.heat = Math.max(0, P.heat - dt / 4); if (P.frozenT <= 0) P.cold = Math.min(1, P.cold + dt / 40); if (P.cold > 0.3) once('ice', '덜덜덜… 너무 추워요'); if (P.cold > 0.75) once('ice2', '몸이 얼기 시작해요! 얼른 나가세요'); }
    else if (P.frozenT <= 0) P.cold = Math.max(0, P.cold - dt / (rm === 'kiln' || rm === 'clay' ? 4 : 15));
    if (P.cold >= 1 && P.frozenT <= 0) { P.frozenT = 8; if (P.sit) standUp(); ui.say('꽁꽁 얼어붙었어요!'); }
    if (P.frozenT > 0) { P.frozenT -= dt; if (P.frozenT <= 0) { P.cold = 0.6; spaSaid.ice2 = 0; ui.say('얼음이 깨졌어요! 몸을 녹이세요'); sound.tap?.(P.x, 1, P.z, 1); } }
    spa.dressed = spaMode === 'sauna' ? spa.sideAt(P.x, P.z) : 0;
  }
  function punch() {
    if (P.bike != null) { if (P.hitT <= 0) { P.hitT = HIT_S; P.hit++; } return; } // 자전거 위에서는 손만 휘두른다
    if (concert && concert.canMic(P.x, P.z, P.y)) { controls.unlock(); concert.openMenu(); return; } // 무대 마이크: 비트·오토튠 메뉴
    if (!active() && rest.click()) return; // 레스토랑 테이블 금 종: 웨이터 부르기
    if (!active() && arcade && P.bike == null) { const at = arcade.target(); if (at) { arcade.click(at); if (at.k === 'boxer' && P.hitT <= 0) { P.hitT = HIT_S; P.hit++; } return; } } // 오락실 기계(모바일 Hit)
    if (!active() && police && P.bike == null && police.target()) { police.open(); return; } // 경찰청 안내 데스크: 신고
    if (!P.sit && !active()) { const tg = aq.target(P.x, P.z, P.ry); if (tg) { aq.click(tg, sound); if (tg.kind === 'glass' && P.hitT <= 0) { P.hitT = HIT_S; P.hit++; } return; } } // 아쿠아리움 직원·유리
    if (!active() && cafe && P.bike == null) { const ct = cafe.target(); if (ct) { cafe.add(ct); return; } }
    if (!active() && flor && P.bike == null && flor.canChoose()) { const ft = flor.target(); if (ft) { flor.choose(ft); return; } } // 꽃집 화분: 꽃 고르기 // 카페 진열장: 장보기에 담기
    if (!active() && P.bike == null && !fruit.heldBy(me.uid) && books && (libHit = houses[1].shelf(spaRay(), P))) { books.openPicker((b) => { fruit.give('bk:' + b.id, [P.x, 1.2, P.z]); ui.say(`『${b.t}』 — 클릭하면 펼쳐 읽어요`); }, libHit.side); return; } // 책방 책장: 책 고르기
    if (!active() && P.bike == null) { const st = spa.target(spaRay(), P); if (st) { spaClick(st); return; } } // 사우나 옷걸이·드라이기
    if (!active() && radios && P.bike == null) { const rd = radios.target(P); if (rd) { radios.openMenu(rd); return; } } // 라디오: 곡 고르기
    if (!active() && !P.sit && P.bike == null && !fruit.heldBy(me.uid)) { const sh = amuse.shopAt(P.x, P.z); if (sh) { fruit.give(sh.item, [P.x, 1.2, P.z]); ui.say(sh.msg); sound.tap?.(P.x, 1, P.z, 0.6); return; } } // 놀이공원 가게
    if (!P.sit && !active() && notice) { // 공지판·건의함
      const nk = notice.target(P.x, P.z, P.ry); if (nk) { notice.open(nk); return; }
    }
    if (P.petCat) { stopPet(); return; } // 쓰다듬는 중 다시 클릭하면 멈춘다
    if (P.petT > 0 || P.feedT > 0) return;
    if (!P.sit && cat.tryPet(P.x, P.z, P.ry)) { P.petT = PET_S; P.petCat = cat.nearest(P.x, P.z); P.ground = 0; if (view === 'first') camPitch = Math.min(camPitch, -0.3); return; }
    if (!P.sit && critters.heldBy(me.uid) < 0 && !fruit.heldBy(me.uid)) {
      const k = critters.tryPick(P.x, P.z, P.ry); if (k >= 0) { critters.pick(k, me.uid); net.broadcast({ t: 'crit', k, a: 'pick' }); P.petT = 0.6; P.ground = 0; return; }
      const fid = fruit.tryPick(P.x, P.z, P.ry); if (fid) { const fk = fruit.fruits.get(fid)?.kind; if (fk?.startsWith('bq:')) flor?.showCard(fk.slice(3)); P.petT = 0.6; P.ground = 0; return; } // 꽃다발을 주우면 꽃말 카드
    }
    if (P.hitT <= 0) {
      P.hitT = HIT_S; P.hit++;
      const bk = critters.tryHitBee(P.x, P.y + groundAt(P.x, P.z), P.z, P.ry);
      if (bk >= 0) { critters.anger(bk, me.uid); net.broadcast({ t: 'crit', a: 'anger', k: bk, uid: me.uid }); return; }
      const ti = P.sit || P.swim ? -1 : fruit.treeAhead(P.x, P.z, P.ry); if (ti >= 0) setTimeout(() => fruit.hitTree(ti, P.x, P.z), 140);
    }
  }
  // 던진 과일에 맞았다: 화면이 잠깐 흔들리고 툭
  let bonkT = 0;
  function bonked() { bonkT = 0.35; sound.tap(P.x, P.y + 1.6, P.z, 1); }
  function stopPet() { if (P.petCat) P.petCat.unpet(); P.petCat = null; P.petT = 0; }
  // 든 애벌레 던지기: 짧게 누르면 가볍게, 꾹 누르면 게이지만큼 멀리(보는 방향)
  const TOSS_TAP = 0.18, TOSS_FULL = 1.2;
  const carrying = () => critters.heldBy(me.uid);
  function tossStart() { P.chg = 0; ui.fill.style.width = '0%'; ui.gauge.classList.add('plain'); }
  function tossEnd(drop) {
    const k = carrying(), c = P.chg, fr = fruit.heldBy(me.uid); P.chg = null; ui.gauge.hidden = true; ui.gauge.classList.remove('plain');
    if (k < 0 && !fr) return;
    if (fr && P.eatT > 0) return;
    if (fr && !drop && fr.kind.startsWith('bk:') && (c || 0) < TOSS_TAP && books) { // 든 책: 책장을 조준했으면 다른 책 고르기(바꾸기), 아니면 펼쳐 읽기
      const sh = houses[1].shelf(spaRay(), P);
      if (sh) { const old = fr.id; books.openPicker((b) => { fruit.discard(old); fruit.give('bk:' + b.id, [P.x, 1.2, P.z]); ui.say(`『${b.t}』 — 클릭하면 펼쳐 읽어요`); }, sh.side); return; }
      books.read(fr.kind.slice(3)); return; }
    const p = (fr ? [fr.x, fr.y, fr.z] : critters.handOf(k)).map((v) => Math.round(v * 1000) / 1000);
    let v = [0, 0, 0];
    if (!drop) {
      const q = Math.max(0, Math.min(1, ((c || 0) - TOSS_TAP) / (TOSS_FULL - TOSS_TAP))), sp = 4 + 8 * q, pit = Math.max(-0.6, Math.min(1.1, camPitch + 0.35));
      v = [Math.sin(camYaw) * Math.cos(pit) * sp, Math.sin(pit) * sp, Math.cos(camYaw) * Math.cos(pit) * sp].map((x) => Math.round(x * 1000) / 1000);
      P.hitT = HIT_S; P.hit++;
    }
    if (fr) { fruit.toss(fr.id, p, v); return; }
    critters.toss(k, p, v, true); net.broadcast({ t: 'crit', k, a: 'throw', p, v });
  }
  // 든 과일 먹기: 손을 입으로 세 번(한 입씩 작아진다)
  const EAT_S = 0.8; // Shift 한 번 = 한 입(냠)
  function eat() { const f = fruit.heldBy(me.uid); if (!fruit.edible(f) || P.eatT > 0) return false; P.eatT = EAT_S; P.eatN = 0; P.eatId = f.id; P.eatCafe = false; return true; }
  // 카페 트레이: 앉은 채 Shift 로 다음 음식을 세 입에
  function eatCafe(src = cafe) { if (P.eatT > 0) return; const r = src.eatStart(); if (!r) return; if (r === 'pick') { sound.tap?.(P.x, 1.0, P.z, 0.5); net.presence?.(); return; } P.eatT = EAT_S; P.eatN = 0; P.eatCafe = src; }
  const holdFood = () => !!(cafe?.eating() || rest?.eating?.());
  // 고양이가 가깝고 벤치보다 가까우면 Shift 는 참치캔 주기
  const canFeed = () => { if (P.sit || P.feedT > 0 || fruit.heldBy(me.uid)) return false; const c = cat.nearest(P.x, P.z), d = c.dist(P.x, P.z); if (c.busy || d >= CAT_FEED_R) return false; const s = nearSeat(); return !s || Math.hypot(s.x - P.x, s.z - P.z) > d; };
  function feed() { P.feedT = 1.1; P.fed = false; P.feedCat = cat.nearest(P.x, P.z); P.ground = 0; }
  // 땅에 앉기·눕기: Shift 한 번 앉기, 한 번 더 눕기(누운 채 Shift 는 일어나기), Space·걷기로 일어난다
  function groundSit() { if (P.y > 0.02 || P.inWater) return; P.ground = (P.ground + 1) % 3; net.presence(); }
  const myPose = (a) => a ? a.pose() : arcade?.pose() ? arcade.pose() : onRide() ? amuse.arms(P.sit, Date.now()) : P.bump != null ? 'ride' : P.bike != null ? 'bike' : P.back != null ? 'bike2' : P.fly ? 'fly' : P.stunT > 0 && P.ground === 2 ? 'down' : onSwing() && swings.rigOf(P.sit).kind === 'swing' ? 'swingH' : concert?.performing ? 'sing' : P.clapT > 0 ? 'clap' : P.dealT > 0 ? 'deal' : P.swim ? 'swim' : books?.isOpen && fruit.heldBy(me.uid) ? 'read' : P.eatT > 0 ? 'eat' : holdFood() ? 'hold' : cafe?.holding() ? 'tray' : P.feedT > 0 ? 'feed' : P.petT > 0 ? (P.petCat ? 'petC' : 'pet') : boards && boards.held >= 0 ? 'chalk' + boards.held + (boards.drawing ? 'd' : '') : emote?.pose ? emote.pose : P.ground === 1 ? 'sitG' : P.ground === 2 ? 'lie' : (fruit.heldBy(me.uid) || carrying() >= 0) ? 'carry' : null; // 물건을 들고 있으면 손을 앞으로 내밀어 든 티가 나게
  // 책상 3D 게임: 조준 위치(포인터 락이면 화면 가운데, 아니면 마우스 자리) → -1..1
  const aimNdc = () => { const I = controls.I; if (I.locked || I.px < 0) return { x: 0, y: 0 }; const r = canvas.getBoundingClientRect(); return { x: ((I.px - r.left) / r.width) * 2 - 1, y: -((I.py - r.top) / r.height) * 2 + 1 }; };
  const in3d = () => !!(table && table.in3d());
  let boardRel = false; // 칠판이 받은 누름이면 뗄 때도 칠판이 받는다
  const controls = createControls({
    canvas, touchRoot,
    on: {
      noJoy: in3d, // 책상 게임 중에는 화면 왼쪽도 톡으로 고르기
      noLock: in3d, // 책상 게임 중 첫 클릭은 잠그지 않고 바로 고르기(끌면 둘러보기)
      tap: (x, y) => { if (concert?.performing) { const r = canvas.getBoundingClientRect(); concert.click({ x: ((x - r.left) / r.width) * 2 - 1, y: -((y - r.top) / r.height) * 2 + 1 }); return; } if (!in3d()) return; const r = canvas.getBoundingClientRect(); table.click({ x: ((x - r.left) / r.width) * 2 - 1, y: -((y - r.top) / r.height) * 2 + 1 }); },
      jump: (src) => { if (P.stunT > 0) return; if (P.flyMode || P.bike != null || P.bump != null) return; if (P.back != null) { getOffBack(); return; } const a = active(); if (!a && radios) { if (radios.held()) { radios.shift(P); return; } const rn = !P.sit && !fruit.heldBy(me.uid) ? radios.near(P) : null, ns = rn && nearSeat(); if (rn && (!ns || Math.hypot(rn.x - P.x, rn.z - P.z) < Math.hypot(ns.x - P.x, ns.z - P.z))) { radios.shift(P); return; } } if (a && a.jump(src)) return; if (P.sit && table && table.blocksSpace()) return; if (P.sit) { standUp(); return; } if (P.ground) { P.ground = 0; net.presence(); return; } if (P.swim) { swimJump(); return; } if (P.y <= 0.001) P.vy = JUMP; },
      press: (src, alt) => { if (arcade && arcade.busy()) { arcade.press(); return; } if (arcade && !active() && P.bike == null && !in3d()) { const at = arcade.target(); if (at) { arcade.click(at); if (at.k === 'boxer' && P.hitT <= 0) { P.hitT = HIT_S; P.hit++; } arcRel = true; return; } } /* 오락실 기계: 손에 경품을 들고 있어도 */ if (bowl && !active() && !P.sit && !fruit.heldBy(me.uid) && bowl.wants()) { bowl.press(); bowlRel = true; return; } if (golf && !active() && !P.sit && golf.startClick()) { golfRel = true; return; } if (boards && !active() && !in3d() && !concert?.performing && !P.sit && boards.press(src === 'touch' ? { x: 0, y: 0 } : aimNdc(), P.x, P.z)) { boardRel = true; return; } if (concert?.performing) { if (src !== 'touch') concert.click(src === 'mouse' ? aimNdc() : { x: 0, y: 0 }); else concert.click({ x: 0, y: 0 }); return; } if (in3d() && !active()) { if (src !== 'touch') table.click(aimNdc()); return; } const a = active(); if (a) a.press(src, alt); else if (carrying() >= 0 || fruit.heldBy(me.uid)) tossStart(); else if (src !== 'mouse') punch(); },
      release: (src, moved) => { if (arcRel) { arcRel = false; return; } if (bowlRel) { bowlRel = false; bowl.release(); return; } if (golfRel) { golfRel = false; return; } if (boardRel) { boardRel = false; boards.release(); return; } if (concert?.performing) return; if (in3d() && !active() && P.chg == null) return; const a = active(); if (a) a.release(src); else if (P.chg != null) tossEnd(); else if (src === 'mouse' && !moved) punch(); },
      cancel: () => active()?.cancel(),
      crossL: () => active()?.cross(-1),
      crossR: () => { const a = active(); if (a) a.cross(1); else if (emote) emote.toggle(); }, /* 경기 밖에서 E 는 이모트 */
      clap: () => doClap(),
      dance: () => { if (!active() && emote) emote.toggleDance(); }, /* 경기 밖에서 R 은 댄스 */
      snap: () => capture && capture.shoot(),
      sit: () => { if (P.fly || P.flyMode || P.stunT > 0) return; if (boards && boards.drop()) return; /* 분필 내려놓기 */ if (cafe && !active()) { if (cafe.canOrder()) { cafe.order(); return; } if (cafe.canEat()) { eatCafe(); return; } } if (!active() && rest.canEat()) { eatCafe(rest); return; } /* 레스토랑: 들고 먹기 */ if (flor && !active() && flor.canOrder()) { flor.order(); return; } /* 꽃집: 꽃다발 주문 */ /* 카페: 주문하기·먹기 */ if (P.bike != null) { getOffBike(); return; } if (P.back != null) { getOffBack(); return; } if (P.bump != null) { leaveBumper(); return; } const a = active(); if (!a && radios) { if (radios.held()) { radios.shift(P); return; } const rn = !P.sit && !fruit.heldBy(me.uid) ? radios.near(P) : null, ns = rn && nearSeat(); if (rn && (!ns || Math.hypot(rn.x - P.x, rn.z - P.z) < Math.hypot(ns.x - P.x, ns.z - P.z))) { radios.shift(P); return; } } { const bb = !a && !fruit.heldBy(me.uid) ? backNear() : null; if (bb && !bikeNear()) { getOnBack(bb); return; } } const bk = !a && !fruit.heldBy(me.uid) && !canFeed() ? bikeNear() : null; if (bk && (!nearSeat() || Math.hypot(bk.x - P.x, bk.z - P.z) < Math.hypot(nearSeat().x - P.x, nearSeat().z - P.z))) { getOnBike(bk); return; } if (!a && controls.I.touch && concert?.zone(P.x, P.z) && !P.sit && !nearSeat() && !concert.performing) { doClap(); return; } if (!a && !P.sit && !fruit.heldBy(me.uid)) { const bn = amuse.bumper.near(P.x, P.z, bumpTaken()); if (bn != null) { enterBumper(bn); return; } } /* 범퍼카 타기 */ if (!a && !P.sit && !fruit.heldBy(me.uid) && amuse.station(P.x, P.z) && boardRide()) return; /* 놀이기구 타기 */ if (a) a.sit(); else if (fruit.heldBy(me.uid)) eat(); else if (canFeed()) feed(); else if (P.sit || (!P.ground && nearSeat())) toggleSit(); else if (!P.ground && spa.mat(P.x, P.z)) { const q = spa.mat(P.x, P.z); P.x = q.x; P.z = q.z; P.ry = q.ry; P.ground = 2; net.presence(); } /* 찜질방 요: 바로 눕기 */ else groundSit(); },
      sitUp: () => active()?.sitUp(),
      view: () => { if (concert?.performing) { view = view === 'stage' ? 'first' : 'stage'; document.documentElement.dataset.view = view; return; } /* 공연 중 Tab = 1인칭 ↔ 객석 정면 뷰 */ view = VIEWS[(VIEWS.indexOf(view) + 1) % 3]; if (view === 'first') camPitch = Math.max(-1, Math.min(1, camPitch)); document.documentElement.dataset.view = view; },
      chat: () => { if (!chat.open) controls.unlock(); chat.toggle(); }, // 열 때만 풀고(잠겨 있었는지 기록), 닫으면 relock
      mic: () => micBtn.click(),
      map: () => minimap.toggle(),
      fullscreen: () => toggleFs(),
    },
  });
  document.documentElement.dataset.view = view;

  const net = createNet({
    store, onChange: () => {},
    getState: () => {
      const a = active();
      return { pitch: camPitch, wet: P.wet, shake: P.shake, ...(P.heat > 0.02 || P.cold > 0.02 || P.foam > 0.02 || P.showerT > 0 ? { hs: [Math.round(P.heat * 20) / 20, Math.round(P.cold * 20) / 20, Math.round(P.foam * 10) / 10, P.showerT > 0 ? 1 : 0] } : {}), x: P.x, y: P.y, z: P.z, ry: P.ry, sit: P.sit, hit: P.hit, moving: P.moving, pose: myPose(a), hand: a ? a.hand() : 1, swing: a ? a.swing() : 0, fast: !!a || arenas.some((x) => x.near(20)) || !!concert?.performing || onSwing() || !!P.fly || P.bike != null || P.bump != null, cc: concert ? concert.state() : null, iv: !!P.inv, ...(onSwing() ? swings.state() : P.fly ? { sa: Math.round(P.fly.a * 100) / 100, sv: 0 } : {}), ...(party?.pid ? { py: party.pid } : {}), ...(P.back != null ? { bp: P.back, ln: Math.round((bikes.list[P.back]?.ln || 0) * 100) / 100 } : {}), ...(P.bike != null ? { bk: P.bike, bc: Math.round(bikes.crank * 100) / 100, ln: Math.round(bikes.leanA * 100) / 100 } : {}), ...(P.rideAt && onRide() ? { ra: P.rideAt } : {}), ...(P.bump != null ? { bu: amuse.bumper.state() } : {}) };
    },
    onMessage: (uid, m) => { if (m.t === 'rsv') { rest.onMessage(uid, m); return; } if (m.t === 'pty') { party && party.onMessage(uid, m); return; } if (m.t === 'snap') { const o = others.get(uid); if (o && !net.remote.get(uid)?.iv && Math.hypot(o.x - P.x, o.z - P.z) < 20) sound.shutter(o.x, (o.y || 0) + groundAt(o.x, o.z) + 1.4, o.z); return; } if (m.t === 'clap') { const o = others.get(uid); if (o && concert?.zone(P.x, P.z)) sound.clap(o.x, o.y + groundAt(o.x, o.z) + 1.2, o.z); return; } if (typeof m.t === 'string' && m.t.startsWith('tbl')) { if (table) table.onMessage(uid, m); return; } if (m.t === 'catE' || m.t === 'catS') { cat.onMessage(uid, m); return; } if (m.t === 'crit') { if (m.a === 'sting') { critters.calm(m.k); const o = others.get(uid); if (o && SWELL_PARTS.includes(m.part)) { o.av.swell(m.part, m.side === -1 ? -1 : 1); sound.sting(o.x, (o.y || 0) + 1.4, o.z); } } else critters.onMessage(uid, m); return; } if (m.t === 'fruit') { if (m.a === 'bonk') { if (m.uid === me.uid) bonked(); } else fruit.onMessage(uid, m); return; } if (m.t === 'bots') { bots.onMessage(uid, m); return; } if (m.t === 'chalk') { boards && boards.onMessage(uid, m); return; } if (m.t === 'bump') { if (m.to === me.uid && P.bump != null) amuse.bumper.push(Math.max(-8, Math.min(8, +m.vx || 0)), Math.max(-8, Math.min(8, +m.vz || 0))); return; } if (m.t === 'bike') { if (Number.isInteger(m.id)) bikes.placed(m.id, +m.x || 0, +m.z || 0, +m.ry || 0, uid); return; } if (m.t === 'radio') { radios && radios.onMessage(uid, m); return; } if (m.t === 'stk' || m.t === 'stx') { easels && easels.onMessage(uid, m); return; } if (m.t === 'cafe') { cafe && cafe.onMessage(uid, m); return; } if (m.t === 'bowl') { bowl && bowl.onMessage(uid, m); return; } if (m.t === 'arc') { arcade && arcade.onMessage(uid, m); return; } if (m.t === 'radios') { if (radios && uid === syncHost()) radios.syncAll(m.r); return; } if (m.t === 'cars' || m.t === 'bikes') { if (uid === syncHost()) { if (m.t === 'cars') city.syncCars(m); else bikes.syncPark(m.b); } return; } for (const a of arenas) a.onMessage(uid, m); },
  });

  // 차·세워 둔 자전거는 uid 가 가장 작은 사람(호스트)의 것을 모두가 따른다(허공에서 치이는 일이 없게)
  const syncHost = () => { let h = me.uid; for (const u of net.remote.keys()) if (!String(u).startsWith('bot:') && u < h) h = u; return h; };
  let syncN = 0;
  setInterval(() => {
    if (document.documentElement.classList.contains('lobby') || syncHost() !== me.uid || !net.remote.size) return;
    net.broadcast({ t: 'cars', ...city.carState() });
    if (syncN++ % 3 === 0) { net.broadcast({ t: 'bikes', b: bikes.parkState() }); if (radios) net.broadcast({ t: 'radios', r: radios.state() }); }
  }, 1000);
  let bots = null; // 관리자 로봇(js/bots.js)
  let table = null; // 책상 게임(js/table), 아래 ctx 다음에 만든다
  // 고양이가 사람을 따라갈 때 못 지나가는 곳: 나무·벤치·펜스·울타리·분수·연못
  const solid = (x, z, m = 0.2) => {
    if (x < WALK.x0 + m || x > WALK.x1 - m || z < WALK.z0 + m || z > WALK.z1 - m) return true;
    if (Math.hypot(x - FT.x, z - FT.z) < FT.rim + m) return true;
    if (PD.dist(x, z).e < PD.rim + m) return true;
    for (const c of map.colliders) if ((x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + m) ** 2) return true;
    for (const f of map.rects) if (x > f.x0 - m && x < f.x1 + m && z > f.z0 - m && z < f.z1 + m) return true;
    return false;
  };
  const cat = createCats({ scene, busy: map.busy, solid, me, net, remoteIds: () => net.remote.keys() });

  const win = createWin(); // 승리 빵빠레
  const ctx = { win,
    scene, net, me, P, ui, punch, juice,
    posOf: (uid) => (uid === me.uid ? P : net.remote.get(uid) || null),
    avatarOf: (uid) => (uid === me.uid ? mine : others.get(uid)?.av || null),
    nameOf: (uid) => (uid === me.uid ? me.name : String(uid).startsWith('bot:') ? bots?.nameOf(uid) || 'Bot' : net.remote.get(uid)?.name || 'Player'),
    teleport: (x, z, ry) => { if (P.sit) standUp(); P.x = x; P.z = z; P.ry = ry; P.y = 0; P.vy = 0; camYaw = ry; camPitch = -0.05; },
  };
  table = createTable({ net, me, P, map, scene, camera, nameOf: ctx.nameOf, root: $('tbl'), onAct: () => { P.dealT = 0.45; net.presence(); }, bots: { seated: () => (bots ? bots.seated() : []), deal: (u) => bots && bots.deal(u) }, win });
  arenas = [
    createBasketball({ ...ctx, padObjs: map.court.pads, doors: map.court.doors }),
    createBadminton({ ...ctx, built: bdBuilt }),
    createBoxing({ ...ctx, built: bxBuilt }),
    (golf = createGolf({ ...ctx, built: gfBuilt, win, sound })),
  ];
  swings = createSwings({ built: pgBuilt, me, net, sound });
  concert = createConcert({ scene, camera, net, me, built: ccBuilt, menuRoot: $('cc'), onMic: () => paintMic(), say: (t) => ui.say(t), unlock: () => controls.unlock(), relock: () => controls.relock() });
  // 박수(C, 모바일은 콘서트장 안에서 Sit 버튼): 소리 + 손뼉 포즈, 모두에게 알린다
  P.clapT = 0; P.clapCd = 0;
  function doClap() {
    if (!concert.zone(P.x, P.z) || concert.performing || active() || P.clapCd > 0) return;
    P.clapT = 0.55; P.clapCd = 0.15; P.ground = 0;
    sound.clap(P.x, P.y + groundAt(P.x, P.z) + 1.2, P.z);
    net.broadcast({ t: 'clap' }); net.presence();
  }
  const btn = { hit: touchRoot.querySelector('[data-act=hit]'), sit: touchRoot.querySelector('[data-act=sit]'), jump: touchRoot.querySelector('[data-act=jump]') };
  bots = createBots({ scene, tags, net, me, map, walk: WALK, groundAt, placeTag: (...a) => placeTag(...a), getMe: () => P,
    takenSeats: () => taken(), deskOf: (id) => deskOfSeat.get(id) ?? -1, say: (t) => ui.say(t),
    onAdmin: (c) => { // 관리자 /fly·/invisible(다시 치면 끔)
      if (c === 'fly') {
        P.flyMode = !P.flyMode;
        if (P.flyMode) { if (P.sit) standUp(); P.ground = 0; P.fly = null; P.vy = 0; }
        chat.note(P.flyMode ? 'Fly on: Space up, Shift down' : 'Fly off');
      } else {
        P.inv = !P.inv; mine.setGhost(P.inv); net.presence();
        chat.note(P.inv ? 'Invisible on' : 'Invisible off');
      }
    },
    humansAtDesk: (d) => (P.sit && deskOfSeat.get(P.sit) === d ? 1 : 0) + [...net.remote.values()].filter((r) => r.sit && deskOfSeat.get(r.sit) === d).length });
  const chat = createChat({ root: $('chat'), store, onClose: () => controls.relock(), onNew: (m) => bubbles && bubbles.say(m.uid, m.text), onLog: (m) => { if (!m || !m.uid || typeof m.text !== 'string' || m.text.startsWith('/')) return; chatLog.push({ uid: m.uid, name: m.name || '', text: m.text, ts: m.ts || Date.now() }); if (chatLog.length > 400) chatLog.splice(0, chatLog.length - 400); },
    onCommand: (t) => { if (/^\/board\s+clear\b/i.test(t.trim())) { chat.note(boards.clearAll() ? 'Boards cleared' : 'Admins only'); return true; } return bots.command(t); } });
  // ── 공지판·건의함, 칠판, 이모트, 말풍선 ──
  panel = createPanel({ controls });
  books = createBooks({ controls, panel, h: hEl });
  radios = createRadios({ scene, map, net, me, panel, controls, handPos, mobile });
  L.studio.ready((studio) => { easels = createEasels({ studio, net, me, P, controls, sound, nameOf: (u) => net.remote.get(u)?.name || 'Guest' }); });
  { const rc = new THREE.Raycaster(), _bwD = new THREE.Vector3();
    L.studio.ready((studio) => { cafe = createCafe({ scene, inside: studio.cafe, net, me, P, camera, sound, mobile, toast: (t) => ui.say(t), bubble: (uid, t) => bubbles && bubbles.say(uid, t),
      aimRay: () => { rc.setFromCamera(aimNdc(), camera); return rc.ray; }, handPos,
      bodyOf: (uid) => { if (uid === me.uid) return { x: P.x, y: P.y, z: P.z, ry: P.ry }; const o = others.get(uid); return o ? { x: o.x, y: o.y || 0, z: o.z, ry: o.ry || 0 } : null; },
      people: () => [P, ...[...others.entries()].filter(([u]) => !net.remote.get(u)?.iv).map(([, o]) => o)] }); });
    L.rest.ready((rest) => { rest.start({ net, me, P, sound, panel, controls, mobile, handPos, toast: (t) => ui.say(t), bubble: (uid, t) => bubbles && bubbles.say(uid, t), aimRay: () => { rc.setFromCamera(aimNdc(), camera); return rc.ray; } }); });
    L.bowling.ready((bwShop) => { bowl = createBowling({ shop: bwShop, P, me, net, sound, controls, handPos, win, toast: (t) => ui.say(t), nameOf: (u) => (u === me.uid ? me.name || 'Me' : net.remote.get(u)?.name || 'Guest'),
      people: () => [{ uid: me.uid, x: P.x, z: P.z }, ...[...others.entries()].filter(([u]) => !net.remote.get(u)?.iv).map(([u, o]) => ({ uid: u, x: o.x, z: o.z }))],
      sit: (id) => { const s = allSeats.find((q) => q.id === id); if (!s) return; if (P.sit && P.sit !== id) standUp(); P.sit = s.id; P.x = s.x; P.z = s.z; P.ry = s.ry; P.y = 0; P.vy = 0; P.fly = null; P.ground = 0; camYaw = s.ry; net.presence(); },
      place: (x, z, ry) => { if (P.sit) standUp(); P.sit = null; P.ground = 0; P.x = x; P.z = z; P.ry = ry; P.y = 0; P.vy = 0; camYaw = ry; camPitch = -0.12; net.presence(); } }); });
    L.florist.ready((flShop) => { flor = createFlorist({ shop: flShop, P, fruit, toast: (t) => ui.say(t), aimRay: () => { rc.setFromCamera(aimNdc(), camera); return rc.ray; } }); });
    const shotCam = new THREE.PerspectiveCamera(80, 3 / 4, 0.05, 200);
    L.arcade.ready((arShop) => { arcade = createArcade({ shop: arShop, P, me, net, sound, controls, fruit, toast: (t) => ui.say(t), aimRay: () => { rc.setFromCamera(aimNdc(), camera); return rc.ray; },
      sitAt: (id) => { const s = allSeats.find((q) => q.id === id); if (!s) return; if (P.sit && P.sit !== id) standUp(); P.sit = s.id; P.x = s.x; P.z = s.z; P.ry = s.ry; P.y = 0; P.vy = 0; P.fly = null; P.ground = 0; camYaw = s.ry; camPitch = -0.1; net.presence(); },
      place: (x, z, ry, pitch = -0.12) => { if (P.sit) standUp(); P.sit = null; P.ground = 0; P.x = x; P.z = z; P.ry = ry; P.y = 0; P.vy = 0; camYaw = ry; camPitch = pitch; net.presence(); },
      shoot: (p, l) => { // 네컷: 부스 카메라 자리에서 나를 찍은 한 장(480×640)
        const W2 = 480, H2 = 640, sz = renderer.getSize(new THREE.Vector2()), pr = renderer.getPixelRatio(), mv = mine.g.visible, hv = hands.group.visible;
        shotCam.position.set(p.x, p.y, p.z); shotCam.lookAt(l.x, l.y, l.z); shotCam.updateMatrixWorld();
        mine.g.visible = true; hands.group.visible = false; renderer.setPixelRatio(1); renderer.setSize(W2, H2, false); renderer.render(scene, shotCam);
        const c = document.createElement('canvas'); c.width = W2; c.height = H2; c.getContext('2d').drawImage(renderer.domElement, 0, 0, W2, H2);
        renderer.setPixelRatio(pr); renderer.setSize(sz.x, sz.y, false); mine.g.visible = mv; hands.group.visible = hv; return c; } }); });
    L.police.ready((poShop) => { police = createPolice({ shop: poShop, P, me, store, panel, chatLog: () => chatLog, bubble: (uid, t) => bubbles && bubbles.say(uid, t), aimRay: () => { rc.setFromCamera(aimNdc(), camera); return rc.ray; },
      people: () => [...net.remote].filter(([u, r]) => !r.iv && !String(u).startsWith('bot:')).map(([u, r]) => ({ uid: u, name: r.name || 'Guest' })) }); }); }
  notice = createNotice({ built: ntBuilt, store, me, isAdmin, panel });
  boards = createBoards({ built: brBuilt, store, me, net, camera, isAdmin });
  emote = createEmote({ panel, btn: $('emoBtn'), danceBtn: $('danceBtn'), onPick: () => { P.ground = 0; net.presence(); },
    canUse: () => !P.stunT && !active() && !onSwing() && P.bike == null && P.back == null && !onSwing() && !P.swim && !P.fly && !concert?.performing && !document.documentElement.classList.contains('lobby') });
  bubbles = createBubbles({ root: $('bubbles'), camera });
  aq.onSay = (uid, text) => bubbles.say(uid, text);
  flShop.say = (uid, text) => bubbles.say(uid, text);
  spa.say = (uid, text) => bubbles.say(uid, text);
  arShop.say = (uid, text) => bubbles.say(uid, text); poShop.say = (uid, text) => bubbles.say(uid, text);
  // 파티(party.js): 파티 버튼·P → 접속자 목록에 + (누르면 초대)
  party = createParty({ net, me, nameOf: ctx.nameOf, lookOf: (u) => net.remote.get(u)?.look || null, say: (t) => ui.say(t), presence: () => net.presence(), btn: $('partyBtn'),
    blocked: () => chat.open || (panel && panel.isOpen) || (capture && capture.isOpen) || document.documentElement.classList.contains('lobby'),
    nearest: () => { let best = null, bd = 4; for (const [uid, r] of net.remote) { if (r.iv || String(uid).startsWith('bot:') || !Number.isFinite(r.x)) continue; const d = Math.hypot(r.x - P.x, r.z - P.z); if (d < bd) { bd = d; best = uid; } } return best; },
    onPick: (v) => { if (v) controls.unlock(); else controls.relock(); paintPeople(); } });
  // 신고·차단: 채팅을 열면 접속자 이름 옆 ⋯ (차단하면 store 입구에서 걸러 몸·목소리·채팅이 모두 사라짐, guard.js)
  people.list.addEventListener('click', (e) => {
    const b = e.target.closest('.pp-rp'); if (!b) return; e.preventDefault(); e.stopPropagation();
    const uid = b.dataset.uid; controls.unlock();
    store.safety.open({ target: uid, name: net.remote.get(uid)?.name || 'Guest', ref: 'park', lang: 'ko', sample: chatLog.filter((m) => m.uid === uid).slice(-15).map((m) => m.text).join('\n') });
  });
  people.list.addEventListener('click', (e) => { const b = e.target.closest('.pp-add'); if (!b) return; e.preventDefault(); e.stopPropagation(); if (b.dataset.s === 'add') { party.invite(b.dataset.uid); paintPeople(); } });
  capture = createCapture({ renderer, controls, render: draw, onShot: () => { sound.shutter(P.x, P.y + groundAt(P.x, P.z) + 1.4, P.z); net.broadcast({ t: 'snap' }); } });
  $('chatBtn').addEventListener('click', (e) => { e.preventDefault(); chat.toggle(); });

  // ── 설정 창(Tab, js/settings.js) ──
  const settings = createSettings({
    root: $('settings'), controls, net, onBlocked: () => store.safety.openList({ lang: 'ko' }),
    canOpen: () => !document.documentElement.classList.contains('lobby'),
    onLobby: () => { try { net.leave(); } catch {} const u = new URL(location.href); u.searchParams.delete('enter'); location.replace(u.href); },
  });
  $('setBtn')?.addEventListener('click', (e) => { e.preventDefault(); settings.show(); });
  const shake0 = juice.shake.bind(juice);
  juice.shake = (a) => shake0(prefs.shake ? a : 0);
  const kick0 = juice.kick.bind(juice);
  juice.kick = (y, p) => { if (prefs.shake) kick0(y, p); };
  const baseDpr = Math.min(devicePixelRatio || 1, Q.dpr);
  let lastFov = prefs.fov, lastRes = -1, autoK = 1;
  const applyDpr = () => { renderer.setPixelRatio(Math.max(0.5, baseDpr * prefs.res * autoK)); resize(); };
  // 성능 표(설정 '성능 표시' 또는 ?perf)·끊김 기록·느리면 자동 화질(js/perf.js)
  // 프레임 상한: 휴대폰은 60(120Hz 화면에서 두 배로 그려 뜨거워지는 것을 막음, 안드로이드 게임 기본값과 같음), PC 는 화면 그대로. 자동 화질이 버거우면 30
  let half30 = false;
  const fpsCap = () => prefs.fps || (Q.touch ? (half30 ? 30 : 60) : 0);
  const applyAuto = ({ px, cut, half }) => {
    half30 = half; autoK = Math.max(px, 0.5 / (baseDpr * prefs.res)); applyDpr();
    const v = cut ? 60 : VIEW0; if (VIEW0 && Q.view !== v) { Q.view = v; scene.fog.near = cut ? 45 : Q.fogNear; scene.fog.far = cut ? 78 : Q.fogFar; } // 시야를 줄이면 안개도 같이 당겨 끝이 티 나지 않게
  };
  const VIEW0 = Q.view;
  const pf = createPerf({ renderer, net, Q, say: (t) => ui.say(t), apply: applyAuto, target: () => ({ cap: 1000 / (fpsCap() || 60), forced: !!prefs.fps, hold: !prep.all }) });
  pf.applyAuto();
  window.__perf = pf;
  const perfUrl = /[?&]perf\b/.test(location.search);
  onPrefs((p) => {
    pf.on = perfUrl || !!p.perf;
    sound.setVolumes({ master: p.master, bgm: p.bgm, sfx: p.sfx });
    net.setAudio({ voice: p.voice, micVol: p.micVol, micId: p.micId, nr: p.nr });
    document.documentElement.classList.toggle('notags', !p.tags);
    if (p.res !== lastRes) { lastRes = p.res; applyDpr(); }
    if (p.fov !== lastFov) { lastFov = p.fov; resize(); }
  });
  if (mobile) for (const a of hands.group.children) if (a.userData.hand) a.userData.hand.scale.multiplyScalar(0.8);

  // ── 접속한 사람(왼쪽 위): 얼굴 + 이름, 5명까지(나머지는 +N more...). 채팅을 열면 전부, 스크롤 ──
  function paintPeople() {
    const all = [{ uid: me.uid, name: me.name || 'Me', handle: me.handle, me: true, look: me.look }, ...[...net.remote].filter(([, r]) => !r.iv).map(([uid, r]) => ({ uid, name: r.name || 'Guest', handle: r.handle, look: r.look, party: !!party?.isMember(uid) })).sort((a, b) => a.name.localeCompare(b.name))];
    drawPeople(all, chat.open, party?.picking ? party.state : null);
  }
  paintPeople(); setInterval(paintPeople, 400);

  // 서버(Firestore)에 막히면 Offline. ?debug 면 오른쪽 아래에 접속자 수·연결 수·마지막 오류
  let lastErr = null;
  const offline = $('offline'), dbg = $('dbg'), debug = /[?&]debug\b/.test(location.search);
  store.health && store.health((e) => { lastErr = e || lastErr; offline.hidden = !e; });
  if (debug) {
    dbg.hidden = false;
    setInterval(() => {
      const open = [...net.peers.keys()].filter((u) => net.ready(u)).length;
      dbg.textContent = `${store.local ? 'demo' : 'online'}  rows ${net.rows}  people ${net.remote.size}  p2p ${open}/${net.peers.size} ${[...net.peers.values()].map((p) => p.pc.connectionState).join(',')}` + (lastErr ? `\n${lastErr.where}: ${lastErr.code}` : '');
    }, 1000);
  }

  // ── 마이크 ──
  const micBtn = $('mic');
  function paintMic() {
    const on = net.micOn;
    micBtn.classList.toggle('on', on);
    micBtn.setAttribute('aria-pressed', String(on));
    micBtn.title = on ? 'Mic on (M)' : 'Mic off (M)';
  }
  micBtn.addEventListener('click', async () => {
    if (micBtn.disabled) return;
    micBtn.disabled = true;
    await net.setMic(!net.micOn);
    setMicPref(net.micOn);
    micBtn.disabled = false;
    paintMic();
  });
  // ── 미니맵(오른쪽 아래, N) ──
  const mid = (r) => ({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }), fenceOf = (t) => map.rects.find((r) => r.tag === t);
  const mmLabels = [{ n: '집 가기', x: HOME_PAD.x, z: HOME_PAD.z }, { n: '분수', ...map.fountain, z: map.fountain.z + 7 }, { n: '연못', x: map.pond.x, z: map.pond.z }, { n: '책상 광장', x: map.deskArea.x, z: map.deskArea.z + 9.5 }, { n: '공연장', x: 40, z: -65 },
    ...[['bb', '농구'], ['bd', '배드민턴'], ['bx', '복싱']].filter(([t]) => fenceOf(t)).map(([t, n]) => ({ n, ...mid(fenceOf(t)) }))];
  const minimap = createMinimap({ root: $('minimap'), btn: $('mapBtn'), map, renderer, scene, labels: mmLabels, streamer, ready: () => prep.all, onBig: (v) => (v ? controls.unlock() : controls.relock()), isAdmin, onTeleport: (x, z) => teleport(x, z), extra: [...pgBuilt.rigs.map((r) => ({ x: r.cx, z: r.cz, r: 1.3, c: r.kind === 'swing' ? '#c0392b' : '#8a5a32' })),
    { x: NOTICE_AT.x, z: NOTICE_AT.z, r: 0.9, c: '#6b5236' }, { x: HOME_PAD.x, z: HOME_PAD.z, r: HOME_PAD.r, c: '#1fae55' }, ...BOARDS.map((b) => ({ x: b.x, z: b.z, r: 1, c: '#2f5a3e' }))] });
  for (const l of Object.values(L)) l.ready((r) => { if (r.label) mmLabels.push(r.label); if (r.labels) mmLabels.push(...r.labels); }); // 건물 이름은 지어지는 대로
  const mmDir = new THREE.Vector3();
  // 로비에서 정한 대로(기본 켬) 시작한다
  if (micPref()) { micBtn.disabled = true; net.setMic(true).finally(() => { micBtn.disabled = false; paintMic(); }); }

  // ── 충돌: 나무·벤치 등 원, 코트 펜스 등 상자, 공원 울타리 ──
  // 관리자 지도 더블클릭 순간이동: 막힌 곳이면 collide 가 가장 가까운 빈 곳으로 민다
  function teleport(x, z) {
    if (!prep.all) { ui.say('건물을 짓는 중이에요. 다 지으면 바로 옮겨 드릴게요'); prep.pos = { x, z }; allP.then(() => { prep.pos = P; teleport(x, z); }); return; }
    if (P.sit || P.bike != null || P.back != null || active()) { ui.say('먼저 일어나서 해 주세요'); return; }
    P.x = x; P.z = z; P.y = 0; P.vy = 0; P.swim = false; for (let i = 0; i < 4; i++) collide(null);
    net.presence?.(); sound.tap?.(P.x, 1, P.z, 0.4);
  }
  let curFeet = null; // 이번 프레임 움직이기 전 발 높이(층 구분 벽 판정)
  function collide(a) {
    for (const c of map.colliders) {
      const dx = P.x - c.x, dz = P.z - c.z, rr = c.r + R, d = Math.hypot(dx, dz);
      if (d < rr && d > 1e-4) { P.x = c.x + (dx / d) * rr; P.z = c.z + (dz / d) * rr; }
    }
    if (a) {
      const b = a.bounds(); P.x = Math.max(b.x0, Math.min(b.x1, P.x)); P.z = Math.max(b.z0, Math.min(b.z1, P.z));
      return;
    }
    const feetY = curFeet ?? feetGround(P.x, P.z) + P.y; curFeet = null;
    for (const f of map.rects) {
      if (f.yMin != null && feetY < f.yMin) continue; // 2층 난간 같은 높은 벽
      if (f.yMax != null && feetY > f.yMax) continue; // 아래층에서만 막는 벽(2층 바닥 덩어리 옆면)
      if (!(P.x > f.x0 - R && P.x < f.x1 + R && P.z > f.z0 - R && P.z < f.z1 + R)) continue;
      const opts = [[f.x0 - R - P.x, 0], [f.x1 + R - P.x, 0], [0, f.z0 - R - P.z], [0, f.z1 + R - P.z]];
      opts.sort((p, q) => Math.abs(p[0] + p[1]) - Math.abs(q[0] + q[1]));
      P.x += opts[0][0]; P.z += opts[0][1];
    }
    // 공원 밖(울타리 문으로)도 건물 앞면까지 걸을 수 있다. 아쿠아리움 앞·안은 aquarium.js 가 잡는다
    if (!aq.clampWalk(P) && !studio.clampWalk(P) && !rest.clampWalk(P) && !houses.some((h) => h.clampWalk(P))) { P.x = Math.max(CITY_WALK.x0, Math.min(CITY_WALK.x1, P.x)); P.z = Math.max(CITY_WALK.z0, Math.min(CITY_WALK.z1, P.z)); }
  }

  // ── 분수 테두리: 발이 테두리보다 낮으면 못 넘는다 ──
  // 물마다 자기 바닥만 비교한다(연못 바닥 높이가 분수 판정에 섞이면 분수 테두리로 끌려간다)
  function fountainEdge() {
    const dx = P.x - FT.x, dz = P.z - FT.z, d = Math.hypot(dx, dz) || 1e-4;
    if (d > FT.rim + 1 && Math.hypot(prevPos.x - FT.x, prevPos.z - FT.z) > FT.rim + 1) return;
    const feet = fountainGround(prevPos.x, prevPos.z) + P.y;
    const want = fountainGround(P.x, P.z);
    if (want <= feet + 0.06) { // 기둥
      if (d < FT.pillar + R) { P.x = FT.x + (dx / d) * (FT.pillar + R); P.z = FT.z + (dz / d) * (FT.pillar + R); }
      return;
    }
    const pd = Math.hypot(prevPos.x - FT.x, prevPos.z - FT.z);
    const lim = pd >= FT.rim ? FT.rim + 0.02 : FT.rIn - 0.02; // 밖에서 오면 테두리 밖, 물속에서 오면 물속에 남는다
    P.x = FT.x + (dx / d) * lim; P.z = FT.z + (dz / d) * lim;
  }
  function pondEdge() {
    if (PD.dist(P.x, P.z).e > PD.rim + 1 && PD.dist(prevPos.x, prevPos.z).e > PD.rim + 1) return;
    const feet = pondGround(prevPos.x, prevPos.z) + P.y;
    const want = pondGround(P.x, P.z);
    if (want <= feet + 0.06) return;
    const q = PD.dist(P.x, P.z), pq = PD.dist(prevPos.x, prevPos.z);
    const lim = pq.e >= PD.rim ? PD.rim + 0.02 : pq.e >= 0 ? q.e : -0.05; // 밖에서 오면 테두리 밖, 물속이면 물속
    P.x = PD.x + q.nx * (q.r + lim); P.z = PD.z + q.nz * (q.r + lim);
  }
  // 무대·계단: 발보다 0.35m 넘게 높은 곳은 점프로만 오른다(벽을 따라 미끄러지게 축마다 되돌린다)
  function stageEdge(px, pz) {
    const stepG = (x, z) => concertGround(x, z) + houseGround(x, z), feet = stepG(px, pz) + P.y, ok = (x, z) => stepG(x, z) <= feet + 0.35;
    if (ok(P.x, P.z)) return;
    if (ok(P.x, pz)) P.z = pz; else if (ok(px, P.z)) P.x = px; else { P.x = px; P.z = pz; }
  }
  // 물속 Space: 가장자리 1.1m 안이면 테두리를 짚고 밖으로 올라오고, 아니면 살짝 뜬다
  function swimJump() {
    const q = PD.dist(P.x, P.z);
    if (q.e > -1.1) { const out = q.r + PD.rim + 0.25; P.x = PD.x + q.nx * out; P.z = PD.z + q.nz * out; P.y = 0.25; P.vy = 2.5; P.swim = false; sound.splash(P.x, 0.2, P.z, 0.7); }
    else if (P.y <= 0.001) P.vy = JUMP * 0.4;
  }
  const prevPos = { x: 0, z: 0 };
  // ── 젖음: 물속이면 1, 나와서 땅에 닿으면 털고 8초 동안 마른다 ──
  let rippleT = 0;
  function wetStep(dt, gy) {
    const d = Math.hypot(P.x - FT.x, P.z - FT.z), inPond = PD.dist(P.x, P.z).e < 0;
    const was = P.inWater;
    P.swim = inPond && P.y < 0.6;
    const tubW = spa.waterAt(P.x, P.z), inTub = tubW != null && P.y < 0.5, shw = !P.inWater && spa.showerAt(P.x, P.z); // 사우나 탕·샤워
    P.inWater = (d < FT.rIn && P.y < FT.water - FT.floor) || P.swim || inTub;
    const lvl = inTub ? tubW : inPond ? PD.water : FT.water;
    if (shw) { P.wet = 1; P.wasIn = true; }
    if (P.inWater) {
      if (!was) { water.burst(P.x, lvl, P.z, inPond ? 40 : 26, inPond ? 4 : 3.4, lvl - 0.05); water.ring(P.x, lvl, P.z, inPond ? 2.2 : 1.6); sound.splash(P.x, lvl, P.z, inPond ? 1 : 0.6); }
      P.wet = 1; P.wasIn = true;
      rippleT -= dt;
      if (P.moving && rippleT <= 0) { rippleT = inPond ? 0.45 : 0.28; water.ring(P.x, lvl, P.z, inPond ? 1.1 : 0.8); water.burst(P.x, lvl, P.z, 4, 1.4, lvl - 0.05); }
      else if (inPond && rippleT <= -1.2) { rippleT = 0; water.ring(P.x, lvl, P.z, 0.7); }
    } else if (P.wasIn && !shw && P.y <= 0.001) {
      P.wasIn = false; P.shake++; P.shakeT = 1.2;
    }
    if (P.shakeT > 0) P.shakeT -= dt;
    else if (!P.inWater && !shw && P.wet > 0) P.wet = Math.max(0, P.wet - dt / 8);
    wetFx(mine, P.x, P.y + gy, P.z, P.wet, P.shake, gy, dt);
  }
  // 젖은 몸에서 물방울, 털기 시작하면 사방으로 튐(나와 남 모두)
  function wetFx(av, x, y, z, wet, shake, gy, dt) {
    if (av._shake !== shake) { if (av._shake != null) water.spray(x, y, z, 36, gy); av._shake = shake; }
    if (wet > 0.15 && Math.random() < dt * 9 * wet) water.drip(x, y + 0.4 + Math.random() * 1.1, z, gy);
  }

  // ── 이름표 위치 ──
  const v3 = new THREE.Vector3(), mountTmp = new THREE.Vector3(), bubV = new THREE.Vector3();
  // 몸 기울이기(그네 각 a, 날아갈 때는 몸 가운데(0.8m)를 축으로 빙글)
  function tilt(g, a, fly, ry) {
    g.rotation.order = 'YXZ'; g.rotation.x = -a;
    if (fly && a) { const c = 0.8; g.position.x -= -Math.sin(a) * Math.sin(ry) * c; g.position.y += c - Math.cos(a) * c; g.position.z -= -Math.sin(a) * Math.cos(ry) * c; }
  }
  function placeTag(av, x, y, z, show) {
    if (!show) { av.label.style.display = 'none'; return; }
    v3.set(x, y + 2.02 + (av.head.scale.x - 1) * 0.5, z);
    const dist = v3.distanceTo(camera.position);
    v3.project(camera);
    if (v3.z > 1 || dist > 40 || Math.abs(v3.x) > 1.2 || Math.abs(v3.y) > 1.2) { av.label.style.display = 'none'; return; }
    av.label.style.display = '';
    av.label.style.transform = `translate(-50%,-100%) translate(${(v3.x * 0.5 + 0.5) * innerWidth}px,${(-v3.y * 0.5 + 0.5) * innerHeight}px)`;
    av.label.style.opacity = String(Math.max(0.25, Math.min(1, 1.6 - dist / 25)));
  }

  // ── 루프 ──
  let last = performance.now(), t = 0, paintT = 0, ccView = null; const stCam = { x: 0, on: false };
  const ovCam = { on: false, p: new THREE.Vector3(), l: new THREE.Vector3() };
  let envK = null, streamT = 0, lambT = 0;
  // ── 소리(sound.js) ──
  sound.setScene({ trees: map.trees, fountain: map.fountain, park: map.park });
  const floorOf = (x, z) => (ringGround(x, z) > 0 || concertGround(x, z) > 0 ? 'wood' : map.surface(x, z));
  const stepS = new Map();
  // 자전거 소리: 달리면 프리휠 틱틱(속도 비례), 세게 브레이크를 잡으면 끽
  let bkTick = 0, bkBrake = 0;
  function bikeSound(dt) {
    if (P.bike == null) { bkBrake = 0; return; }
    const v = bikes.speed, y = groundAt(P.x, P.z) + 0.4;
    bkTick += v * dt * 3.2; if (bkTick > 1 && v > 0.4) { bkTick = 0; sound.chain(P.x, y, P.z, Math.min(1, 0.4 + v / 12)); }
    if (bikes.braking && v > 3 && !bkBrake) { bkBrake = 1; sound.squeal(P.x, y, P.z, Math.min(1, v / 10)); }
    if (!bikes.braking) bkBrake = 0;
  }
  function footsteps() {
    const list = [['me', P.x, P.y, P.z, !P.sit && !P.ground, 0.75]];
    for (const [uid, o] of others) if (o.av.g.visible && Math.hypot(o.x - camera.position.x, o.z - camera.position.z) < 20) list.push([uid, o.x, o.y || 0, o.z, !net.remote.get(uid)?.sit, 1]);
    for (const [u, x, y, z, ok, vol] of list) {
      let s = stepS.get(u); if (!s) stepS.set(u, (s = { x, z, acc: 0, air: false }));
      const d = Math.hypot(x - s.x, z - s.z); s.x = x; s.z = z;
      if (d > 3) { s.acc = 0; continue; } // 순간이동
      if (y > 0.05) { s.air = true; continue; }
      if (s.air) { s.air = false; s.acc = 0; sound.step(x, 0.05, z, floorOf(x, z), vol * 1.3); continue; } // 착지
      if (!ok) { s.acc = 0; continue; }
      s.acc += d;
      if (s.acc > 0.72) { s.acc = 0; sound.step(x, 0.05, z, floorOf(x, z), vol); }
    }
    for (const u of stepS.keys()) if (u !== 'me' && !others.has(u)) stepS.delete(u);
  }
  // 차: 가까운 차 몇 대에만 엔진 소리(경적은 없앰: 저절로 울리는 '삐삐'가 거슬렸다)
  const engines = [], NE = Q.engines;
  let engAt = 0;
  const carPrev = new Map();
  function carSounds(t, dt) {
    if (!engines.length) { for (let i = 0; i < NE; i++) { const e = sound.engine(); if (!e) return; engines.push({ e, car: null }); } }
    const cx = camera.position.x, cz = camera.position.z;
    if (t > engAt) {
      engAt = t + 0.5;
      const near = city.cars.map((c) => ({ c, d: Math.hypot(c.g.position.x - cx, c.g.position.z - cz) })).filter((o) => o.d < 70).sort((a, b) => a.d - b.d).slice(0, NE).map((o) => o.c);
      for (const sl of engines) if (sl.car && !near.includes(sl.car)) sl.car = null;
      for (const c of near) if (!engines.some((sl) => sl.car === c)) { const sl = engines.find((x) => !x.car); if (sl) sl.car = c; }
    }
    for (const sl of engines) {
      const c = sl.car;
      if (!c) { sl.e.set(0, 0, 0, 0, false); continue; }
      const p = c.g.position, q = carPrev.get(c) || { x: p.x, z: p.z };
      const vx = (p.x - q.x) / Math.max(dt, 1e-3), vz = (p.z - q.z) / Math.max(dt, 1e-3), dx = cx - p.x, dz = cz - p.z, dd = Math.hypot(dx, dz) || 1;
      carPrev.set(c, { x: p.x, z: p.z });
      sl.e.set(p.x, p.z, c.spd ?? 0, (vx * dx + vz * dz) / dd, true);
    }
  }
  const smpTmp = { x: 0, y: 0, z: 0, ry: 0 };
  let shFrame = 0, nextAt = 0;
  // ── 집 가기: 스폰 앞 초록 원 → 내 집 / 남의 집 고르는 창 → 같은 캔버스에 집(js/home/home.js). 그동안 공원은 멈추고 접속도 잠깐 나간다 ──
  let away = false;
  const homePad = createHomePad({ scene, onOpen: openDoor });
  async function openDoor() {
    try {
      const [D, W] = await Promise.all([import('./home/door.js'), import('./home/who.js')]);
      if (!W.canHome(store, me)) { ui.say(W.GUEST); return; }
      await D.css(); if (away || panel.isOpen || P.sit) return;
      panel.open(D.doorCard({ store, me, look: () => me.look, go: goHome }));
    } catch (e) { console.warn('world: door', e); ui.say('집 가기 창을 열지 못했어요'); }
  }
  async function goHome(visit) {
    if (away) return; controls.wasLocked = false; panel.close();
    const off = () => { if (document.pointerLockElement) document.exitPointerLock(); };
    away = true; controls.off = true; off(); document.addEventListener('pointerlockchange', off);
    document.documentElement.classList.add('lobby', 'away'); if (view === 'first') hands.group.visible = false;
    if (net.micOn) await net.setMic(false); net.pause(true); radios?.update(0, { x: 1e4, y: 0, z: 1e4 }, camera.position);
    let ok = true;
    try { const { runHome } = await import('./home/home.js'); await runHome({ renderer, scene, camera, gfx: look, mine, me, store, sound, prep, streamer, map, visit, from: 'park' }); }
    catch (e) { ok = false; console.warn('world: home', e); document.documentElement.classList.remove('home'); document.getElementById('home')?.remove(); }
    document.removeEventListener('pointerlockchange', off); document.documentElement.classList.remove('lobby', 'away'); controls.off = false;
    P.x = HOME_PAD.x; P.z = HOME_PAD.z + HOME_PAD.r + 0.9; P.y = P.vy = 0; P.ry = 0; camYaw = Math.PI;
    resize(); away = false; envK = null; last = performance.now(); requestAnimationFrame(frame);
    net.pause(false); if (micPref()) net.setMic(true).finally(() => paintMic()); else paintMic(); // 집에서 바꾼 대로
    if (!ok) ui.say('집을 불러오지 못했어요. 잠시 뒤 다시 해 주세요.');
  }
  function frame(nowMs) {
    if (away) return; // 집에 가 있음(goHome 이 돌아오면 다시 돌린다)
    const cap = fpsCap();
    if (cap) { // 화면이 그려질 차례가 아니면 건너뛴다(1.5ms 여유: 60Hz 화면에서 가끔 한 장씩 빠지지 않게)
      const gap = 1000 / cap;
      if (nowMs < nextAt - 1.5) { requestAnimationFrame(frame); return; }
      nextAt = Math.max(nextAt + gap, nowMs + gap * 0.5); if (nextAt > nowMs + gap * 1.5) nextAt = nowMs + gap;
    }
    pf.begin(nowMs);
    const rdt = Math.max(0, Math.min(0.05, (nowMs - last) / 1000)); last = nowMs;
    const dt = juice.time(rdt); t += dt;
    if (t > 3) { if (rdt < 0.03) drainLazy(2, renderer); else drainLazy(0.5); } // 로딩 뒤 남은 시간에 건물 안 텍스처를 조금씩 그림(gfx.js lazyTex)
    const inp = controls.read();
    const act = active();
    const prevX = P.x, prevZ = P.z; prevPos.x = P.x; prevPos.z = P.z;
    // 콘서트 공연 중: 마이크 앞에 1인칭으로 서서 관객 쪽(+z)을 보고 시작. 무대 위에서 걷고 뛸 수 있고 Tab 은 1인칭 ↔ 객석 정면 뷰
    const perf = concert.performing;
    if (perf && !ccView) { ccView = { view }; if (P.sit) standUp(); P.ground = 0; view = 'first'; camYaw = 0; camPitch = -0.12; document.documentElement.dataset.view = view; }
    else if (!perf && ccView) { view = ccView.view; ccView = null; document.documentElement.dataset.view = view; }
    P.stunT = Math.max(0, (P.stunT || 0) - (P.fly ? 0 : dt));
    if (P.fly || P.stunT > 0 || P.frozenT > 0 || (bowl && bowl.lock()) || (arcade && arcade.lock())) { inp.mx = 0; inp.mz = 0; }
    if (arcade) { const aF = arcade.firstPerson(); if (aF && !arcView && view !== 'first') { arcView = view; view = 'first'; document.documentElement.dataset.view = view; } else if (!aF && arcView) { view = arcView; arcView = null; document.documentElement.dataset.view = view; } } // 인형뽑기는 1인칭으로 유리 안을 봄
    if (bowl) { const bA = bowl.aiming(); if (bA && !bwView && view !== 'first') { bwView = view; view = 'first'; document.documentElement.dataset.view = view; } else if (!bA && bwView) { view = bwView; bwView = null; document.documentElement.dataset.view = view; } } // 볼링 내 차례는 1인칭
    const swMz = onSwing() ? inp.mz : 0; if (onSwing()) { inp.mx = 0; inp.mz = 0; } // 그네에서는 W/S 가 구르기
    if (P.bike != null && (act || perf || P.fly)) getOffBike(); // 경기·공연이 시작되면 내린다
    if (P.back != null) { const rd = bikes.list[P.back]?.rider; P.backLost = rd && rd !== me.uid ? 0 : (P.backLost || 0) + dt; if (act || perf || P.fly || P.backLost > 0.6) getOffBack(); } // 운전자가 내리면(잠깐 끊긴 건 봐줌) 같이 내린다
    const bkMz = inp.mz, bkMx = inp.mx; if (P.bike != null || P.back != null || P.bump != null) { inp.mx = 0; inp.mz = 0; } // 자전거: W 페달·S 브레이크·A/D 핸들
    // 경기가 고정 카메라(배드민턴 코트 시점)를 쓰면 마우스는 조준점으로 가고, 이동 기준은 그 카메라 방향
    let ov = act && view === 'back' && act.overhead ? act.overhead() : null;
    if (ov) { act.aim(inp.yaw, inp.pitch); camYaw = ov.yaw; }
    else {
      camYaw += inp.yaw;
      camPitch = view === 'first' ? Math.max(-1.5, Math.min(1.5, camPitch + inp.pitch)) : Math.max(-1.2, Math.min(1.2, camPitch + inp.pitch));
    }

    // 이동(카메라 방향 기준)
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw), rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
    // 공연 정면 뷰는 카메라가 객석에서 무대(-z)를 보니 이동은 화면 기준(W = 무대 안쪽, D = 화면 오른쪽 +x)
    const stv = perf && view === 'stage';
    const vx = stv ? inp.mx : fx * inp.mz + rx * inp.mx, vz = stv ? -inp.mz : fz * inp.mz + rz * inp.mx;
    const mv = Math.hypot(vx, vz) > 0.05;
    if (mv && P.sit) standUp();
    if (mv && P.ground) P.ground = 0;
    if (act && P.ground) P.ground = 0;
    P.moving = mv && !P.sit;
    if (emote.pose && (P.moving || P.y > 0.05 || onSwing() || P.ground || act || P.bike != null || P.swim || P.fly || perf)) emote.stop(); // 이모트는 움직이면 멈춤
    emote.update(dt); party.update(dt);
    /* 박수 이모트: 손이 맞닿는 0.26초마다 짝(아바타 'clap' 동작과 같은 박자) */
    if (emote.pose === 'emo:cry') { P.eSob = (P.eSob || 0.6) - dt; if (P.eSob <= 0) { P.eSob = 1.1; sound.sob(P.x, P.y + groundAt(P.x, P.z) + 1.3, P.z); } } else P.eSob = 0;
    if (emote.pose === 'emo:clap') { P.eClap = (P.eClap || 0) + dt; if (P.eClap >= 0.26) { P.eClap -= 0.26; sound.clap(P.x, P.y + groundAt(P.x, P.z) + 1.2, P.z); } } else P.eClap = 0;
    if (mv && P.petCat) stopPet();
    if (P.petCat) { // 쓰다듬기: 고양이 앞 0.75m 로 다가가 고양이를 본다
      const c = P.petCat.pos, dx = c.x - P.x, dz = c.z - P.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, dt * 5);
      P.x += (dx / d) * (d - 0.75) * k; P.z += (dz / d) * (d - 0.75) * k;
      P.ry += wrap(Math.atan2(dx, dz) - P.ry) * k;
      if (P.petT <= 0 || !P.petCat.petting) { P.petCat = null; P.petT = 0; }
    }
    if (P.moving) {
      const s = SPEED * (act ? act.speed() : 1.56) * (P.flyMode ? 2 : P.swim ? 0.55 : P.inWater ? 0.6 : 1);
      P.x += vx * s * dt; P.z += vz * s * dt;
    }
    // 마인크래프트처럼 몸은 늘 마우스가 보는 쪽(경기가 정한 방향이 있으면 그쪽)
    const face = act && act.face();
    if (P.bike != null) { // 자전거 물리(bikes.js), 카메라는 자전거가 도는 만큼 같이 돌고 달리면 천천히 뒤로 맞춘다
      const dRy = bikes.ride(dt, P, bkMz, bkMx, map.surface(P.x, P.z) !== 'grass'); camYaw += dRy;
      if (!inp.yaw) camYaw += wrap(P.ry - camYaw) * Math.min(1, dt * 1.2) * Math.min(1, bikes.speed / 4);
    } else if (P.bump != null) { // 범퍼카: W/S 가속·후진, A/D 핸들, 카메라는 차가 도는 만큼 같이
      const r = amuse.bumper.drive(dt, bkMz, -bkMx, sound); if (r) { camYaw += wrap(r.ry - P.ry); P.x = r.x; P.z = r.z; P.ry = r.ry; P.y = 0; P.vy = 0; if (r.hit > 1.5) juice.shake(Math.min(0.45, r.hit / 10)); }
    } else if (P.back != null) { // 뒷자리: 자전거를 그대로 따라간다
      const b = bikes.list[P.back], dRy = wrap(b.ry - P.ry); P.x = b.x; P.z = b.z; P.ry = b.ry; P.y = 0; P.vy = 0; camYaw += dRy;
    } else if (!P.sit && !P.ground) {
      if (face != null && view !== 'first') P.ry += wrap(face - P.ry) * Math.min(1, dt * 14);
      else P.ry += wrap(camYaw - P.ry) * Math.min(1, dt * (view === 'first' ? 60 : 18));
    }
    const g0 = feetGround(prevX, prevZ), feet = g0 + P.y; curFeet = feet;
    if (P.flyMode && P.y > 2.5) { P.x = Math.max(CITY_WALK.x0, Math.min(CITY_WALK.x1, P.x)); P.z = Math.max(CITY_WALK.z0, Math.min(CITY_WALK.z1, P.z)); } // 높이 날면 부딪히지 않는다
    else if (!P.sit && P.back == null) {
      const bx = P.x, bz = P.z;
      collide(act); fountainEdge(); pondEdge(); stageEdge(prevX, prevZ);
      if (P.bike != null) { const hit = bikes.bump(Math.hypot(P.x - bx, P.z - bz)); if (hit > 3) { sound.thud(P.x, groundAt(P.x, P.z) + 0.5, P.z); juice.shake(Math.min(0.6, hit / 18)); }
        if (hit > 5.5) { // 세게 박으면 자전거에서 튕겨 나가 빙글 돌다 떨어져 한동안 못 일어난다
          const ry = P.ry, side = Math.random() < 0.5 ? -1 : 1; getOffBike(); P.y = 0.6;
          flyOff({ vx: -Math.sin(ry) * hit * 0.32 + Math.cos(ry) * side * 1.6, vz: -Math.cos(ry) * hit * 0.32 - Math.sin(ry) * side * 1.6, vy: 4.2 + hit * 0.3, spin: 7 + hit * 0.4, stun: 3 + hit * 0.15 });
          juice.shake(0.9);
        } }
    }
    if (!P.fly && !P.flyMode && P.back == null && !onSwing() && !onRide() && P.y < 1.2) { // 달리는 차에 치이면 날아간다
      const hv = city.hitBy(P.x, P.z);
      if (hv) { if (P.bike != null) getOffBike(); P.sit = null; P.y = Math.max(P.y, 0.3); flyOff({ vx: hv.vx * 1.2, vz: hv.vz * 1.2, vy: 6.2, spin: 10, stun: 4 }); sound.thud(P.x, 1, P.z); juice.shake(1); }
    }
    if (perf) { const hw = CONCERT.w / 2 - 0.45, zb = CONCERT.z - CONCERT.d / 2 + 0.6, zf = CONCERT.z + CONCERT.d / 2 - 0.4; P.x = Math.max(CONCERT.x - hw, Math.min(CONCERT.x + hw, P.x)); P.z = Math.max(zb, Math.min(zf, P.z)); } // 무대 밖으로는 못 나감
    const g1 = feetGround(P.x, P.z);
    P.y = Math.max(0, feet - g1);
    if (P.flyMode) { P.vy = ((controls.held(' ') ? 1 : 0) - (controls.held('Shift') ? 1 : 0)) * 7; P.y = Math.min(80, Math.max(0, P.y + P.vy * dt)); } // 관리자 /fly: Space 위로, Shift 아래로
    else { P.vy -= GRAV * (act && act.grav ? act.grav() : 1) * dt; P.y = Math.max(0, P.y + P.vy * dt); if (P.y === 0) P.vy = Math.max(0, P.vy); }
    P.hitT = Math.max(0, P.hitT - dt);
    P.clapT = Math.max(0, P.clapT - dt); P.clapCd = Math.max(0, P.clapCd - dt);
    if (P.feedT > 0) { P.feedT = Math.max(0, P.feedT - dt); if (!P.fed && P.feedT < 0.35) { P.fed = true; const c = P.feedCat || cat.nearest(P.x, P.z); c.feed(P.x, P.z, Math.atan2(c.pos.x - P.x, c.pos.z - P.z)); } }
    P.petT = Math.max(0, P.petT - dt);
    if (P.eatT > 0) { P.eatT = Math.max(0, P.eatT - dt); const e = EAT_S - P.eatT; if (P.eatN < 1 && e > 0.38) { P.eatN++; if (P.eatCafe ? !P.eatCafe.bite() : !fruit.bite(P.eatId)) P.eatT = 0; } if (P.eatT <= 0 && P.eatCafe) { P.eatCafe.eatEnd(); P.eatCafe = false; } }
    if (fruit.heldBy(me.uid) && (act || P.swim)) tossEnd(true);
    if (P.chg != null) { P.chg += dt; if (P.chg >= TOSS_TAP) { ui.gauge.hidden = false; ui.fill.style.width = Math.min(100, ((P.chg - TOSS_TAP) / (TOSS_FULL - TOSS_TAP)) * 100) + '%'; } }
    if (act && carrying() >= 0) tossEnd(true); // 경기에 들어가면 그 자리에 내려놓는다
    if (P.fly) { // 날아가는 중
      P.fly.t += dt; P.fly.a += P.fly.spin * dt; P.x += P.fly.vx * dt; P.z += P.fly.vz * dt;
      const k = Math.exp(-0.15 * dt); P.fly.vx *= k; P.fly.vz *= k;
      if (P.fly.t > 0.2 && P.y <= 0.001) {
        sound.thud(P.x, groundAt(P.x, P.z), P.z); juice.shake(0.7);
        if (!P.fly.bounce && Math.hypot(P.fly.vx, P.fly.vz) > 2) { P.fly.bounce = 1; P.vy = 2.6; P.fly.vx *= 0.45; P.fly.vz *= 0.45; P.fly.t = 0.1; } // 한 번 튀었다가
        else { P.stunT = P.fly.stun; P.fly = null; P.ground = 2; P.vy = 0; net.presence(); } // 쿵 하고 누워 한동안 못 일어남(머리 위 별)
      }
    }
    const sw = swings.update(dt, swMz);
    if (onSwing()) { // 그네·흔들의자: 매단 자리에서 몸 위치를 정한다(중력·충돌 없이)
      if (sw.launch) { const v = sw.launch; mountTmp.set(P.x, P.y, P.z); swings.leave(); flyOff({ vx: v.vx * 1.5, vz: v.vz * 1.5, vy: v.vy * 1.35, spin: (v.spin ?? -4) * 1.4, stun: 4.5 }); net.presence(); }
      else { swings.mountOf(P.sit, mountTmp); P.x = mountTmp.x; P.z = mountTmp.z; P.y = mountTmp.y - groundAt(P.x, P.z); P.vy = 0; }
    }
    { const now = Date.now(), rl = onRide() ? [{ sit: P.sit, ra: P.rideAt }] : []; for (const r of net.remote.values()) if (r.ra && r.sit) rl.push({ sit: r.sit, ra: r.ra }); amuse.setRiders(rl, now); } // 놀이기구 세션(탄 사람들 중 가장 먼저 탄 시각)
    if (onRide()) { // 놀이기구: 자리 위치·방향을 그대로 따른다. 운행이 끝나면 내려 준다. 같은 자리를 먼저(uid 작은 쪽) 잡은 사람이 있으면 다른 자리로
      const now = Date.now();
      if (amuse.done(P.sit, now, P.rideAt)) rideExit();
      else {
        for (const [u, r] of net.remote) if (r.sit === P.sit && u < me.uid) { const s0 = P.sit, e0 = amuse.exit(s0); P.sit = null; if (e0) { P.x = e0.x; P.z = e0.z; } if (!(amuse.station(P.x, P.z) && boardRide() && P.sit)) { P.sit = s0; rideExit(); } break; }
        if (P.sit) { amuse.mountOf(P.sit, now, rPos, rQuat, rEye); P.x = rPos.x; P.z = rPos.z; P.y = rPos.y - groundAt(P.x, P.z); P.vy = 0; rEul.setFromQuaternion(rQuat); P.ry = rEul.y; }
      }
    }
    const gy = groundAt(P.x, P.z);
    wetStep(dt, gy);

    // 내 캐릭터
    mine.g.position.set(P.x, P.y + gy + (P.swim ? Math.sin(t * 2.2) * 0.04 : 0), P.z); mine.g.rotation.y = P.ry;
    tilt(mine.g, onSwing() ? swings.rigOf(P.sit).th : P.fly ? P.fly.a : 0, !!P.fly, P.ry);
    rideFeel(dt); // 놀이기구 실감: 속도·g 로 바람 소리·흔들림·머리 쏠림·FOV·블랙아웃
    if (onRide()) { mine.g.position.copy(rPos); mine.g.quaternion.copy(rQuat); } else if (P.bike == null && P.back == null && mine.g.rotation.z) mine.g.rotation.z = 0;
    if (P.bump != null) { mine.g.position.y += 0.38; mine.g.position.x -= Math.sin(P.ry) * 0.35; mine.g.position.z -= Math.cos(P.ry) * 0.35; }
    if (P.bike != null) { mine.g.position.x += Math.sin(P.ry) * RIDER_Z; mine.g.position.z += Math.cos(P.ry) * RIDER_Z; mine.g.position.y += SEAT_Y; mine.g.rotation.z = bikes.leanA; }
    if (P.back != null) { mine.g.position.x += Math.sin(P.ry) * PASS_Z; mine.g.position.z += Math.cos(P.ry) * PASS_Z; mine.g.position.y += PASS_Y; mine.g.rotation.z = bikes.list[P.back]?.ln || 0; }
    map.swimmers.length = 0; if (P.swim) map.swimmers.push({ x: P.x, z: P.z });
    for (const [uid, o] of others) if (net.remote.get(uid)?.pose === 'swim') map.swimmers.push({ x: o.x, z: o.z });
    mine.update(dt, { moving: P.moving, sit: !!P.sit || P.bike != null || P.back != null || P.bump != null, crank: bikes.crank, y: P.y, hit: P.hitT > 0 ? 1 - P.hitT / HIT_S : 0, level: net.level, pose: myPose(act), hand: act ? act.hand() : 1, swing: act ? act.swing() : 0, pitch: camPitch, wet: P.wet, shake: P.shake, heat: P.heat, cold: P.cold, foam: P.foam });
    mine.g.visible = view !== 'first' || ovCam.on;
    hands.setGear(mine.gearKind || null, mine.gearColor || null);
    hands.setTurn(table.myTurn3d());
    hands.update(dt, { swollen: mine.swollenHand, visible: view === 'first' && !ovCam.on && !arcade?.firstPerson(), pose: myPose(act) || '', moving: P.moving, air: P.y > 0.02, hit: P.hitT > 0 ? 1 - P.hitT / HIT_S : 0, sit: !!P.sit || P.ground > 0, recoil: juice.recoil });

    pf.mark('me');
    // 다른 사람들
    for (const [uid, r] of net.remote) {
      let o = others.get(uid);
      if (!o) {
        const av = makeAvatar({ name: r.name, handle: r.handle, seed: uid, look: r.look });
        scene.add(av.g); tags.appendChild(av.label);
        o = { av, x: r.x, z: r.z, y: r.y || 0, ry: r.ry, hitSeen: r.hit, hitT: 0, name: r.name, look: r.look };
        others.set(uid, o);
      }
      if (o.name !== r.name) { o.av.setName(r.name, r.handle); o.name = r.name; }
      if (o.look !== r.look) { o.look = r.look; o.av.setLook(r.look); }
      // P2P·릴레이로 받는 사람은 받은 샘플 사이를 조금 늦게 이어 그리고(net.sample), 접속 표시로만 받는 사람은 걷듯이 따라간다
      const smp = r.p2p ? net.sample(r, Date.now(), smpTmp) : null;
      const tx = smp ? smp.x : r.x, tz = smp ? smp.z : r.z, gap = Math.hypot(tx - o.x, tz - o.z);
      if (gap > 30) { o.x = tx; o.z = tz; }
      else if (smp) { const k = gap > 3 ? Math.min(1, dt * 8) : 1; o.x += (tx - o.x) * k; o.z += (tz - o.z) * k; }
      else if (gap > 0.01) { const st = Math.min(gap, Math.max(4, gap * 1.5) * dt); o.x += ((tx - o.x) / gap) * st; o.z += ((tz - o.z) / gap) * st; }
      o.y += ((smp ? smp.y : r.y || 0) - o.y) * Math.min(1, dt * (smp ? 30 : 15));
      o.ry += wrap((smp ? smp.ry : r.ry) - o.ry) * Math.min(1, dt * (smp ? 25 : 12));
      if (r.hit !== o.hitSeen) { o.hitSeen = r.hit; o.hitT = HIT_S; }
      o.hitT = Math.max(0, o.hitT - dt);
      const moving = r.p2p ? r.moving : Math.hypot(r.x - o.x, r.z - o.z) > 0.15;
      const og = groundAt(o.x, o.z);
      if (swings.isSwing(r.sit)) { swings.mountOf(r.sit, mountTmp); o.x = mountTmp.x; o.z = mountTmp.z; o.y = mountTmp.y - og; }
      const oRide = amuse.isRide(r.sit) && amuse.mountOf(r.sit, Date.now(), mountTmp, rq2);
      if (oRide) { o.x = mountTmp.x; o.z = mountTmp.z; o.y = mountTmp.y - og; }
      o.av.g.position.set(o.x, o.y + og, o.z); o.av.g.rotation.y = o.ry;
      tilt(o.av.g, swings.isSwing(r.sit) ? swings.rigOf(r.sit).th : r.pose === 'fly' ? (o.sa = (o.sa ?? 0) + wrap((r.sa || 0) - (o.sa ?? 0)) * Math.min(1, dt * 14)) : 0, r.pose === 'fly', o.ry);
      if (oRide) { o.av.g.position.copy(mountTmp); o.av.g.quaternion.copy(rq2); }
      if (r.bp != null && bikes.list[r.bp]) { const b = bikes.list[r.bp]; o.x = b.x; o.z = b.z; o.ry = b.ry; o.y = 0; o.av.g.position.set(b.x + Math.sin(b.ry) * PASS_Z, og + PASS_Y, b.z + Math.cos(b.ry) * PASS_Z); o.av.g.rotation.y = b.ry; o.av.g.rotation.z = b.ln || 0; } else if (oRide) { /* 놀이기구: 위에서 정함 */ } else if (r.bu) { o.av.g.position.y += 0.38; o.av.g.position.x -= Math.sin(o.ry) * 0.35; o.av.g.position.z -= Math.cos(o.ry) * 0.35; } else if (r.bk != null) { o.av.g.position.x += Math.sin(o.ry) * RIDER_Z; o.av.g.position.z += Math.cos(o.ry) * RIDER_Z; o.av.g.position.y += SEAT_Y; o.av.g.rotation.z = r.ln || 0; bkRiders.set(r.bk, { x: o.x, z: o.z, ry: o.ry, crank: r.bc || 0, lean: r.ln || 0, uid }); } else if (o.av.g.rotation.z) o.av.g.rotation.z = 0;
      o.av.update(dt, { moving: moving && r.bk == null && !r.bu, sit: !!r.sit || r.bk != null || r.bp != null || !!r.bu, crank: r.bc || 0, y: o.y, hit: o.hitT > 0 ? 1 - o.hitT / HIT_S : 0, level: Math.max(r.lvl || 0, r.heard || 0), pose: r.pose, hand: r.hand, swing: r.swing, pitch: r.pitch || 0, wet: r.wet || 0, shake: r.shake || 0, heat: r.hs ? r.hs[0] : 0, cold: r.hs ? r.hs[1] : 0, foam: r.hs ? r.hs[2] : 0 }); o.sw = !!(r.hs && r.hs[3]);
      wetFx(o.av, o.x, o.y + og, o.z, r.wet || 0, r.shake || 0, og, dt);
      if (r.pose === 'emo:cry' && !r.iv && Math.hypot(o.x - P.x, o.z - P.z) < 20) { o.eSob = (o.eSob || 0.6) - dt; if (o.eSob <= 0) { o.eSob = 1.1; sound.sob(o.x, o.y + og + 1.3, o.z); } } else o.eSob = 0;
      if (r.pose === 'emo:clap' && !r.iv && Math.hypot(o.x - P.x, o.z - P.z) < 20) { o.eClap = (o.eClap || 0) + dt; if (o.eClap >= 0.26) { o.eClap -= 0.26; sound.clap(o.x, o.y + og + 1.2, o.z); } } else o.eClap = 0;
      o.av.g.visible = !r.iv; // 관리자 /invisible
    }
    for (const [uid, o] of others) if (!net.remote.has(uid)) { o.av.dispose(); others.delete(uid); amuse.bumper.setRemote(uid, null); }
    for (const [uid, r] of net.remote) amuse.bumper.setRemote(uid, r.bu || null); // 범퍼카: 남이 탄 차
    bikes.update(dt, bkRiders, P.bike != null ? { x: P.x, z: P.z, ry: P.ry, crank: bikes.crank, lean: bikes.leanA, steer: bikes.steerOf(), uid: me.uid } : null, camera.position.x, camera.position.z); bkRiders.clear();
    bikeSound(dt);
    bots.update(dt);
    pf.mark('people');

    // 카메라
    const camView = view; // 경기 중에도 앞면 가능(천장 카메라는 back 일 때만)
    ov = (ov && act.overhead()) || (!act && table.overhead()); // 오목은 책상 위 윗뷰
    if (ov) { // 고정 카메라: 부드럽게 따라간다(원작 k = 1 - e^-6dt)
      const k = ovCam.on ? 1 - Math.exp(-6 * dt) : 1; ovCam.on = true;
      ovCam.p.lerp(v3.set(...ov.pos), k); ovCam.l.lerp(v3.set(...ov.look), k);
      camera.position.copy(ovCam.p);
      if (ov.up) camera.up.set(...ov.up); else camera.up.set(0, 1, 0);
      camera.lookAt(ovCam.l);
      if (camera.fov !== ov.fov) { camera.fov = ov.fov; camera.updateProjectionMatrix(); }
    } else if (ovCam.on) { ovCam.on = false; camera.up.set(0, 1, 0); resize(); }
    if (ov && !act && controls.I.locked) controls.unlock(); // 오목 윗뷰는 마우스 자리로 조준
    if (ov) { /* 위에서 정함 */ }
    else if (camView === 'stage') { // 공연 정면 뷰: 객석 쪽 멀리(평소 앞 시점의 두 배쯤)에서 나를 정면으로
      const hy = feetGround(P.x, P.z) + P.y * 0.5 + 1.35, k = Math.min(1, dt * 3);
      stCam.x += (CONCERT.x + (P.x - CONCERT.x) * 0.6 - stCam.x) * (stCam.on ? k : 1); stCam.on = true;
      camera.position.set(stCam.x, CONCERT.h + 2.05, SPOT.z + 8.5);
      camera.lookAt(P.x, hy, P.z);
    }
    else if (camView === 'back' || camView === 'front') {
      const sgn = camView === 'front' ? -1 : 1;
      let elev = Math.max(-0.35, Math.min(1.25, 0.22 - camPitch * sgn));
      if (act) elev = Math.max(elev, 0.45); // 경기 중에는 머리 너머로 상대가 보이게
      const gOff = P.petCat ? -0.5 : P.ground === 1 ? -0.6 : P.ground === 2 ? -1.0 : 0;
      const tx = P.x, ty = HEAD_Y + gy + P.y * (P.fly ? 1 : 0.6) + (P.sit ? 0.25 : P.bump != null ? 0.45 : P.bike != null ? 0.55 : P.back != null ? 0.37 : 0) + gOff, tz = P.z;
      let want = camView === 'front' ? 4.5 : 5.6;
      const bowl = (x, y, z) => { const r = Math.hypot(x - map.fountain.x, z - map.fountain.z); return r < 2.35 && y > 1.7 && y < 2.9 || r < 1.4 && y < 4.3; }, eye = (w) => [tx - sgn * fx * Math.cos(elev) * w, ty + Math.sin(elev) * w, tz - sgn * fz * Math.cos(elev) * w]; // 분수 접시 속으로 들어가면 화면 아래가 돌로 가려진다
      if (!act) while (want > 1.8 && bowl(...eye(want))) want -= 0.2;
      if (!act) while (want > 1.8 && inLeaves(tx - sgn * fx * Math.cos(elev) * want, ty + Math.sin(elev) * want, tz - sgn * fz * Math.cos(elev) * want)) want -= 0.4;
      camDist = want < camDist ? want : camDist + (want - camDist) * Math.min(1, dt * 3);
      let dist = camDist;
      if (act && act.cam) { // 경기 중에는 카메라도 코트 안에: 거리만 줄이고 내려다보는 각도는 그대로(뒤로 가도 시점이 기울지 않게)
        const F = act.cam, m = 0.35, dx = -sgn * fx, dz = -sgn * fz;
        let h = 99;
        if (dx < -1e-4) h = Math.min(h, (tx - (F.x0 + m)) / -dx); else if (dx > 1e-4) h = Math.min(h, (F.x1 - m - tx) / dx);
        if (dz < -1e-4) h = Math.min(h, (tz - (F.z0 + m)) / -dz); else if (dz > 1e-4) h = Math.min(h, (F.z1 - m - tz) / dz);
        dist = Math.min(dist, Math.max(0.9, h / Math.max(0.2, Math.cos(elev))));
      }
      dist = Math.min(dist, camLimit(tx, tz, -sgn * fx, -sgn * fz) / Math.max(0.2, Math.cos(elev)));
      const AB = aq.camBox(tx, tz) || studio.camBox(tx, tz) || rest.camBox(tx, tz) || houses.reduce((a, h) => a || h.camBox(tx, tz), null), ABc = AB?.ceil ?? aq.ceil;
      if (AB) { // 아쿠아리움 안: 카메라가 벽·수조·천장을 뚫지 않게
        const dx = -sgn * fx, dz = -sgn * fz; let h = 99;
        if (dx < -1e-4) h = Math.min(h, (tx - AB.x0) / -dx); else if (dx > 1e-4) h = Math.min(h, (AB.x1 - tx) / dx);
        if (dz < -1e-4) h = Math.min(h, (tz - AB.z0) / -dz); else if (dz > 1e-4) h = Math.min(h, (AB.z1 - tz) / dz);
        dist = Math.min(dist, Math.max(0.6, h / Math.max(0.2, Math.cos(elev))));
        if (elev > 0.05) dist = Math.min(dist, Math.max(0.6, (ABc - ty) / Math.sin(elev)));
      }
      camera.position.set(tx - sgn * fx * Math.cos(elev) * dist, ty + Math.sin(elev) * dist, tz - sgn * fz * Math.cos(elev) * dist);
      if (camera.position.y < 0.4) camera.position.y = 0.4;
      if (act && act.cam) { // 경기 중에는 카메라도 코트 안에
        const F = act.cam, m = 0.35;
        camera.position.x = Math.max(F.x0 + m, Math.min(F.x1 - m, camera.position.x));
        camera.position.z = Math.max(F.z0 + m, Math.min(F.z1 - m, camera.position.z));
      }
      if (AB) { camera.position.x = Math.max(AB.x0, Math.min(AB.x1, camera.position.x)); camera.position.z = Math.max(AB.z0, Math.min(AB.z1, camera.position.z)); camera.position.y = Math.min(ABc, camera.position.y); }
      camera.lookAt(tx, ty, tz); // 3인칭(뒤·앞): 머리를 가운데 두고 머리 둘레로 돈다
    } else {
      if (onSwing()) { swings.eyeOf(P.sit, mountTmp); camera.position.copy(mountTmp); camera.lookAt(mountTmp.x + Math.sin(camYaw) * Math.cos(camPitch), mountTmp.y + Math.sin(camPitch), mountTmp.z + Math.cos(camYaw) * Math.cos(camPitch)); }
      else if (onRide()) { // 놀이기구 1인칭: 자리 방향(뒤집혀도) 기준으로 둘러본다
        camera.position.copy(rEye).add(RF.head); rEul.set(camPitch, camYaw - (P.rideYaw ?? camYaw) + Math.PI, 0, 'YXZ');
        camera.quaternion.copy(rQuat).multiply(rq2.setFromEuler(rEul)); rEul.set(0, 0, 0, 'YXZ'); camera.rotateZ(RF.roll);
      }
      else {
      const ey = 1.55 + gy + P.y + (P.sit ? 0.25 : P.bump != null ? 0.45 : P.bike != null ? 0.62 : P.back != null ? 0.44 : 0) + (P.petCat ? -0.4 : P.ground === 1 ? -0.7 : P.ground === 2 ? -1.3 : 0) + (P.moving ? Math.abs(Math.sin(t * 10)) * 0.05 : 0);
      const back = P.ground === 2 ? -1.25 : P.petCat ? -0.55 : P.bike != null ? RIDER_Z + 0.2 : P.back != null ? PASS_Z + 0.2 : 0.25; // 누우면 눈은 머리(몸 뒤쪽)에, 자전거면 안장 위
      const by = P.ground === 2 || P.bike != null || P.back != null || P.petCat ? P.ry : camYaw; // 쓰다듬을 땐 고양이 반대쪽으로 물러남
      camera.position.set(P.x + Math.sin(by) * back, ey, P.z + Math.cos(by) * back);
      camera.lookAt(camera.position.x + Math.sin(camYaw) * Math.cos(camPitch), ey + Math.sin(camPitch), camera.position.z + Math.cos(camYaw) * Math.cos(camPitch));
      }
    }
    if (bonkT > 0) { bonkT = Math.max(0, bonkT - dt); camera.rotateZ(Math.sin(bonkT * 70) * 0.05 * bonkT / 0.35); }
    juice.apply(camera, rdt);

    const people = [{ x: P.x, z: P.z }, ...[...others.values()].map((o) => ({ x: o.x, z: o.z }))];
    pf.mark('cam');
    map.update(t, dt, people); pf.mark('map');
    // 책상 3D 게임: 시작하면 1인칭으로 책상 가운데를 보고, 끝나면 이전 시점으로
    const t3on = in3d() || !!easels?.drawing();
    if (t3on && !t3view) { t3view = { view }; view = 'first'; camYaw = P.ry; camPitch = in3d() ? table.pitch3d() : -0.04; document.documentElement.dataset.view = view; }
    else if (!t3on && t3view) { view = t3view.view; t3view = null; document.documentElement.dataset.view = view; }
    document.documentElement.classList.toggle('aim3d', t3on && controls.I.locked);
    if (P.dealT > 0) { P.dealT -= dt; if (P.dealT <= 0) net.presence(); }
    table.update(dt);
    const t3hv = table.hover(t3on && !controls.I.touch ? aimNdc() : null); canvas.style.cursor = t3hv && !controls.I.locked ? 'pointer' : '';
    pf.mark('table'); cat.update(t, dt, P.x, P.z);
    water.update(dt, camera); pf.mark('cat');
    city.update(t, dt); pf.mark('city'); street.update(t, dt, camera); pf.mark('street');
    aq.update(t, dt, people, camera.position, P); pf.mark('aq'); studio.showNear(camera.position.x, camera.position.z); rest.showNear(camera.position.x, camera.position.z); if (P.sit !== restSit) { restSit = P.sit; rest.onSit(P.sit); if (P.sit?.startsWith('rs:')) camPitch = Math.min(camPitch, -0.35); } rest.update(dt); for (const h of houses) { h.showNear(camera.position.x, camera.position.z); h.update?.(t, dt, P); } { const ins = indoorAt(P.x, P.z); indoor.intensity = ins ? NOW.lamp * 1.6 : 0; look.inside = ins || houses[0].inside?.(P.x, P.z) || spa.inside?.(P.x, P.z) || false; } sound.shower(spa.showerLevel); spaStep(dt); /* 사우나: 물소리·옷·샤워·방 열기/냉기·출구 */ pf.mark('houses'); amuse.tick(t, dt, P, camera.position, P.sit, camera); pf.mark('amuse'); easels?.update(dt); flor?.update(dt); arcade?.update(dt); if (cafe) { if (P.sit !== cafeSit) { cafeSit = P.sit; cafe.onSit(P.sit); if (cafe.hasTray() && P.sit?.startsWith('cf:')) camPitch = -0.6; } /* 카페 테이블에 앉으면 트레이 쪽으로 고개 */ cafe.update(dt, view === 'first'); } sound.setAquarium(aq.zoneK()); pf.mark('shops');
    streamT -= dt;
    if (streamT <= 0) { // 0.25초마다: 칸 스트리밍·먼 차 숨기기, 하 단계는 2초마다 새로 생긴 메시를 Lambert 로
      streamT = 0.25; const cx = camera.position.x, cz = camera.position.z;
      streamer.update(cx, cz);
      if (Q.view) for (const c of city.cars) c.g.visible = Math.hypot(c.g.position.x - cx, c.g.position.z - cz) < Q.view + 6;
      if (Q.lambert && (lambT += 0.25) >= 2) { lambT = 0; lambertize(scene); }
    } critters.update(t, dt, camera, view === 'first'); fruit.update(dt, t);
    { const inZ = concert.zone(P.x, P.z), fv = concert.farVol(P.x, P.z);
      const myZ = spa.zone(P.x, P.z);
      const lib = houses[1], myLib = lib.inside(P.x, P.z);
      net.mixAudio(P.x, P.z, (uid, r, d) => { const oz = myZ && Number.isFinite(r.x) ? spa.zone(r.x, r.z) : null; if (myZ && oz && myZ !== oz) return 0; /* 남탕·여탕: 서로 목소리 안 들림 */ if (party && party.isMember(uid)) return 1; if (myLib || (Number.isFinite(r.x) && lib.inside(r.x, r.z))) return Math.max(0, Math.min(1, 1.25 - d / 2.8)); /* 도서관: 아주 가까이(약 3m)서만 들림, 파티원은 예외 */ return (r.cc ? fv : inZ ? Math.max(0, Math.min(1, 1.15 - d / 24)) * 0.3 : null); });
      // 목소리 우선: 가까이서 누가 말하거나 내가 말하면 효과음·BGM 을 잠깐 줄인다(sound.duck)
      let talk = 0; for (const [uid, r] of net.remote) { if (!r.heard) continue; if (myZ) { const oz = spa.zone(r.x, r.z); if (oz && oz !== myZ) continue; } const d = Math.hypot(r.x - P.x, r.z - P.z), v = party && party.isMember(uid) ? 1 : Math.max(0, Math.min(1, 1.15 - d / 24)); talk = Math.max(talk, r.heard * v); }
      const self = net.micOn && !concert.performing ? net.level : 0, dk = (x) => Math.max(0, Math.min(1, (x - 0.06) * 2.2));
      sound.duck(Math.max(dk(talk), dk(self)), dk(self) > dk(talk)); }
    if (radios) radios.update(dt, P, camera.position);
    homePad.update(dt, t, P, !P.sit && !act && !perf && !P.ground && !P.fly && !P.flyMode && P.bike == null && P.back == null && P.y < 0.2 && !panel.isOpen && !chat.open);
    sound.setBgmNear(Math.max(concert.bgmK(P.x, P.z), aq.zoneK() * 0.6, radios ? radios.bgmK() * 0.9 : 0));
    concert.stageView = perf && view === 'stage'; if (!concert.stageView) stCam.on = false;
    concert.update(dt, perf && !controls.I.touch ? aimNdc() : perf ? { x: 0, y: 0 } : null);
    // 소리: 듣는 위치, 발소리, 차
    sound.listen(camera);
    footsteps(t);
    carSounds(t, dt);

    // 시간·밤낮(daytime.js): 하늘·빛·가스등·창·차 불빛
    const N = dayTick();
    look.setTime(N.h);
    if (Math.abs((envK ?? -1) - N.night) > 0.03) { envK = N.night; envScale(scene, Q.skyEnv ? 1 : 1 - N.night * 0.8); post?.setNight(N.night); windowsLit(N.lamp); city.carNight(N.lamp); }
    map.night(N, P.x, P.z, t); flood.night(N, P.x, P.z, t);
    look.follow(P.x + fx * 6, P.z + fz * 6);
    look.sky(camera);
    if (minimap.on) {
      camera.getWorldDirection(mmDir);
      const ppl = [];
      for (const [uid, o] of others) { const r = net.remote.get(uid); if (r && !r.iv) ppl.push({ uid, x: o.x, z: o.z, look: r.look, name: r.name || 'Guest', party: !!party?.isMember(uid) }); }
      for (const b of bots.list) ppl.push({ uid: 'bot', x: b.x, z: b.z, look: null, name: b.name || '' });
      minimap.update(performance.now(), { uid: me.uid, x: P.x, z: P.z, look: me.look, name: me.name }, mmDir.x, mmDir.z, ppl);
    }

    // 미니게임
    let padHint = null;
    pf.mark('world');
    for (const a of arenas) { const h = a.update(dt); if (h && !padHint) padHint = h; }
    const now2 = active();
    paintT -= dt;
    if (paintT <= 0) {
      paintT = 0.2;
      let html = now2 ? now2.scoreHtml() : null;
      if (!html) for (const a of arenas) { html = a.scoreHtml(); if (html) break; }
      ui.score.hidden = !html; if (html && ui.score.innerHTML !== html) { const nb = (html.match(/<b>[^<]*<\/b>/g) || []).join(); if (ui.score.dataset.nb && ui.score.dataset.nb !== nb) { ui.score.classList.remove('pop'); void ui.score.offsetWidth; ui.score.classList.add('pop'); } ui.score.dataset.nb = nb; ui.score.innerHTML = html; } // 숫자가 바뀌면(득점) 번쩍
    }

    camera.updateMatrixWorld(); // 이름표 투영용(장면 전체 행렬은 렌더러가 그릴 때 한 번만)
    placeTag(mine, P.x, P.y + gy + (P.sit ? 0.25 : P.bike != null ? 0.65 : P.back != null ? 0.47 : 0), P.z, view !== 'first' && !now2);
    for (const [uid, o] of others) placeTag(o.av, o.x, o.y + groundAt(o.x, o.z) + (net.remote.get(uid)?.sit ? 0.25 : net.remote.get(uid)?.bk != null ? 0.65 : net.remote.get(uid)?.bp != null ? 0.47 : 0), o.z, !net.remote.get(uid)?.iv);
    bubbles.update((uid) => { // 말풍선: 머리 가운데
      if (uid === me.uid) return { head: mine.head.getWorldPosition(bubV), show: view !== 'first' };
      if (uid === 'aq-staff') return { head: aq.staffHead(bubV), show: aq.room.visible };
      if (uid === 'rs-waiter') return { head: rest.waiterHead(bubV), show: rest.waiterShown() };
      if (uid === 'cf-staff') return { head: cafe.staffHead(bubV), show: cafe.staffShown() };
      if (uid === 'fl-staff') return { head: flShop.staffHead(bubV), show: flShop.staffShown() };
      if (uid === 'sp-staff') return { head: spa.staffHead(bubV), show: spa.staffShown() };
      if (uid === 'ar-staff') return { head: arShop.staffHead(bubV), show: arShop.staffShown() };
      if (uid === 'po-off') return { head: poShop.staffHead(bubV), show: poShop.staffShown() };
      if (uid === 'po-pris') return { head: poShop.prisHead(bubV), show: poShop.staffShown() };
      if (uid === 'sn-staff') return { head: spa.clerkHead(bubV), show: spa.staffShown() };
      const o = others.get(uid); return o && !net.remote.get(uid)?.iv ? { head: o.av.head.getWorldPosition(bubV), show: o.av.g.visible } : null;
    });

    // 안내: 경기 > 발판 > 벤치. 모바일은 버튼 글자가 바뀐다
    const seat = !P.sit && !now2 && nearSeat();
    const heldFruit = fruit.heldBy(me.uid), fruitNear = !heldFruit && carrying() < 0 && fruit.canPick(P.x, P.z, P.ry);
    let tip = '';
    const micOk = !now2 && concert.canMic(P.x, P.z, P.y), clapOk = !now2 && !perf && concert.zone(P.x, P.z);
    boards.update(dt, !now2 && !perf && !P.sit && !in3d() ? (controls.I.touch ? { x: 0, y: 0 } : aimNdc()) : null, P.x, P.z);
    const chalkAim = boards.held >= 0 && boards.aim === 'board';
    de.classList.toggle('chalkaim', chalkAim || boards.aim === 'chalk' || boards.aim === 'eraser'); if (chalkAim) de.style.setProperty('--xc', boards.color()); else de.style.removeProperty('--xc');
    const ntK = !now2 && !P.sit ? notice.target(P.x, P.z, P.ry) : null;
    const aqT = !now2 && !P.sit && !perf ? aq.target(P.x, P.z, P.ry) : null;
    const rdT = !now2 && !perf && radios ? radios.target(P) : null;
    const cfT = !now2 && !perf && cafe && P.bike == null ? cafe.target() : null;
    const flT = !now2 && !perf && flor && P.bike == null && flor.canChoose() ? flor.target() : null;
    const spT = !now2 && !perf && P.bike == null ? spa.target(spaRay(), P) : null;
    const arT = !now2 && !perf && arcade ? arcade.target() : null, poT = !now2 && !perf && police && !arT ? police.target() : null;
    const bkT = !now2 && !perf && P.bike == null && (!fruit.heldBy(me.uid) || fruit.heldBy(me.uid).kind.startsWith('bk:')) && houses[1].shelf(spaRay(), P);
    if (now2) tip = controls.I.touch ? '' : now2.hint();
    else if (perf) tip = '';
    else if (padHint) tip = padHint;
    else if (micOk) tip = controls.I.touch ? '' : 'Click  Mic';
    else if (boards.held >= 0) tip = controls.I.touch ? '' : 'Hold click  Draw   Shift  Put down';
    else if (boards.aim === 'eraser' && !P.sit) tip = controls.I.touch ? '' : 'Click  Erase all';
    else if (boards.aim === 'chalk' && !P.sit) tip = controls.I.touch ? '' : 'Click  Pick up';
    else if (arT) tip = controls.I.touch ? '' : arcade.hint(arT);
    else if (poT) tip = controls.I.touch ? '' : police.hint();
    else if (cfT) tip = controls.I.touch ? '' : cafe.hint(cfT);
    else if (bowl && bowl.hint() != null) tip = controls.I.touch ? '' : bowl.hint();
    else if (flT) tip = flor.hint(flT);
    else if (spT) tip = controls.I.touch ? '' : spa.hint(spT);
    else if (bkT) tip = controls.I.touch ? '' : 'Click  책 고르기';
    else if (flor && flor.canOrder()) tip = controls.I.touch ? '' : 'Shift  계산하기';
    else if (!now2 && cafe && cafe.canOrder()) tip = controls.I.touch ? '' : 'Shift  Order';
    else if (!now2 && cafe && cafe.canEat()) tip = controls.I.touch ? '' : cafe.eating() ? 'Shift  Bite   Space  Stand up' : 'Shift  Eat   Space  Stand up';
    else if (!now2 && !perf && rest.hint()) tip = controls.I.touch ? '' : rest.hint();
    else if (rdT) tip = controls.I.touch ? '' : radios.hint(rdT);
    else if (ntK) tip = controls.I.touch ? '' : notice.hint(ntK);
    else if (aqT) tip = controls.I.touch ? '' : aq.hint(aqT);
    else if (!now2 && !perf && P.bump != null) tip = controls.I.touch ? '' : 'W/S  Drive   A D  Steer   Shift  Get off';
    else if (!now2 && !perf && (onRide() || amuse.hint(P, fruit.heldBy(me.uid)))) tip = controls.I.touch ? '' : onRide() ? (amuse.canLeave(P.sit, Date.now(), P.rideAt) ? 'Shift  Get off' + (amuse.status(P.sit, Date.now()) ? '   ·   ' + amuse.status(P.sit, Date.now()) : '') : '') : amuse.hint(P, fruit.heldBy(me.uid));
    else if (!now2 && canFeed()) tip = controls.I.touch ? '' : 'Shift  Feed';
    else if (!now2 && !P.sit && cat.canPet(P.x, P.z, P.ry)) tip = controls.I.touch ? '' : 'Click  Pet';
    else if (!now2 && carrying() >= 0) tip = controls.I.touch ? '' : 'Click  Throw   Hold  Throw far';
    else if (!now2 && heldFruit) tip = controls.I.touch ? '' : heldFruit.kind.startsWith('bk:') ? 'Click  Read   Hold  Throw' : fruit.edible(heldFruit) ? 'Shift  Eat   Click  Throw' : 'Click  Throw   Hold  Throw far';
    else if (!now2 && !P.sit && fruitNear) tip = controls.I.touch ? '' : 'Click  Pick up';
    else if (!now2 && !P.sit && critters.tryPick(P.x, P.z, P.ry) >= 0) tip = controls.I.touch ? '' : 'Click  Pick up';
    else if (!now2 && P.stunT > 0) tip = '';
    else if (!now2 && P.ground) tip = controls.I.touch ? '' : P.ground === 1 ? 'Shift  Lie down   Space  Stand up' : 'Space  Stand up';
    else if (P.bike != null) tip = controls.I.touch ? '' : 'W  Pedal   S  Brake   A D  Steer   Shift  Get off';
    else if (P.back != null) tip = controls.I.touch ? '' : 'Shift  Get off';
    else if (backNear() && !bikeNear()) tip = controls.I.touch ? '' : 'Shift  Ride on back';
    else if (bikeNear()) tip = controls.I.touch ? '' : 'Shift  Ride';
    else if (seat || P.sit) tip = controls.I.touch || in3d() ? '' : P.sit ? (onSwing() ? 'W  Swing    Shift  Get off' : 'Shift  Stand up') : 'Shift  Sit';
    rideCountdown();
    // 콘서트 박수는 이모트(E) 박수·모바일 Clap 버튼
    hint.hidden = !tip; if (tip && hint.textContent !== tip) hint.textContent = tip;
    const feedOk = !now2 && canFeed();
    const petOk = !now2 && !P.sit && cat.canPet(P.x, P.z, P.ry);
    const lb = now2 ? now2.labels() : { hit: micOk ? 'Mic' : perf ? 'Tap' : ntK ? 'Open' : aqT ? (aqT.kind === 'staff' ? 'Talk' : 'Tap') : boards.held >= 0 ? 'Draw' : petOk ? 'Pet' : carrying() >= 0 || heldFruit ? 'Throw' : fruitNear ? 'Pick' : !P.sit && critters.tryPick(P.x, P.z, P.ry) >= 0 ? 'Pick' : 'Hit', sit: fruit.edible(heldFruit) ? 'Eat' : feedOk ? 'Feed' : clapOk && !seat && !P.sit ? 'Clap' : P.bike != null || P.back != null ? 'Off' : bikeNear() || backNear() ? 'Ride' : P.ground === 1 ? 'Lie' : P.ground === 2 ? 'Up' : 'Sit', jump: 'Jump', ready: !!(P.bike != null || P.back != null || bikeNear() || backNear() || seat || P.sit || feedOk || P.ground || fruit.edible(heldFruit)) };
    if (btn.hit.textContent !== lb.hit) btn.hit.textContent = lb.hit;
    if (btn.sit.textContent !== lb.sit) btn.sit.textContent = lb.sit; btn.sit.hidden = lb.sit === "";
    const jl = lb.jump || 'Jump'; if (btn.jump.textContent !== jl) btn.jump.textContent = jl;
    btn.sit.classList.toggle('ready', !!lb.ready);

    pf.mark('ui');
    updateLights(camera.position);
    // 휴대폰·PC '중': 그림자 지도는 두 프레임에 한 번만 다시 그린다(그림자 패스가 그리기 호출의 절반쯤)
    if (Q.shadow && (Q.touch || Q.tier === 'mid')) { renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = (shFrame++ & 1) === 0; }
    // 행렬 갱신: 숨긴 맨 위 묶음(먼 건물 안·숨은 행인·스트리밍으로 끈 칸 등, 객체의 약 60%)은 건너뛴다. 보이게 되는 프레임에 다시 갱신
    for (const c of scene.children) c.matrixWorldAutoUpdate = c.visible;
    draw();
    pf.mark('render'); pf.end();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  window.__world = { prep,
    P, net, map, others, camera, renderer, scene, arenas, aq,
    get view() { return view; }, set view(v) { view = v; document.documentElement.dataset.view = v; }, get camYaw() { return camYaw; }, set camYaw(v) { camYaw = v; },
    get camPitch() { return camPitch; }, set camPitch(v) { camPitch = v; },
    spa, spaClick, get spaT() { return spa.target(spaRay(), P); }, get books() { return books; },
    toggleSit, boardRide, amuse, RF, controls, bikes, rest, get radios() { return radios; }, get flor() { return flor; }, get bowl() { return bowl; }, houses, minimap, get party() { return party; }, notice, boards, emote, bubbles, panel, cat, street, city, critters, fruit, get hoops() { return arenas[0]; }, mine, me, hands, bots, juice, settings, get table() { return table; }, get concert() { return concert; }, get swings() { return swings; }, get cafe() { return cafe; }, sound, get arcade() { return arcade; }, get police() { return police; }, chatLog, punch,
  };
}
