// WAE 공통 셸(정적 앱용). 정본: packages/wae-ui/wae-shell.js — scripts/sync-ui.sh 로 각 앱에 복사한다.
// wae.css 와 같이 쓴다. React 앱(hot, study, pin)은 같은 클래스를 쓰는 자체 컴포넌트를 쓴다.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const ICONS = {
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  heartFill: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7"/><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg>',
};

// <span class="w-logo"><span class="w-logo-name">Name</span></span>.
export function logoHTML(name, { href, size, tag } = {}) {
  const cls = 'w-logo' + (size === 'lg' ? ' w-logo-lg' : size === 'gate' ? ' w-logo-gate' : '');
  const inner = `<span class="w-logo-name">${esc(name)}</span>`;
  const el = tag || (href ? 'a' : 'span');
  return `<${el} class="${cls}"${href ? ` href="${esc(href)}"` : ''} aria-label="${esc(name)}">${inner}</${el}>`;
}

import { t, waeLang } from './wae-lang.js';
import { createFsButton } from './wae-fullscreen.js';
export { t, waeLang, createFsButton };

function avatarInner(user) {
  const photo = user && (user.photo || user.picture || user.photoURL);
  if (photo) return `<img src="${esc(photo)}" alt="" referrerpolicy="no-referrer">`;
  const n = (user && (user.name || user.displayName || user.email)) || '?';
  return esc(n.trim().charAt(0).toUpperCase() || '?');
}

// 오른쪽 위 프로필. items: [{label, onClick}] (앱별 항목) — 그 뒤에 Settings, Sign out, (관리자만) 빨간 Admin 이 붙는다.
// Admin 여부는 SSO 세션의 user.admin(window.__waeUser, auth client.js 가 채움)이나 옵션 admin 으로 정한다.
// 메뉴는 열 때마다 새로 그리므로, 세션 확인이 프로필보다 늦게 끝나도 반영된다.
// 아바타 왼쪽에 전체화면 버튼이 붙는다. 자기 전체화면 버튼이 있는 앱은 fullscreen: false.
// 반환값의 destroy() 로 바깥 클릭 리스너를 정리한다.
export const WHY_ORIGIN = 'https://eunupark.com';
export const ADMIN_ORIGIN = 'https://admin.eunupark.com';
export function mountProfile(container, { user, items = [], onSignOut, admin, fullscreen = true } = {}) {
  container.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'w-profile';
  wrap.innerHTML = `<button type="button" class="w-avatar" aria-haspopup="menu" aria-expanded="false" aria-label="Account">${avatarInner(user)}</button><div class="w-menu" role="menu" hidden></div>`;
  const fs = fullscreen ? createFsButton() : null;
  if (fs) wrap.prepend(fs.el);
  const btn = wrap.querySelector('.w-avatar');
  const menu = wrap.querySelector('.w-menu');
  const build = () => {
    menu.innerHTML = '';
    const adm = admin !== undefined ? !!admin : !!((user && user.admin) || (typeof window !== 'undefined' && window.__waeUser && window.__waeUser.admin));
    // 앱이 넘긴 "Settings" 는 공통 설정과 겹치므로 뺀다
    const own = items.filter((it) => it === '-' || !/^settings$/i.test(String(it.label).trim()));
    const all = [...own, { label: t('settings'), href: WHY_ORIGIN + '/settings' }, { label: t('signOut'), onClick: onSignOut, signout: true }];
    if (adm) all.push({ label: t('admin'), href: ADMIN_ORIGIN, admin: true });
    for (const it of all) {
      if (it === '-') { menu.appendChild(document.createElement('hr')); continue; }
      const b = document.createElement(it.href ? 'a' : 'button');
      if (it.href) b.href = it.href; else b.type = 'button';
      b.setAttribute('role', 'menuitem'); b.textContent = it.label;
      if (it.signout) b.dataset.signout = '';
      if (it.admin) b.classList.add('w-admin');
      if (!it.href) b.addEventListener('click', (e) => { e.stopPropagation(); close(); it.onClick && it.onClick(); });
      menu.appendChild(b);
    }
  };
  const open = () => { build(); menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); };
  const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  btn.addEventListener('click', (e) => { e.stopPropagation(); menu.hidden ? open() : close(); });
  const onDoc = (e) => { if (!wrap.contains(e.target)) close(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('click', onDoc);
  document.addEventListener('keydown', onKey);
  container.appendChild(wrap);
  return { el: wrap, close, destroy() { document.removeEventListener('click', onDoc); document.removeEventListener('keydown', onKey); fs?.destroy(); wrap.remove(); } };
}

// 로그인 게이트. state: 'loading'(로고만) | 'login'(로고 + 버튼) | 'hidden'.
export function createGate({ name, onLogin, label } = {}) {
  let el = document.querySelector('.w-gate');
  if (!el) {
    el = document.createElement('div');
    el.className = 'w-gate';
    el.innerHTML = `${logoHTML(name, { size: 'gate' })}<button type="button" class="w-btn w-lg w-gate-btn" hidden></button>`;
    document.body.appendChild(el);
  }
  const btn = el.querySelector('.w-gate-btn');
  // 버튼 글자는 공통 언어 설정을 따른다(label 을 주면 그 글자 그대로)
  const paint = () => { btn.textContent = label || t('login'); };
  paint();
  if (!label && typeof window !== 'undefined') window.addEventListener('wae:prefs', paint);
  btn.onclick = () => onLogin && onLogin();
  const set = (state) => {
    el.hidden = state === 'hidden';
    btn.hidden = state !== 'login';
    document.documentElement.classList.toggle('w-gated', state !== 'hidden');
  };
  return { el, set, loading: () => set('loading'), login: () => set('login'), hide: () => set('hidden') };
}

// 오른쪽 아래 + 버튼
export function createFab(onClick, { label = 'New', id } = {}) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'w-fab'; b.setAttribute('aria-label', label); b.title = label;
  if (id) b.id = id;
  b.innerHTML = ICONS.plus;
  b.addEventListener('click', onClick);
  document.body.appendChild(b);
  return b;
}
