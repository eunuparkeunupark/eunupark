// 방 게임: apps/world/js/table/table.js 의 책상 호스트를 "방 하나"로 줄인 것. 규칙은 js/games/*.js(World 책상 게임 그대로).
// 호스트 = 방에 있는 사람 중 uid 가 가장 작은 사람. 호스트만 전체 상태 G 를 갖고 공개 상태를 P2P 'tbl' 로 모두에게,
// 숨긴 정보(손패·역할)는 'tblp' 로 그 사람에게만 보낸다. 입력은 'tbli' 로 호스트에게(연결 전이면 5초 다시 시도).
// 게임 카드를 누르면 바로 시작: 방 사람 모두 참가(정원을 넘으면 앞사람만), 모자라면 로봇(게임의 bot())을 최소 인원까지 채운다.
import { B, KO, L, pick } from './i18n.js';
import wordchain from './games/wordchain.js';
import cards from './games/cards.js';
import bell from './games/bell.js';
import omok from './games/omok.js';
import four from './games/four.js';
import chess from './games/chess.js';
import liar from './games/liar.js';
import mafia from './games/mafia.js';
import copy from './games/copy.js';
import draw from './games/draw.js';
import act, { shout } from './games/act.js';
import chosung from './games/chosung.js';
import balance from './games/balance.js';
import ox from './games/ox.js';
import face from './games/face.js';
import dance from './games/dance.js';
import orange from './games/orange.js';
import stare from './games/stare.js';
import cham from './games/cham.js';
import mugung from './games/mugung.js';
import yum from './games/yum.js';
import parts from './games/parts.js';
import yang from './games/yang.js';
import speed from './games/speed.js';
import bomb from './games/bomb.js';
import yut from './games/yut.js';
import bingo from './games/bingo.js';
import iron from './games/iron.js';
import dub from './games/dub.js';
import tele from './games/tele.js';
import ship from './games/ship.js';
import land from './games/land.js';
import race from './games/race.js';
import rope from './games/rope.js';
import snake from './games/snake.js';
import jumprope from './games/jumprope.js';
import dodge from './games/dodge.js';
import davinci from './games/davinci.js';
import yacht from './games/yacht.js';
import hunmin from './games/hunmin.js';
import { cleanPack } from './packs.js';

