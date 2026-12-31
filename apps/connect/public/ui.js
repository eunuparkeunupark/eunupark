// Shared DOM helpers (h, icons, mood faces(옛 일기용, 더 안 보여 줌), avatars, toast). 옛 Diary 의 ui.js 를 이어 쓴다.

export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') node.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k === 'html') node.innerHTML = v; // constant strings only
    else node.setAttribute(k, v === true ? '' : v);
  }
  const add = (c) => {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(add);
    else node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  };
  children.forEach(add);
  return node;
}

export const ICONS = {
  // 아래 툴바(채운 모양): 홈 · 이어진 나뭇가지(Today) · 채팅은 chat · 프로필
  home: '<svg viewBox="0 0 24 24"><path d="M11.1 2.9a1.4 1.4 0 0 1 1.8 0l8 6.7c.4.3.6.8.6 1.3v8.6c0 1.1-.9 2-2 2h-4a1 1 0 0 1-1-1v-4.7a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1v4.7a1 1 0 0 1-1 1h-4a2 2 0 0 1-2-2v-8.6c0-.5.2-1 .6-1.3l8-6.7Z"/></svg>',
  branch: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M12 19V14.5M12 14.5C12 10.5 5.2 11.5 5 6.5M12 14.5C12 10 12.2 8 12.2 5M12 14.5c0-3.4 6.6-2.4 7-5.5"/><g fill="currentColor" stroke="none"><circle cx="12" cy="19.6" r="3"/><circle cx="4.7" cy="6.6" r="2.7"/><circle cx="12.4" cy="3.9" r="2.7"/><circle cx="19.4" cy="8.2" r="2.7"/></g></svg>',
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="7.4" r="4.6"/><path d="M12 13.6c-4.9 0-9 2.6-9 6v.6c0 .7.6 1.3 1.3 1.3h15.4c.7 0 1.3-.6 1.3-1.3v-.6c0-3.4-4.1-6-9-6Z"/></svg>',
  send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20V5M5.5 11 12 4.5 18.5 11"/></svg>',
  lists: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M16 6.5h5M16 10.5h5M17.5 14.5h3.5"/></svg>',
  family: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="5" r="2.2"/><circle cx="18" cy="5" r="2.2"/><circle cx="12" cy="19" r="2.2"/><path d="M8.2 5h7.6M12 5v6M12 11v5.8"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 4.8 6.3 4.8c2 0 3.6 1.1 4.5 2.6.3.5 1.1.5 1.4 0 .9-1.5 2.5-2.6 4.5-2.6 3.6 0 5.4 3.6 3.9 7C19.5 16.4 12 21 12 21Z"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12c1.7-3.6 5.4-6.2 10-6.2S20.300 8.400 22 12c-1.700 3.600-5.400 6.200-10 6.200S3.700 15.600 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M12 3C6.5 3 2 6.6 2 11c0 2.3 1.2 4.4 3.2 5.8-.2 1.6-.9 3-1.8 4 2.4-.3 4.3-1.2 5.6-2.2.9.2 1.9.4 3 .4 5.5 0 10-3.6 10-8s-4.5-8-10-8Z"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12H4M10 5l-7 7 7 7"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m14.5 6-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9.5 6 6 6-6 6"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3.5M7.8 7.4 12 3.2l4.2 4.2"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v7A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4.2 4.2 0 0 0 6 0l3.2-3.2a4.24 4.24 0 0 0-6-6L12 6"/><path d="M14 10a4.2 4.2 0 0 0-6 0l-3.2 3.2a4.24 4.24 0 0 0 6 6L12 18"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
  photo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-9 8.5"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="14" height="14" rx="3"/><path d="m16.5 10 5-3v10l-5-3"/></svg>',
  music: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
  // 프로필 거르기: 모두(겹친 층) · 글만(글 줄)
  all: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3 9 4.8-9 4.8-9-4.8Z"/><path d="m3 12.2 9 4.8 9-4.8"/><path d="m3 16.6 9 4.8 9-4.8"/></svg>',
  text: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M4 10.7h16M4 15.3h16M4 20h9"/></svg>',
  play: '<svg viewBox="0 0 64 64"><path fill="#fff" stroke="#fff" stroke-width="8" stroke-linejoin="round" d="M16 10l36 22-36 22Z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>',
  files: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="14" height="14" rx="3"/><path d="M17 21H6a3 3 0 0 1-3-3V7"/><path d="m21 13-3.5-3.5L11 16"/></svg>',
  file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3V9Z"/><path d="M14 3v6h6"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.5"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  // 통화
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6.2 3.5h2.5a1.4 1.4 0 0 1 1.35 1l.85 3a1.4 1.4 0 0 1-.42 1.42L9 10.3a12.5 12.5 0 0 0 4.7 4.7l1.38-1.48a1.4 1.4 0 0 1 1.42-.42l3 .85a1.4 1.4 0 0 1 1 1.35v2.5a2.2 2.2 0 0 1-2.4 2.2C10.4 19.4 4.6 13.6 4 5.9a2.2 2.2 0 0 1 2.2-2.4Z"/></svg>',
  hang: '<svg viewBox="0 0 24 24"><path d="M12 8.6c-3.9 0-7.4 1.3-9.8 3.4-.9.8-1 2.1-.4 3.1l1 1.6c.5.8 1.5 1.1 2.4.7l2.5-1.1c.7-.3 1.1-1 1.1-1.7v-1.8a11.6 11.6 0 0 1 6.4 0v1.8c0 .7.4 1.4 1.1 1.7l2.5 1.1c.9.4 1.9.1 2.4-.7l1-1.6c.6-1 .5-2.3-.4-3.1-2.4-2.1-5.9-3.4-9.8-3.4Z"/></svg>',
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>',
  micOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 9.5V6a3 3 0 0 0-5.7-1.3M9 9v2a3 3 0 0 0 4.4 2.6M5.5 11.5a6.5 6.5 0 0 0 10.3 5.3M18.5 11.5c0 .9-.2 1.7-.5 2.5M12 18v3M4 3.5l16 17"/></svg>',
  videoOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5h4.5a3 3 0 0 1 3 3v4.5M16.5 16.6A3 3 0 0 1 13.5 19h-8a3 3 0 0 1-3-3V8a3 3 0 0 1 2.2-2.9M16.5 10.5l5-3v9l-3-1.8M4 3.5l16 17"/></svg>',
  flip: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5A8.5 8.5 0 0 1 19.5 8M20 4v4.5h-4.5M20 14.5A8.5 8.5 0 0 1 4.5 16M4 20v-4.5h4.5"/></svg>',
  shrink: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 4l-6 6M14 5v5h5M4 20l6-6M10 19v-5H5"/></svg>',
  group: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.5-3.4 2.8-5.3 6-5.3s5.5 1.9 6 5.3M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.6c2 .7 3.2 2.4 3.5 4.9"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4ZM13.5 6.5l4 4"/></svg>',
  // 공개범위: 지구 · 로그인한 사람 · 친구 둘 · 별 · 자물쇠
  v_anyone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3Z"/></svg>',
  v_members: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6.3 18.9c.9-2.5 3-3.9 5.7-3.9s4.8 1.4 5.7 3.9"/></svg>',
  v_friends: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.5-3.4 2.8-5.3 6-5.3s5.5 1.9 6 5.3M15.5 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.6c2 .7 3.2 2.4 3.5 4.9"/></svg>',
  v_close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.7l5.9-.9Z"/></svg>',
  v_only: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m7 10 5 5 5-5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
};
export const icon = (name) => h('span', { class: 'ico', html: ICONS[name] });

