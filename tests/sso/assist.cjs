// EP Studio 다섯 도구의 AI 채팅(studio-ai.js + 도구마다 assist.js). AI 대답은 /api/assist 를 가로채 흉내 내고, 시킨 일이 진짜로 되는지 본다.
//   로그인·허용 계정(403 이면 숨김)은 studio.eunupark.com 으로, 나머지는 127.0.0.1(이 브라우저 저장)로
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const CLIENT = fs.readFileSync(path.join(__dirname, '../../apps/auth/public/client.js'), 'utf8'), HOST = 'http://studio.eunupark.com:8790', LOCAL = 'http://127.0.0.1:8790';
const FAKE = {
  'firebase-app.js': 'export const initializeApp=(c)=>({c});',
  'firebase-auth.js': `const u={uid:'u1',email:'me@x.com',getIdToken:async()=>'TOKEN'};const auth={currentUser:null,authStateReady:async()=>{}};export const getAuth=()=>auth;export const signInWithCustomToken=async()=>{auth.currentUser=u;return{}};export const signOut=async()=>{auth.currentUser=null};`,
  'firebase-firestore.js': `export const getFirestore=()=>({});export const collection=(d,...p)=>({path:p.join('/')});export const doc=(c,id)=>({path:c.path+'/'+id,id});export const getDocs=async()=>({docs:[]});export const getDoc=async()=>({exists:()=>false,data:()=>undefined});export const setDoc=async()=>{};export const deleteDoc=async()=>{};export const onSnapshot=()=>()=>{};`,
};
const out = [], rec = (n, ok, d) => out.push([n, !!ok, d]);
const use = (name, input) => ({ type: 'tool_use', id: 't' + Math.random().toString(36).slice(2), name, input });