export const GAMES = { wordchain, omok, four, bell, cards, chess, liar, mafia, copy, draw, act, chosung, balance, ox, face, dance, orange, stare, cham, mugung, yum, parts, shout, yang, speed, bomb, yut, bingo, iron, dub, tele, ship, land, dodge, davinci, yacht, hunmin, race, rope, snake, jumprope };
// Online 과 Offline(home.js)은 거의 같은 게임을 둔다. 다른 것: 손가락 뽑기는 폰 하나에 손가락을 대야 해서 Offline 만, 고요 속의 외침(소리를 꺼야 함)·따라해보세요!는 Online 만
const KO_ONLY = ['wordchain', 'chosung', 'hunmin']; // 한국어 낱말로만 되는 게임: 영어로 쓸 때는 목록에 안 보인다(친구가 시작하면 같이 할 수는 있음)
export const playable = (k) => KO || !KO_ONLY.includes(k);
export const ORDER = ['race', 'rope', 'snake', 'jumprope', 'dub', 'iron', 'land', 'tele', 'face', 'orange', 'stare', 'cham', 'mugung', 'yum', 'parts', 'dodge', 'shout', 'act', 'yang', 'liar', 'mafia', 'speed', 'bomb', 'wordchain', 'hunmin', 'draw', 'chosung', 'balance', 'ox', 'yut', 'bingo', 'yacht', 'davinci', 'ship', 'bell', 'cards', 'four', 'omok', 'chess', 'dance', 'copy'].filter(playable);
// 장르(게임 고르는 화면 위 줄): 한 게임이 여러 장르에 들어갈 수 있다. 폰 하나 게임(onephone.js)의 key 도 같이 씀
const GENRES = [['all', L('전체', 'All')], ['cam', L('캠', 'Camera')], ['body', L('몸', 'Move')], ['draw', L('그림', 'Drawing')], ['quiz', L('퀴즈', 'Quiz')], ['spy', L('추리', 'Guess')], ['board', L('카드·보드', 'Cards & boards')], ['luck', L('벌칙', 'Party')], ['tool', L('도구', 'Tools')]];
const IN = { cam: ['race', 'jumprope', 'iron', 'face', 'orange', 'stare', 'cham', 'mugung', 'yum', 'parts', 'dodge', 'shout', 'act', 'ox', 'copy'], body: ['race', 'snake', 'jumprope', 'dub', 'iron', 'land', 'dodge', 'orange', 'mugung', 'cham', 'act', 'copy', 'dance'], draw: ['tele', 'draw'], quiz: ['draw', 'act', 'shout', 'chosung', 'balance', 'ox', 'wordchain', 'hunmin', 'speed', 'yang'], spy: ['liar', 'mafia', 'parts', 'yang', 'davinci'], board: ['yut', 'bingo', 'yacht', 'davinci', 'ship', 'four', 'omok', 'bell', 'cards', 'chess'], luck: ['bomb', 'finger'], tool: ['wheel'] };
// 도구(돌림판)는 게임이 아니라 All 에 안 섞이고 '도구' 칸에만 나온다(Offline 만. Online 은 플랜 탭에 있음)
export const inGenre = (k, g) => (g === 'all' ? !IN.tool.includes(k) : !IN[g] || IN[g].includes(k));
export const genreBar = (keys, on) => `<div class="gn-bar">${GENRES.filter(([g]) => g === 'all' || keys.some((k) => inGenre(k, g))).map(([g, n]) => `<button class="gn${g === on ? ' on' : ''}" data-gn="${g}" aria-pressed="${g === on}">${n}</button>`).join('')}</div>`;
// 화면 이름(디자인: 끝말잇기·오목·할리갈리 자리·우노 자리 — 규칙 이름은 직접 지은 것)
export const LABEL = { wordchain: L('끝말잇기', 'Word Chain'), omok: L('오목', 'Five in a Row'), four: L('사목', 'Four in a Row'), bell: L('동물 파이브', 'Animal Five'), cards: L('색깔 카드', 'Color Cards'), chess: L('체스', 'Chess'), liar: L('라이어게임', 'Liar Game'), mafia: L('마피아', 'Mafia'), copy: L('따라해보세요!', 'Copy the Dance'), draw: L('뭘 그렸게?', 'What Did I Draw?'), act: L('몸으로 말해요', 'Charades'), chosung: L('초성퀴즈', 'Initials Quiz'), balance: L('밸런스 게임', 'Would You Rather'), ox: L('OX 퀴즈', 'O/X Quiz'), face: L('표정 따라하기', 'Copy the Face'), dance: L('댄스타임', 'Dance Time'), orange: L('오렌지 게임', 'Orange Game'), shout: L('고요 속의 외침', 'Silent Shout'), yang: L('내 게 뭘까?', 'What Am I?'), snake: L('지렁이 게임', 'Snake Battle'), jumprope: L('줄넘기', 'Jump Rope'), race: L('얼굴 레이스', 'Face Race'), rope: L('한 줄 탈출', 'Rope Escape'), speed: L('스피드 퀴즈', 'Speed Quiz'), bomb: L('폭탄 돌리기', 'Pass the Bomb'), yut: L('윷놀이', 'Yutnori'), bingo: L('빙고', 'Bingo'), stare: L('눈싸움', 'Staring Contest'), cham: L('참참참', 'Look Away'), mugung: L('무궁화 꽃이 피었습니다', 'Red Light, Green Light'), yum: L('냠냠', 'Yum Yum'), parts: L('누구 눈코입?', 'Whose Face?'), iron: L('철인 3종', 'Triathlon'), dub: L('더빙 게임', 'Dubbing'), tele: L('텔레스트레이션', 'Sketch & Pass'), ship: L('배틀십', 'Sea Battle'), land: L('땅따먹기', 'Land Grab'), dodge: L('폭탄 피하기', 'Bomb Dodge'), davinci: L('다빈치 코드', 'Number Code'), yacht: L('요트 다이스', 'Yacht Dice'), hunmin: L('훈민정음', 'Hangul Words') };
// Multi-Phone(만나서 각자 폰, js/home.js)에서 고를 수 있는 게임과 이름
export const MP_ORDER = ['race', 'rope', 'snake', 'jumprope', 'dub', 'iron', 'land', 'tele', 'bell', 'dance', 'draw', 'act', 'chosung', 'ox', 'balance', 'face', 'orange', 'stare', 'cham', 'mugung', 'yum', 'parts', 'dodge', 'yut', 'bingo', 'yacht', 'davinci', 'ship', 'cards', 'wordchain', 'hunmin', 'liar', 'mafia', 'four', 'omok', 'chess'].filter(playable);
export const MP_RULES = {
  dub: L('만화나 내 영상을 고르고, 차례가 오면 그 부분을 목소리로 더빙해요. 마지막에 다 합쳐서 봐요.', 'Pick a cartoon or your own video and dub your part when it is your turn. Watch it all together at the end.'),
  iron: L('달리기·수영·자전거를 이어서 해요. 화면 아래를 눌러 뛰어넘고 먼저 들어오면 이겨요.', 'Run, swim, then bike. Tap the bottom of the screen to jump. First to finish wins.'),
  bell: L('차례가 되면 내 카드를 눌러 뒤집어요. 같은 동물이 딱 다섯 마리 보이면 먼저 FIVE! 를 누르세요.', 'Tap your deck to flip a card on your turn. When exactly five of one animal are showing, be first to hit FIVE!'),
  cards: L('색이나 숫자가 같은 카드를 내요. 한 장 남기 전에 LAST ONE! 을 누르세요.', 'Play a card with the same color or number. Hit LAST ONE! before you are down to one card.'),
  wordchain: L('앞 단어의 끝 글자로 시작하는 단어를 이어요. 시간이 지나면 탈락이에요.', 'Say a word that starts with the last letter of the word before. Run out of time and you are out.'),
  liar: L('한 명만 다른 단어를 받아요. 돌아가며 설명하고 라이어를 찾아 투표해요.', 'One player gets a different word. Take turns describing it, then vote for the liar.'),
  mafia: L('밤에는 마피아와 의사가 움직이고, 낮에는 이야기한 뒤 투표해요.', 'The mafia and the doctor act at night. By day, talk it over and vote.'),
  four: L('줄을 누르면 동전이 떨어져요. 가로·세로·대각선으로 네 개를 먼저 이으면 이겨요.', 'Tap a column to drop a coin. First to connect four wins.'),
  omok: L('번갈아 돌을 놓아 다섯 개를 먼저 이으면 이겨요.', 'Take turns placing stones. First to get five in a row wins.'),
  chess: L('두 명이 두는 체스예요. 내 기물을 누르고 갈 칸을 누르세요.', 'Chess for two. Tap your piece, then the square.'),
};
export const mpLabel = (k) => LABEL[k];
// 게임 카드 아래 인원수. 폰 하나 게임(onephone.js)은 자기 min·max 를 넘긴다
export const countOf = (a, b) => (a === b ? `${a}` : `${a}-${b}`);
export const isBot = (u) => String(u).startsWith('bot:');

