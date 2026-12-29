// 플랜 탭(스패너 버튼): 친구·팀이 뭘 정할 때 쓰는 도구들. 돌림판·투표·약속 잡기·캘린더·사다리 타기·팀 나누기·정산·체크리스트·타이머·유튜브 같이 보기(js/yt.js) + 사진·화면 공유.
// 바꾼 것은 방 모두에게 바로 보이고 방에 남는다(js/plansync.js). 타이머만 남기지 않고 P2P('plt')로 지금 있는 사람과 같이 본다.
// 새 도구: TOOLS 에 추가 + 저장하는 값이면 plansync.js 의 SHAPE 와 firestore.rules 의 plan 문서 이름에도.
import { esc, icon } from './util.js';
import { sound } from './sound.js';
import { wheelSVG, spin, SPIN } from './games/wheel.js';
import { planSync, newKey } from './plansync.js';
import { thumb } from './yt.js';

const TOOLS = [['wheel', '돌림판', 'pie'], ['poll', '투표', 'poll'], ['when', '약속 잡기', 'when'], ['cal', '캘린더', 'cal'], ['ladder', '사다리 타기', 'ladder'], ['team', '팀 나누기', 'team'], ['split', '정산', 'split'], ['todo', '체크리스트', 'todo'], ['timer', '타이머', 'timer'], ['yt', '유튜브 같이 보기', 'yt']];
const NAME = Object.fromEntries(TOOLS.map(([k, n]) => [k, n]));
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const WD = ['일', '월', '화', '수', '목', '금', '토'];
const dayName = (k) => { const d = toDate(k); return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[d.getDay()]})`; };
const btn = (x, label, o = {}) => `<button type="${o.sub ? 'submit' : 'button'}" class="pn-b${o.cls ? ` ${o.cls}` : ''}" data-x="${x}"${o.v != null ? ` data-v="${esc(o.v)}"` : ''}${o.off ? ' disabled' : ''}>${label}</button>`;
const mini = (x, ic, v, t) => `<button type="button" class="pn-i" data-x="${x}" data-v="${esc(v)}" aria-label="${t}" title="${t}">${icon(ic)}</button>`;

// ── 사다리: 판 id 로 가로줄이 정해져 모두 같은 사다리를 본다 ──
export function rungsOf(id, n) {
  let h = 2166136261; for (const c of `${id}:${n}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const rows = [], cnt = new Array(Math.max(1, n - 1)).fill(0);
  for (let r = 0; r < 10; r++) { const row = []; for (let c = 0; c < n - 1; c++) if (row[row.length - 1] !== c - 1 && rnd() < 0.42) { row.push(c); cnt[c]++; } rows.push(row); }
  // 가로줄이 하나도 없는 칸은 없게
  cnt.forEach((k, c) => { if (k) return; const r = rows.find((x) => !x.includes(c - 1) && !x.includes(c + 1)); if (r) r.push(c); else rows.push([c]); });
  return rows;
}
export function walkLadder(rows, i) {
  const at = [i]; for (const r of rows) { if (r.includes(i)) i++; else if (r.includes(i - 1)) i--; at.push(i); } return at;
}
// ── 정산: 낸 돈 - 써야 할 돈 → 보내야 할 사람부터 맞춰서 몇 번만 보내면 끝나게. 가장 작은 돈 단위로 계산해 1원도 안 남음 ──
export function settle(items, unit = 1) {
  const bal = new Map(), add = (n, v) => bal.set(n, (bal.get(n) || 0) + v);
  for (const it of items) {
    const w = Math.round(it.w * unit), m = [...new Set(it.m)]; if (!w || !m.length || !it.p) continue;
    add(it.p, w); const each = Math.floor(w / m.length); let rest = w - each * m.length;
    for (const x of m) add(x, -(each + (rest-- > 0 ? 1 : 0)));
  }
  const pos = [...bal].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]), neg = [...bal].filter(([, v]) => v < 0).map(([n, v]) => [n, -v]).sort((a, b) => b[1] - a[1]), out = [];
  while (pos.length && neg.length) {
    const v = Math.min(pos[0][1], neg[0][1]); out.push({ from: neg[0][0], to: pos[0][0], w: v / unit });
    pos[0][1] -= v; neg[0][1] -= v; if (!pos[0][1]) pos.shift(); if (!neg[0][1]) neg.shift();
  }
  return out;
}
export function teamsOf(names, k, rnd = Math.random) {
  const a = names.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const g = Array.from({ length: Math.min(k, a.length) }, () => []); a.forEach((x, i) => g[i % g.length].push(x)); return g;
}
// ── 캘린더 파일·구글 캘린더 링크(누른 사람이 직접 자기 캘린더에 넣음) ──
const nextDay = (k) => { const d = toDate(k); d.setDate(d.getDate() + 1); return dayKey(d); };
const span = (e) => {
  if (!e.h) return [e.d.replace(/-/g, ''), nextDay(e.d).replace(/-/g, '')];
  const a = toDate(e.d), [h, m] = e.h.split(':').map(Number); a.setHours(h, m); const b = new Date(a.getTime() + 3600000), f = (d) => `${dayKey(d).replace(/-/g, '')}T${pad(d.getHours())}${pad(d.getMinutes())}00`; return [f(a), f(b)];
};
export const googleURL = (e) => { const [a, b] = span(e); return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: e.x, dates: `${a}/${b}`, details: e.m || '' })}`; };
export function icsOf(list) {
  const t = (s) => String(s).replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'), now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EP Chill//Plan//KO', ...list.flatMap((e) => { const [a, b] = span(e), v = e.h ? '' : ';VALUE=DATE'; return ['BEGIN:VEVENT', `UID:${e.id}@chill.eunupark.com`, `DTSTAMP:${now}`, `DTSTART${v}:${a}`, `DTEND${v}:${b}`, `SUMMARY:${t(e.x)}`, ...(e.m ? [`DESCRIPTION:${t(e.m)}`] : []), 'END:VEVENT']; }), 'END:VCALENDAR', ''].join('\r\n');
}

export function initPlan({ store, rid, me, call, box, people, nameOf, toast, onChange, share, yt }) {
  const U = { tool: null, sel: dayKey(new Date()), ym: null, edit: '', made: false, multi: 0, anon: 0, nw: 2, pay: '', who: null, dots: new Set() }; // 이 화면만의 상태
  let visible = false, shown = null, composing = false, dirty = false;
  const anim = { spin: null, ladder: new Map(), team: '' }; // 받은 때부터 움직임(처음 불러온 것은 멈춘 모습으로)
  const S = planSync({ store, rid, call, onChange: changed });
  const { get, list, put } = S;
  const names = () => people().map((u) => nameOf(u));
  const myName = () => String(me.name || 'Guest').slice(0, 20);
  const saved = (ok) => { if (!ok) toast('더 넣을 수 없어요'); return ok; };

  // ── 바뀐 것: 남이 새로 만든 것은 알려 주고(플랜 탭 밖이면) 점을 찍는다 ──
  function changed(ch, why, uid) {
    for (const [d, k] of ch) {
      const v = get(d, k); if (!v) continue;
      if (d === 'wheel' && k === 'spin' && why !== 'load' && anim.spin?.id !== v.id) { anim.spin = { id: v.id, at: performance.now(), v }; run(); }
      if (d === 'ladder' && k.startsWith('s:') && why !== 'load' && !anim.ladder.has(k + v.id)) anim.ladder.set(k + v.id, performance.now());
      if (d === 'team' && k === 'r' && why !== 'load') anim.team = v.id;
      const nm = v.n || nameOf(uid), say = why !== 'peer' && why !== 'server' ? '' : d === 'wheel' && k === 'spin' ? '돌림판을 돌렸어요' : d === 'poll' && k.startsWith('p:') && !v.x && Date.now() - v.at < 60000 && !U['p' + k] ? `투표를 올렸어요: ${v.q}` : d === 'cal' && !U['e' + k] ? `일정을 넣었어요: ${v.x}` : d === 'ladder' && k === 'l' ? '사다리를 만들었어요' : d === 'team' && k === 'r' ? '팀을 나눴어요' : '';
      if (d === 'poll') U['p' + k] = 1; if (d === 'cal') U['e' + k] = 1;
      if (say && !(visible && U.tool === d)) { U.dots.add(d); toast(`${nm} 님이 ${say}`); }
    }
    onChange(); paint();
  }

  // ── 이름 목록(돌림판·사다리·팀·정산 공용): 줄마다 바로 고치고 × 로 지움, 쉼표로 여러 개 ──
  const listHTML = (d, p, max, hint, room) => {
    const l = list(d, p), have = new Set(l.map((x) => x.x)), more = room && names().some((n) => !have.has(n));
    return `<div class="pn-list">${l.map((x, i) => `<div class="pn-row"><span class="pn-no">${i + 1}</span><input class="pn-in" name="${d}-${p}${x.id}" data-d="${d}" data-k="${p}${x.id}" value="${esc(x.x)}" maxlength="24" autocomplete="off">${mini('del', 'close', `${d}|${p}${x.id}`, '지우기')}</div>`).join('')}
      ${l.length < max ? `<form class="pn-row" data-f="add" data-d="${d}" data-p="${p}" data-max="${max}"><input class="pn-in" name="add-${d}-${p}" maxlength="120" autocomplete="off" enterkeyhint="done" placeholder="${hint}"><button class="pn-i add" aria-label="추가" title="추가">${icon('plus')}</button></form>` : ''}
      ${more && l.length < max ? btn('room', '방 사람 넣기', { v: `${d}|${p}|${max}`, cls: 'gh' }) : ''}${l.length > 1 ? btn('clear', '모두 지우기', { v: `${d}|${p}`, cls: 'gh' }) : ''}</div>`;
  };
  function addAll(d, p, max, xs) {
    const n = list(d, p).length, o = {}; xs.map((x) => x.trim().slice(0, 24)).filter(Boolean).slice(0, max - n).forEach((x, i) => { o[p + newKey()] = { x, o: Date.now() + i }; });
    if (Object.keys(o).length) saved(put(d, o));
  }
  const month = (cell) => {
    const [y, m] = U.ym || (U.ym = [new Date().getFullYear(), new Date().getMonth()]), a = new Date(y, m, 1), n = new Date(y, m + 1, 0).getDate(), td = dayKey(new Date());
    let h = ''; for (let i = 0; i < a.getDay(); i++) h += '<i></i>';
    for (let d = 1; d <= n; d++) { const k = `${y}-${pad(m + 1)}-${pad(d)}`; h += cell(k, d, `${k === td ? ' today' : ''}${k < td ? ' past' : ''}`, k < td); }
    return `<div class="pn-mh">${mini('mon', 'left', -1, '이전 달')}<b>${y}년 ${m + 1}월</b>${mini('mon', 'right', 1, '다음 달')}</div><div class="pn-wd">${WD.map((w) => `<span>${w}</span>`).join('')}</div><div class="pn-mon">${h}</div>`;
  };
  const whenDays = () => { const by = new Map(); for (const v of list('when', 'd:')) for (const d of v.d) { if (!by.has(d)) by.set(d, []); by.get(d).push(v.id === me.uid ? myName() : v.n); } return by; };
  const money = (w) => { const c = get('split', 'c') || '원'; return c === '$' ? `$${w.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${Math.round(w).toLocaleString('ko-KR')}원`; };
  const members = () => { const l = list('split', 'm:').map((x) => x.x); return [...new Set(l.length ? l : names())]; };

  // ── 타이머: 남은 시간으로 주고받아 기기 시계가 달라도 됨 ──
  const T = { ms: 300000, left: 300000, end: 0 };
  const leftNow = () => (T.end ? Math.max(0, T.end - performance.now()) : T.left);
  const clock = (ms) => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600); return `${h ? `${h}:` : ''}${h ? pad(Math.floor(s / 60) % 60) : Math.floor(s / 60)}:${pad(s % 60)}`; };
  const tellT = (u) => { const m = { t: 'plt', ms: T.ms, left: Math.round(leftNow()), run: T.end ? 1 : 0 }; if (u) call.send(u, m); else call.broadcast(m); };
  function setT(o) { if (o.ms) T.ms = o.ms; T.left = o.left; T.end = o.run ? performance.now() + o.left : 0; paint(); onChange(); }
  const tickT = () => { const el = visible && box.querySelector('.pn-clock'); if (el) { const t = clock(leftNow()); if (el.textContent !== t) el.textContent = t; box.querySelector('.pn-ring').style.setProperty('--p', leftNow() / T.ms); } };
  setInterval(() => {
    if (T.end && T.end <= performance.now()) { T.end = 0; T.left = T.ms; sound.alarm(); toast('타이머가 끝났어요'); if (!visible || U.tool !== 'timer') U.dots.add('timer'); paint(); onChange(); }
    tickT();
  }, 200);

  // ── 화면 ──
  const V = {
    wheel() {
      const l = list('wheel', 'n:').map((x) => x.x), s = get('wheel', 'spin'), now = anim.spin && performance.now() - anim.spin.at < SPIN + 100, ns = now ? anim.spin.v.ns : l;
      const done = s && !now && l.join('\n') === s.ns.join('\n');
      return `<div class="pn-two"><div class="pn-c">${ns.length > 1 ? wheelSVG(ns) : '<div class="pn-empty">두 개 이상 넣어 주세요</div>'}<b class="pn-res">${done ? `${esc(s.ns[s.who])} 당첨!` : '&nbsp;'}</b><div class="pn-acts">${btn('spin', '돌리기', { off: l.length < 2 || now })}${done && l.length > 2 ? btn('drop', '당첨된 것 빼기', { cls: 'gh' }) : ''}</div></div>${listHTML('wheel', 'n:', 20, '이름이나 메뉴 넣기', true)}</div>`;
    },
    poll() {
      const ps = list('poll', 'p:').sort((a, b) => b.at - a.at), vs = list('poll', 'v:');
      const make = !U.made && ps.length ? btn('newpoll', '새 투표', { cls: 'wide' }) : `<form class="pn-card pn-make" data-f="poll"><input class="pn-in big" name="pq" maxlength="80" autocomplete="off" placeholder="뭘 정할까요?">${Array.from({ length: U.nw }, (_, i) => `<input class="pn-in" name="po${i}" maxlength="40" autocomplete="off" placeholder="선택지 ${i + 1}">`).join('')}
        <div class="pn-acts l">${U.nw < 10 ? btn('moreopt', '선택지 추가', { cls: 'gh' }) : ''}${btn('multi', '여러 개 고르기', { cls: `gh tg${U.multi ? ' on' : ''}` })}${btn('anon', '익명', { cls: `gh tg${U.anon ? ' on' : ''}` })}</div><div class="pn-acts">${btn('', '올리기', { sub: true })}${ps.length ? btn('newpoll', '취소', { cls: 'gh' }) : ''}</div></form>`;
      return `<div class="pn-one">${make}${ps.map((p) => {
        const v = vs.filter((x) => x.id.startsWith(`${p.id}:`)).map((x) => ({ u: x.id.slice(p.id.length + 1), n: x.n, o: x.o.filter((i) => i < p.o.length) })).filter((x) => x.o.length), my = v.find((x) => x.u === me.uid)?.o || [], cnt = p.o.map((_, i) => v.filter((x) => x.o.includes(i))), top = Math.max(1, ...cnt.map((c) => c.length));
        return `<div class="pn-card"><div class="pn-ph"><b>${esc(p.q)}</b>${p.x ? '<i class="pn-tag">끝남</i>' : ''}</div><div class="pn-sub">${esc(p.n)} · ${v.length}명 투표${p.m ? ' · 여러 개' : ''}${p.a ? ' · 익명' : ''}</div>
          ${p.o.map((o, i) => `<button type="button" class="pn-opt${my.includes(i) ? ' my' : ''}${p.x && cnt[i].length === top ? ' win' : ''}" data-x="vote" data-v="${p.id}|${i}" aria-pressed="${my.includes(i)}"${p.x ? ' disabled' : ''}><i style="width:${v.length ? (cnt[i].length / v.length) * 100 : 0}%"></i><span>${esc(o)}</span><em>${p.a || !cnt[i].length ? '' : esc(cnt[i].map((x) => x.n).join(', '))}</em><b>${cnt[i].length}</b></button>`).join('')}
          <div class="pn-acts l">${!p.x && p.o.length < 10 ? `<form class="pn-row" data-f="opt" data-v="${p.id}"><input class="pn-in" name="op-${p.id}" maxlength="40" autocomplete="off" placeholder="선택지 더하기"><button class="pn-i add" aria-label="추가">${icon('plus')}</button></form>` : ''}${btn('endpoll', p.x ? '다시 열기' : '투표 끝내기', { v: p.id, cls: 'gh' })}${btn('delpoll', '삭제', { v: p.id, cls: 'gh red' })}</div></div>`;
      }).join('')}</div>`;
    },
    when() {
      const by = whenDays(), n = Math.max(1, list('when', 'd:').filter((v) => v.d.length).length), mine = new Set((get('when', `d:${me.uid}`) || { d: [] }).d), td = dayKey(new Date());
      const best = [...by].filter(([d]) => d >= td).sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1)).slice(0, 4);
      return `<div class="pn-two"><div class="pn-card"><input class="pn-in big" name="when-title" data-d="when" data-k="title" value="${esc(get('when', 'title') || '')}" maxlength="40" autocomplete="off" placeholder="무슨 약속이에요?"><div class="pn-sub">되는 날을 모두 눌러 주세요</div>
        ${month((k, d, c, past) => { const w = by.get(k) || []; return `<button type="button" class="pn-day${c}${mine.has(k) ? ' my' : ''}" data-x="free" data-v="${k}" aria-pressed="${mine.has(k)}" style="--h:${w.length / n}"${past ? ' disabled' : ''}><b>${d}</b>${w.length ? `<span>${w.length}명</span>` : ''}</button>`; })}</div>
        <div class="pn-list">${best.length ? `<h4>가장 많이 되는 날</h4>${best.map(([d, w]) => `<div class="pn-card sm"><div class="pn-ph"><b>${dayName(d)}</b><i class="pn-tag">${w.length}명</i></div><div class="pn-sub">${esc(w.join(', '))}</div>${btn('fix', '이날로 정하기', { v: d, cls: 'gh' })}</div>`).join('')}${btn('whenclear', '처음부터 다시', { cls: 'gh red' })}` : '<div class="pn-empty">아직 고른 날이 없어요</div>'}</div></div>`;
    },
    cal() {
      const es = list('cal', 'e:').sort((a, b) => (a.d + a.h < b.d + b.h ? -1 : 1)), on = es.filter((e) => e.d === U.sel), ed = es.find((e) => e.id === U.edit), td = dayKey(new Date()), next = es.filter((e) => e.d >= td && e.d !== U.sel).slice(0, 5);
      const row = (e, day) => `<div class="pn-card sm"><button type="button" class="pn-ev" data-x="editev" data-v="${e.id}"><span>${day ? `${dayName(e.d)} ` : ''}${e.h || '하루 종일'}</span><b>${esc(e.x)}</b>${e.m ? `<em>${esc(e.m)}</em>` : ''}<small>${esc(e.n)}</small></button><div class="pn-acts l"><a class="pn-b gh" target="_blank" rel="noopener noreferrer" href="${esc(googleURL(e))}">Google 캘린더</a>${btn('ics', '캘린더 파일', { v: e.id, cls: 'gh' })}${btn('del', '삭제', { v: `cal|e:${e.id}`, cls: 'gh red' })}</div></div>`;
      return `<div class="pn-two"><div class="pn-card">${month((k, d, c) => { const w = es.filter((e) => e.d === k); return `<button type="button" class="pn-day${c}${k === U.sel ? ' sel' : ''}" data-x="day" data-v="${k}"><b>${d}</b>${w.slice(0, 2).map((e) => `<span class="ev">${esc(e.x)}</span>`).join('')}${w.length > 2 ? `<span>+${w.length - 2}</span>` : ''}</button>`; })}</div>
        <div class="pn-list"><h4>${dayName(U.sel)}</h4><form class="pn-card sm" data-f="ev" data-e="${ed ? ed.id : ''}"><input class="pn-in" name="ev-x${U.edit}" maxlength="60" autocomplete="off" placeholder="무슨 일정?" value="${esc(ed?.x || '')}"><div class="pn-row"><input class="pn-in tm" type="time" name="ev-h${U.edit}" aria-label="시간" value="${ed?.h || ''}"><input class="pn-in" name="ev-m${U.edit}" maxlength="120" autocomplete="off" placeholder="장소·메모" value="${esc(ed?.m || '')}"></div><div class="pn-acts l">${btn('', ed ? '고치기' : '추가', { sub: true })}${ed ? btn('editev', '취소', { v: '', cls: 'gh' }) : ''}</div></form>
        ${on.map((e) => row(e)).join('')}${next.length ? `<h4>다가오는 일정</h4>${next.map((e) => row(e, true)).join('')}` : ''}${es.length > 1 ? btn('ics', '전부 캘린더 파일로', { v: '*', cls: 'gh' }) : ''}</div></div>`;
    },
    ladder() {
      const L = get('ladder', 'l'), a = list('ladder', 'n:'), b = list('ladder', 'b:');
      if (!L) return `<div class="pn-two"><div><h4>누가</h4>${listHTML('ladder', 'n:', 10, '이름 넣기', true)}</div><div><h4>결과</h4>${listHTML('ladder', 'b:', 10, '당첨, 꽝, 커피 사기…', false)}</div></div><div class="pn-acts">${btn('ladder', '사다리 만들기', { off: a.length < 2 || !b.length })}</div><div class="pn-sub c">${a.length > b.length && b.length ? `결과가 모자라면 나머지 ${a.length - b.length}개는 '꽝'이에요` : '&nbsp;'}</div>`;
      const n = L.a.length, rows = rungsOf(L.id, n), W = 100, X = (i) => 50 + i * W, H = 360, st = H / (rows.length + 1), open = new Set([...Array(n).keys()].filter((i) => get('ladder', `s:${i}`)?.id === L.id));
      const path = (i) => { const p = walkLadder(rows, i); let d = `M${X(i)} 0`; rows.forEach((_, r) => { d += `V${((r + 1) * st).toFixed(1)}`; if (p[r + 1] !== p[r]) d += `H${X(p[r + 1])}`; }); return [`${d}V${H}`, p[p.length - 1], rows.filter((_, r) => p[r + 1] !== p[r]).length]; };
      const C = ['#cc0000', '#3d85c6', '#6aa84f', '#e69138', '#674ea7', '#45818e', '#a64d79', '#b45f06', '#16181d', '#c9a200'], end = new Map([...open].filter((i) => i < n).map((i) => [path(i)[1], i]));
      return `<div class="pn-lad"><div style="--n:${n}"><div class="pn-lh">${L.a.map((x, i) => `<button type="button" class="${open.has(i) ? 'on' : ''}" data-x="go" data-v="${i}" style="--c:${C[i]}"${open.has(i) ? ' disabled' : ''}>${esc(x)}</button>`).join('')}</div>
        <svg viewBox="0 0 ${n * W} ${H}" preserveAspectRatio="none" aria-hidden="true">${L.a.map((_, i) => `<path class="bg" d="M${X(i)} 0V${H}"/>`).join('')}${rows.map((r, k) => r.map((c) => `<path class="bg" d="M${X(c)} ${((k + 1) * st).toFixed(1)}H${X(c + 1)}"/>`).join('')).join('')}${[...open].filter((i) => i < n).map((i) => `<path class="go" data-s="s:${i}${L.id}" data-h="${path(i)[2] / n}" stroke="${C[i]}" d="${path(i)[0]}"/>`).join('')}</svg>
        <div class="pn-lh b">${L.b.map((x, i) => `<span class="${end.has(i) ? 'on' : ''}" data-s="${end.has(i) ? `s:${end.get(i)}${L.id}` : ''}" style="--c:${C[end.get(i)] || ''}">${end.has(i) ? esc(x) : '?'}</span>`).join('')}</div></div></div>
        <div class="pn-acts">${open.size < n ? btn('goall', '모두 보기') : ''}${btn('ladder', '다시 섞기', { cls: 'gh' })}${btn('ladedit', '이름 고치기', { cls: 'gh' })}</div>`;
    },
    team() {
      const l = list('team', 'n:'), k = get('team', 'k') || 2, r = get('team', 'r');
      return `<div class="pn-two"><div class="pn-c"><div class="pn-step">${mini('k', 'left', -1, '줄이기')}<b>${k}팀</b>${mini('k', 'right', 1, '늘리기')}</div><div class="pn-acts">${btn('teams', r ? '다시 나누기' : '나누기', { off: l.length < k })}</div>${r ? `<div class="pn-teams${anim.team === r.id ? ' new' : ''}">${r.g.map((g, i) => `<div class="pn-card sm" style="--i:${i}"><b>${i + 1}팀</b>${g.map((x) => `<span>${esc(x)}</span>`).join('')}</div>`).join('')}</div>` : ''}</div>${listHTML('team', 'n:', 30, '이름 넣기', true)}</div>`;
    },
    split() {
      const ms = members(), es = list('split', 'e:'), c = get('split', 'c') || '원', pay = ms.includes(U.pay) ? U.pay : ms.includes(myName()) ? myName() : ms[0], who = U.who || new Set(ms), res = settle(es, c === '$' ? 100 : 1), sum = es.reduce((s, e) => s + e.w, 0);
      return `<div class="pn-two"><div class="pn-list"><form class="pn-card" data-f="pay"><div class="pn-row"><input class="pn-in" name="sp-x" maxlength="40" autocomplete="off" placeholder="뭐에 썼어요?"><input class="pn-in amt" name="sp-w" inputmode="decimal" maxlength="12" autocomplete="off" placeholder="금액"><button type="button" class="pn-b gh" data-x="cur">${c}</button></div>
        <div class="pn-lb">낸 사람</div><div class="pn-chips">${ms.map((x) => `<button type="button" class="pn-chip${x === pay ? ' on' : ''}" data-x="payer" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div><div class="pn-lb">같이 쓴 사람</div><div class="pn-chips">${ms.map((x) => `<button type="button" class="pn-chip${who.has(x) ? ' on' : ''}" data-x="with" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div><div class="pn-acts">${btn('', '추가', { sub: true })}</div></form>
        ${es.map((e) => `<div class="pn-line"><span><b>${esc(e.x)}</b><small>${esc(e.p)} 냄 · ${e.m.length}명</small></span><b>${money(e.w)}</b>${mini('del', 'close', `split|e:${e.id}`, '지우기')}</div>`).join('')}${es.length > 1 ? `<div class="pn-line sum"><span>합계</span><b>${money(sum)}</b></div>` : ''}</div>
        <div class="pn-list"><h4>누가 누구에게</h4>${res.length ? res.map((r) => `<div class="pn-line send"><span><b>${esc(r.from)}</b>${icon('right')}<b>${esc(r.to)}</b></span><b>${money(r.w)}</b></div>`).join('') + btn('copysplit', '복사하기', { cls: 'gh' }) : `<div class="pn-empty">${es.length ? '보낼 돈이 없어요' : '쓴 돈을 넣으면 여기에 나와요'}</div>`}<h4>사람</h4>${listHTML('split', 'm:', 20, '이름 넣기', true)}</div></div>`;
    },
    todo() {
      const l = list('todo', 'i:'), ns = names(), done = l.filter((x) => x.d).length;
      return `<div class="pn-one"><form class="pn-row" data-f="todo"><input class="pn-in" name="td" maxlength="80" autocomplete="off" enterkeyhint="done" placeholder="할 일이나 준비물"><button class="pn-i add" aria-label="추가">${icon('plus')}</button></form>${l.length ? `<div class="pn-sub">${done} / ${l.length}</div>` : ''}
        ${[...l.filter((x) => !x.d), ...l.filter((x) => x.d)].map((x) => `<div class="pn-line td${x.d ? ' done' : ''}"><button type="button" class="pn-ck" data-x="tick" data-v="${x.id}" role="checkbox" aria-checked="${!!x.d}" aria-label="${esc(x.x)}">${x.d ? icon('check') : ''}</button><span>${esc(x.x)}</span><select data-x="who" data-v="${x.id}" aria-label="맡은 사람"><option value="">맡은 사람</option>${[...new Set([...(x.w ? [x.w] : []), ...ns])].map((n) => `<option${n === x.w ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>${mini('del', 'close', `todo|i:${x.id}`, '지우기')}</div>`).join('')}${done ? btn('cleardone', '끝난 것 지우기', { cls: 'gh' }) : ''}</div>`;
    },
    timer() {
      return `<div class="pn-c"><div class="pn-ring"><b class="pn-clock"></b></div><div class="pn-acts">${T.end ? btn('tstop', '멈춤') : btn('tgo', '시작')}${btn('treset', '처음으로', { cls: 'gh' })}</div><div class="pn-acts">${btn('tadd', '− 1분', { v: -60000, cls: 'gh' })}${[1, 3, 5, 10, 25, 50].map((m) => btn('tset', `${m}분`, { v: m * 60000, cls: `gh tg${T.ms === m * 60000 ? ' on' : ''}` })).join('')}${btn('tadd', '+ 1분', { v: 60000, cls: 'gh' })}</div></div>`;
    },
    // 유튜브 같이 보기(js/yt.js): 주소를 넣으면 통화 탭에서 모두 같이 봄. 틀고 있으면 목록에 담김
    yt() {
      const c = yt.cur, l = yt.list(), row = (v, x, sub, acts, cls = '') => `<div class="pn-line pn-yt${cls}"><img src="${thumb(v)}" alt="" loading="lazy"><span><b>${esc(x || 'YouTube 영상')}</b><small>${esc(sub)}</small></span>${acts}</div>`;
      return `<div class="pn-one"><form class="pn-row" data-f="yt"><input class="pn-in" name="yt" type="text" inputmode="url" maxlength="300" autocomplete="off" enterkeyhint="go" placeholder="YouTube 주소 붙여넣기"><button class="pn-b">${c ? '담기' : '보기'}</button></form>
        ${c ? `${row(c.v, c.x, c.play ? '지금 같이 보는 중' : '잠시 멈춤', mini('ytbig', 'full', '', '크게 보기'), ' on')}` : ''}${l.length ? `<h4>다음 영상</h4>${l.map((x) => row(x.v, x.x, x.n, mini('ytplay', 'play', x.i, '바로 보기') + mini('ytdel', 'close', x.i, '지우기'))).join('')}` : ''}
        <a class="pn-b gh" href="https://www.youtube.com/" target="_blank" rel="noopener">YouTube 열기</a></div>`;
    },
  };
  const nowOn = () => { const s = share.now(); return s ? `<button type="button" class="pn-now" data-x="ytbig">${icon(s.kind === 'yt' ? 'yt' : s.kind === 'photo' ? 'image' : 'screen')}<span><b>지금 같이 보는 중</b><i>${s.kind === 'yt' ? esc(yt.cur?.x || '유튜브') : s.kind === 'photo' ? '사진' : '화면 공유'} · ${esc(nameOf(s.by))}</i></span>${icon('full')}</button>` : ''; };
  const hub = () => `${nowOn()}<div class="pn-hub">${TOOLS.map(([k, n, ic]) => `<button type="button" class="pn-t" data-x="open" data-v="${k}">${icon(ic)}<b>${n}</b>${U.dots.has(k) ? '<i class="dot"></i>' : ''}</button>`).join('')}<button type="button" class="pn-t" data-x="photo">${icon('image')}<b>사진 공유</b></button>${share.canScreen() ? `<button type="button" class="pn-t${share.on() ? ' on' : ''}" data-x="screen">${icon('screen')}<b>${share.on() ? '화면 공유 끄기' : '화면 공유'}</b></button>` : ''}</div>`;

  function paint() {
    if (!visible) return;
    if (composing) { dirty = true; return; } // 한글을 조합하는 동안은 다시 그리지 않음
    const html = U.tool ? `<div class="pn-head">${mini('back', 'back', '', '뒤로')}<h2>${NAME[U.tool]}</h2></div><div class="pn-body pn-${U.tool}">${V[U.tool]()}</div>` : hub();
    if (html === shown) return;
    const sw = shown === null || box.dataset.t !== (U.tool || ''); shown = html; box.dataset.t = U.tool || '';
    const keep = new Map(); let foc = null;
    if (!sw) for (const el of box.querySelectorAll('input[name]')) { const f = el === document.activeElement; if (!el.dataset.k || f) keep.set(el.name, el.value); if (f) foc = [el.name, el.type === 'time' ? null : el.selectionStart, el.selectionEnd]; }
    box.innerHTML = html;
    for (const el of box.querySelectorAll('input[name]')) if (keep.has(el.name)) el.value = keep.get(el.name);
    if (foc) { const el = box.querySelector(`input[name="${CSS.escape(foc[0])}"]`); if (el) { el.focus({ preventScroll: true }); if (foc[1] != null) try { el.setSelectionRange(foc[1], foc[2]); } catch {} } }
    // 사다리: 연 때부터 이어서 그림
    for (const el of box.querySelectorAll('.pn-lad [data-s]')) { const at = anim.ladder.get(el.dataset.s); el.style.animationDelay = `${(el.tagName === 'SPAN' ? 1700 : 0) - (at == null ? 9999 : performance.now() - at)}ms`; }
    const sv = box.querySelector('.pn-lad svg'); if (sv) for (const el of sv.querySelectorAll('.go')) el.style.setProperty('--l', Math.ceil(sv.clientHeight + el.dataset.h * sv.clientWidth)); // 화면에서의 길이(선 굵기를 고정해서 pathLength 가 안 맞음)
    if (U.tool === 'wheel') run(); tickT();
  }
  let raf = 0;
  function run() { if (!raf) raf = requestAnimationFrame(step); }
  function step() {
    raf = 0; const el = visible && U.tool === 'wheel' && box.querySelector('.wh-r'), s = get('wheel', 'spin'), A = anim.spin; if (!A && !el) return;
    const f = A ? (performance.now() - A.at) / SPIN : 1;
    if (el && f < 1) spin(el, A.v.ns.length, A.v.who, A.v.jit, f);
    else if (el && s && s.ns.length === list('wheel', 'n:').length) { spin(el, s.ns.length, s.who, s.jit, 1); }
    if (A && f < 1.03) run(); else if (A && !A.end) { A.end = 1; if (el) sound.bell(); paint(); }
  }

  // ── 누르기 ──
  const X = {
    open(v) { U.tool = v; U.dots.delete(v); box.parentNode.scrollTop = 0; onChange(); }, back() { U.tool = null; U.edit = ''; box.parentNode.scrollTop = 0; },
    ytbig: () => share.big(), ytplay: (i) => yt.play(i), ytdel: (i) => yt.drop(i),
    photo: () => share.photo(), screen: () => share.screen(),
    del(v) { const [d, k] = v.split('|'); put(d, { [k]: null }); if (d === 'cal') U.edit = ''; },
    room(v) { const [d, p, max] = v.split('|'), have = new Set(list(d, p).map((x) => x.x)); addAll(d, p, +max, names().filter((n) => !have.has(n))); },
    clear(v) { const [d, p] = v.split('|'); put(d, Object.fromEntries(list(d, p).map((x) => [p + x.id, null]))); },
    spin() { const ns = list('wheel', 'n:').map((x) => x.x); if (ns.length > 1) put('wheel', { spin: { id: newKey(), ns, who: Math.floor(Math.random() * ns.length), jit: Math.random(), n: myName() } }); },
    drop() { const s = get('wheel', 'spin'), l = list('wheel', 'n:'); if (s && l[s.who]) put('wheel', { [`n:${l[s.who].id}`]: null, spin: null }); },
    newpoll() { U.made = !U.made; U.nw = 2; U.multi = U.anon = 0; }, moreopt() { U.nw++; }, multi() { U.multi ^= 1; }, anon() { U.anon ^= 1; },
    vote(v) { const [id, i] = v.split('|'), p = get('poll', `p:${id}`), k = `v:${id}:${me.uid}`, my = (get('poll', k) || { o: [] }).o; if (!p || p.x) return; const on = my.includes(+i), o = p.m ? (on ? my.filter((x) => x !== +i) : [...my, +i]) : on ? [] : [+i]; put('poll', { [k]: { n: myName(), o } }); },
    endpoll(id) { const p = get('poll', `p:${id}`); if (p) put('poll', { [`p:${id}`]: { ...p, x: p.x ? 0 : 1 } }); },
    delpoll(id) { put('poll', Object.fromEntries([`p:${id}`, ...list('poll', 'v:').filter((x) => x.id.startsWith(`${id}:`)).map((x) => `v:${x.id}`)].map((k) => [k, null]))); },
    mon(v) { const [y, m] = U.ym, d = new Date(y, m + +v, 1); U.ym = [d.getFullYear(), d.getMonth()]; },
    free(v) { const k = `d:${me.uid}`, td = dayKey(new Date()), my = (get('when', k) || { d: [] }).d.filter((d) => d >= td); put('when', { [k]: { n: myName(), d: my.includes(v) ? my.filter((d) => d !== v) : [...my, v].sort() } }); },
    fix(v) { const x = get('when', 'title') || '약속'; if (saved(put('cal', { [`e:${newKey()}`]: { d: v, h: '', x, m: '', n: myName() } }))) { U.sel = v; const d = toDate(v); U.ym = [d.getFullYear(), d.getMonth()]; U.tool = 'cal'; toast('캘린더에 넣었어요'); } },
    whenclear() { put('when', Object.fromEntries([['title', null], ...list('when', 'd:').map((x) => [`d:${x.id}`, null])])); },
    day(v) { U.sel = v; U.edit = ''; }, editev(v) { U.edit = v; const e = v && get('cal', `e:${v}`); if (e) { U.sel = e.d; const d = toDate(e.d); U.ym = [d.getFullYear(), d.getMonth()]; } },
    ics(v) { const l = list('cal', 'e:').filter((e) => v === '*' || e.id === v), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([icsOf(l)], { type: 'text/calendar' })); a.download = 'ep-chill.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); },
    ladder() {
      const L = get('ladder', 'l'), a = L ? L.a : list('ladder', 'n:').map((x) => x.x); let b = L ? L.b : list('ladder', 'b:').map((x) => x.x).slice(0, a.length); if (a.length < 2 || !b.length) return;
      while (b.length < a.length) b.push('꽝'); b = teamsOf(b, 1)[0]; put('ladder', { l: { id: newKey(), a, b, n: myName() } });
    },
    go(v) { const L = get('ladder', 'l'); if (L) put('ladder', { [`s:${v}`]: { id: L.id } }); }, goall() { const L = get('ladder', 'l'); if (L) put('ladder', Object.fromEntries(L.a.map((_, i) => [`s:${i}`, { id: L.id }]).filter(([k]) => get('ladder', k)?.id !== L.id))); },
    ladedit() { put('ladder', { l: null }); },
    k(v) { put('team', { k: Math.min(8, Math.max(2, (get('team', 'k') || 2) + +v)) }); }, teams() { put('team', { r: { id: newKey(), g: teamsOf(list('team', 'n:').map((x) => x.x), get('team', 'k') || 2), n: myName() } }); },
    cur() { put('split', { c: get('split', 'c') === '$' ? '원' : '$' }); }, payer(v) { U.pay = v; }, with(v) { U.who ||= new Set(members()); if (U.who.has(v)) U.who.delete(v); else U.who.add(v); },
    async copysplit() { const c = get('split', 'c') || '원', t = settle(list('split', 'e:'), c === '$' ? 100 : 1).map((r) => `${r.from} → ${r.to}  ${money(r.w)}`).join('\n'); try { await navigator.clipboard.writeText(t); toast('복사했어요'); } catch { prompt('정산', t); } },
    tick(v) { const x = get('todo', `i:${v}`); if (x) put('todo', { [`i:${v}`]: { ...x, d: x.d ? 0 : 1 } }); }, cleardone() { put('todo', Object.fromEntries(list('todo', 'i:').filter((x) => x.d).map((x) => [`i:${x.id}`, null]))); },
    tgo() { setT({ left: leftNow() || T.ms, run: 1 }); tellT(); }, tstop() { setT({ left: leftNow(), run: 0 }); tellT(); }, treset() { setT({ left: T.ms, run: 0 }); tellT(); },
    tset(v) { setT({ ms: +v, left: +v, run: 0 }); tellT(); }, tadd(v) { const run = T.end ? 1 : 0, l = Math.min(10800000, Math.max(60000, (run ? leftNow() : T.ms) + +v)); setT({ ms: run ? Math.max(T.ms, l) : l, left: l, run }); tellT(); },
  };
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (!b || b.disabled || b.tagName === 'SELECT' || (b.type === 'submit' && b.form)) return; const f = X[b.dataset.x]; if (f) { f(b.dataset.v); paint(); } });
  box.addEventListener('change', (e) => {
    const t = e.target;
    if (t.tagName === 'SELECT') { const x = get('todo', `i:${t.dataset.v}`); if (x) put('todo', { [`i:${t.dataset.v}`]: { ...x, w: t.value } }); return; }
    if (!t.dataset.k) return; const { d, k } = t.dataset, v = t.value.trim();
    if (k === 'title') put(d, { title: v }); else { const o = get(d, k); if (o) put(d, { [k]: v ? { ...o, x: v } : null }); }
  });
  box.addEventListener('submit', (e) => {
    e.preventDefault(); const f = e.target, val = (n) => (f.querySelector(`[name="${n}"]`)?.value || '').trim(), k = f.dataset.f;
    // 넣으면 바로 다시 그려지므로 칸을 먼저 비우고, 못 넣었으면 되돌린다
    const save = (d, o) => { const is = [...f.querySelectorAll('input')], was = is.map((i) => i.value); for (const i of is) i.value = ''; if (saved(put(d, o))) return true; is.forEach((i, j) => { i.value = was[j]; }); return false; };
    if (k === 'add') { const i = f.querySelector('input'), xs = i.value.split(/[,\n]/); i.value = ''; addAll(f.dataset.d, f.dataset.p, +f.dataset.max, xs); }
    else if (k === 'poll') { const q = val('pq'), o = [...new Set(Array.from({ length: U.nw }, (_, i) => val(`po${i}`)).filter(Boolean))]; if (!q || o.length < 2) { toast(q ? '선택지를 두 개 이상 써 주세요' : '질문을 써 주세요'); return; } if (save('poll', { [`p:${newKey()}`]: { q, o, m: U.multi, a: U.anon, x: 0, n: myName(), u: me.uid, at: Date.now() } })) { U.made = false; U.nw = 2; U.multi = U.anon = 0; } }
    else if (k === 'opt') { const id = f.dataset.v, p = get('poll', `p:${id}`), x = val(`op-${id}`); if (p && x && !p.o.includes(x)) save('poll', { [`p:${id}`]: { ...p, o: [...p.o, x] } }); }
    else if (k === 'ev') { const id = f.dataset.e, x = val(`ev-x${id}`); if (!x) { toast('일정 이름을 써 주세요'); return; } const o = id && get('cal', `e:${id}`); if (save('cal', { [`e:${id || newKey()}`]: { d: o ? o.d : U.sel, h: val(`ev-h${id}`), x, m: val(`ev-m${id}`), n: o ? o.n : myName() } })) U.edit = ''; }
    else if (k === 'pay') {
      const w = parseFloat(val('sp-w').replace(/[^\d.]/g, '')), ms = members(), on = f.querySelector('[data-x=payer].on'), who = ms.filter((x) => !U.who || U.who.has(x));
      if (!(w > 0)) { toast('금액을 써 주세요'); return; } if (!who.length || !on) { toast('같이 쓴 사람을 골라 주세요'); return; }
      if (save('split', { [`e:${newKey()}`]: { x: val('sp-x') || '쓴 돈', w, p: on.dataset.v, m: who, o: Date.now() } })) U.who = null;
    } else if (k === 'yt') {
      const i = f.querySelector('input'), x = i.value.trim(); if (!x) return; const r = yt.add(x);
      if (!r) { toast('YouTube 영상 주소를 넣어 주세요'); return; } if (r === 'full') { toast('더 담을 수 없어요'); return; } i.value = '';
    } else if (k === 'todo') { const x = val('td'); if (x) save('todo', { [`i:${newKey()}`]: { x, w: '', d: 0, o: Date.now() } }); }
    paint();
  });
  box.addEventListener('compositionstart', () => { composing = true; });
  box.addEventListener('compositionend', () => { composing = false; if (dirty) { dirty = false; setTimeout(paint, 0); } });

  return {
    S, U, paint, start: S.start, get dot() { return U.dots.size > 0; },
    show(on) { if (visible !== on) { visible = on; shown = null; if (on && U.tool) U.dots.delete(U.tool); } if (on) paint(); },
    onData(uid, m) {
      if (m.t === 'open' && (T.end || T.left !== T.ms)) tellT(uid);
      if (m.t !== 'plt') { S.onData(uid, m); return; }
      const ms = +m.ms, left = +m.left; if (!(ms >= 1000 && ms <= 10800000 && left >= 0 && left <= 10800000)) return; setT({ ms, left, run: m.run ? 1 : 0 });
    },
  };
}
