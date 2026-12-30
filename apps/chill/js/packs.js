// 내 게임 팩(Plus): 직접 쓰거나 AI 로 만든 단어·질문 묶음. 단어 팩은 라이어게임(주제 맨 앞)·뭘 그렸게?·텔레스트레이션·몸으로 말해요·고요 속의 외침·스피드 퀴즈·초성퀴즈,
// 밸런스 팩은 밸런스 게임에 쓴다. 게임 고르기 위의 알약 줄에서 고르고, 게임을 누를 때 'pick' 에 같이 실려 호스트가 쓴다.
import { esc, icon } from './util.js';
import { plus } from './plus.js';
import { L } from './i18n.js';
import { openReport } from '../wae/wae-report.js';

export const KIND = { liar: 'words', draw: 'words', tele: 'words', act: 'words', shout: 'words', speed: 'words', chosung: 'words', balance: 'balance' };
export const MIN = { words: 10, balance: 5 }, MAX = { words: 200, balance: 60 };
const tidy = (s, n) => [...String(s ?? '').replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim()].slice(0, n).join('');
export function cleanItems(kind, items) {
  const seen = new Set(), out = [];
  for (const x of Array.isArray(items) ? items : []) {
    const v = kind === 'balance' ? { a: tidy(x && x.a, 40), b: tidy(x && x.b, 40) } : tidy(x, 20), k = kind === 'balance' ? v.a + '|' + v.b : v;
    if ((kind === 'balance' ? v.a && v.b : v) && !seen.has(k)) { seen.add(k); out.push(v); }
    if (out.length >= MAX[kind]) break;
  }
  return out;
}
// 호스트가 받은 팩 확인: 게임에 안 맞거나 모자라면 null(기본 단어로)
export function cleanPack(p, game) {
  const kind = KIND[game]; if (!p || !kind || p.kind !== kind) return null;
  const items = cleanItems(kind, p.items);
  return items.length >= MIN[kind] ? { name: tidy(p.name, 12) || L('내 팩', 'My packs'), kind, items } : null;
}
const toText = (p) => p.items.map((x) => (p.kind === 'balance' ? `${x.a} / ${x.b}` : x)).join('\n');
const fromText = (kind, t) => cleanItems(kind, kind === 'balance' ? t.split('\n').map((l) => { const i = l.search(/\/|\bvs\b/i); return i < 0 ? null : { a: l.slice(0, i), b: l.slice(i).replace(/^(\/|vs)/i, '') }; }) : t.split(/[\n,]/));