export function createGames({ call, me, nameOf, onChange }) {
  const now = () => Date.now();
  const ctx = { now, rnd: Math.random, by: '', pack: null, free: false }; // pack = 고른 내 게임 팩, free = 무료 제한(plus.js 의 PAID 일 때만), by = 시작을 누른 사람(댄스타임 음악을 트는 폰)
  const st = { G: null, pub: null, pubAt: 0, priv: null, ui: {}, sentPriv: {}, pushAt: 0, bm: {}, botAt: 0 };
  const present = () => { const s = new Set(call.members.map((r) => r.id)); s.add(me.uid); return [...s].sort(); };
  const hostOf = () => present()[0];
  const amHost = () => hostOf() === me.uid;
  const botName = (u) => L('로봇 ', 'Bot ') + u.slice(4);
  const nm = (u) => (isBot(u) ? botName(u) : nameOf(u));
  ctx.name = nm; // 이름이 들어가는 주제(텔레스트레이션 '친구 그리기')
  // 게임에 낄 사람: 방에 있는 사람 중 Watch 를 안 고른 사람 + 로봇(사람이 먼저)
  const playersOf = (G) => {
    const who = present().filter((u) => !(G.watch || []).includes(u)).concat(G.bots || []);
    const g = GAMES[G.game]; if (!g) return who;
    if (g.max === 2 && G.pair && G.pair.every((u) => who.includes(u))) return G.pair.slice(); // 1대1: 누른 사람과 고른 상대
    return (g.pickPlayers ? g.pickPlayers(who) : who).slice(0, g.max);
  };
  // 사람이 최소 인원보다 적으면 로봇으로 채움
  function fill(G) {
    const g = GAMES[G.game]; if (!g) return;
    const humans = present().filter((u) => !(G.watch || []).includes(u)).length;
    const bots = (G.bots || []).slice();
    while (Math.min(humans, g.max) + bots.length < g.min) bots.push('bot:' + (bots.length + 1));
    G.bots = bots;
  }
  // 바로 시작(사전을 받는 중이면 lobby 로 두고 호스트 루프가 준비되면 시작)
  function begin(G) {
    const g = GAMES[G.game]; if (!g) return;
    fill(G);
    if (g.ready && !g.ready()) { G.phase = 'lobby'; G.s = null; G.over = null; if (g.prepare) g.prepare().then(() => push()); return; }
    start();
  }
  const canStart = (G) => { const g = GAMES[G.game]; if (!g) return false; const n = playersOf(G).length; return n >= g.min && n <= g.max && (!g.ready || g.ready()); };

  function pubOf() {
    const G = st.G; if (!G) return null;
    const g = GAMES[G.game];
    const all = [...new Set([...(G.players || []), ...present(), ...(G.bots || [])])];
    const o = { phase: G.phase, game: G.game, players: G.players || [], watch: G.watch || [], bots: G.bots || [], names: Object.fromEntries(all.map((u) => [u, nm(u)])), over: G.over || null, seq: G.seq, can: G.phase !== 'play' && G.game ? canStart(G) : false, next: G.game ? playersOf(G) : [], stop: !!G.stop };
    if ((G.phase === 'play' || G.phase === 'over') && g && G.s) o.s = g.pub(G.s, ctx);
    return o;
  }
  function push() {
    const G = st.G; if (!G) return;
    G.seq = (G.seq || 0) + 1; st.pushAt = now();
    const p = pubOf(); call.broadcast({ t: 'tbl', g: p }); recvPub(JSON.parse(JSON.stringify(p)));
    const game = GAMES[G.game];
    if (G.s && game && game.priv) for (const u of (G.players || []).filter((x) => !isBot(x))) {
      const v = game.priv(G.s, u, ctx), j = JSON.stringify(v);
      if (st.sentPriv[u] === j) continue;
      if (u === me.uid) { recvPriv(v); st.sentPriv[u] = j; } else if (call.send(u, { t: 'tblp', p: v })) st.sentPriv[u] = j;
    }
  }
  function start() {
    const G = st.G, game = GAMES[G.game];
    if (!game || !canStart(G)) return;
    if (G.pair) G.pair.reverse(); // 고른 상대가 먼저 두고, 한 판 더 하면 순서를 바꿈
    G.players = playersOf(G).slice().sort(() => Math.random() - 0.5);
    if (game.pickPlayers) G.players = playersOf(G); // 오목·체스: 순서 = 흑/백
    G.s = {}; G.over = null; G.gone = []; st.sentPriv = {}; st.bm = {};
    game.init(G.s, G.players, ctx); G.phase = 'play';
  }
  function hostInput(uid, m) {
    const G = st.G; if (!G) return;
    const inRoom = present().includes(uid) || isBot(uid);
    const idle = G.phase === 'pick' || G.phase === 'lobby' || G.phase === 'over';
    if (m.a === 'pick' && inRoom && idle && GAMES[m.v]) { G.stop = false; if (G.game !== m.v) G.bots = []; G.game = m.v; G.watch = []; G.pair = GAMES[m.v].max === 2 && m.vs !== uid && present().includes(m.vs) ? [uid, m.vs] : null; ctx.by = uid; ctx.pack = cleanPack(m.pack, m.v); ctx.free = !!m.free; begin(G); }
    else if (m.a === 'back' && inRoom && (G.phase === 'lobby' || G.phase === 'over')) { G.phase = 'pick'; G.game = null; G.s = null; G.over = null; G.stop = false; }
    else if (m.a === 'stop' && inRoom && G.phase !== 'pick') { G.phase = 'pick'; G.game = null; G.s = null; G.over = null; G.stop = true; } // 그만하기: 모두 통화 탭으로
    else if (m.a === 'start' && inRoom && (G.phase === 'lobby' || G.phase === 'over') && G.game) { ctx.by = uid; ctx.free = !!m.free; begin(G); }
    else if (m.a === 'end' && inRoom && G.phase === 'play') { G.phase = 'over'; G.over = { text: B(`${nm(uid)} 님이 게임을 끝냈어요`, `${nm(uid)} ended the game`) }; }
    else if (m.a === 'watch' && inRoom && G.phase !== 'play') { const w = new Set(G.watch || []); m.v ? w.add(uid) : w.delete(uid); G.watch = [...w]; }
    else if (m.a === 'addbot' && uid === me.uid && G.phase !== 'play' && (G.bots || []).length < 9) { const n = (G.bots || []).length + 1; G.bots = [...(G.bots || []), 'bot:' + n]; }
    else if (m.a === 'rmbot' && uid === me.uid && G.phase !== 'play') { G.bots = (G.bots || []).slice(0, -1); }
    else if (G.phase === 'play' && G.players.includes(uid)) { GAMES[G.game].input(G.s, uid, m, ctx); checkOver(); }
    else return;
    push();
  }
  function checkOver() { const G = st.G; if (G.phase === 'play' && G.s.over) { G.phase = 'over'; G.over = G.s.over; } }
  const outbox = [];
  const wire = (m) => ({ ...m, t: 'tbli', ...(m.t != null ? { to: m.t } : {}) }); // 체스의 t(갈 칸)가 메시지 종류 t 를 덮지 않게
  function send(m) {
    const h = hostOf();
    if (h === me.uid && st.G) hostInput(me.uid, m); else if (h === me.uid || !call.send(h, wire(m))) outbox.push({ m, at: now() });
  }
  function flush() {
    for (let i = outbox.length - 1; i >= 0; i--) {
      const o = outbox[i], h = hostOf();
      if (now() - o.at > 5000) { outbox.splice(i, 1); continue; }
      if (h === me.uid) { if (st.G) { hostInput(me.uid, o.m); outbox.splice(i, 1); } } // 호스트가 막 된 직후(G 를 만들기 전)에 누른 것도 기다렸다 처리
      else if (call.send(h, wire(o.m))) outbox.splice(i, 1);
    }
  }

  // ── 받기 ──
  function recvPub(g) {
    pick(g);
    if (g && st.pub && g.seq != null && st.pub.seq != null && g.seq < st.pub.seq && st.pub.phase === g.phase && now() - st.pubAt < 4000) return; // 늦게 온 옛 상태
    if (g && g.s && g.s.left != null) { g.s.until = now() + g.s.left; const o = st.pub && st.pub.s; if (o && st.pub.game === g.game && Math.abs(o.until - g.s.until) < 250) g.s.until = o.until; } // 받을 때마다 조금씩 흔들려 화면을 다시 그리지 않게
    if (g && g.s) { const s = g.s; if (s.ok) s.ok.at += now(); if (s.fail) s.fail.at += now(); if (s.bad) s.bad.at += now(); if (s.bt) { s.bt.t0 += now(); s.bt.t1 += now(); } } // 끝말잇기 시각(남은 ms → 내 시계)
    if (g && g.phase !== 'play') st.priv = st.pub && st.pub.phase === 'play' ? st.priv : null;
    const was = st.pub && (st.pub.game + st.pub.phase);
    st.pub = g; st.pubAt = now();
    if (was !== (g && g.game + g.phase)) st.ui = {};
    onChange && onChange('pub');
  }
  function recvPriv(p) { st.priv = pick(p); onChange && onChange('priv'); }
  const typing = new Map(); // 끝말잇기: 남이 치는 글자 uid → { v, at }
  function onMessage(uid, m) {
    if (m.t === 'tbl') { if (uid === hostOf() || !st.pub || now() - st.pubAt > 3000) recvPub(m.g); }
    else if (m.t === 'tblp') { if (uid === hostOf()) recvPriv(m.p); }
    else if (m.t === 'tbli') { if (amHost()) hostInput(uid, m.to != null ? { ...m, t: m.to } : m); }
    else if (m.t === 'tbld') { typing.set(uid, { v: String(m.v || '').slice(0, 12), at: now() }); onChange && onChange('typing'); }
    else if (m.t === 'open' && amHost()) { st.sentPriv = {}; push(); } // 새로 연결된 사람에게 바로 상태를
  }

  // 0.2초마다: 호스트 일(시간·로봇·나간 사람), 2초마다 다시 보내기
  setInterval(() => {
    if (outbox.length) flush();
    if (!amHost()) { if (st.G) st.G = null; return; }
    if (!st.G) { // 내가 새 호스트: 받은 공개 상태를 잇는다(게임 중이던 판은 숨긴 정보가 없어 끝낸다)
      const p = st.pub && now() - st.pubAt < 8000 ? st.pub : null;
      st.G = p ? { phase: p.phase === 'play' ? 'over' : p.phase, game: p.game, players: p.players, pair: GAMES[p.game]?.max === 2 && p.players?.length === 2 ? p.players.slice() : null, watch: p.watch, bots: p.bots, over: p.phase === 'play' ? { text: L('진행하던 사람이 나갔어요', 'The host left') } : p.over, seq: (p.seq || 0) + 1, s: null } : { phase: 'pick', game: null, seq: 1, watch: [], bots: [] };
      if (st.G.phase === 'over' && !st.G.s) st.G.phase = st.G.game ? 'lobby' : 'pick';
      st.sentPriv = {}; push();
    }
    const G = st.G, game = GAMES[G.game];
    if (G.phase === 'lobby' && game && (!game.ready || game.ready())) { begin(G); push(); } // 사전 준비가 끝나면 바로 시작
    if (G.phase === 'play' && game) {
      const who = present();
      for (const u of G.players) if (!isBot(u) && !who.includes(u) && !G.gone.includes(u)) { G.gone.push(u); if (game.leave) game.leave(G.s, u, ctx); else G.s.over = { text: B(`${nm(u)} 님이 나갔어요`, `${nm(u)} left`) }; checkOver(); push(); }
      if (G.phase === 'play' && game.tick(G.s, ctx)) { checkOver(); push(); }
      if (G.phase === 'play' && game.bot && now() >= st.botAt) {
        st.botAt = now() + 300;
        for (const u of G.players) {
          if (!isBot(u)) continue;
          const mem = (st.bm[u] ||= {}); let m = null;
          try { m = game.bot(G.s, u, ctx, mem); } catch (e) { console.warn('bot', e); }
          if (m && G.phase === 'play') { hostInput(u, m); if (G.phase !== 'play') break; }
        }
      }
    }
    if (now() - st.pushAt > 2000) push();
  }, 200);

  return {
    st, send, onMessage, typing, hostOf, amHost, nm,
    get pub() { return st.pub && now() - st.pubAt < 8000 ? st.pub : st.pub; },
    // 끝말잇기 글자(표시용)를 방 사람들에게
    typed(v) { call.broadcast({ t: 'tbld', v }); },
  };
}
