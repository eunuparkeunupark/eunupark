// 책상 게임: 책상 광장의 둥근 책상(의자 4개)마다 앉은 사람끼리 게임을 골라 함께 한다.
// 판정은 그 책상에 앉은 사람 중 uid 가 가장 작은 사람(호스트)이 한다(arena.js 와 같은 방식).
//  · 공개 상태: 호스트 → 모두 {t:'tbl', d, g}(바뀔 때 + 2초마다. 구경꾼·늦게 온 사람도 잠금을 안다)
//  · 숨긴 정보(손패·역할·제시어): 호스트 → 그 사람만 {t:'tblp', d, p}
//  · 입력: 누구든 → 호스트 {t:'tbli', d, ...}(호스트 자신은 바로 처리)
// 흐름: pick(게임 고르기) → lobby(인원이 차면 Start) → play(빈 의자 잠김) → over(결과, Again·다른 게임)
import * as THREE from 'three';
import { textTexture } from '../gfx.js';
import wordchain from './wordchain.js';
import cards from './cards.js';
import bell from './bell.js';
import mafia from './mafia.js';
import liar from './liar.js';
import omok from './omok.js';
import chess from './chess.js';
import { createTable3D } from './table3d.js';
import { createWcCard } from './wccard.js';

export const GAMES = { wordchain, cards, bell, mafia, liar, omok, chess };
const ORDER = ['wordchain', 'cards', 'bell', 'omok', 'mafia', 'liar', 'chess'];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const isBot = (u) => String(u).startsWith('bot:');
export function createTable({ net, me, P, map, scene, camera, nameOf, root, onAct, bots, win }) {
  const desks = map.desks || [];
  const seatDesk = new Map(); desks.forEach((d, i) => d.seats.forEach((s) => seatDesk.set(s, i)));
  // 책상마다: 호스트가 가진 전체 상태 G(호스트일 때만), 받은 공개 상태 pub, 내 숨긴 정보 priv, 화면 쪽 임시값 ui
  const D = desks.map(() => ({ G: null, pub: null, pubAt: 0, priv: null, ui: {}, sentPriv: {}, pushAt: 0, sign: null, signKey: '' }));
  const now = () => Date.now();

  const seatedAt = (d) => {
    const out = []; if (P.sit && seatDesk.get(P.sit) === d) out.push(me.uid);
    for (const [uid, r] of net.remote) if (r.sit && seatDesk.get(r.sit) === d) out.push(uid);
    if (bots) for (const b of bots.seated()) if (seatDesk.get(b.seat) === d) out.push(b.uid);
    return out.sort();
  };
  // 호스트는 사람만(로봇의 수는 호스트가 대신 둔다)
  const hostOf = (d) => seatedAt(d).find((u) => !isBot(u)) || null;
  const myDesk = () => (P.sit && seatDesk.has(P.sit) ? seatDesk.get(P.sit) : -1);
  // 게임에 낄 사람: 게임이 pickPlayers 를 주면(오목 2명) 앉은 사람 중 그만큼만, 나머지는 구경
  const playersOf = (g, who) => { const w = who.slice().sort((a, b) => isBot(a) - isBot(b)); return g.pickPlayers ? g.pickPlayers(w) : who; }; // 사람이 먼저 뽑힌다
  const canStart = (g, who) => { const n = playersOf(g, who).length; return n >= g.min && n <= g.max; };
  const names = (uids) => Object.fromEntries(uids.map((u) => [u, nameOf(u)]));

  // ── 호스트: 상태 만들기·보내기 ──
  function pubOf(d) {
    const G = D[d].G; if (!G) return null;
    const g = GAMES[G.game];
    const o = { phase: G.phase, game: G.game, players: G.players || [], names: names([...new Set([...(G.players || []), ...seatedAt(d)])]), over: G.over || null, seq: G.seq };
    if (G.phase === 'play' && g) o.s = g.pub(G.s, ctx);
    if (G.phase === 'over' && g && G.s) o.s = g.pub(G.s, ctx);
    return o;
  }
  function push(d) {
    const st = D[d], G = st.G; if (!G) return;
    G.seq = (G.seq || 0) + 1; st.pushAt = now();
    const g = pubOf(d); net.broadcast({ t: 'tbl', d, g }); recvPub(d, g);
    const game = GAMES[G.game];
    if (G.s && game && game.priv) for (const u of (G.players || []).filter((x) => !isBot(x))) {
      const p = game.priv(G.s, u, ctx), j = JSON.stringify(p);
      if (st.sentPriv[u] === j) continue;
      if (u === me.uid) { recvPriv(d, p); st.sentPriv[u] = j; } else if (net.send(u, { t: 'tblp', d, p })) st.sentPriv[u] = j; // 못 보냈으면 다음 push 때 다시
    }
  }
  const ctx = { now, rnd: Math.random };
  function start(d) {
    const st = D[d], G = st.G, game = GAMES[G.game];
    if (!game || !canStart(game, seatedAt(d))) return;
    const who = playersOf(game, seatedAt(d));
    if (game.ready && !game.ready()) return;
    G.players = who.slice().sort(() => Math.random() - 0.5); G.s = {}; G.over = null; st.sentPriv = {}; st.bm = {};
    game.init(G.s, G.players, ctx); G.phase = 'play';
  }
  function hostInput(d, uid, m) {
    const st = D[d], G = st.G; if (!G) return;
    const seated = seatedAt(d).includes(uid);
    if (m.a === 'pick' && seated && (G.phase === 'pick' || G.phase === 'lobby' || G.phase === 'over') && GAMES[m.v]) { G.game = m.v; G.phase = 'lobby'; G.s = null; G.over = null; const g = GAMES[m.v]; if (g.prepare) g.prepare().then(() => push(d)); }
    else if (m.a === 'back' && seated && (G.phase === 'lobby' || G.phase === 'over')) { G.phase = 'pick'; G.game = null; G.s = null; G.over = null; }
    else if (m.a === 'start' && seated && (G.phase === 'lobby' || G.phase === 'over') && G.game) start(d);
    else if (G.phase === 'play' && G.players.includes(uid)) { const g = GAMES[G.game]; g.input(G.s, uid, m, ctx); checkOver(d); }
    else return;
    push(d);
  }
  function checkOver(d) { const G = D[d].G; if (G.phase === 'play' && G.s.over) { G.phase = 'over'; G.over = G.s.over; } }
  function send(d, m) {
    const h = hostOf(d); if (!h) return;
    if (h === me.uid) hostInput(d, me.uid, m); else if (!net.send(h, { t: 'tbli', d, ...m })) outbox.push({ d, m, at: now() });
  }
  const outbox = []; // 연결이 아직 안 열려 못 보낸 입력: 5초 동안 다시 시도
  function flush() {
    for (let i = outbox.length - 1; i >= 0; i--) {
      const o = outbox[i], h = hostOf(o.d);
      if (now() - o.at > 5000 || !h) { outbox.splice(i, 1); continue; }
      if (h === me.uid) { hostInput(o.d, me.uid, o.m); outbox.splice(i, 1); }
      else if (net.send(h, { t: 'tbli', d: o.d, ...o.m })) outbox.splice(i, 1);
    }
  }

  // ── 받기 ──
  function recvPub(d, g) {
    const st = D[d];
    if (g && st.pub && g.seq != null && st.pub.seq != null && g.seq < st.pub.seq && st.pub.phase === g.phase && now() - st.pubAt < 4000) return; // 늦게 온 옛 상태
    if (g && g.s && g.s.left != null) g.s.until = now() + g.s.left;
    if (g && g.s) { const s = g.s; if (s.ok) s.ok.at += now(); if (s.fail) s.fail.at += now(); if (s.bt) { s.bt.t0 += now(); s.bt.t1 += now(); } } // 끝말잇기 시각(남은 ms → 내 시계)
    const was = st.pub && st.pub.phase;
    st.pub = g; st.pubAt = now(); if (d === myDesk()) render();
    if (g && g.phase === 'over' && was && was !== 'over' && d === myDesk() && win) { const w = g.over?.win || []; win.show(w.length ? w.map((u) => g.names?.[u] || nameOf(u)).join(', ') : null, 'tbl:' + d + ':' + g.seq); } // 승리 빵빠레
  }
  function recvPriv(d, p) { D[d].priv = p; if (d === myDesk()) render(); }
  function onMessage(uid, m) {
    const d = m.d; if (!(d >= 0 && d < desks.length)) return;
    if (m.t === 'tbl') { if (uid === hostOf(d) || !seatedAt(d).length) recvPub(d, m.g); else if (!D[d].pub || now() - D[d].pubAt > 3000) recvPub(d, m.g); }
    else if (m.t === 'tblp') { if (uid === hostOf(d)) recvPriv(d, m.p); }
    else if (m.t === 'tbli') { if (hostOf(d) === me.uid) hostInput(d, uid, m); }
    else if (m.t === 'tbld') { if (seatedAt(d).includes(uid)) wc.onTyping(uid, m); }
  }

  // ── 책상 위 3D(Color Cards·Fruit Bell·오목) ──
  const seatInfo = new Map(); for (const b of map.benches || []) for (const q of b.seats) seatInfo.set(q.id, q);
  const seatOfUid = (u) => (u === me.uid ? P.sit : isBot(u) ? bots?.seated().find((b) => b.uid === u)?.seat : net.remote.get(u)?.sit) || null;
  const t3 = createTable3D({ scene, camera, me: me.uid, desks, seatPos: (id) => seatInfo.get(id) });
  const wc = createWcCard({ camera, me: me.uid, net, seatPos: (u) => seatInfo.get(seatOfUid(u)) });
  const fresh = (d) => { const p = D[d].pub; return p && now() - D[d].pubAt < 6000 ? p : null; };
  const is3d = (p) => !!(p && (p.phase === 'play' || p.phase === 'over') && p.s && GAMES[p.game]?.three);
  const stat = document.createElement('div'); stat.id = 'tblStat'; stat.hidden = true; document.body.appendChild(stat);
  function status(d) {
    const p = d >= 0 ? fresh(d) : null, on = !!(p && p.phase === 'play' && is3d(p) && !GAMES[p.game].card);
    stat.hidden = !on; if (!on) return;
    const g = GAMES[p.game], nm = (u) => p.names[u] || nameOf(u), s = p.s;
    const left = s.until ? Math.max(0, Math.ceil((s.until - now()) / 1000)) : null;
    const msg = s.msg ? `${s.msgU ? nm(s.msgU) + ' ' : ''}${s.msg}` : '';
    const html = `<b>${esc(g.title)}</b><span>${esc(g.status(s, me.uid, nm))}</span>${msg ? `<em>${esc(msg)}</em>` : ''}${left != null ? `<i>${left}</i>` : ''}`;
    if (stat.innerHTML !== html) stat.innerHTML = html;
  }

  // 잠긴 책상(게임 중): 그 책상 의자에는 아무도 새로 앉지 못한다
  function locked(d) { const p = D[d].pub; return !!(p && p.phase === 'play' && now() - D[d].pubAt < 6000 && seatedAt(d).length); }
  function lockedSeats() { const s = new Set(); desks.forEach((dk, d) => { if (locked(d)) dk.seats.forEach((x) => s.add(x)); }); return s; }

  // ── 매 프레임: 호스트 일·잠금 확인·표지·남은 시간 ──
  let lastRender = 0;
  function update(dt = 0) {
    if (outbox.length) flush();
    for (let d = 0; d < desks.length; d++) {
      const st = D[d], who = seatedAt(d), host = who.find((u) => !isBot(u));
      if (host !== me.uid) { if (st.G) st.G = null; }
      else {
        if (!st.G) { // 내가 새 호스트: 받은 공개 상태를 잇는다(게임 중이던 판은 숨긴 정보가 없어 끝낸다)
          const p = st.pub && now() - st.pubAt < 8000 ? st.pub : null;
          st.G = p ? { phase: p.phase === 'play' ? 'over' : p.phase, game: p.game, players: p.players, over: p.phase === 'play' ? { text: 'A player left' } : p.over, seq: (p.seq || 0) + 1, s: null } : { phase: 'pick', game: null, seq: 1 };
          st.sentPriv = {}; push(d);
        }
        const G = st.G, game = GAMES[G.game];
        if (G.phase === 'play' && game) {
          // 게임 중에 일어난 사람은 기권
          for (const u of G.players) if (!who.includes(u) && !(G.gone || []).includes(u)) { (G.gone ||= []).push(u); if (game.leave) game.leave(G.s, u, ctx); else G.s.over = { text: `${nameOf(u)} left` }; checkOver(d); push(d); }
          if (G.phase === 'play' && game.tick(G.s, ctx)) { checkOver(d); push(d); }
          if (G.phase === 'play' && game.bot) botTurns(d, G, game);
        }
        if (now() - st.pushAt > 2000) push(d);
      }
      sign(d); botAct(d);
      const p = fresh(d); t3.sync(d, is3d(p) ? p : null, d === myDesk() ? D[d].priv : null, seatOfUid);
    }
    const d = myDesk(), mp = d >= 0 ? fresh(d) : null;
    t3.update(dt, d, mp); status(d);
    if (d >= 0) wc.update(d, mp, seatedAt(d).filter((u) => !isBot(u)), (m) => send(d, m)); else wc.hide();
    root.hidden = d < 0 || !!(mp && mp.phase === 'play' && is3d(mp)); // 3D 게임 중에는 큰 패널 대신 위 상태 줄
    if (d >= 0 && now() - lastRender > 250) render(true);
  }

  // 로봇의 수: 호스트가 전체 상태를 보고 대신 둔다. 0.3초마다 물어보고, 게임의 bot() 이 입력을 주면 그대로 넣는다
  function botTurns(d, G, game) {
    const st = D[d]; st.bm ||= {};
    if (now() < (st.botAt || 0)) return; st.botAt = now() + 300;
    for (const u of G.players) {
      if (!isBot(u) || (G.gone || []).includes(u)) continue;
      const mem = (st.bm[u] ||= {});
      let m = null; try { m = game.bot(G.s, u, ctx, mem); } catch (e) { console.warn('bot', e); }
      if (m && G.phase === 'play') { hostInput(d, u, m); if (G.phase !== 'play') break; }
    }
  }
  // 로봇이 카드를 내거나 알을 두면 그 로봇 아바타가 손을 뻗는다
  function botAct(d) {
    const p = fresh(d), a = p && p.s && p.s.act; if (!a) return;
    const k = a.u + ':' + a.k; if (D[d].actSeen === k) return; D[d].actSeen = k;
    if (isBot(a.u) && bots) bots.deal(a.u);
  }

  // 책상 위 표지(구경꾼용): 하고 있는 게임 이름
  function sign(d) {
    const st = D[d], p = st.pub && now() - st.pubAt < 6000 ? st.pub : null;
    const key = p && (p.phase === 'play' || p.phase === 'lobby') && GAMES[p.game] && !(d === myDesk() && is3d(p)) ? GAMES[p.game].title + (p.phase === 'play' ? '' : ' · waiting') : '';
    if (key === st.signKey) return; st.signKey = key;
    if (st.sign) { scene.remove(st.sign); st.sign.material.map.dispose(); st.sign.material.dispose(); st.sign = null; }
    if (!key) return;
    const tex = textTexture([key], { w: 512, h: 96, size: 48, bg: 'rgba(255,255,255,.92)', color: '#222' });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(1.9, 0.36, 1); s.position.set(desks[d].x, 2.05, desks[d].z); scene.add(s); st.sign = s;
  }

  // ── 패널 ──
  let shownKey = '';
  function render(timerOnly) {
    lastRender = now();
    const d = myDesk(); if (d < 0) return;
    const st = D[d], p = st.pub, who = seatedAt(d);
    if (timerOnly) { for (const el of root.querySelectorAll('[data-until]')) el.textContent = Math.max(0, Math.ceil((+el.dataset.until - now()) / 1000)); return; }
    let html = '';
    if (!p || p.phase === 'pick') {
      html = `<div class="tb-h">Table games</div><div class="tb-games">${ORDER.map((k, i) => { const g = GAMES[k]; return `<button class="tb-g" data-a="pick" data-v="${k}"><b><kbd>${i + 1}</kbd>${esc(g.title)}</b><span>${esc(g.sub)}</span><i>${g.min === g.max ? g.min : `${g.min}-${g.max}`} players</i></button>`; }).join('')}</div>`;
    } else {
      const g = GAMES[p.game];
      if (p.phase === 'lobby') {
        if (g.prepare && g.ready && !g.ready()) g.prepare().then(() => { shownKey = ''; render(); });
        const ok = canStart(g, who) && (!g.ready || g.ready());
        html = `<div class="tb-h">${esc(g.title)}<button class="tb-x" data-a="back">Games</button></div><div class="tb-sub">${esc(g.rules)}</div>
          <div class="tb-who">${who.map((u) => `<span>${esc(p.names[u] || nameOf(u))}</span>`).join('')}</div>
          <button class="tb-btn" data-a="start" ${ok ? '' : 'disabled'}>${ok ? 'Start <kbd>Enter</kbd>' : g.ready && !g.ready() ? 'Loading…' : `Need ${g.min}${g.max > g.min ? `-${g.max}` : ''} players`}</button>`;
      } else {
        const nm = (u) => esc(p.names[u] || nameOf(u));
        const body = p.s ? g.view(p.s, st.priv, me.uid, nm, st.ui, p.phase === 'over') : '';
        const over = p.phase !== 'over' ? '' : `<div class="tb-over">${p.over?.text ? esc(p.over.text) : p.over?.win?.length ? `Winner: ${p.over.win.map(nm).join(', ')}` : 'Game over'}<button class="tb-btn sm" data-a="start" ${canStart(g, who) ? '' : 'disabled'}>Again <kbd>Enter</kbd></button></div>`;
        html = `<div class="tb-h">${esc(g.title)}${p.phase === 'over' ? '<button class="tb-x" data-a="back">Games</button>' : ''}</div>${over}${body}`;
      }
    }
    if (html === shownKey) { render(true); return; }
    shownKey = html;
    // 입력칸에 쓰던 글·포커스는 다시 그려도 그대로
    const keep = {}; let focus = null;
    for (const el of root.querySelectorAll('input[name]')) { keep[el.name] = el.value; if (el === document.activeElement) focus = el.name; }
    root.innerHTML = html;
    for (const el of root.querySelectorAll('input[name]')) if (keep[el.name] != null && !el.dataset.clear) el.value = keep[el.name];
    if (focus) { const el = root.querySelector(`input[name="${focus}"]`); if (el && !el.disabled) el.focus(); }
    else { const el = root.querySelector('input[autofocus]'); if (el && !el.disabled && !('ontouchstart' in window)) el.focus(); }
    render(true);
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    e.preventDefault(); e.stopPropagation();
    const d = myDesk(); if (d < 0) return;
    if (b.dataset.a === 'ui') { D[d].ui[b.dataset.k] = b.dataset.v === '' ? null : b.dataset.v; shownKey = ''; render(); return; }
    const m = { a: b.dataset.a }; if (b.dataset.v != null) m.v = isNaN(+b.dataset.v) || b.dataset.v === '' ? b.dataset.v : +b.dataset.v;
    if (b.dataset.c) m.c = b.dataset.c;
    D[d].ui = {}; send(d, m);
  });
  root.addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target, d = myDesk(); if (d < 0) return;
    const inp = f.querySelector('input[name]'); const v = (inp?.value || '').trim(); if (!v) return;
    send(d, { a: f.dataset.a, v }); inp.value = ''; inp.dataset.clear = '1';
  });
  root.addEventListener('pointerdown', (e) => e.stopPropagation());
  root.addEventListener('keydown', (e) => e.stopPropagation());

  // 게임 고르기는 숫자 키(1~6), 시작·다시는 Enter, Games 로 돌아가기는 Backspace(포인터 락을 풀지 않고 고른다)
  addEventListener('keydown', (e) => {
    const d = myDesk(); if (d < 0 || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return;
    const p = D[d].pub, ph = p ? p.phase : 'pick';
    let m = null;
    const n = /^Digit([1-9])$/.exec(e.code) || /^Numpad([1-9])$/.exec(e.code);
    if (n && ph === 'pick' && ORDER[+n[1] - 1]) m = { a: 'pick', v: ORDER[+n[1] - 1] };
    else if ((e.code === 'Enter' || e.code === 'NumpadEnter') && (ph === 'lobby' || ph === 'over')) { const b = root.querySelector('[data-a=start]'); if (b && !b.disabled) m = { a: 'start' }; }
    else if (e.code === 'Backspace' && (ph === 'lobby' || ph === 'over')) m = { a: 'back' };
    if (!m) return;
    e.preventDefault(); e.stopImmediatePropagation(); D[d].ui = {}; send(d, m);
  }, true);

  // 게임 중 키: 게임이 keys 를 주면(예: Fruit Bell 의 Space 뒤집기·B 종) 그 키는 게임으로
  addEventListener('keydown', (e) => {
    const d = myDesk(); if (d < 0 || e.repeat) return;
    const p = D[d].pub; if (!p || p.phase !== 'play') return;
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) return;
    const g = GAMES[p.game], k = g.keys && g.keys[e.code]; if (!k) return;
    e.preventDefault(); e.stopImmediatePropagation(); send(d, { a: k });
  }, true);

  return {
    update, onMessage, lockedSeats, send, render,
    get desk() { return myDesk(); },
    // 게임 중인 책상에 앉아 있으면 Space(일어나기)를 막는다(Shift 로는 일어날 수 있다 = 기권)
    blocksSpace() { const d = myDesk(); return d >= 0 && D[d].pub?.phase === 'play'; },
    state: (d) => D[d],
    // 내 책상이 3D 게임 중인지(시점 자동 전환·클릭 가로채기)
    in3d() { const d = myDesk(); return d >= 0 && is3d(fresh(d)); },
    // 3D 게임을 시작할 때 고개 각도: 끝말잇기는 건너편 사람 머리 위 카드가 보이게 거의 앞을, 나머지는 책상을 내려다본다
    pitch3d() { const d = myDesk(), p = d >= 0 ? fresh(d) : null; return p && GAMES[p.game]?.card ? -0.1 : -0.55; },
    // 조준(ndc: -1..1)한 물건 강조. 무언가 조준하고 있으면 true
    hover(ndc) { const d = myDesk(); return t3.hover(d >= 0 && is3d(fresh(d)) ? d : -1, ndc); },
    // 클릭: 조준한 물건이 있으면 그 입력을 보내고 true(Hit·던지기는 하지 않는다)
    click(ndc) {
      const d = myDesk(), p = d >= 0 ? fresh(d) : null; if (!is3d(p) || p.phase !== 'play') return false;
      const r = t3.pick(d, ndc, p); if (!r) return false;
      if (!r.local) { send(d, r); onAct && onAct(r); }
      return true;
    },
    // 카드 게임에서 지금 내 차례인가(1인칭 손 빨간 테두리)
    myTurn3d() { const d = myDesk(); return d >= 0 && t3.myTurn(fresh(d)); },
    // 오목: 책상 바로 위에서 판을 내려다보는 카메라(내 의자가 화면 아래)
    overhead() {
      const d = myDesk(), p = d >= 0 ? fresh(d) : null; if (!(p && (p.game === 'omok' || p.game === 'chess') && is3d(p))) return null;
      const q = seatInfo.get(P.sit), C = desks[d]; if (!q) return null;
      // 체스는 기물 모양이 보이게 내 의자 쪽에서 비스듬히(약 30도) 더 가까이
      if (p.game === 'chess') return { pos: [C.x - Math.sin(q.ry) * 0.8, 0.8 + 1.35, C.z - Math.cos(q.ry) * 0.8], look: [C.x, 0.8, C.z + 0], up: [Math.sin(q.ry), 0, Math.cos(q.ry)], fov: 50 };
      return { pos: [C.x, 0.8 + 2.35, C.z], look: [C.x, 0.8, C.z], up: [Math.sin(q.ry), 0, Math.cos(q.ry)], fov: 50 };
    },
    host: hostOf,
    t3,
  };
}