// 1 = 아주 나쁨(빨강) … 5 = 아주 좋음(초록)
export const MOOD_COLORS = ['#d9453d', '#ee8a3c', '#e9c440', '#8fbf45', '#3f8f3c'];
const MOUTHS = [
  'M8 17c1.2-2 2.6-3 4-3s2.8 1 4 3', // 크게 찡그림
  'M8.5 16.2c1-1.1 2.2-1.6 3.5-1.6s2.5.5 3.5 1.6',
  'M8.5 15.5h7',
  'M8.5 14.8c1 1.1 2.2 1.6 3.5 1.6s2.5-.5 3.5-1.6',
  'M8 14c1.2 2 2.6 3 4 3s2.8-1 4-3', // 활짝
];
/** 기분 얼굴 SVG. colored=false 면 회색(작성 화면의 선택 안 된 상태). */
export function moodFace(mood, colored = true) {
  const fill = colored ? MOOD_COLORS[mood - 1] : '#d9d9d9';
  const ink = colored ? 'rgba(0,0,0,.55)' : '#a3a3a3';
  return h('span', {
    class: 'face',
    html: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${fill}" stroke="rgba(0,0,0,.18)" stroke-width="1"/>`
      + `<circle cx="8.6" cy="9.6" r="1.25" fill="${ink}"/><circle cx="15.4" cy="9.6" r="1.25" fill="${ink}"/>`
      + `<path d="${MOUTHS[mood - 1]}" fill="none" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"/></svg>`,
  });
}

