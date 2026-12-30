// WAE 공통 신고 창. 정본: packages/wae-ui/wae-report.js — scripts/sync-ui.sh 로 각 앱에 복사한다.
// 신고는 Firestore wae_reports 한 곳에 모이고 관리자만 읽는다(admin.eunupark.com/reports).
// 차단은 connect_blocks/{나}/u/{상대} 를 모든 앱이 같이 쓴다: 한 곳에서 차단하면 다른 앱에서도 안 보인다.
//   openReport({ app: 'chill', from: uid, target, name, kind: 'user', ref: '방 코드', sample: '글자', send: (doc) => addDoc(…), block: () => … })
import { waeLang } from './wae-lang.js';

export const REASONS = [
  ['abuse', '욕설·괴롭힘·협박', 'Abuse, bullying or threats'],
  ['sexual', '성적인 말이나 행동', 'Sexual content or behavior'],
  ['minor', '아동·청소년에게 해로움', 'Harm to a child or teen'],
  ['hate', '혐오·차별', 'Hate or discrimination'],
  ['privacy', '개인정보·사생활 침해', 'Private information'],
  ['spam', '스팸·사기', 'Spam or scam'],
  ['other', '기타', 'Something else'],
];
export const reasonLabel = (k, lang = 'ko') => { const r = REASONS.find((x) => x[0] === k); return r ? r[lang === 'en' ? 2 : 1] : String(k || ''); };

const cut = (v, n) => String(v ?? '').slice(0, n);
/** 규칙(wae_reports)이 받는 모양 그대로. ts 는 앱이 serverTimestamp() 로 넣는다. */
export function reportDoc({ app, from, target, name, kind = 'user', ref = '', sample = '', reason, note = '' }) {
  return { app: cut(app, 20), from, target: cut(target, 128), tname: cut(name, 80), kind: kind === 'content' ? 'content' : 'user',
    ref: cut(ref, 300), sample: cut(sample, 2000), reason, note: cut(note, 500) };
}

const T = {
  ko: { title: (n) => `${n} 신고`, note: '무슨 일이 있었나요? (선택)', block: '이 사람 차단하기', send: '신고하기', only: '차단만', unblock: '차단 풀기', blocked: '차단한 사람', none: '차단한 사람이 없어요', close: '닫기', cancel: '취소', done: '신고했어요. 확인하고 조치할게요.', fail: '신고를 보내지 못했어요. 잠시 뒤 다시 해 주세요.' },
  en: { title: (n) => `Report ${n}`, note: 'What happened? (optional)', block: 'Block this person', send: 'Report', only: 'Block only', unblock: 'Unblock', blocked: 'Blocked people', none: 'No one', close: 'Close', cancel: 'Cancel', done: 'Reported. We will review it.', fail: 'Could not send the report. Please try again.' },
};
const CSS = `.w-report{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.4);display:grid;place-items:center;padding:16px;font-family:var(--w-font);color:var(--w-text)}
.w-report form{width:min(400px,100%);max-height:calc(100dvh - 32px);overflow:auto;box-sizing:border-box;background:var(--w-surface);border-radius:var(--w-r-lg);box-shadow:var(--w-sh-pop);padding:20px;display:grid;gap:12px;text-align:left}
.w-report h2{margin:0;font-size:var(--w-fs-lg);font-weight:700;overflow-wrap:anywhere}
.w-report label{display:flex;align-items:center;gap:10px;min-height:32px;font-size:var(--w-fs-sm);cursor:pointer}
.w-report input{width:18px;height:18px;margin:0;flex:none}
.w-report textarea{width:100%;height:72px;box-sizing:border-box;resize:vertical;padding:10px 12px;border:1px solid var(--w-border);border-radius:var(--w-r-sm);font:400 16px/1.4 var(--w-font);color:var(--w-text);background:var(--w-surface)}
.w-report .who{display:flex;align-items:center;gap:8px;font-size:var(--w-fs-sm)}.w-report .who span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.w-report .row{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}.w-report p{margin:0;font-size:var(--w-fs-sm)}.w-report p:empty{display:none}`;

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
/** 가운데 창 하나. 게임(포인터 락·단축키)에 클릭·키가 새지 않게 막는다. */
function dialog(tag, onClose) {
  document.querySelectorAll('.w-report').forEach((w) => w.remove());
  if (!document.getElementById('w-report-css')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'w-report-css', textContent: CSS }));
  const wrap = el('div', { className: 'w-report' }), box = el(tag);
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const close = () => { if (wrap.classList.contains('w-leave')) return; wrap.classList.add('w-leave'); wrap.inert = true; setTimeout(() => wrap.remove(), 150); document.removeEventListener('keydown', onKey, true); onClose?.(); };
  // 게임·채팅이 키를 가로채지 않게 창이 떠 있는 동안 키를 먼저 받는다
  const onKey = (e) => { if (!wrap.isConnected) { document.removeEventListener('keydown', onKey, true); return; } if (e.key === 'Escape') { e.preventDefault(); close(); } e.stopPropagation(); };
  document.addEventListener('keydown', onKey, true);
  for (const k of ['pointerdown', 'mousedown', 'touchstart', 'click']) wrap.addEventListener(k, (e) => { e.stopPropagation(); if (k === 'pointerdown' && e.target === wrap) close(); });
  wrap.append(box); document.body.append(wrap);
  return { box, close };
}

