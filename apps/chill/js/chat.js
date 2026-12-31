// 방 채팅: 마이크를 못 켜는 사람·링크 보내기용. 글은 P2P(DataChannel 'ct')로만 오가고 서버에도 기기에도 남지 않는다(늦게 온 사람은 그 뒤 글부터).
// 여는 버튼 #bChat(PC 는 위 줄, 휴대폰은 방 이름 줄 오른쪽 끝), 글은 그 사람 캠 위에 말풍선으로 뜨고(bubble.js), 캠 칸이 안 보이면 위 가운데 작은 알림, 닫혀 있으면 버튼에 빨간 점.
// 남이 보낸 값은 onData 에서 정리하고(길이·빠르기), 차단한 사람의 글은 안 보인다. 신고하면 그 사람이 쓴 글이 신고에 함께 실린다(linesOf).
import { L } from './i18n.js';
import { esc, icon, initial } from './util.js';

export const MAX = 300, KEEP = 200, BURST = 8, BURST_MS = 5000;
export const cleanLine = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX) : '');
// esc 를 거친 글에서 http(s) 주소만 링크로
export const linkify = (v) => esc(v).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer nofollow">${u}</a>`);

export function initChat({ call, me, btn, box, nameOf, photoOf, blocked, onWho, joined, onOpen, bubble = () => false, settled = () => null }) {
  const lines = [], seen = new Map(); // { u, n, v, at }, uid → 최근 받은 시각들
  let open = false, unread = 0;
  btn.innerHTML = icon('chat');
  box.innerHTML = `<div class="sh-h"><span>${L('채팅', 'Chat')}</span><button class="sh-x" data-c="x" aria-label="${L('닫기', 'Close')}">${icon('close')}</button></div>
    <div class="ch-list" role="log" aria-live="polite"></div>
    <form class="ch-f"><input name="v" maxlength="${MAX}" autocomplete="off" enterkeyhint="send" placeholder="${L('메시지', 'Message')}" aria-label="${L('메시지', 'Message')}"><button aria-label="${L('보내기', 'Send')}">${icon('up')}</button></form>`;
  const list = box.querySelector('.ch-list'), inp = box.querySelector('input');
  const time = (t) => new Date(t).toLocaleTimeString('sv', { hour: '2-digit', minute: '2-digit' });
  function paint() {
    btn.classList.toggle('dot', unread > 0);
    box.hidden = !open || !joined();
    if (box.hidden) return;
    const end = list.scrollHeight - list.scrollTop - list.clientHeight < 60, rows = lines.filter((x) => !blocked(x.u));
    list.innerHTML = rows.map((x, i) => {
      const mine = x.u === me.uid, head = !mine && rows[i - 1]?.u !== x.u, last = rows[i + 1]?.u !== x.u || rows[i + 1].at - x.at > 60000;
      return `${head ? `<button class="ch-n" data-u="${esc(x.u)}">${esc(x.n)}</button>` : ''}<div class="ch-m${mine ? ' my' : ''}"><p>${linkify(x.v)}</p>${last ? `<i>${time(x.at)}</i>` : ''}</div>`;
    }).join('') || `<div class="ch-0">${L('아직 글이 없어요', 'No messages yet')}</div>`;
    if (end) list.scrollTop = list.scrollHeight;
  }
  const add = (u, v) => { lines.push({ u, n: nameOf(u), v, at: Date.now() }); if (lines.length > KEEP) lines.shift(); };
  function set(v) { open = v; if (v) { unread = 0; document.querySelector('#notes .ct')?.remove(); onOpen?.(); } paint(); if (v) { fit(); list.scrollTop = list.scrollHeight; if (!matchMedia('(pointer:coarse)').matches) inp.focus(); } }
  // 휴대폰 키보드가 올라와도 입력칸이 가려지지 않게 남은 높이에 맞춘다
  function fit() { if (!open) return; const vv = window.visualViewport, H = vv ? vv.height + vv.offsetTop : innerHeight; box.style.maxHeight = `${Math.max(180, H - box.offsetTop - 10)}px`; list.scrollTop = list.scrollHeight; }
  window.visualViewport?.addEventListener('resize', fit); addEventListener('resize', fit);
  btn.onclick = () => set(!open);
  box.addEventListener('click', (e) => { if (e.target.closest('[data-c=x]')) set(false); const n = e.target.closest('[data-u]'); if (n) onWho(n.dataset.u); });
  box.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); set(false); } else e.stopPropagation(); }); // 치는 글자가 게임 단축키로 가지 않게
  box.querySelector('form').addEventListener('submit', (e) => {
    e.preventDefault(); const v = cleanLine(inp.value); if (!v || !joined()) return;
    inp.value = ''; bubble(me.uid, v); add(me.uid, v); call.broadcast({ t: 'ct', v }); paint(); list.scrollTop = list.scrollHeight;
  });
  function notice(u, v) {
    const nb = document.getElementById('notes'), el = document.createElement('div'), ph = photoOf(u); el.className = 'note in act ct';
    el.innerHTML = `<span class="av sm">${ph ? `<img src="${esc(ph)}" alt="" referrerpolicy="no-referrer">` : esc(initial(nameOf(u)))}</span><span><b>${esc(nameOf(u))}</b> ${esc(v)}</span>`;
    el.onclick = () => { el.remove(); set(true); };
    nb.querySelector('.ct')?.remove(); nb.prepend(el); while (nb.children.length > 3) nb.lastChild.remove(); requestAnimationFrame(() => el.classList.add('on'));
    setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 300); }, 5000);
  }
  return {
    paint, get lines() { return lines; }, get open() { return open; }, close: () => { if (open) set(false); },
    linesOf: (u) => lines.filter((x) => x.u === u).slice(-20).map((x) => `${time(x.at)} ${x.v}`).join('\n').slice(-2000),
    onData(uid, m) {
      const v = cleanLine(m.v), now = Date.now(); if (!v || blocked(uid)) return;
      const r = (seen.get(uid) || []).filter((t) => now - t < BURST_MS); if (r.length >= BURST) return; r.push(now); seen.set(uid, r);
      add(uid, v); if (!open) unread++; paint(); const show = () => { if (!blocked(uid) && !bubble(uid, v) && !open) notice(uid, v); }, w = settled(); if (w) w.then(show); else show();
    },
  };
}