function initialsEl(user, size) {
  const name = user?.name || '?';
  let hue = 0;
  for (const ch of name) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  return h('span', { class: 'avatar', style: { width: `${size}px`, height: `${size}px`, background: `hsl(${hue} 40% 46%)`, fontSize: `${Math.round(size * 0.4)}px` } }, initials);
}

/** 둥근 프로필 사진. 사진이 없거나 못 불러오면(예: 만료된 Google 사진 주소) 이니셜로 대신한다. */
export function avatarEl(user, size) {
  const src = user?.avatar && (/^data:image\//.test(user.avatar) || /^https:\/\//.test(user.avatar)) ? user.avatar : null;
  if (!src) return initialsEl(user, size);
  const img = h('img', {
    class: 'avatar', src, alt: '', referrerpolicy: 'no-referrer', decoding: 'async', width: size, height: size,
    style: { width: `${size}px`, height: `${size}px` },
  });
  img.addEventListener('error', () => img.replaceWith(initialsEl(user, size)), { once: true });
  return img;
}

/** 'YYYY-MM-DD'(로컬 날짜). */
export const localDate = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** 길이(초) → '3:07' */
export const fmtDur = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');
/** 파일 크기 → '3.2MB' */
export const fmtSize = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round((n || 0) / 1024))}KB`);
/** 몇 번째 글인지: '#3' */
export const seqLabel = (e) => `#${e.seq}`;
export const fmtDate = (s) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return y ? new Date(y, m - 1, d).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
};

/** 시각까지: 'Dec 30, 2026, 3:12 PM' */
export const fmtWhen = (t) => new Date(t).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

export function timeAgo(t) {
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s >= 604800) return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: s >= 31536000 ? 'numeric' : undefined });
  const units = [['d', 86400], ['h', 3600], ['m', 60]];
  for (const [u, n] of units) if (s >= n) return `${Math.floor(s / n)}${u} ago`;
  return 'just now';
}

export function toast(msg, ms = 3200) {
  const t = document.querySelector('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove('show'), ms);
}

/** 함께 보낸 시간(초) → '2d 21h' · '3h 20m' · '12m' · '<1m' */
export function fmtSpent(secs) {
  const s = Math.max(0, Math.round(secs || 0));
  const d = Math.floor(s / 86400); const hh = Math.floor((s % 86400) / 3600); const m = Math.floor((s % 3600) / 60);
  if (d) return hh ? `${d}d ${hh}h` : `${d}d`;
  if (hh) return m ? `${hh}h ${m}m` : `${hh}h`;
  return m ? `${m}m` : '<1m';
}
/** 친분 단계(함께 보낸 시간) */
export const LEVELS = [[50 * 3600, 'Best'], [10 * 3600, 'Close'], [3600, 'Friend'], [0, 'Acquaintance']];
export const levelOf = (secs) => LEVELS.find(([min]) => secs >= min)[1];
/** 시각 → '5:30 PM' */
export const fmtClock = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** 켬/끔 스위치(디자인의 Public 토글). onChange(on) 이 실패하면 되돌린다. */
export function switchEl(label, on, onChange) {
  const btn = h('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(!!on) }, h('i'));
  btn.addEventListener('click', async () => {
    const next = btn.getAttribute('aria-checked') !== 'true';
    btn.setAttribute('aria-checked', String(next)); btn.disabled = true;
    try { if ((await onChange(next)) === false) btn.setAttribute('aria-checked', String(!next)); } catch (e) { btn.setAttribute('aria-checked', String(!next)); toast(e.message); }
    btn.disabled = false;
  });
  return h('label', { class: 'switch-row' }, h('span', {}, label), btn);
}
