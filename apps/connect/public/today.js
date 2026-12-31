// Today: 오늘 지나간 길(빨간 선)과 그때 가까이 있던 사람들(빨간 동그라미 + 이름 + 함께한 시간).
// 마커 자리는 "그때 내 위치"다 — 남의 정확한 위치는 서버가 내려 주지 않는다.
import { h, icon, avatarEl, fmtSpent, fmtClock, localDate, switchEl, toast } from './ui.js';
import { waeLang } from './wae/wae-lang.js';
import * as tracker from './tracker.js';
import { peopleTotals, posAt, pathPieces, spread, stops, visibleSegs, segSecs } from './today-calc.js';

const RANGES = [10, 25, 50];
// 키가 필요 없는 OpenStreetMap 표준 타일(출처 표시 필요). 디자인처럼 밝은 회색은 CSS 필터(.leaflet-tile-pane)로.
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

let leaflet = null;
function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leaflet) return leaflet;
  document.head.append(h('link', { rel: 'stylesheet', href: '/vendor/leaflet/leaflet.css' }));
  leaflet = new Promise((res, rej) => {
    const s = h('script', { src: '/vendor/leaflet/leaflet.js' });
    s.onload = () => res(window.L); s.onerror = () => { leaflet = null; rej(new Error('Map could not be loaded')); };
    document.head.append(s);
  });
  return leaflet;
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = (name) => String(name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
function pinHtml(user, label) {
  const img = user.avatar && (/^data:image\//.test(user.avatar) || /^https:\/\//.test(user.avatar))
    ? `<img src="${esc(user.avatar)}" alt="" referrerpolicy="no-referrer">` : `<span>${esc(initials(user.name))}</span>`;
  return `<div class="pin"><div class="pin-av">${img}</div><b>${esc(user.name)}</b><small>${esc(label)}</small></div>`;
}

const dayLabel = (day) => {
  if (day === localDate()) return 'Today';
  if (day === localDate(Date.now() - 864e5)) return 'Yesterday';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
};
const shiftDay = (day, n) => { const [y, m, d] = day.split('-').map(Number); return localDate(new Date(y, m - 1, d + n).getTime()); };

const STATUS = {
  denied: 'Location permission is off for this site.',
  position: 'Waiting for your location…',
  unsupported: 'This browser cannot share location.',
  server: 'The location server is not set up yet.',
  network: 'Could not reach the server. Retrying…',
  auth: 'Please sign in again.',
  'sharing-off': 'Sharing is off.',
};

/**
 * @param {{app:HTMLElement, me:object, data:object, setMe:(me)=>void, go:(hash)=>void}} ctx
 * @returns cleanup
 */
export function viewToday({ app, me, data, setMe, go }) {
  let day = localDate();
  let range = 25;
  let time = null;          // 초, null = 하루 전체
  let rec = { pts: [], people: [] };
  let map = null; let L = null;
  let layers = null;
  let alive = true;
  let fitted = false;

  const mapEl = h('div', { class: 'today-map', role: 'region', 'aria-label': 'Map' });
  const mapWrap = h('div', { class: 'today-mapwrap' }, mapEl);
  const side = h('aside', { class: 'today-side' });
  const root = h('div', { class: 'today' }, mapWrap, side);
  app.replaceChildren(root);

  /* ---------- 공유 시작 카드 ---------- */
  const consent = h('div', { class: 'consent' },
    h('h2', {}, 'Share your location'),
    h('p', {}, 'Your path is only visible to you.'),
    h('p', {}, 'People show up when you were near each other and both of you share.'),
    h('p', { class: 'muted' }, 'Recording only runs while Connect is open.'),
    h('button', { class: 'btn', type: 'button', onClick: () => setSharing(true) }, 'Start sharing'));
  const paintConsent = () => {
    const show = !me.share && !rec.pts.length && day === localDate();
    if (show && !consent.isConnected) mapWrap.append(consent);
    if (!show) consent.remove();
  };

  // 위치 수집·이용 동의(처음 켤 때 한 번, 서버가 기록). 동의하면 true
  const askLocation = () => new Promise((ok) => {
    const ko = waeLang() === 'ko';
    const T = ko ? ['위치 정보 수집·이용 동의', ['목적: 오늘 경로와 함께 보낸 시간 보여 주기', '방법: Connect를 열어 둔 동안 약 15초마다 기기 위치 확인', '보관: 하루 기록 31일, 함께 보낸 시간은 계정을 지울 때까지', '보이는 사람: 정확한 위치는 나만. 가까이 있던 사람에게는 함께 보낸 시간만', '언제든 끄거나 기록을 지울 수 있고, 동의하지 않아도 다른 기능은 쓸 수 있어요'], '자세히', '취소', '동의하고 켜기']
      : ['Allow location use', ['Why: to show your path for the day and time spent together', 'How: your location is checked about every 15 seconds while Connect is open', 'Kept: daily records for 31 days, time together until you delete your account', 'Who sees it: only you see exact locations. People near you see time together', 'You can turn it off or delete your history any time. Other features work without it'], 'Details', 'Cancel', 'Agree and turn on'];
    const end = (v) => { box.classList.add('w-leave'); setTimeout(() => box.remove(), 200); ok(v); };
    const box = h('div', { class: 'overlay' }, h('div', { class: 'modal loc-ask', role: 'dialog', 'aria-modal': 'true' },
      h('h2', {}, T[0]), h('ul', {}, ...T[1].map((t) => h('li', {}, t))),
      h('a', { href: `https://eunupark.com/privacy?lang=${ko ? 'ko' : 'en'}`, target: '_blank', rel: 'noopener' }, T[2]),
      h('div', { class: 'loc-btns' }, h('button', { class: 'btn secondary', type: 'button', onClick: () => end(false) }, T[3]), h('button', { class: 'btn', type: 'button', onClick: () => end(true) }, T[4]))));
    document.body.append(box); box.querySelector('.btn:last-child').focus();
  });
  async function setSharing(on, agree) {
    try {
      me = await data.setShare(on, agree);
      setMe(me);
    } catch (e) {
      if (e.status === 409 && !agree) return (await askLocation()) ? setSharing(on, e.data?.version) : false;
      toast(e.status === 503 ? STATUS.server : e.message);
      return false;
    }
    if (on) tracker.start(data); else tracker.stop();
    paintSide(); paintConsent();
    return true;
  }

  /* ---------- 지도 ---------- */
  async function initMap() {
    try { L = await loadLeaflet(); } catch (e) { mapEl.replaceChildren(h('div', { class: 'map-error' }, e.message)); return; }
    if (!alive) return;
    map = L.map(mapEl, { zoomControl: true, attributionControl: true, worldCopyJump: true }).setView([37.5665, 126.978], 12);
    L.tileLayer(TILES, { attribution: ATTR, maxZoom: 19 }).addTo(map);
    layers = L.layerGroup().addTo(map);
    paintMap();
  }

  function paintMap() {
    if (!map) return;
    layers.clearLayers();
    const bounds = [];
    // 내 길
    const pieces = pathPieces(rec.pts);
    for (const line of pieces) {
      if (line.length === 1) L.circleMarker(line[0], { radius: 7, color: '#ff0000', weight: 0, fillOpacity: 0.9 }).addTo(layers);
      else L.polyline(line, { color: '#ff0000', weight: 11, opacity: 0.9, lineCap: 'round', lineJoin: 'round' }).addTo(layers);
      bounds.push(...line);
    }
    // 고른 시각의 내 자리
    if (time != null) {
      const p = posAt(rec.pts, time);
      if (p) L.circleMarker(p, { radius: 10, color: '#fff', weight: 4, fillColor: '#111', fillOpacity: 1 }).addTo(layers);
    }
    // 만난 사람: 구간마다 하나
    const vis = visibleSegs(rec.people, range, time);
    const at = spread(vis.map(({ seg }) => [seg.lat, seg.lng]));
    vis.forEach(({ user, seg }, i) => {
      const icon = L.divIcon({ className: 'pin-icon', html: pinHtml(user, fmtSpent(segSecs(seg))), iconSize: [110, 104], iconAnchor: [55, 27] });
      const m = L.marker(at[i], { icon, title: `${user.name} · ${fmtClock(seg.s * 1000)}–${fmtClock(seg.e * 1000)}`, riseOnHover: true }).addTo(layers);
      m.on('click', () => go(`#/u/${user.username}`));
      bounds.push(at[i]);
    });
    if (!fitted && bounds.length) {
      fitted = true;
      map.fitBounds(L.latLngBounds(bounds).pad(0.15), { maxZoom: 17 });
    } else if (!fitted && tracker.state.fix) {
      fitted = true;
      map.setView([tracker.state.fix.lat, tracker.state.fix.lng], 16);
    }
  }

  /* ---------- 오른쪽 패널 ---------- */
  function paintSide() {
    const first = rec.pts[0]?.[0]; const last = rec.pts[rec.pts.length - 1]?.[0];
    const totals = peopleTotals(rec.people, range, time);
    const places = stops(rec.pts);

    const dayNav = h('div', { class: 'day-nav' },
      h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'Previous day', disabled: day <= shiftDay(localDate(), -30), onClick: () => setDay(shiftDay(day, -1)) }, icon('left')),
      h('b', {}, dayLabel(day)),
      h('button', { type: 'button', class: 'icon-btn sm', 'aria-label': 'Next day', disabled: day >= localDate(), onClick: () => setDay(shiftDay(day, 1)) }, icon('right')));

    const chips = h('div', { class: 'opt-chips' }, RANGES.map((r) => h('button', {
      type: 'button', class: 'opt-chip', 'aria-pressed': String(r === range),
      onClick: () => { range = r; paintSide(); paintMap(); },
    }, `${r}M from me`)));

    let timeRow;
    if (first != null && last > first) {
      const clock = h('span', { class: 'opt-chip static' }, time == null ? 'All day' : fmtClock(time * 1000));
      const slider = h('input', { type: 'range', min: first, max: last, step: 60, value: time ?? last, 'aria-label': 'Time' });
      slider.addEventListener('input', () => { time = Number(slider.value); clock.textContent = fmtClock(time * 1000); paintMap(); paintLists(); });
      timeRow = h('div', { class: 'opt-time' }, slider,
        h('div', { class: 'opt-time-row' }, h('small', {}, fmtClock(first * 1000)), time != null
          ? h('button', { type: 'button', class: 'btn sm text', onClick: () => { time = null; paintSide(); paintMap(); } }, 'All day') : null,
        h('small', {}, fmtClock(last * 1000))));
      timeRow.prepend(h('div', { class: 'opt-head' }, h('span', { class: 'opt-label' }, 'Time'), clock));
    } else {
      timeRow = h('div', { class: 'opt-head' }, h('span', { class: 'opt-label' }, 'Time'), h('span', { class: 'opt-chip static' }, 'All day'));
    }

    const live = day === localDate();
    statusEl = h('p', { class: 'opt-status' });
    paintStatus();
    const sharing = h('div', { class: 'opt-box' },
      switchEl('Share location', me.share, setSharing),
      statusEl,
      me.share && live && tracker.wakeSupported() && switchEl('Keep screen on', tracker.wakeOn(), async (on) => {
        const ok = await tracker.setWake(on);
        if (on && !ok) { toast('This browser cannot keep the screen on.'); return false; }
        return true;
      }));

    lists.people = h('div', { class: 'opt-people' });
    lists.places = h('div', { class: 'opt-places' });
    // replaceChildren 은 null 을 "null" 글자로 넣으므로 빈 값을 거른다
    side.replaceChildren(...[
      dayNav,
      h('div', { class: 'opt-head' }, h('span', { class: 'opt-label' }, 'Range')), chips,
      timeRow,
      h('h3', { class: 'opt-title' }, 'People', h('small', {}, totals.length || '')), lists.people,
      places.length ? h('h3', { class: 'opt-title' }, 'Places', h('small', {}, places.length)) : null, lists.places,
      sharing].filter(Boolean));
    paintLists();
  }
  const lists = { people: null, places: null };
  let statusEl = null;
  function paintStatus() {
    if (!statusEl) return;
    const st = tracker.state;
    statusEl.textContent = me.share
      ? (st.error ? STATUS[st.error] || '' : st.lastSent ? (st.together ? `With ${st.together} ${st.together === 1 ? 'person' : 'people'} now` : st.near ? `${st.near} nearby` : st.settling ? 'Confirming your location' : 'Recording') : 'Starting…')
      : 'Off';
    statusEl.classList.toggle('on', me.share && !st.error);
  }

  function paintLists() {
    if (!lists.people) return;
    const totals = peopleTotals(rec.people, range, time);
    lists.people.replaceChildren(...(totals.length ? totals.map((t) => h('a', { class: 'person', href: `#/u/${t.user.username}` },
      avatarEl(t.user, 40),
      h('span', { class: 'person-name' }, t.user.name, h('small', {}, `${fmtClock(t.first * 1000)} – ${fmtClock(t.last * 1000)}`)),
      h('b', { class: 'person-time' }, fmtSpent(t.secs))))
      : [h('p', { class: 'opt-empty' }, rec.pts.length ? 'No one nearby in this range.' : 'Nothing recorded on this day.')]));
    const places = stops(rec.pts);
    lists.places.replaceChildren(...places.map((p) => {
      const here = rec.people.filter((x) => x.segs.some((g) => (g.d ?? 0) <= range && g.e >= p.s && g.s <= p.e));
      return h('button', {
        type: 'button', class: 'place',
        onClick: () => { map?.flyTo([p.lat, p.lng], 18, { duration: 0.6 }); time = Math.round((p.s + p.e) / 2); paintSide(); paintMap(); },
      },
      h('span', { class: 'place-time' }, h('b', {}, `${fmtClock(p.s * 1000)} – ${fmtClock(p.e * 1000)}`), h('small', {}, fmtSpent(p.e - p.s))),
      h('span', { class: 'place-faces' }, here.slice(0, 5).map((x) => avatarEl(x.user, 24)), here.length > 5 ? h('small', {}, `+${here.length - 5}`) : null));
    }));
  }

  async function setDay(d) {
    day = d; time = null; fitted = false;
    await load();
  }

  let loadToken = 0;
  async function load() {
    const tok = ++loadToken;
    try { rec = await data.getDay(day); } catch (e) { rec = { pts: [], people: [] }; if (e.code !== 'permission-denied') console.warn(e); }
    if (!alive || tok !== loadToken) return;
    paintSide(); paintMap(); paintConsent();
  }

  // 오늘이면 1분마다 다시 읽는다(새 경로·새 만남)
  const refresh = setInterval(() => { if (day === localDate() && !document.hidden && me.share) load(); }, 60_000);
  const offTracker = tracker.onChange(() => { if (alive) { if (!fitted) paintMap(); paintStatus(); } });

  if (me.share) tracker.start(data);
  paintSide();
  initMap();
  load();

  return () => {
    alive = false;
    clearInterval(refresh);
    offTracker();
    map?.remove();
  };
}
