// 메모장(플랜 탭): 방 사람 모두가 같은 글을 동시에 고치는 회의 메모. 위에 메모 이름 줄(첫 줄이 이름) + 아래 글 칸 하나.
// 저장은 plansync.js 의 'memo' 문서: m:<id> = 메모가 있음, t:<id>:<사람> = 그 사람이 넣은 글과 지운 글자. 사람마다 자기 것만 쓰고 memotext.js 가 하나로 합친다.
// 보내기: 'mdo' 바뀐 것만(0.12초마다), 앞 판이 다르면 'bdq' 로 통째로 다시 달라고 한다(그림판과 같음).
import { L } from './i18n.js';
import { esc, icon, askBox } from './util.js';
import { newKey, MEMO_MAX } from './plansync.js';
import { hunk, short, build, edit, apply, caret, titleOf, nextLine } from './memotext.js';

const MAX = 20, SEND = 120;
export function initMemo({ S, me, call, nameOf, toast, onChange }) {
  const D = new Map(), typing = new Map(), ME = short(me.uid); // 메모 id → 합친 글(build 의 결과) · 쓰는 중인 사람 uid → { id, at }
  let id = '', on = false, comp = false, wait = false, fresh = false, timer = 0, sentAt = 0; // wait = 조합하는 동안 남의 글이 들어와 있음 · fresh = + 로 만든 빈 메모
  const el = document.createElement('div'); el.className = 'mm';
  const head = document.createElement('div'); head.className = 'mm-top';
  head.innerHTML = `<div class="mm-tabs"></div><span class="mm-acts"><button type="button" class="pn-i" data-m="copy" aria-label="${L('복사', 'Copy')}" title="${L('복사', 'Copy')}">${icon('copy')}</button><button type="button" class="pn-i" data-m="save" aria-label="${L('파일로 저장', 'Save as a file')}" title="${L('파일로 저장', 'Save as a file')}">${icon('down')}</button><button type="button" class="pn-i" data-m="del" aria-label="${L('메모 지우기', 'Delete note')}" title="${L('메모 지우기', 'Delete note')}">${icon('trash')}</button></span>`;
  el.innerHTML = `<div class="mm-box"><textarea class="mm-in" maxlength="${MEMO_MAX}" spellcheck="false" autocomplete="off" aria-label="${L('메모', 'Note')}" placeholder="${L('여기에 쓰면 모두에게 바로 보여요', 'Everyone sees what you write here')}"></textarea><span class="mm-who" role="status"></span></div>`;
  const tabs = head.querySelector('.mm-tabs'), inp = el.querySelector('.mm-in'), who = el.querySelector('.mm-who');
  const all = () => S.list('memo', 'm:'), mk = (i) => `m:${i}`, tk = (i, u = me.uid) => `t:${i}:${u}`, owner = (k) => k.slice(k.indexOf(':', 2) + 1), noteOf = (k) => k.split(':')[1];
  const parts = (i) => { const o = []; for (const [k, e] of S.data.memo) if (e.v && k.startsWith(`t:${i}:`)) o.push({ c: short(owner(k)), a: e.v.a, x: e.v.x }); return o; };
  const doc = (i) => { let v = D.get(i); if (!v) D.set(i, v = build(parts(i))); return v; };
  // 칸에 쓴 것을 내 것에 넣고 모두에게
  function flush() {
    clearTimeout(timer); timer = 0; if (!id || inp.dataset.id !== id) return; const to = inp.value.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' '), v = doc(id); if (to === v.x) return; sentAt = performance.now();
    const k = tk(id), e = S.data.memo.get(k), mine = (e && e.v) || { a: [], x: [] }, was = e ? e.t : 0, op = edit(v, to, ME, mine);
    if (!S.get('memo', mk(id))) S.put('memo', { [mk(id)]: { o: Date.now() } });
    if (!op || !S.put('memo', { [k]: apply(mine, op) }, { quiet: true })) { D.delete(id); toast(L('더 쓸 수 없어요', "Can't add any more")); show(); return; }
    call.broadcast({ t: 'mdo', k, was, at: S.data.memo.get(k).t, ...op });
  }
  const soon = () => { if (!timer) timer = setTimeout(() => { flush(); paint(); }, Math.max(0, SEND - (performance.now() - sentAt))); };
  // 저장된 것이 바뀜(남이 쓴 것·처음 불러온 것)
  function got(key) {
    const i = noteOf(key); if (key[0] === 'm') { if (!S.get('memo', key)) { D.delete(i); if (i === id) { const had = inp.value.trim(); id = ''; if (on && had) toast(L('메모가 지워졌어요', 'The note was deleted')); } } return; }
    if (i !== id || !on) { D.delete(i); return; }
    if (comp) { wait = true; return; } // 한글을 조합하는 동안은 칸을 안 건드린다
    again();
  }
  // 내가 쓰던 것을 먼저 넣고(보이던 글 기준), 남의 것까지 다시 합쳐 보여 준다
  function again() { wait = false; flush(); const was = doc(id); D.delete(id); show(was); }
  function show(was) {
    const v = doc(id); if (inp.value === v.x) return; const f = document.activeElement === inp, a = inp.selectionStart, b = inp.selectionEnd, y = inp.scrollTop;
    inp.value = v.x; if (f) { const p = was ? caret(was, v, a) : Math.min(a, v.x.length); inp.setSelectionRange(p, was && b !== a ? Math.max(p, caret(was, v, b)) : p); } inp.scrollTop = y;
  }
  // 바뀐 것만 받기
  function onData(uid, m) {
    if (m.t === 'bdq') { const k = String(m.k || ''); if (k.startsWith('t:') && owner(k) === me.uid) S.sendKey(uid, 'memo', k); return; }
    const k = String(m.k || ''), at = +m.at; if (!/^t:[a-z0-9]{1,12}:/.test(k) || owner(k) !== uid || !(at > 0)) return; const e = S.data.memo.get(k); if (e && e.t >= at) return;
    typing.set(uid, { id: noteOf(k), at: Date.now() }); setTimeout(paintWho, 2600);
    const arr = (x) => (Array.isArray(x) ? x.slice(0, 8000).filter(Array.isArray) : []), op = { a: arr(m.a), e: typeof m.e === 'string' ? m.e.slice(0, 150000) : '', x: arr(m.x) };
    if (!S.patch(uid, 'memo', k, +m.was, at, apply((e && e.v) || { a: [], x: [] }, op))) call.send(uid, { t: 'bdq', d: 'memo', k }); paintWho();
  }
  function paintWho() {
    const n = [...new Set([...typing].filter(([, v]) => v.id === id && Date.now() - v.at < 2500).map(([u]) => nameOf(u)))].slice(0, 3), t = n.length ? L(`${n.join(', ')} 쓰는 중`, `${n.join(', ')} typing`) : ''; if (who.textContent !== t) who.textContent = t;
  }
  let tabH = '';
  function paint() {
    if (!on) return; const l = all();
    if (!l.some((x) => x.id === id) && (!id || (!fresh && (inp.dataset.id !== id || (l.length && !inp.value.trim()))))) id = l.length ? l[l.length - 1].id : newKey();
    const has = l.some((x) => x.id === id), rows = has ? l : [...l, { id }]; if (has) fresh = false;
    if (inp.dataset.id !== id) { inp.dataset.id = id; inp.value = doc(id).x; inp.scrollTop = 0; wait = false; }
    const h = `${rows.map((x) => `<button type="button" class="pn-chip${x.id === id ? ' on' : ''}" data-m="open" data-v="${x.id}">${esc(titleOf(x.id === id ? inp.value : doc(x.id).x) || L('새 메모', 'New note'))}</button>`).join('')}${l.length < MAX ? `<button type="button" class="pn-i mm-add" data-m="new" aria-label="${L('새 메모', 'New note')}" title="${L('새 메모', 'New note')}">${icon('plus')}</button>` : ''}`;
    if (h !== tabH) { tabH = h; const x = tabs.scrollLeft; tabs.innerHTML = h; tabs.scrollLeft = x; tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    const none = !inp.value.trim(); for (const k of ['copy', 'save']) head.querySelector(`[data-m=${k}]`).disabled = none; head.querySelector('[data-m=del]').disabled = !has && none; paintWho();
  }
  inp.addEventListener('compositionstart', () => { comp = true; });
  inp.addEventListener('compositionend', () => { comp = false; setTimeout(() => { if (!comp && wait && on) { again(); paint(); } }, 0); });
  inp.addEventListener('input', soon);
  inp.addEventListener('keydown', (e) => {
    e.stopPropagation(); if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const r = nextLine(inp.value, inp.selectionStart, inp.selectionEnd); if (!r) return; e.preventDefault();
    const h = hunk(inp.value, r.x); inp.setSelectionRange(h.i, h.i + h.d); // 되돌리기(Ctrl+Z)가 되게 브라우저 명령으로
    if (!document.execCommand(h.s ? 'insertText' : 'delete', false, h.s)) { inp.value = r.x; soon(); } inp.setSelectionRange(r.p, r.p);
  });
  head.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; e.stopPropagation(); const k = b.dataset.m, x = inp.value, name = titleOf(x) || L('메모', 'Note');
    if (k === 'open') { flush(); fresh = false; id = b.dataset.v; paint(); }
    else if (k === 'new') { flush(); if (S.get('memo', mk(id)) || x.trim()) id = newKey(); fresh = true; paint(); inp.focus(); }
    else if (k === 'copy') { try { await navigator.clipboard.writeText(x); toast(L('복사했어요', 'Copied')); } catch { inp.select(); document.execCommand('copy'); } }
    else if (k === 'save') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([x], { type: 'text/plain;charset=utf-8' })); a.download = `${name.replace(/[\\/:*?"<>|]/g, ' ').trim()}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); }
    else if (k === 'del') {
      const i = id; if (x.trim() && !await askBox({ title: L('이 메모를 지울까요?', 'Delete this note?'), text: L('방 사람 모두에게서 지워져요.', 'It will be deleted for everyone in the room.'), yes: L('지우기', 'Delete'), no: L('취소', 'Cancel') })) return;
      if (id === i) { clearTimeout(timer); timer = 0; id = ''; inp.dataset.id = ''; inp.value = ''; } D.delete(i); const o = {}; for (const [q, e] of S.data.memo) if (e.v && noteOf(q) === i) o[q] = null; S.put('memo', o); paint(); onChange();
    }
  });
  addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  return { el, head, got, onData, paint, flush, text: (i = id) => doc(i).x, get id() { return id; }, show(v) { if (on && !v) { flush(); S.flush('memo'); } if (v && !on) { D.clear(); inp.dataset.id = ''; } on = v; if (v) paint(); } };
}
