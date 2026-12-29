// 방금 있던 방: 실수로 끊었거나, 휴대폰이 앱을 닫아 버렸을 때 로비에서 한 번에 돌아간다(이 기기에만, 10분).
import { L } from './i18n.js';
import { esc, validRoom } from './util.js';
const KEY = 'chill.last', KEEP = 600000;
export const keepLast = (id, name) => { try { localStorage.setItem(KEY, JSON.stringify({ id, name: String(name || '').slice(0, 30), at: Date.now() })); } catch {} };
export const dropLast = () => { try { localStorage.removeItem(KEY); } catch {} };
export function lastRoom() {
  try { const r = JSON.parse(localStorage.getItem(KEY) || 'null'); return r && validRoom(r.id) && Date.now() - r.at < KEEP ? r : null; } catch { return null; }
}
export const againHTML = () => { const r = lastRoom(); return r ? `<div class="fr bar"><span class="fr-n"><b>${esc(r.name || L('방금 있던 방', 'Your last call'))}</b>${r.name ? `<i>${L('방금 있던 방', 'Your last call')}</i>` : ''}</span><span class="fr-b"><button class="sh-b yes" data-f="again">${L('다시 들어가기', 'Rejoin')}</button><button class="sh-b" data-f="noagain">${L('닫기', 'Close')}</button></span></div>` : ''; };
