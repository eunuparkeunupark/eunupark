// 클릭하는 창 하나(공지판·건의함 등): 열면 마우스를 풀고, 닫는 클릭·키 안에서 controls.relock() 으로 다시 잠근다.
// 바깥(어두운 바탕)을 누르거나 Esc 로 닫는다. 스타일은 index.html 의 #wpanel.
import { shared } from './shared.js';
export const createPanel = shared((A) => {
  const root = document.createElement('div'); root.id = 'wpanel'; root.hidden = true; document.body.appendChild(root);
  let cur = null;
  function close() {
    if (!cur) return;
    const c = cur; cur = null; root.hidden = true; root.replaceChildren();
    if (c.onClose) c.onClose();
    A.controls?.relock();
  }
  function open(node, onClose) {
    if (cur) { const c = cur; cur = null; if (c.onClose) c.onClose(); }
    A.controls.unlock();
    root.replaceChildren(node); root.hidden = false; cur = { onClose };
    const f = node.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 30);
  }
  root.addEventListener('pointerdown', (e) => { if (e.target === root) { e.preventDefault(); close(); } });
  addEventListener('keydown', (e) => { if (cur && e.key === 'Escape') { e.preventDefault(); close(); } }, true);
  // 창이 떠 있으면 게임 키가 안 먹게(입력칸 밖에서 누른 키)
  for (const t of ['keydown', 'keyup']) root.addEventListener(t, (e) => e.stopPropagation());
  return { open, close, get isOpen() { return !!cur; } };
});

// 작은 DOM 도우미
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') el.className = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (v != null && v !== false) el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : String(c));
  return el;
}
export const fmtDate = (ts) => { const d = new Date(ts || 0); return `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
