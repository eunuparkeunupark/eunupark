// YouTube 같이 보기(플랜 탭 '유튜브 같이 보기' → 그 자리에서 캠과 함께 큰 화면, 다른 탭에서는 작은 창).
// 영상은 사람마다 자기 기기에서 YouTube 가 직접 틀고(우리 서버·P2P 로 영상이 지나가지 않음), P2P 로는 "무엇을·어디까지·재생 중인지"만 맞춘다. 서버 저장 없음.
//  · 'yt'  지금 상태 하나 { s 세션, at, by, i 항목, v 영상, x 제목, play, wait, pos } — 나중에 쓴 것(at)이 이긴다. pos 는 보낸 순간의 자리라 기기 시계가 달라도 됨
//  · 'ytq' 목록에 담기 { a: [{ i, v, x, n, o }] } · 'ytd' 목록에서 빼기 { i }. 새로 연결된 사람에게는 가진 사람이 모두 보낸다(open)
//  · 끄기는 사진·화면 공유와 같은 'unshare'(app.js)
// 광고가 사람마다 달라서: 새 영상은 튼 사람의 영상이 실제로 나오기 시작할 때까지 기다리고(wait, 먼저 나온 사람은 첫 장면에서 멈춰 있음), 그 뒤에 늦은 사람은 저절로 따라잡는다.
// 플레이어: 외부 스크립트(iframe_api) 없이 iframe 과 postMessage 로 직접 주고받는다(enablejsapi). 규격은 iframe_api 가 안에서 쓰는 것과 같음.
import { L } from './i18n.js';
import { icon } from './util.js';

const HOST = 'https://www.youtube-nocookie.com', DAY = 86400000, MAX = 50, HOLD = 12000, DRIFT = 1;
const VID = /^[\w-]{11}$/;
// 주소에서 영상 id 와 시작 초: watch?v= · youtu.be/ · shorts/ · live/ · embed/ · music.youtube.com
export function parseYt(text) {
  const m = /(?:^|\s)((?:https?:\/\/)?(?:[\w-]+\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/\S+)/i.exec(String(text || '')); if (!m) return null;
  let u; try { u = new URL(/^https?:/i.test(m[1]) ? m[1] : `https://${m[1]}`); } catch { return null; }
  const h = u.hostname.toLowerCase(), p = u.pathname.split('/').filter(Boolean);
  if (!/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(h)) return null;
  const v = /(^|\.)youtu\.be$/.test(h) ? p[0] : ['shorts', 'live', 'embed', 'v'].includes(p[0]) ? p[1] : u.searchParams.get('v');
  if (!VID.test(v || '')) return null;
  const t = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(u.searchParams.get('t') || u.searchParams.get('start') || ''), at = t ? (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0) : 0;
  return { v, at: Math.min(at, 86400) };
}
// 받은 값 정리(남이 보낸 것은 모두 여기를 지난다)
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n), ID = /^[a-z0-9]{1,16}$/;
export function cleanState(m) {
  if (!m || !ID.test(m.s) || !ID.test(m.i) || !VID.test(m.v) || !(+m.at > 0) || +m.at > Date.now() + DAY || !(+m.pos >= 0 && +m.pos < 360000)) return null;
  return { s: m.s, at: +m.at, by: str(m.by, 128), i: m.i, v: m.v, x: str(m.x, 100), play: m.play ? 1 : 0, wait: m.wait ? 1 : 0, auto: m.auto ? 1 : 0, pos: +m.pos };
}
export const cleanItem = (m) => (m && ID.test(m.i) && VID.test(m.v) ? { i: m.i, v: m.v, x: str(m.x, 100), n: str(m.n, 20), o: Math.min(9e15, Math.max(0, +m.o || 0)) } : null);
const newId = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; return [...crypto.getRandomValues(new Uint8Array(10))].map((x) => a[x % a.length]).join(''); };
const clock = (s) => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = (n) => String(n).padStart(2, '0'); return `${h ? `${h}:${p(m)}` : m}:${p(s % 60)}`; };
export const watchURL = (v) => `https://www.youtube.com/watch?v=${v}`;
export const thumb = (v) => `https://i.ytimg.com/vi/${v}/mqdefault.jpg`;