// 소리 1초 · 조용함 1초 · 소리 1초
const WAV = path.join(require('os').tmpdir(), `assist-${process.pid}.wav`);
{ const R = 16000, n = R * 3, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(R, 24); b.writeUInt32LE(R * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(i >= R && i < 2 * R ? 0 : Math.round(12000 * Math.sin(i * 0.2)), 44 + i * 2); fs.writeFileSync(WAV, b); }

async function open(browser, url, { status = 200, view = { width: 1360, height: 820 } } = {}) {
  const ctx = await browser.newContext({ viewport: view }), page = await ctx.newPage(); page.setDefaultTimeout(20000);
  const s = { ctx, page, errors: [], asks: [], gets: [], plan: [] }; page.on('pageerror', (e) => s.errors.push(e.message));
  await page.route('**/*', async (r) => {
    const q = r.request(), u = new URL(q.url());
    if (u.pathname === '/api/assist') {
      if (q.method() === 'GET') { s.gets.push(q.headers().authorization || ''); return r.fulfill({ status, json: status === 200 ? { ok: true } : { error: 'no' } }); }
      s.asks.push({ auth: q.headers().authorization, ...JSON.parse(q.postData()) }); const x = s.plan.shift();
      if (x && x.status) return r.fulfill({ status: x.status, json: { error: x.error } });
      if (x && x.hang) return;
      return r.fulfill({ json: x ? { content: x, stop_reason: 'tool_use' } : { content: [{ type: 'text', text: 'All set.' }], stop_reason: 'end_turn' } });
    }
    if (['studio.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      const h = { 'access-control-allow-origin': HOST, 'access-control-allow-credentials': 'true' };
      if (u.pathname === '/client.js') return r.fulfill({ headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/config') return r.fulfill({ headers: h, json: { apiKey: 'fake', projectId: 'wae-test' } });
      if (u.pathname === '/api/session') return r.fulfill({ headers: h, json: { user: { uid: 'u1', email: 'me@x.com', name: 'Me' }, customToken: 'CT' } });
    }
    return r.abort();
  });
  await page.goto(url); return s;
}
async function ask({ page, plan }, text, steps) { // 답이 끝나면 이번 메시지의 도구 결과
  plan.push(...steps.map((x) => (Array.isArray(x) || x.status ? x : [x]))); const n = await page.evaluate(() => stAI.messages.length);
  await page.fill('.st-ai textarea', text); await page.press('.st-ai textarea', 'Enter'); await page.waitForFunction(() => !stAI.busy && !document.querySelector('.st-ai textarea').value, null, { timeout: 20000 });
  return page.evaluate((n) => stAI.messages.slice(n).filter((m) => m.role === 'user').flatMap((m) => m.content).filter((b) => b.type === 'tool_result').map((b) => { const t = b.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n'); let v = t; try { v = JSON.parse(t); } catch {} return { bad: !!b.is_error, img: b.content.filter((c) => c.type === 'image').length, v }; }), n);
}
const undo = (page) => page.click('.st-ai-undo:not([disabled])');
const last = (page) => page.locator('.st-ai-m.ai .st-ai-t').last().textContent();

async function music(browser) {
  const s = await open(browser, `${LOCAL}/music/`), { page } = s; await page.waitForSelector('#newRow', { state: 'visible' }); await page.click('[data-new="preset1"]'); await page.waitForSelector('.st-ai-pill', { state: 'visible' });
  const plan = () => page.evaluate(() => JSON.stringify([__epm.P.channels, __epm.P.patterns, __epm.P.clips, __epm.P.bpm])), was = await plan(), ch = await page.evaluate(() => __epm.P.channels.find((c) => c.plugin).id);
  const A = [[0, 2, 69, 100], [2, 2, 71, 90], [4, 4, 73, 100], [8, 2, 76, 95], [10, 2, 78, 90], [12, 4, 80, 100], [12, 4, 80, 100], [16, 8, 81, 100], [-3, 1, 60, 1], ['x']];
  const r = await ask(s, 'A 메이저로 멜로디 짜줘', [use('add_channel', { instrument: 'piano', name: 'Lead' }), use('set_notes', { channel: ch, pattern: 'Lead line', notes: A }), use('set_song', { bpm: 9999 }), use('set_notes', { channel: 'nope', notes: A }), use('no_such', {})]);
  const now = await page.evaluate((ch) => { const p = __epm.P.patterns.find((x) => x.name === 'Lead line'); return { keys: p && p.notes[ch].map((n) => n.key).join(), bpm: __epm.P.bpm, ch: __epm.P.channels.at(-1).name }; }, ch);
  rec('AI1 음악: 채널·멜로디·빠르기, 겹친 음과 이상한 값은 빼고, 틀린 채널·없는 도구는 오류로 알려 줌', now.keys === '69,71,73,76,78,80,81' && now.bpm === 300 && now.ch === 'Lead' && r.map((x) => +x.bad).join('') === '00011', { now, r });
  const m = s.asks[0].messages[0].content.map((c) => c.text); rec('AI2 첫 메시지: 목록 + 곡 + 한 말', s.asks[0].app === 'music' && m[0].startsWith('<catalog>') && m[1].startsWith('<project>') && m.at(-1) === 'A 메이저로 멜로디 짜줘' && await last(page) === 'All set.', m.map((x) => x.slice(0, 40)));
  await undo(page); rec('AI3 되돌리기 한 번에 전부', await plan() === was, {});
  const tx = () => page.evaluate(() => { const p = __epm.P.patterns.find((x) => x.name === 'Tx'); return p ? Object.values(p.notes).flat().map((n) => n.t).sort((x, y) => x - y).join() : 'none'; }); const lead = await page.evaluate(() => __epm.P.channels.at(-1).id);
  await ask(s, 'arp', [use('set_notes', { channel: lead, pattern: 'Tx', notes: [[0, 4, 60, 100], [0, 4, 64, 100]] }), use('transform_notes', { channel: lead, pattern: 'Tx', tool: 'arpeggiate', grid: 1 }), use('transform_notes', { channel: 'nope', tool: 'strum' })]); const arp = await tx(); await undo(page); rec('AI3a 노트 도구: 화음을 아르페지오로, 한 번에 되돌리기', arp === '0,1,2,3' && (await tx()) === 'none', { arp, after: await tx() });
  const line = await ask(s, 'sweep', [use('automate', { channel: lead, knob: 'filter', points: [[64, 20000], [0, 200], ['x', 1]] }), use('automate', { channel: 'master', knob: 'volume', points: [[0, 0], [32, 80]] }), use('automate', { channel: 'master', knob: 'pan', points: [[0, 0]] }), use('automate', { channel: 'master', knob: 'volume', delete: true })]), au = await page.evaluate(() => __epm.P.clips.filter((c) => c.auto).map((c) => [c.start, c.len, c.auto.k, c.pts.map((p) => +p[1].toFixed(2)).join('/')].join())); await undo(page);
  rec('AI3c 자동화: 필터 스윕을 그리고, 없는 노브는 오류, 지우기', au.join('|') === '0,64,cut,0.33/1' && line.map((x) => +x.bad).join('') === '0010' && !(await page.evaluate(() => __epm.P.clips.some((c) => c.auto))), { line, au });
  const row = () => page.isVisible('.st-ai-pill'), sw = [await row()]; for (let i = 0; i < 2; i++) { await page.click('.st-ai-sw'); sw.push(await row(), await page.getAttribute('.st-ai-sw', 'aria-pressed')); } rec('AI3b 오른쪽 위 버튼으로 채팅을 끄고 켬', sw.join() === 'true,false,false,true,true', { sw });
  await page.fill('.st-ai textarea', ' '); await page.focus('.st-ai textarea'); await page.keyboard.press('Space'); rec('AI4 입력 칸의 스페이스는 재생이 아님', !(await page.evaluate(() => __epm.PB.on)), {});
  s.plan.push({ hang: true }); await page.fill('.st-ai textarea', 'wait'); await page.press('.st-ai textarea', 'Enter'); await page.waitForFunction(() => stAI.busy); await page.click('.st-ai-go'); await page.waitForFunction(() => !stAI.busy); const stopped = await last(page);
  await ask(s, 'again', [{ status: 429, error: 'Too many requests.' }]); const many = await last(page); await ask(s, '<img src=x>', []);
  rec('AI5 멈추기, 오류 문구, 글자는 글자로만', stopped === 'Stopped.' && many === 'Too many requests.' && !(await page.locator('.st-ai-log img').count()), { stopped, many });
  rec('AI6 음악 오류 없음', !s.errors.length, s.errors); await s.ctx.close();
}
async function video(browser) {
  const s = await open(browser, `${LOCAL}/video/`), { page } = s; await page.waitForSelector('#newRow', { state: 'visible' }); await page.click('#newRow [data-new="0"]'); await page.waitForSelector('.st-ai-pill', { state: 'visible' });
  await page.locator('input[type=file]').first().setInputFiles(WAV); await page.waitForFunction(() => stAI && document.querySelector('.st-ai')); await page.waitForTimeout(1200);
  const id = (await ask(s, 'x', [use('get_project', {})]))[0].v.media[0]?.id;
  await ask(s, '놓아 줘', [use('place_media', { items: [{ media: id, start: 0 }] })]);
  let r = await ask(s, '조용한 데 잘라줘', [use('find_silence', { min: 0.5 }), use('cut_ranges', { ranges: [{ from: 1, to: 2 }] })]); const q = r[0].v.silences?.[0], clips = () => page.evaluate(() => __epv.P.clips.map((c) => [+c.start.toFixed(2), +c.dur.toFixed(2), +(c.in || 0).toFixed(2)]).sort((a, b) => a[0] - b[0]));
  const cut = await clips(); rec('AI7 영상: 조용한 곳 찾아 자르고 당김', q && Math.abs(q.from - 1) < 0.05 && Math.abs(q.to - 2) < 0.05 && JSON.stringify(cut) === '[[0,1,0],[1,1,2]]', { r, cut });
  await undo(page); rec('AI8 영상: 되돌리기 한 번', JSON.stringify(await clips()) === '[[0,3,0]]', await clips());
  r = await ask(s, '글자', [use('split_clips', { times: [1.5] }), use('add_texts', { texts: [{ text: '안녕', start: 0, end: 2 }] }), use('look', { times: [0.5] })]); rec('AI9 영상: 나누기·글자·화면 보기', !r.some((x) => x.bad) && r[2].img === 1 && (await clips()).length === 3 && !s.errors.length, { r, e: s.errors }); await s.ctx.close();
}
async function photo(browser) {
  const s = await open(browser, `${LOCAL}/photo/`), { page } = s; await page.waitForSelector('#newRow', { state: 'visible' });
  const png = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 200; const x = c.getContext('2d'); x.fillStyle = '#4a7'; x.fillRect(0, 0, 300, 200); x.fillStyle = '#fd9'; x.fillRect(50, 50, 90, 90); return c.toDataURL('image/png').split(',')[1]; });
  await page.setInputFiles('#fileIn', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await page.waitForSelector('.st-ai-pill', { state: 'visible' }); await page.waitForTimeout(800);
  const at = () => page.evaluate(() => ({ h: P.hi, e: S.exposure, t: S.temp, p: S.profile, look: S.look && S.look.id })), a = await at(), pre = await page.evaluate(() => PRESETS[1].id);
  const r = await ask(s, '따뜻하게', [use('set_values', { values: { exposure: 0.4, temp: 999, zzz: 1 } }), use('apply_preset', { id: pre, amount: 50 }), use('set_values', { values: { mono: 1 } }), use('look', {}), use('apply_preset', { id: 'nope' })]), b = await at();
  rec('AI10 사진: 값·프리셋·흑백이 기록 한 줄, 넘친 값은 끝값, 첫 메시지에 사진', b.h === a.h + 1 && b.t === 100 && b.p === 'mono' && r[1].v.preset?.id === pre && r[3].img === 1 && r[4].bad && s.asks[0].messages[0].content.some((c) => c.type === 'image'), { a, b, r });
  await undo(page); const c = await at(); rec('AI11 사진: 되돌리기', JSON.stringify(c) === JSON.stringify(a) && !s.errors.length, { c, e: s.errors });
  const k = await ask(s, '위쪽만 어둡게', [use('set_mask', { area: 'linear', values: { exposure: -99, zzz: 1 } }), use('set_mask', { area: 'nope' }), use('set_mask', { id: 'none', remove: true })]), d = await page.evaluate(() => ({ h: P.hi, m: S.masks.map((x) => [x.parts[0].t, x.adj]), lo: LROWS.exposure[2] }));
  rec('AI11b 사진: 마스크를 만들고 넘친 값은 끝값, 모르는 영역·없는 마스크는 거절', d.m.length === 1 && d.m[0][0] === 'linear' && d.m[0][1].exposure === d.lo && Object.keys(d.m[0][1]).length === 1 && k[1].bad && k[2].bad && !s.errors.length, { d, k, e: s.errors });
  const h0 = (await at()).h, q = await ask(s, '알아서 예쁘게', [use('auto', { look: 'best' }), use('auto', { look: 'a:clean' }), use('auto', { look: 'nope' })]), g = await at();
  rec('AI11c 사진: 자동 느낌(가장 어울리는 것·이름으로)이 기록 한 줄, 모르는 이름은 거절', /^a:/.test(q[0].v.preset?.id) && q[1].v.preset?.id === 'a:clean' && q[2].bad && g.look === 'a:clean' && g.h === h0 + 1 && !s.errors.length, { q, g, h0, e: s.errors }); await s.ctx.close();
}
async function design(browser) {
  const s = await open(browser, `${LOCAL}/design/`), { page } = s; await page.waitForTimeout(700); await page.locator('#newRow button, #newRow .card').first().click(); await page.waitForSelector('.st-ai-pill', { state: 'visible' });
  const n = () => page.locator('#page .el').count(), w = () => page.evaluate(() => document.querySelector('#page').style.width), w0 = await w();
  let r = await ask(s, '포스터', [use('add_elements', { elements: [{ type: 'rect', x: 0, y: 0, w: 400, h: 300, gradient: { from: '#112233', to: '#ffeecc' } }, { type: 'text', x: 40, y: 60, w: 700, text: 'Jazz <b>', size: 90, color: 'javascript:1' }, { type: 'line', x: 40, y: 400, w: 300 }] }), use('add_elements', { elements: [{ type: 'shape', shape: 'constructor', x: 1, y: 1, w: 9 }] }), use('look', {})]);
  const ids = r[0].v.added.map((x) => x.id); rec('AI12 디자인: 그리기·보기, 없는 도형은 오류', await n() === 3 && r[1].bad && r[2].img === 1 && await page.locator('#page b').count() === 0, r);
  r = await ask(s, '고쳐', [use('update_elements', { elements: [{ id: ids[1], text: 'Night', x: 10, order: 'back' }] }), use('delete_elements', { ids: [ids[2]] }), use('pages', { action: 'add' }), use('set_size', { width: 800, height: 600 })]);
  const mid = [await n(), await w()]; await page.press('.st-ai textarea', 'Control+z'); await page.waitForTimeout(200); rec('AI13 디자인: 고치기·지우기·페이지·크기를 Ctrl+Z 한 번에', !r.some((x) => x.bad) && mid.join() === '0,800px' && await n() === 3 && await w() === w0 && !s.errors.length, { r, mid, e: s.errors, n: await n() });
  await s.ctx.close();
}
async function house(browser) {
  const s = await open(browser, `${LOCAL}/house/`), { page } = s; await page.waitForSelector('[data-new="apt"]', { state: 'visible' }); await page.click('[data-new="apt"]'); await page.waitForSelector('.st-ai-pill', { state: 'visible' }); await page.waitForTimeout(500);
  const plan = () => page.evaluate(() => JSON.stringify(__house.app.plan, (k, v) => (k === 'lc' ? undefined : v))), was = await plan(); // lc = 그릴 때 적어 두는 이름표 자리
  const r = await ask(s, '방 하나 더', [use('add_rooms', { rooms: [{ x: 950, y: 0, w: 300, h: 450, name: 'Office"><b>', floor: 'walnut' }] }), use('add_openings', { openings: [{ type: 'door', x: 950, y: 200 }] }), use('add_items', { items: [{ type: 'desk', x: 1100, y: 100, color: '#334455' }] }), use('add_items', { items: [{ type: '__proto__', x: 1, y: 1 }] }), use('look', {})]);
  const j = JSON.parse(await plan()), room = j.rooms.find((x) => x.name.startsWith('Office')); rec('AI14 집: 방·문·가구, 이름의 태그는 뺌, 없는 가구는 오류', room && !/[<>"]/.test(room.name) && room.floor === 'walnut' && j.items.at(-1).type === 'desk' && j.items.at(-1).c === '#334455' && r[3].bad && r[4].img === 1, r);
  await undo(page); const now = await plan(); let k = 0; while (k < was.length && was[k] === now[k]) k++; rec('AI15 집: 되돌리기 한 번', now === was && !s.errors.length, { was: was.slice(k - 80, k + 80), now: now.slice(k - 80, k + 80), e: s.errors }); await s.ctx.close();
}
async function who(browser) {
  let s = await open(browser, `${HOST}/design/`); await s.page.waitForTimeout(1500); await s.page.locator('#newRow button, #newRow .card').first().click(); await s.page.waitForSelector('.st-ai-pill', { state: 'visible' }); await ask(s, 'hi', []);
  rec('AI16 로그인: 쓸 수 있는지 묻고, 보낼 때 토큰', s.gets.join() === 'Bearer TOKEN' && s.asks[0].auth === 'Bearer TOKEN' && !s.errors.length, { g: s.gets, a: s.asks[0]?.auth, e: s.errors }); await s.ctx.close();
  s = await open(browser, `${HOST}/design/`, { status: 403 }); await s.page.waitForTimeout(1500); await s.page.locator('#newRow button, #newRow .card').first().click(); await s.page.waitForTimeout(300);
  rec('AI17 허용하지 않은 계정에는 안 보임', await s.page.locator('#editor').isVisible() && !(await s.page.locator('.st-ai').isVisible()), {}); await s.ctx.close();
}
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP studio.eunupark.com 127.0.0.1'] });
  for (const f of [music, video, photo, design, house, who]) await f(browser).catch((e) => rec(`${f.name} 도중에 멈춤`, false, e.message.slice(0, 600))); // 하나씩: 한꺼번에 돌리면 느린 러너에서 House 가 시간을 넘긴다
  await browser.close(); fs.rmSync(WAV, { force: true });
  out.sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true })); for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d).slice(0, 1500));
})();