export function initPacks({ store, box, toast, onChange }) {
  let list = [], sel = null, loaded = false;
  const load = async () => { if (loaded || !plus.on) return; loaded = true; try { list = await store.packs(); onChange(); } catch (e) { console.warn('chill: packs', e?.code || e); } };
  const bar = () => (!plus.on ? '' : `<div class="pk-bar">${list.length ? `<button class="pk${sel ? '' : ' on'}" data-pk="">${L('기본', 'Default')}</button>` : ''}${list.map((p) => `<button class="pk${sel === p.id ? ' on' : ''}" data-pk="${esc(p.id)}">${esc(p.name)}</button>`).join('')}${sel ? L('<button class="pk ed" data-pk="?edit">편집</button>', '<button class="pk ed" data-pk="?edit">Edit</button>') : ''}<button class="pk ed" data-pk="?new">${L('+ 내 팩', '+ My pack')}</button></div>`);
  function click(v) {
    if (v === '?new') edit({ id: Math.random().toString(36).slice(2, 12), name: '', kind: 'words', items: [], ts: Date.now() }, true);
    else if (v === '?edit') edit(list.find((p) => p.id === sel));
    else { sel = v || null; onChange(); }
  }
  function edit(p, fresh) {
    if (!p) return;
    let kind = p.kind, ask = false, made = ''; // made = 이번에 AI 가 만든 글자(신고할 때 같이 보냄)
    const ph = () => (kind === 'balance' ? L('한 줄에 하나씩: 평생 여름 / 평생 겨울', 'One per line: Always summer / Always winter') : L('한 줄에 하나씩 적어요', 'One per line'));
    box.innerHTML = `<form class="fx-card pk-card"><h3>${fresh ? L('새 팩', 'New pack') : L('팩 편집', 'Edit pack')}</h3>
      <input class="pk-in" name="name" maxlength="12" placeholder="${L('팩 이름', 'Pack name')}" value="${esc(p.name)}" autocomplete="off">
      <div class="sh-seg">${[['words', L('단어', 'Word')], ['balance', L('밸런스 질문', 'Would you rather')]].map(([k, t]) => `<button type="button" class="sh-b" data-kind="${k}">${t}</button>`).join('')}</div>
      <div class="pk-ai"><input class="pk-in" name="topic" maxlength="60" placeholder="${L('주제 (예: 우리 학교 급식)', 'Topic (e.g. our school lunch)')}" autocomplete="off"><button type="button" class="sh-b" data-do="ai">${L(`${icon('spark')}AI 로 채우기`, `${icon('spark')}Fill with AI`)}</button></div>
      <textarea class="pk-in" name="text" rows="9" spellcheck="false">${esc(toText(p))}</textarea>
      <div class="pk-n"></div>
      <button type="button" class="who-r pk-rep" data-do="rep" hidden>${L('AI 가 만든 내용 신고', 'Report AI content')}</button>
      <div class="sh-acts">${fresh ? '' : `<button type="button" class="sh-b red" data-do="del">${L('삭제', 'Delete')}</button>`}<button type="button" class="sh-b" data-do="x">${L('취소', 'Cancel')}</button><button class="sh-b on">${L('저장', 'Save')}</button></div></form>`;
    box.hidden = false;
    const f = box.querySelector('form'), el = f.elements, close = () => { box.hidden = true; box.innerHTML = ''; };
    const paint = () => {
      const n = fromText(kind, el.text.value).length; el.text.placeholder = ph();
      f.querySelector('.pk-n').textContent = n < MIN[kind] ? L(`${n}개 · ${MIN[kind]}개부터 저장할 수 있어요`, `${n} items · ${MIN[kind]} needed to save`) : L(`${n}개`, `${n} items`);
      for (const b of f.querySelectorAll('[data-kind]')) b.classList.toggle('on', b.dataset.kind === kind);
    };
    paint(); el.text.addEventListener('input', paint);
    el.topic.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); f.querySelector('[data-do=ai]').click(); } });
    f.addEventListener('click', async (e) => {
      const k = e.target.closest('[data-kind]'); if (k) { kind = k.dataset.kind; paint(); return; }
      const b = e.target.closest('[data-do]'); if (!b) return;
      if (b.dataset.do === 'x') close();
      else if (b.dataset.do === 'rep') { // 생성형 AI 콘텐츠 신고(스토어 정책): 만든 글자를 그대로 wae_reports 로
        openReport({ app: 'chill', from: store.me.uid, target: 'ai:pack', kind: 'content', name: L('AI 가 만든 내용', 'AI content'), ref: `ai pack: ${el.topic.value.trim()}`, sample: made, send: store.safety.report });
      } else if (b.dataset.do === 'del') {
        if (!ask) { ask = true; b.textContent = L('정말 삭제?', 'Delete for sure?'); return; }
        try { await store.dropPack(p.id); list = list.filter((x) => x.id !== p.id); sel = null; close(); onChange(); } catch { toast(L('삭제하지 못했어요', "Couldn't delete")); }
      } else if (b.dataset.do === 'ai') {
        const topic = el.topic.value.trim(); if (!topic) { el.topic.focus(); return; }
        const was = b.innerHTML; b.disabled = true; b.textContent = L('만드는 중…', 'Making it…');
        try {
          const items = cleanItems(kind, await store.aiPack({ topic, kind, have: fromText(kind, el.text.value).slice(0, 60) }));
          if (!items.length) throw new Error(L('만들지 못했어요', "Couldn't make it"));
          made = toText({ kind, items }); f.querySelector('.pk-rep').hidden = false;
          el.text.value = [el.text.value.trim(), toText({ kind, items })].filter(Boolean).join('\n');
          if (!el.name.value.trim()) el.name.value = tidy(topic, 12);
          paint();
        } catch (err) { toast(err.message || L('AI 를 쓸 수 없어요', "AI isn't available")); }
        b.disabled = false; b.innerHTML = was;
      }
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const items = fromText(kind, el.text.value), name = tidy(el.name.value, 12);
      if (!name) { el.name.focus(); return; }
      if (items.length < MIN[kind]) { el.text.focus(); return; }
      const np = { ...p, name, kind, items };
      try { await store.savePack(np); } catch (err) { console.warn('chill: pack', err?.code || err); toast(L('저장하지 못했어요', "Couldn't save")); return; }
      list = fresh ? [...list, np] : list.map((x) => (x.id === p.id ? np : x)); sel = np.id; close(); onChange();
    });
    box.onclick = (e) => { if (e.target === box) close(); };
  }
  return { bar, click, load, forGame: (g) => { const p = plus.on && list.find((x) => x.id === sel); return p && KIND[g] === p.kind ? { name: p.name, kind: p.kind, items: p.items } : null; } };
}