export function initYt({ call, me, box, toast, nameOf, onBegin, onStop, onChange, openList, openBig }) {
  let T = null, top = 0; // 지금 상태(모두 같음) + 받은 때 an
  const Q = new Map(), gone = new Set(), dead = new Set(); // 목록 · 이미 틀었거나 뺀 항목 · 끝난 세션
  const pn = () => performance.now();
  const now = () => (T ? T.pos + (T.play && !T.wait ? (pn() - T.an) / 1000 : 0) : 0);
  const myName = () => String(me.name || L('손님', 'Guest')).slice(0, 20);
  const list = () => [...Q.values()].sort((a, b) => a.o - b.o || (a.i < b.i ? -1 : 1));

  // ── 화면: 한 번만 만들고 자리(크게·작게)는 class 로만(iframe 은 옮기면 처음부터 다시 불러온다) ──
  const B = (k, label, ic, cls = '') => `<button type="button" class="yv-b ${cls}" data-y="${k}" aria-label="${label}" title="${label}">${ic}</button>`;
  box.innerHTML = `<div class="yv-in"><div class="yv-top"><span class="yv-nm"></span>${B('toggle', L('재생', 'Play'), '', 'yv-pp')}${B('big', L('크게 보기', 'Open'), icon('full'))}</div><div class="yv-v"></div>
    <div class="yv-bar"><p class="yv-msg" role="status" hidden></p><div class="yv-r"><span class="yv-t">0:00</span><input type="range" class="yv-sk" min="0" max="100" step="1" value="0" aria-label="${L('재생 위치', 'Position')}"><span class="yv-d">0:00</span></div>
    <div class="yv-r">${B('toggle', L('재생', 'Play'), '', 'yv-pp dk')}${B('back', L('10초 뒤로', 'Back 10 seconds'), '−10', 'tx')}${B('fwd', L('10초 앞으로', 'Forward 10 seconds'), '+10', 'tx')}${B('next', L('다음 영상', 'Up next'), icon('next'))}<a class="yv-ti" target="_blank" rel="noopener"></a><span class="yv-vo">${B('mute', L('소리', 'Sound'), '')}<input type="range" class="yv-vl" min="0" max="100" aria-label="${L('영상 소리 크기', 'Video volume')}"></span>${B('list', L('영상 목록', 'Queue'), icon('list'))}${B('full', L('전체화면', 'Full screen'), icon('full'))}${B('stop', L('모두 끄기', 'Close for everyone'), icon('close'))}</div></div></div>`;
  const $ = (q) => box.querySelector(q), inn = $('.yv-in'), hole = $('.yv-v'), sk = $('.yv-sk'), vl = $('.yv-vl'), msg = $('.yv-msg');
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
  if (IOS) vl.hidden = true; // 아이폰·아이패드는 웹에서 영상 소리 크기를 못 바꿈(켬/끔만)
  $('[data-y=full]').hidden = !(document.fullscreenEnabled && inn.requestFullscreen);
  let vol = 60, muted = false; try { const j = JSON.parse(localStorage.getItem('chill.yt') || '{}'); if (j.v >= 0 && j.v <= 100) vol = +j.v; } catch {}
  vl.value = vol;

  // ── 플레이어(iframe) ──
  let P = null, tap = -1e9;
  const post = (o) => { try { P.el.contentWindow.postMessage(JSON.stringify({ id: 1, channel: 'widget', ...o }), HOST); } catch {} };
  const cmd = (func, ...args) => { if (P && P.ready) { P.cmd = pn(); post({ event: 'command', func, args }); } };
  const cur = () => (P ? P.t + (P.s === 1 ? Math.min(1.5, (pn() - P.tAt) / 1000) : 0) : 0);
  function make() {
    const el = document.createElement('iframe'), t0 = Math.floor(now());
    el.allow = 'autoplay; encrypted-media; picture-in-picture'; el.referrerPolicy = 'strict-origin-when-cross-origin'; el.title = 'YouTube';
    P = { el, ready: false, born: pn(), i: '', s: -1, t: 0, tAt: 0, dur: 0, live: false, vid: '', seen: '', cmd: -1e9, load: -1e9, seek: -1e9, back: 2000, held: 0, stuck: 0, err: '' };
    fresh(T.i, t0);
    el.src = `${HOST}/embed/${T.v}?${new URLSearchParams({ enablejsapi: 1, origin: location.origin, autoplay: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0, iv_load_policy: 3, hl: 'ko', start: t0 })}`;
    el.onload = () => { const me2 = P; const hi = () => { if (P !== me2 || P.ready || pn() - P.born > 60000) return; post({ event: 'listening' }); setTimeout(hi, 250); }; hi(); };
    hole.replaceChildren(el);
  }
  function fresh(i, t) { Object.assign(P, { i, s: -1, t, t0: t, tAt: pn(), dur: 0, live: false, vid: '', load: pn(), back: 2000, held: 0, stuck: 0, err: '' }); }
  function kill() { P = null; hole.replaceChildren(); }
  addEventListener('message', (e) => {
    if (!P || e.origin !== HOST || e.source !== P.el.contentWindow) return;
    let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; } if (!m || typeof m !== 'object') return;
    if (!P.ready) { P.ready = true; for (const ev of ['onStateChange', 'onError']) post({ event: 'command', func: 'addEventListener', args: [ev] }); sound(); }
    if (m.event === 'onError') { failed(+m.info); return; }
    if (m.event === 'onStateChange') { state(+m.info); return; }
    const f = m.info; if (!f || typeof f !== 'object') return;
    const d = f.videoData; if (d && typeof d === 'object') { if (VID.test(d.video_id)) P.vid = d.video_id; if (P.vid === T.v && d.title && T.x !== str(d.title, 100)) { T.x = str(d.title, 100); paint(); onChange(); } P.live = !!d.isLive; }
    if (P.vid ? P.vid !== T.v : pn() - P.load < 400) return; // 앞 영상에서 늦게 온 것
    const g = f.progressState || {}, du = +(g.duration ?? f.duration), t = +(g.current ?? f.currentTime);
    if (du > 0) P.dur = du;
    if (Number.isFinite(t) && t >= 0) {
      // 재생 상태 알림을 놓쳤어도 시간이 흐르면 재생 중
      if (P.s !== 1 && t > P.t + 0.05 && t < P.t + 3 && pn() - P.tAt < 1500 && pn() - P.cmd > 800) state(1);
      P.t = t; P.tAt = pn();
    }
    if (Number.isFinite(+f.playerState) && f.playerState !== null) state(+f.playerState);
  });
  const touched = () => { if (P && document.activeElement === P.el) { tap = pn(); P.el.blur(); } }; // 영상을 직접 눌렀는지(광고 때문에 저절로 멈춘 것과 구별)
  addEventListener('blur', () => setTimeout(touched, 0));
  function state(s) {
    if (!T || !P || P.i !== T.i || s === P.s || (pn() - P.load < 400 && !(P.vid === T.v))) return;
    touched(); const by = pn() - tap < 1500; P.t = cur(); P.tAt = pn(); P.s = s;
    if (s === 1) { P.seen = T.i; P.err = ''; if (by && !T.play && !T.wait) { tap = -1e9; act({ play: 1, pos: cur() }); } }
    if (s === 2 && by && T.play && !T.wait) { tap = -1e9; act({ play: 0, pos: cur() }); }
    if (s === 0 && P.seen === T.i && T.play && !T.wait && (P.live || !P.dur || now() > P.dur - 5)) ended();
    paint();
  }
  function ended() { const n = list()[0]; if (n) start(n, 0, true); else act({ play: 0, pos: Math.max(0, P.dur - 0.5) }); }
  function failed(c) {
    P.err = [101, 150].includes(c) ? L('이 영상은 YouTube 안에서만 볼 수 있게 되어 있어요.', 'This video can only be watched on YouTube.') : c === 100 ? L('지워졌거나 비공개 영상이에요.', 'This video is private or was deleted.') : L('이 영상을 틀 수 없어요.', "This video can't be played.");
    const i = T.i; if (T.by === me.uid && Q.size) { P.err += L(' 다음 영상으로 넘어갈게요.', ' Moving on to the next one.'); setTimeout(() => { if (T && T.i === i && P && P.err && Q.size) next(); }, 3500); }
    paint();
  }
  function sound() { if (!P || !P.ready) return; post({ event: 'command', func: muted ? 'mute' : 'unMute', args: [] }); post({ event: 'command', func: 'setVolume', args: [vol] }); }

  // ── 상태 바꾸기(나) → 모두에게 ──
  const say = (o) => ({ t: 'yt', s: o.s, at: o.at, by: o.by, i: o.i, v: o.v, x: o.x, play: o.play, wait: o.wait, auto: o.auto || 0, pos: Math.round(now() * 100) / 100 });
  function act(o) {
    const base = T || { s: newId() }, m = { ...base, x: base.x || '', pos: now(), auto: 0, ...o, by: me.uid, at: Math.max(Date.now(), top + 1) };
    m.pos = Math.max(0, m.pos); take(m); call.broadcast(say(T));
  }
  function take(m) {
    const was = T; top = Math.max(top, m.at); T = { ...m, an: pn() };
    if (Q.delete(m.i) || !was || was.i !== m.i) gone.add(m.i);
    if (!was || was.s !== m.s) { if (was) dead.add(was.s); onBegin({ id: m.s, by: m.by, at: m.at }); }
    if (P) { P.back = 2000; P.cmd = P.seek = -1e9; if (!T.wait) P.held = 0; } // 바로 맞추게
    tick(); paint(); if (!was || was.i !== m.i || was.play !== m.play) onChange();
  }
  const start = (it, at = 0, auto = false) => act({ i: it.i, v: it.v, x: it.x || '', play: 1, wait: 1, pos: at, auto: auto ? 1 : 0 });
  function next() { const n = list()[0]; if (n) start(n); }
  const toggle = () => { if (!T) return; if (T.wait) { act({ wait: 0, play: 0 }); return; } const end = P && P.dur && now() >= P.dur - 1; act({ play: T.play ? 0 : 1, pos: !T.play && end ? 0 : now() }); };
  const seek = (s) => { if (T) act({ pos: Math.min(Math.max(0, s), P && P.dur ? Math.max(0, P.dur - 1) : 1e9), wait: 0 }); };

  // ── 맞추기: 0.25초마다 내 플레이어를 모두의 자리에 ──
  function tick() {
    if (!T) return;
    if (!P) { if (mode === 'off') return; make(); }
    touched(); const t = pn(), c = cur(), s = P.s, since = t - P.cmd;
    if (P.ready) {
      if (P.i !== T.i) { fresh(T.i, now()); cmd('loadVideoById', T.v, now()); }
      else if (P.err) { /* 못 트는 영상 */ }
      else if (T.wait) {
        if (s === 1 && c > P.t0 + 0.15) { // 내 영상이 실제로 나오기 시작
          if (T.by === me.uid) { act({ wait: 0, play: 1, pos: c }); return; }
          if (!P.held) P.held = t; if (since > 600) cmd('pauseVideo');
        } else if (!P.held && s !== 1 && s !== 3 && since > 3000) cmd('playVideo');
        if (P.held && t - P.held > HOLD) { act({ wait: 0, play: 1, pos: c }); return; } // 튼 사람이 너무 늦으면 먼저 시작
      } else if (!T.play) {
        if (s === 1 && since > 800 && t - tap > 1500) cmd('pauseVideo');
        else if (s === 2 && !P.live && Math.abs(c - T.pos) > DRIFT && t - P.seek > 1500) { P.seek = t; cmd('seekTo', T.pos, true); }
      } else {
        const w = now();
        if (s === 0) { if (!P.dur || w < P.dur - 5) { if (t - P.seek > 2000) { P.seek = t; cmd('seekTo', w, true); cmd('playVideo'); } } }
        else if (s === 1) {
          if (P.live || Math.abs(c - w) <= DRIFT) P.back = 2000;
          else if (t - P.seek > P.back) { P.back = Math.min(8000, P.back * 2); P.seek = t; cmd('seekTo', w + 0.15, true); } // 광고 중이면 안 먹으니 점점 뜸하게
        } else if (s !== 3 && since > 2500) cmd('playVideo');
      }
    }
    // 소리 나는 자동 재생을 브라우저가 막으면(아이폰 등) 영상을 직접 눌러야 함
    const idle = T.play && !P.held && s !== 1 && s !== 3; if (!idle) P.stuck = 0; else if (!P.stuck) P.stuck = t;
    const m = P.err || (!P.ready ? (t - P.born > 12000 ? L('YouTube 에 연결할 수 없어요.', "Can't reach YouTube.") : '') : idle && t - P.stuck > 4500 ? L('영상이 안 나오면 한 번 눌러 주세요.', "Tap once if the video doesn't start.") : T.wait && P.held ? L('모두 준비되면 시작해요…', 'Starting when everyone is ready…') : '');
    if (msg.textContent !== m) { msg.textContent = m; msg.hidden = !m; fit(); }
    if (!drag) { const d = P.dur; sk.max = Math.max(1, Math.floor(d)); const v = Math.min(now(), d || 1e9); sk.value = v; bar(v); set('.yv-d', P.live ? 'LIVE' : clock(d)); sk.disabled = P.live || !d; }
  }
  setInterval(tick, 250);

  let mode = 'off', drag = false;
  const set = (q, x) => { const e = $(q); if (e.textContent !== x) e.textContent = x; };
  const bar = (v) => { set('.yv-t', clock(v)); sk.style.setProperty('--k', `${(100 * v) / sk.max}%`); };
  function paint() {
    if (!T) return;
    const on = !!T.play, x = T.x || L('YouTube 영상', 'YouTube video'); set('.yv-nm', x); set('.yv-ti', x); $('.yv-ti').href = watchURL(T.v);
    for (const b of box.querySelectorAll('.yv-pp')) if (b.dataset.on !== String(on)) { b.dataset.on = on; b.innerHTML = icon(on ? 'pause' : 'play'); b.title = on ? L('일시정지', 'Pause') : L('재생', 'Play'); b.setAttribute('aria-label', b.title); }
    $('[data-y=next]').disabled = !Q.size; const mb = $('[data-y=mute]'), q = String(muted); if (mb.dataset.on !== q) { mb.dataset.on = q; mb.innerHTML = icon(muted ? 'volOff' : 'vol'); }
    vl.style.setProperty('--k', `${vol}%`);
  }
  const short = matchMedia('(max-height:500px) and (orientation:landscape)');
  // 크게: 남은 자리에 16:9 로 가장 크게 + 아래 조작 줄
  function fit() {
    if (mode !== 'full') return; if (short.matches) { inn.style.width = ''; box.classList.add('nar'); return; } // 가로로 든 휴대폰: 조작 줄을 한 줄로 줄이고 크기는 CSS 가
    const W = box.clientWidth, H = box.clientHeight; if (W <= 0 || H <= 0) return;
    const w = Math.min(W, 1280, Math.max(Math.min(W, 300), ((H - $('.yv-bar').offsetHeight) * 16) / 9)); inn.style.width = `${Math.floor(w)}px`; box.classList.toggle('nar', w < 620);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(box);
  addEventListener('resize', () => { box.style.left = box.style.top = ''; fit(); });
  function show(m) {
    if (!T) m = 'off'; if (m === mode) return; mode = m; box.hidden = m === 'off'; box.classList.toggle('mini', m === 'mini'); box.style.left = box.style.top = ''; if (m === 'mini') inn.style.width = ''; document.body.classList.toggle('ytmini', m === 'mini'); document.body.classList.toggle('ytfull', m === 'full');
    if (m !== 'off') { fit(); tick(); }
  }
  const DO = {
    toggle, next, big: openBig, list: openList, back: () => seek(now() - 10), fwd: () => seek(now() + 10), stop: onStop,
    mute() { muted = !muted; sound(); paint(); },
    full() { if (document.fullscreenElement) document.exitFullscreen(); else inn.requestFullscreen().catch(() => {}); },
  };
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-y]'); if (b && !b.disabled) DO[b.dataset.y](); });
  sk.addEventListener('input', () => { drag = true; bar(+sk.value); }); sk.addEventListener('change', () => { drag = false; seek(+sk.value); });
  vl.addEventListener('input', () => { vol = +vl.value; muted = false; sound(); paint(); try { localStorage.setItem('chill.yt', JSON.stringify({ v: vol })); } catch {} });
  // 작은 창은 위 줄을 잡고 옮긴다
  const hd = $('.yv-top'); let mv = null;
  hd.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; const r = box.getBoundingClientRect(); mv = [e.clientX - r.left, e.clientY - r.top]; hd.setPointerCapture(e.pointerId); });
  hd.addEventListener('pointermove', (e) => { if (!mv) return; box.style.left = `${Math.min(innerWidth - box.offsetWidth - 4, Math.max(4, e.clientX - mv[0]))}px`; box.style.top = `${Math.min(innerHeight - box.offsetHeight - 4, Math.max(4, e.clientY - mv[1]))}px`; });
  for (const k of ['pointerup', 'pointercancel']) hd.addEventListener(k, () => { mv = null; });

  // ── 목록 ──
  function put(it) { const o = Q.get(it.i); if (gone.has(it.i) || (!o && Q.size >= MAX)) return false; Q.set(it.i, o ? { ...o, x: it.x || o.x } : it); return !o; }
  async function titleOf(it) { // 제목을 못 받아 오면 그냥 둔다(틀면 플레이어가 알려 줌)
    try { const j = await (await fetch(`https://www.youtube.com/oembed?${new URLSearchParams({ format: 'json', url: watchURL(it.v) })}`)).json(), x = str(j.title, 100); if (!x || !Q.has(it.i)) return; put({ ...it, x }); call.broadcast({ t: 'ytq', a: [Q.get(it.i)] }); onChange(); } catch {}
  }
  return {
    get cur() { return T; }, get at() { return top; }, list, next, show, fit, now, toggle, seek,
    get player() { return P; },
    // 주소 넣기: 아무것도 안 틀었으면 바로, 아니면 목록 끝에
    add(text) {
      const y = parseYt(text); if (!y) return ''; const it = { i: newId(), v: y.v, x: '', n: myName(), o: Date.now() };
      if (!T) { start(it, y.at); return 'play'; }
      if (!put(it)) return 'full'; call.broadcast({ t: 'ytq', a: [it] }); paint(); onChange(); titleOf(it); return 'add';
    },
    // 찾은 영상 고르기 { v, x }: 바로 모두에게 틀기, 나중에(later)면 목록 끝에
    pick(y, later) { if (!y || !VID.test(y.v)) return ''; const it = { i: newId(), v: y.v, x: str(y.x, 100), n: myName(), o: Date.now() }; if (!later || !T) { start(it); return 'play'; } if (!put(it)) return 'full'; call.broadcast({ t: 'ytq', a: [it] }); paint(); onChange(); return 'add'; },
    play(i) { const it = Q.get(i); if (it) start(it); },
    drop(i) { if (!Q.delete(i)) return; gone.add(i); call.broadcast({ t: 'ytd', i }); paint(); onChange(); },
    end() { if (!T) return; dead.add(T.s); T = null; kill(); if (document.fullscreenElement === inn) document.exitFullscreen(); show('off'); onChange(); },
    onData(uid, m) {
      if (m.t === 'open') { const l = list(); for (let i = 0; i < l.length; i += 20) call.send(uid, { t: 'ytq', a: l.slice(i, i + 20) }); if (T) call.send(uid, say(T)); return; }
      if (m.t === 'ytq') { if (!Array.isArray(m.a)) return; let n = 0, last = null; for (const r of m.a.slice(0, 20)) { const it = cleanItem(r); if (it && it.i !== T?.i && put(it)) { n++; last = it; } } if (n === 1 && T && m.a.length === 1) toast(L(`${last.n || nameOf(uid)} 님이 다음 영상을 담았어요`, `${last.n || nameOf(uid)} queued a video`)); paint(); onChange(); return; }
      if (m.t === 'ytd') { if (!ID.test(m.i)) return; Q.delete(m.i); gone.add(m.i); paint(); onChange(); return; }
      const c = cleanState(m); if (!c || dead.has(c.s)) return;
      if (T && (c.at < T.at || (c.at === T.at && c.by <= T.by))) return;
      if (T && c.auto && c.i === T.i) return; // 여러 사람의 영상이 같이 끝나 똑같이 넘긴 것
      if (T && !c.x && c.v === T.v) c.x = T.x;
      take(c);
    },
  };
}