export function openReport({ app, from, target, name, kind, ref, sample, send, block, blockOnly = false, lang = waeLang(), onClose }) {
  const L = T[lang === 'en' ? 'en' : 'ko'];
  const { box, close } = dialog('form', onClose);
  const radios = REASONS.map(([k]) => el('label', {}, el('input', { type: 'radio', name: 'reason', value: k, required: true }), reasonLabel(k, lang)));
  const note = el('textarea', { maxLength: 500, placeholder: L.note, ariaLabel: L.note });
  const also = block ? el('input', { type: 'checkbox', checked: true }) : null;
  const msg = el('p', {}); msg.setAttribute('role', 'status');
  const go = el('button', { type: 'submit', className: 'w-btn w-primary', textContent: L.send });
  const only = block && blockOnly ? el('button', { type: 'button', className: 'w-btn', textContent: L.only, onclick: async () => { try { await block(); close(); } catch (e) { console.warn('block', e); msg.textContent = L.fail; } } }) : null;
  const cancel = el('button', { type: 'button', className: 'w-btn', textContent: L.cancel, onclick: close });
  box.append(el('h2', { textContent: L.title(name || 'User') }), ...radios, note, also ? el('label', {}, also, L.block) : '', msg, el('div', { className: 'row' }, only, cancel, go));
  box.addEventListener('submit', async (e) => {
    e.preventDefault(); go.disabled = true; msg.textContent = '';
    try {
      await send(reportDoc({ app, from, target, name, kind, ref, sample, reason: new FormData(box).get('reason'), note: note.value.trim() }));
      if (also?.checked) await block();
      box.replaceChildren(el('p', { textContent: L.done }), el('div', { className: 'row' }, el('button', { type: 'button', className: 'w-btn w-primary', textContent: 'OK', onclick: close })));
    } catch (err) { console.warn('report', err); go.disabled = false; msg.textContent = L.fail; }
  });
  box.querySelector('input')?.focus();
  return { close };
}

/**
 * 차단 + 신고(Firestore 를 바로 쓰는 앱: world·chill·group). F = firebase-firestore 모듈, 없으면(로컬 데모) 이 탭에만.
 * has(uid) · on(cb) 바뀔 때마다 · set(uid, on, name) · open({ target, name, … }) 신고 창 · openList() 차단한 사람 목록(풀기)
 */
export function createSafety({ F, db, me, app }) {
  const names = new Map(), subs = new Set();
  const emit = () => subs.forEach((cb) => cb());
  const ref = (uid) => F.doc(db, 'connect_blocks', me.uid, 'u', uid);
  // 규칙을 아직 게시하지 않았으면 조용히 빈 목록
  if (F) F.onSnapshot(F.collection(db, 'connect_blocks', me.uid, 'u'), (s) => { names.clear(); for (const d of s.docs) names.set(d.id, String(d.data().name || '')); emit(); }, (e) => console.warn(`${app}: blocks`, e?.code || e));
  const S = {
    has: (uid) => names.has(uid),
    get ids() { return [...names.keys()]; },
    on(cb) { subs.add(cb); return () => subs.delete(cb); },
    async set(uid, on, name = '') {
      if (uid === me.uid) return;
      if (F) await (on ? F.setDoc(ref(uid), { at: F.serverTimestamp(), name: cut(name, 80) }) : F.deleteDoc(ref(uid)));
      if (on) names.set(uid, cut(name, 80)); else names.delete(uid);
      emit();
    },
    report: async (d) => { if (F) await F.setDoc(F.doc(F.collection(db, 'wae_reports')), { ...d, ts: F.serverTimestamp() }); },
    open: (o) => openReport({ app, from: me.uid, blockOnly: true, send: S.report, block: () => S.set(o.target, true, o.name), ...o }),
    openList({ lang = waeLang(), onClose } = {}) {
      const L = T[lang === 'en' ? 'en' : 'ko'], { box, close } = dialog('form', () => { off(); onClose?.(); });
      const paint = () => box.replaceChildren(el('h2', { textContent: L.blocked }),
        ...(names.size ? [...names].map(([uid, n]) => el('div', { className: 'who' }, el('span', { textContent: n || uid.slice(0, 8) }),
          el('button', { type: 'button', className: 'w-btn w-sm', textContent: L.unblock, onclick: () => S.set(uid, false).catch((e) => console.warn('unblock', e)) }))) : [el('p', { textContent: L.none })]),
        el('div', { className: 'row' }, el('button', { type: 'button', className: 'w-btn w-primary', textContent: L.close, onclick: close })));
      const off = S.on(paint); paint();
    },
  };
  return S;
}
