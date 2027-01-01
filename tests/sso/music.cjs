// EP Music SSO + Firestore(music_users/{uid}/projects) + 공통 셸 브라우저 테스트 + Cloud(zip 올리기·분류)
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const cloud = require('./cloud-fake.cjs');
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const origin = 'http://studio.eunupark.com:8776', base = origin + '/music';
const FAKE = {
  'firebase-app.js': `export const initializeApp=c=>{(window.__fb=window.__fb||{calls:[],writes:[],reads:[]}).cfg=c;return{c}}`,
  'firebase-auth.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    const saved=(()=>{try{return JSON.parse(localStorage.getItem('__fakeuser')||'null')}catch{return null}})();
    const auth={currentUser:saved, authStateReady: async()=>{}};
    const persist=()=>{try{auth.currentUser?localStorage.setItem('__fakeuser',JSON.stringify(auth.currentUser)):localStorage.removeItem('__fakeuser')}catch{}};
    const tok=()=>{if(auth.currentUser)Object.defineProperty(auth.currentUser,'getIdToken',{value:async()=>'u1:me@x.com',configurable:true})};tok();
    export const getAuth=()=>auth;
    export const signInWithCustomToken=async(a,t)=>{st().calls.push('customToken:'+t);auth.currentUser={uid:'u1',displayName:null,email:null,photoURL:null};tok();persist();return{}};
    export const signOut=async()=>{st().calls.push('signOut');auth.currentUser=null;persist()};`,
  'firebase-firestore.js': `
    const st=()=>(window.__fb=window.__fb||{calls:[],writes:[],reads:[]});
    export const getFirestore=()=>({});
    export const collection=(d,...p)=>({path:p.join('/')});
    export const doc=(c,id)=>({path:c.path+'/'+id,id});
    export const getDocs=async(c)=>{st().reads.push('list:'+c.path);return{docs:[]}};
    export const getDoc=async(r)=>{st().reads.push(r.path);return{exists:()=>false,data:()=>undefined}};
    export const setDoc=async(r,d)=>{st().writes.push('set:'+r.path+'|'+Object.keys(d).sort().join(','))};
    export const deleteDoc=async(r)=>{st().writes.push('delete:'+r.path)};`,
};
async function setup(ctx, { session, authDown, email = 'me@x.com' }) {
  const page = await ctx.newPage(); const errors = [], reqs = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname === 'studio.eunupark.com' && u.pathname === '/api/cloud') {
      const q = r.request(), h = q.headers(); h.authorization = String(h.authorization).replace('me@x.com', email);
      return cloud.call({ method: q.method(), url: u.href, headers: h, body: q.postDataBuffer() || undefined }).then((o) => r.fulfill(o));
    }
    if (['studio.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
    if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort();
      const cors = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/config') return J({ apiKey: 'fake', authDomain: 'wae.firebaseapp.com', projectId: 'wae-test', appId: '1:1:web:1' });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs };
}
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' };
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP studio.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext();
    // 로그인 전에 이 브라우저에 만든 프로젝트 하나
    await ctx.addInitScript(() => { if (!localStorage.getItem('__seeded')) { localStorage.setItem('__seeded', '1'); localStorage.setItem('epmusic-projects', JSON.stringify([{ id: 'loc1', name: 'Local', bpm: 128, duration: 0, updated: 1, channels: [], patterns: [{ id: 'p1', name: 'Pattern 1', color: '#6fa8dc', notes: {} }], tracks: [{ id: 't1', name: 'Track 1' }], clips: [] }])); } });
    const { page, errors, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3000);
    await require('./ui.cjs').shot(page, 'music');
    const fb = await page.evaluate(() => window.__fb); const ini = await avatarInitial(page);
    const title = await page.title(); const logo = await page.evaluate(() => document.querySelector('.w-logo')?.textContent);
    const rec1 = await page.evaluate(() => [...document.querySelectorAll('#recRow [data-open]')].map((e) => e.dataset.open));
    rec('E1 세션 있음 → 커스텀 토큰 로그인, 게이트 닫힘, 아바타 이니셜 = 세션 이름, 탭 제목은 Music · EP Studio, 로고는 Studio',
      fb.calls.includes('customToken:CT') && ini === '박' && !(await gateShown(page)) && title === 'Music · EP Studio' && logo === 'Studio' && !errors.length, { calls: fb.calls, ini, title, logo, errors });
    rec('E1b 프로젝트 목록은 music_users/u1/projects 에서 읽고, 로그인 전 프로젝트는 계정으로 올림(채널·패턴은 JSON data), Record 에 보임',
      fb.reads.includes('list:music_users/u1/projects') && fb.writes.includes('set:music_users/u1/projects/loc1|bpm,data,duration,name,updated') && rec1.includes('loc1'), { reads: fb.reads, writes: fb.writes, rec1 });
    await page.click('#newRow [data-new="preset1"]'); await page.waitForTimeout(800);
    const fb2 = await page.evaluate(() => window.__fb);
    const ed = await page.evaluate(() => !document.querySelector('#editor').hidden && location.hash.startsWith('#/p/'));
    rec('E1c New Preset 1 → 계정에 새 프로젝트 저장 후 편집기 열림', ed && fb2.writes.some((w) => /^set:music_users\/u1\/projects\/(?!loc1)/.test(w)), { ed, writes: fb2.writes });
    const bar = await require('./ui.cjs').studioBar(page, ['files', 'pl', 'pr'], 'music_users');
    rec('E1d 편집기 위 막대 → 이름을 고치면 계정에 저장되고 저장 상태가 Saved, 오른쪽 위 스위치가 패널을 하나씩 켜고 끔', bar.ok && !errors.length, { bar, errors });
    const ph = await require('./ui.cjs').studioPhone(page, '#pl', '#pr');
    rec('E1e 휴대폰 → 도구 줄 아래 위·아래 두 칸이 화면을 채우고, 가운데 손잡이로 나누고, 더보기 메뉴가 열리고, 넓히면 PC 화면으로', ph.ok && !errors.length, { ph, errors });
    await page.setViewportSize({ width: 1440, height: 900 }); await page.waitForTimeout(300);
    const ps = await page.evaluate(async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms)), rows = () => [...document.querySelectorAll('#pwBrowse .pb-row')], q = document.querySelector('#pwBrowse .pb-q'), type = (v) => { q.value = v; q.dispatchEvent(new Event('input')); };
      addPlugin('synth'); openPlug(curCh().id); await wait(200); const all = rows().length, ch = curCh(), first = ch.plugin.preset.id;
      document.querySelector('#pwBrowse [data-ge="Drill"]').click(); const drill = rows().length, onlyDrill = rows().every((r) => /Drill/.test(r.textContent)); document.querySelector('#pwBrowse [data-ge="Drill"]').click();
      type('트랩 bell'); const found = rows().map((r) => r.dataset.pid); rows()[1].querySelector('.pb-n').click(); const picked = ch.plugin.preset.id, name = document.querySelector('#pwPreName').textContent;
      setParam('cutoff', 33); const edited = document.querySelector('#pwPreName').textContent;
      document.querySelector('#pwSave').click(); document.querySelector('#psName').value = 'My bell'; document.querySelector('#psOk').click(); await wait(300);
      const mine = myPresets.list.map((x) => x.name + '@' + x.p.cutoff), saved = document.querySelector('#pwPreName').textContent; document.querySelector('#pwX').click(); await wait(100); undo(); const undone = P.channels.some((c) => c.id === ch.id) && chById(ch.id).plugin.preset.id;
      return { all, first, drill, onlyDrill, found, picked, name, edited, mine, saved, undone, left: localStorage.getItem('epmusic-presets') };
    });
    const pw = await page.evaluate(() => window.__fb.writes.filter((w) => /presets/.test(w)));
    rec('E1f 프리셋 → 장르 칩·한글/영어 검색·고르기·고치면 *·내 프리셋을 계정에 저장·되돌리기 한 번',
      ps.all > 70 && ps.drill > 10 && ps.drill < ps.all && ps.onlyDrill && ps.found.length > 2 && ps.picked === ps.found[1] && !/\*/.test(ps.name) && / \*$/.test(ps.edited) && ps.mine.join() === 'My bell@33' && ps.saved === 'My bell' && ps.undone === ps.first && !ps.left
      && pw.length === 1 && /^set:music_users\/u1\/presets\/my\w+\|cat,data,name,plugin,tags,updated$/.test(pw[0]) && !errors.length, { ps, pw, errors });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    await signOut(page); await page.waitForTimeout(1500);
    rec('E2 로그아웃 → POST /api/logout 후 로그인 화면', reqs.includes('POST /api/logout') && await gateShown(page), { reqs }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const gated = await gateShown(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await clickGateLogin(page); await nav;
    rec('E3 세션 없음 → 로그인 화면(게이트), 버튼이 auth 로그인으로 이동(return 포함)', gated && page.url() === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && !errors.length, { url: page.url(), gated, errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000);
    const fb = await s.page.evaluate(() => window.__fb);
    rec('E4 다른 곳에서 로그아웃 → 새로고침하면 Firebase 로그아웃 + 로그인 화면', fb.calls.includes('signOut') && await gateShown(s.page), { calls: fb.calls }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3000); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500);
    rec('E5 인증 서버 장애 → 로그아웃으로 보지 않음(게이트 없음)', !(await gateShown(s.page)), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs, errors } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8776/music/'); await page.waitForTimeout(2500);
    const local = await page.evaluate(async () => { document.querySelector('#newRow [data-new="preset2"]').click(); await new Promise((r) => setTimeout(r, 500)); return JSON.parse(localStorage.getItem('epmusic-projects') || '[]').map((p) => p.name + '@' + p.bpm); });
    rec('E6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건), 이 브라우저 저장', reqs.length === 0 && !(await gateShown(page)) && !errors.length && local.includes('Preset 2@124'), { reqs, errors, local }); await ctx.close(); }
  { // Cloud: zip 을 끌어 넣으면 이름대로 분류되고, 소리가 그대로 돌아오고, 다시 넣으면 겹치지 않음
    const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U } });
    const wav = (hz, sec = 0.1) => { const n = Math.round(8000 * sec), b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin((i * hz * 6.28) / 8000) + Math.random() * 9000), 44 + i * 2); return b; };
    const src = { 'KICK/KICK - ONE [A].wav': wav(60), 'KICK/KICK - TWO [A].wav': wav(70), 'HI HAT/HI HAT - THREE [A].wav': wav(3000), 'FX/FX - LONG [A].wav': wav(200, 400), 'MIDIS/(MELODY) FOUR [A].mid': Buffer.from('MThd'), 'KICK.nfo': Buffer.from('x') };
    const zlib = require('zlib'), loc = [], cen = []; let at = 0;
    for (const [name, data] of Object.entries(src)) {
      const nm = Buffer.from(name), z = zlib.deflateRawSync(data), h = Buffer.alloc(30), c = Buffer.alloc(46);
      h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
      c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(z.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(at, 42);
      loc.push(h, nm, z); cen.push(c, nm); at += 30 + nm.length + z.length;
    }
    const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(6, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16);
    const kit = { name: 'kit.zip', mimeType: 'application/zip', buffer: Buffer.concat([...loc, cd, e]) }, loose = { name: 'Zay 808 - C.wav', mimeType: 'audio/wav', buffer: wav(50) };
    const asked = []; page.on('dialog', (d) => { asked.push(d.message()); d.accept(); });
    const view = () => page.evaluate(() => ({ tabs: [...document.querySelectorAll('[data-ft]')].map((x) => x.textContent), cats: [...document.querySelectorAll('[data-fc]')].map((x) => x.textContent), on: document.querySelector('[data-fc].on')?.textContent, names: [...document.querySelectorAll('#fp .ft .nm')].map((x) => x.textContent) }));
    const idle = () => page.waitForFunction(() => !document.querySelector('#fpUp') && document.querySelector('#fp .ft'), null, { timeout: 20000 });
    await page.goto(base + '/'); await page.waitForTimeout(2500); await page.click('#newRow [data-new="nothing"]'); await page.waitForSelector('#editor:not([hidden])'); if (await page.isHidden('#fp')) await page.click('[data-ui="files"]');
    await page.click('[data-ft="cloud"]'); await page.waitForTimeout(300);
    let miss = 2; cloud.opts.failPut = (path) => /\/1$/.test(path) && miss-- > 0; // 조각 하나가 두 번 실패해도 이어 감
    await page.setInputFiles('#addIn', [kit, loose]); await page.waitForSelector('#fpUp'); await idle(); cloud.opts.failPut = () => false;
    const all = await view(), pads = (q) => q.evaluate(() => ({ cats: [...document.querySelectorAll('#dbAll [data-dc]')].map((x) => x.textContent), names: [...document.querySelectorAll('#dbAll .pb-n b')].map((x) => x.textContent) }));
    const many = await page.textContent('#fp .fp-drums small');
    rec('E7 Cloud 탭(Library 없음)에 zip 을 넣으면 소리·MIDI 만 올라가고, 드럼은 목록 대신 Drums 로', all.tabs.includes('Cloud') && !all.tabs.includes('Library') && all.names.join() === '(MELODY) FOUR [A].mid' && many === '5' && miss < 0, { all, many, miss });
    await page.click('#bAddPlug'); await page.click('#plugMenu [data-pick="drums"]'); await page.waitForSelector('#dlgDrums[open]'); const kick = await pads(page); await page.click('#dbAll [data-dc="808"]'); const b808 = await pads(page);
    rec('E7b + › Drums: 종류를 고르면 그 종류만(이름 앞의 종류는 빼고)', kick.cats.join() === 'Kick,808,Hi Hat,FX' && kick.names.join() === 'ONE [A],TWO [A]' && b808.names.join() === 'Zay 808 - C', { kick, b808 });
    await page.click('#dlgDrums [data-close]');
    const same = await page.evaluate(async () => { const out = {}; for (const f of CLOUD.files) { const h = await crypto_sha(await (await cloudFile(f)).arrayBuffer()); out[f.n] = h; } return out; function crypto_sha(b) { let x = 0; for (const v of new Uint8Array(b)) x = (x * 31 + v) >>> 0; return b.byteLength + ':' + x; } });
    const sum = (b) => { let x = 0; for (const v of b) x = (x * 31 + v) >>> 0; return b.length + ':' + x; };
    rec('E7c 내려받은 파일이 원본과 같은 바이트(조각 둘에 걸친 파일 포함)', Object.entries(src).filter(([n]) => !/nfo/.test(n)).every(([n, b]) => same[n.split('/').pop()] === sum(b)) && same[loose.name] === sum(loose.buffer) && [...cloud.mem.keys()].some((k) => /\/1$/.test(k)), { same });
    const before = [...cloud.mem.keys()].length;
    await page.setInputFiles('#addIn', [kit]); await page.waitForTimeout(800); await idle();
    rec('E7d 같은 zip 을 다시 넣으면 새로 올리지 않음', (await page.textContent('#fp .fp-drums small')) === '5' && [...cloud.mem.keys()].length === before, {});
    await page.click('#fp .fp-drums'); await page.click('#dbAll [data-dc="Hi Hat"]'); await page.click('#dbAll .pb-row'); await page.click('#dbAdd'); await page.waitForTimeout(900);
    const inst = await page.evaluate(() => { const c = window.__epm.P.channels.at(-1); return { name: c.name, cat: c.drum?.cat, tab: UI.tab, loaded: AU.bufs.has(c.sample.key) }; }); await page.click('#dlgDrums [data-close]');
    const key = await page.evaluate(() => window.__epm.P.channels.at(-1)?.sample?.key);
    await page.evaluate(async (k) => { await idb.del('samples', k); AU.bufs.clear(); AU.missing.clear(); }, key);
    const back = await page.evaluate(async (k) => !!(await loadSample(k)) && !!(await idb.get('samples', k)), key);
    rec('E7e 드럼을 악기처럼 추가하면 채널이 생기고, 이 브라우저에 없는 소리는 Cloud 에서 받음', !!key && back && inst.name === 'Hi Hat' && inst.cat === 'Hi Hat' && inst.tab === 'each' && inst.loaded && !errors.length, { key, back, inst, errors });
    { // 드럼 창: 다음 소리로 바꾸기 · 노브
      await page.evaluate(() => addDrums([drumSounds().find((x) => drumCat(x) === 'Kick')])); await page.dblclick('#chs [data-ch] >> nth=-1'); await page.waitForSelector('#dlgPlug[open]'); await page.click('#pwNext'); await page.waitForTimeout(500);
      const w = await page.evaluate(() => { setParam('tune', -3); setParam('len', 50); const c = window.__epm.P.channels.at(-1); return { s: c.sample.name, d: c.drum, bar: document.querySelector('#pwPreName').textContent, save: document.querySelector('#pwSave').hidden }; }); await page.click('#pwX');
      rec('E7h 드럼 채널을 두 번 누르면 창에서 소리를 바꾸고 노브로 다듬음', w.s === 'KICK - TWO [A].wav' && w.bar === 'TWO [A]' && w.d.tune === -3 && w.d.len === 50 && w.save && !errors.length, { w, errors }); }
    rec('E7g 올리기 전에 모두가 쓰게 된다고 한 번 묻는다', asked.length === 1 && /Everyone on EP Music/.test(asked[0]), { asked });
    { // 다른 회원: 공식 소리를 보고 쓰지만, 넣은 파일은 자기 브라우저에만
      const c2 = await browser.newContext(), m = await setup(c2, { session: { value: U }, email: 'other@x.com' }), size = cloud.mem.size;
      await m.page.goto(base + '/'); await m.page.waitForTimeout(2500); await m.page.click('#newRow [data-new="nothing"]'); await m.page.waitForSelector('#editor:not([hidden])'); if (await m.page.isHidden('#fp')) await m.page.click('[data-ui="files"]');
      await m.page.click('[data-ft="cloud"]'); await m.page.waitForSelector('#fp .fp-drums'); const names = () => m.page.evaluate(() => [...document.querySelectorAll('#fp .ft .nm')].map((x) => x.textContent));
      await m.page.click('#fp .fp-drums'); const seen = await pads(m.page), trash = await m.page.locator('#dbAll [data-rm]').count(); await m.page.click('#dbAll .pb-row'); await m.page.click('#dbAdd'); await m.page.waitForTimeout(900); await m.page.click('#dlgDrums [data-close]'); const used = await m.page.evaluate(() => !!window.__epm.P.channels.at(-1)?.sample?.key);
      await m.page.click('#fp .ft >> nth=0', { button: 'right' }); await m.page.waitForTimeout(200); const del = await m.page.locator('#plugMenu [data-pick="one"]').count();
      await m.page.setInputFiles('#addIn', [{ name: 'mine.wav', mimeType: 'audio/wav', buffer: wav(90) }]); await m.page.waitForTimeout(800); const mine = await names();
      rec('E8 다른 회원은 공식 소리를 듣고 쓰지만 지울 수 없고, 넣은 파일은 자기 브라우저에만', seen.names.length === 2 && !trash && used && !del && mine.includes('mine.wav') && cloud.mem.size === size && !m.errors.length, { seen, used, del, mine, errors: m.errors }); await c2.close(); }
    await page.click('#fp .ft >> nth=0', { button: 'right' }); await page.click('#plugMenu [data-pick="all"]'); await page.waitForTimeout(800);
    rec('E7f 우클릭 → 같이 올린 것 모두 지우면 저장 조각까지 지워짐', !cloud.mem.size, { keys: [...cloud.mem.keys()] });
    await ctx.close(); }
  { // 자유로운 편집: 양 끝 길이 · Alt 로 스냅 없이 · Shift 복사 · 우클릭으로 지우기 · 트랙·패턴 옮기기 · 노트 왼쪽 끝 · 반 칸 소리
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(2500); await page.click('#newRow [data-new="preset1"]'); await page.waitForSelector('#editor:not([hidden])'); await page.waitForTimeout(400);
    const pull = async (x, y, dx, dy, keys = [], button = 'left') => { await page.mouse.move(x, y); for (const k of keys) await page.keyboard.down(k); await page.mouse.down({ button }); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 3 }); await page.mouse.up({ button }); for (const k of keys) await page.keyboard.up(k); await page.waitForTimeout(50); };
    const clip = () => page.evaluate(() => { const c = P.clips[3]; return [c.start, c.len, c.off || 0, trackIdx(c), P.clips.length]; }), at = () => page.locator('#plGrid .clip').nth(3).boundingBox();
    const seen = []; let b = await at(); await pull(b.x + b.width - 3, b.y + 30, -36, 0); seen.push(await clip());
    b = await at(); await pull(b.x + 3, b.y + 30, 48, 0); seen.push(await clip());
    b = await at(); await pull(b.x + b.width - 3, b.y + 30, 20, 0, ['Alt']); const free = (await clip())[1];
    b = await at(); await pull(b.x + 60, b.y + 30, 0, 56, ['Shift']); seen.push((await clip()).slice(3));
    b = await at(); await pull(b.x + 60, b.y + 30, 0, 0, [], 'right'); const left = await page.evaluate(() => P.clips.length);
    rec('E10 클립: 양 끝으로 길이를 줄이고(왼쪽은 안의 음악이 제자리), Alt 는 스냅 없이, Shift+끌기는 복사해 아래 트랙으로, 우클릭은 삭제', JSON.stringify(seen) === '[[96,26,0,0,7],[104,18,8,0,7],[1,8]]' && free % 1 !== 0 && Math.abs(free - 21.33) < 0.2 && left === 7, { seen, free, left });
    b = await page.locator('#plHeads .th').first().boundingBox(); await pull(b.x + 20, b.y + 8, 0, 112);
    const pb = await page.locator('#pats [data-pat]').nth(1).boundingBox(), sc = await page.locator('#plScroll').boundingBox(); await pull(pb.x + 40, pb.y + 10, sc.x + 296 - pb.x - 40, sc.y + 264 - pb.y - 10);
    b = await page.locator('#chs [data-ch]').first().boundingBox(); await pull(b.x + 50, b.y + 10, 0, 44);
    const moved = await page.evaluate(() => ({ t: P.tracks.slice(0, 2).map((t) => t.name).join(), c: [P.clips.at(-1).start, trackIdx(P.clips.at(-1))], ch: P.channels.slice(0, 2).map((c) => c.name).join() }));
    rec('E11 트랙·채널을 끌어 위아래로 옮기고, 패턴을 PlayTable 에 끌어다 놓음', moved.t === 'Track 2,Track 1' && moved.c.join() === '32,4' && moved.ch === 'Hi Hat,Kick', { moved });
    const snd = await page.evaluate(() => { const real = voice, out = []; voice = (c, o, ch, n, t) => out.push(+(t / stepSec()).toFixed(2)); const id = P.channels[0].id, old = P.clips; P.patterns.push({ id: 'zz', name: 'z', color: '#000', notes: { [id]: [N(0, 0.5), N(0.5, 0.5), N(4 / 3), N(15.75, 0.25)] } }); P.clips = [{ id: 'q', track: P.tracks[0].id, pattern: 'zz', start: 2.25, len: 16.5, off: 0.5 }]; P.swing = 0; buildIndex(); const ctx = new OfflineAudioContext(2, 128, 44100); for (let s = 0; s < 24; s++) fireStep(ctx, ctx.destination, 'song', s, s * stepSec(), stepSec(), !s); voice = real; P.patterns.pop(); P.clips = old; IDX = null; return out.join(); });
    await page.click('#chs [data-ch] >> nth=3'); await page.click('#pats [data-pat] >> nth=1'); await page.locator('#prNotes [data-n="0"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(100);
    b = await page.locator('#prNotes [data-n="0"]').boundingBox(); await pull(b.x + 2, b.y + 6, 40, 0); const n = await page.evaluate(() => notesOf(curCh())[0]);
    const z = await page.evaluate(() => { const a = PL.sw; for (let i = 0; i < 5; i++) document.querySelector('#plGrid').dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: -4, bubbles: true, cancelable: true })); return PL.sw / a; });
    rec('E12 노트 왼쪽 끝, 반 칸·셋잇단 자리의 소리, 트랙패드 확대가 튀지 않음', n.t === 2 && n.len === 2 && snd === '2.25,3.08,17.5,17.75,18.25' && z > 1.1 && z < 1.3 && !errors.length, { n, snd, z, errors }); await ctx.close(); }
  { // FL 처럼: 짧은 노트·클립도 잡은 자리 그대로 옮김 · Ctrl+C/V 는 노트만 · 노트 도구 창 · 건반 자판 · 채팅 켬/끔 · 소리 한계
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(2500); await page.click('#newRow [data-new="preset1"]'); await page.waitForSelector('#editor:not([hidden])'); await page.waitForTimeout(400);
    const ev = (f, x) => page.evaluate(f, x), at = (q) => page.locator(q).first().boundingBox(), wait = () => page.waitForTimeout(420); // 420 = 더블클릭으로 세지 않게
    const pull = async (x, y, dx, dy, key) => { if (key) await page.keyboard.down(key); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await page.mouse.move(x + dx, y + dy, { steps: 3 }); await page.mouse.up(); if (key) await page.keyboard.up(key); await page.waitForTimeout(30); };
    await ev(() => { S.pat = P.patterns[1].id; S.ch = P.channels[3].id; UI.tab = 'piano'; curPat().notes[S.ch] = [N(4, 1, 60), N(8, 2, 65), N(16, 4, 64)]; changed(); renderAll(); });
    const spots = []; for (const f of [0.1, 0.5, 0.75]) { await ev(() => { curPat().notes[S.ch][0] = N(4, 1, 60); changed(); }); await wait(); const b = await at('#prNotes [data-n="0"]'); await pull(b.x + b.width * f, b.y + 6, 80, -28); spots.push(await ev(() => { const n = notesOf(curCh())[0]; return [n.t, n.len, n.key].join(); })); }
    await wait(); let b = await at('#prNotes [data-n="1"]'); await page.mouse.click(b.x + 20, b.y + 6); await pull(b.x + 20, b.y + 6, 80, 0); const grab = await ev(() => [notesOf(curCh())[1].t, notesOf(curCh()).length].join());
    await ev(() => { P.clips = [{ id: 'k', track: P.tracks[0].id, pattern: P.patterns[0].id, start: 0, len: 4 }]; PL.sw = 6; PB.mode = 'song'; changed(); renderAll(); }); await wait(); b = await at('#plGrid [data-clip="k"]'); await pull(b.x + 3, b.y + 6, 96, 0); b = await at('#plGrid [data-clip="k"]'); await page.mouse.click(b.x + 12, b.y + 30); await pull(b.x + 12, b.y + 30, 96, 0); const cl = await ev(() => [P.clips[0].start, P.clips[0].len, P.clips.length, PB.mode].join());
    rec('E13 짧은 노트·클립도 어디를 잡든 옮겨지고, 눌렀다 바로 다시 끌어도 옮겨짐', spots.every((x) => x === '8,1,62') && grab === '12,3' && cl === '32,4,1,song', { spots, grab, cl });
    await ev(() => { S.sel.clear(); curPat().notes[S.ch] = [N(0, 10, 60), N(10, 6, 60)]; P.clips = [{ id: 'k', track: P.tracks[0].id, pattern: P.patterns[0].id, start: 0, len: 16 }]; changed(); renderAll(); }); const sz = [];
    const end = async (q, off, dx, read) => { await wait(); const r = await at(q); await pull(r.x + r.width + off, r.y + 6, dx, 0); sz.push(await ev(read)); }, nl = () => [notesOf(curCh())[0].len, notesOf(curCh()).length].join(), clen = () => [P.clips[0].len, P.clips.length].join();
    await end('#prNotes [data-n="0"]', -2, -190, nl); await end('#prNotes [data-n="0"]', 3, 50, nl); await end('#prNotes [data-n="0"]', 3, 100, nl); await end('#prNotes [data-n="0"]', 3, 0, nl);
    await end('#plGrid [data-clip="k"]', -3, -84, clen); await end('#plGrid [data-clip="k"]', 3, 60, clen);
    rec('E13b 노트를 한 칸보다 짧게도 줄이고, 짧아진 노트·클립도 끝을 다시 잡아 늘임(새로 생기지 않음), 그 자리를 누르기만 하면 새 노트', sz.join(' ') === '0.5,2 3,2 8,2 8,3 2,1 12,1', { sz });
    await page.click('#chs [data-ch] >> nth=3'); const n0 = await ev(() => P.channels.length); await page.keyboard.press('Control+a'); await page.keyboard.press('Control+c'); await page.click('#chs [data-ch] >> nth=4'); await ev(() => { curPat().notes[S.ch] = []; }); await page.keyboard.press('Control+v');
    const cp = await ev(() => ({ n: P.channels.length, same: JSON.stringify(notesOf(P.channels[3]).map((n) => [n.t, n.key])) === JSON.stringify(notesOf(P.channels[4]).map((n) => [n.t, n.key])) }));
    rec('E14 악기를 누르고 Ctrl+C/V → 악기가 아니라 노트만 다른 악기의 같은 자리에', cp.n === n0 && cp.same, { cp, n0 });
    await ev(() => { S.sel.clear(); S.focus = 'notes'; curPat().notes[S.ch] = [60, 64, 67].map((k) => N(0, 8, k)); changed(); renderAll(); }); const win = {};
    for (const [k, id] of [['s', 'strum'], ['l', 'artic'], ['a', 'arp'], ['u', 'chop'], ['e', 'riff']]) { await page.keyboard.press('Alt+' + k); win[id] = await ev(() => [!!document.querySelector('#nw'), NW.id, notesOf(curCh()).length].join()); await page.keyboard.press('Escape'); win[id] += await ev(() => `,${notesOf(curCh()).map((n) => [n.t, n.len, n.key]).join(' ')}`); }
    await page.keyboard.press('Alt+s'); await page.keyboard.press('Enter'); const kept = await ev(() => { const t = notesOf(curCh()).map((n) => n.t); undo(); return [t[1] > 0 && t[2] > t[1], notesOf(curCh()).every((n) => n.t === 0)].join(); });
    rec('E15 Alt+S·L·A·U·E 노트 도구 창: 바로 보이고 Esc 는 그대로, Enter 는 적용(되돌리기 한 번)', ['strum', 'artic', 'arp', 'chop', 'riff'].every((id) => win[id].startsWith(`true,${id},`) && win[id].endsWith(',0,8,60 0,8,64 0,8,67')) && kept === 'true,true', { win, kept });
    const keys = await ev(() => { Object.assign(keysCfg(), { on: true, mode: 'major', root: 9, oct: 0 }); const h = [], real = midiOn; midiOn = (k, v) => { h.push(noteName(k)); real(k, v); }; for (const [code, key] of [['KeyZ', 'ㅋ'], ['KeyA', 'ㅁ'], ['KeyS', 'Process'], ['KeyD', 'd'], ['KeyK', 'k'], ['KeyQ', 'q'], ['Digit1', '1']]) { document.body.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, key })); } midiOn = real; keysCfg().on = false; return [h.join(' '), MIDIIN.held.size].join('|'); });
    rec('E16 A 메이저 자판: Z·A·Q·1 이 근음, 옆 키는 다음 음, 한글 입력에서도, 떼면 멈춤', keys === 'A2 A3 B3 C#4 A4 A4 A5|0', { keys });
    const big = await ev(async () => { for (const c of P.channels) curPat().notes[c.id] = Array.from({ length: 4 }, (_, i) => N(i * 4, 4, 48 + i)); P.clips = []; P.master.vol = 100; for (const c of P.channels) c.vol = 100; for (let i = 0; i < 12; i++) P.channels.push({ ...P.channels[3], id: uid(), name: 'x' + i }); for (const c of P.channels) curPat().notes[c.id] = [N(0, 4, 60), N(0, 4, 64), N(0, 4, 67)]; P.clips = [{ id: 'z', track: P.tracks[0].id, pattern: curPat().id, start: 0, len: 4 }]; const b = await renderSong(); let pk = 0; for (let k = 0; k < 2; k++) for (const x of b.getChannelData(k)) pk = Math.max(pk, Math.abs(x)); return pk; });
    rec('E17 악기가 많이 겹쳐도 소리가 0 dB 를 넘어 깨지지 않음', big > 0.3 && big <= 1, { big });
    rec('E18 오류 없음', !errors.length, { errors }); await ctx.close(); }
  { // 블록 크기 · 자동화 · 움직이기 · Each · 파일 찾기
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(2500); await page.click('#newRow [data-new="preset1"]'); await page.waitForSelector('#editor:not([hidden])'); await page.waitForTimeout(400);
    const ev = (f, x) => page.evaluate(f, x), at = (q) => page.locator(q).first().boundingBox(), wait = (n = 420) => page.waitForTimeout(n);
    const pull = async (x, y, dx, dy, button = 'left') => { await page.mouse.move(x, y); await page.mouse.down({ button }); for (let i = 1; i <= 6; i++) await page.mouse.move(x + dx * i / 6, y + dy * i / 6); await page.mouse.up({ button }); await wait(80); };
    await ev(() => { PL.sw = 6; S.pat = P.patterns[1].id; P.clips = [{ id: 'a', track: P.tracks[0].id, pattern: P.patterns[1].id, start: 0, len: 32, off: 0 }]; changed(); renderAll(); });
    let b = await at('[data-clip="a"]'); await pull(b.x + b.width - 3, b.y + 30, -144, 0); const g = await at('#plGrid'); await wait(); await page.mouse.click(g.x + 4, g.y + 3 * 56 + 30); await wait(80);
    const brush = await ev(() => P.clips.map((c) => c.len).join());
    await ev(() => { const t = P.tracks[0].id, p = P.patterns[1].id; P.clips = [{ id: 'a', track: t, pattern: p, start: 0, len: 2, off: 0 }, { id: 'b', track: t, pattern: p, start: 2, len: 2, off: 0 }]; changed(); S.clips = new Set(['a']); S.clip = 'a'; renderPlaylist(); });
    b = await at('#plGe'); await wait(); await pull(b.x + 3, b.y + 30, -6, 0); const tight = await ev(() => P.clips.map((c) => c.len).join());
    const follow = await ev(() => { const p = P.patterns[1], t = P.tracks[0].id; P.clips = [{ id: 'a', track: t, pattern: p.id, start: 0, len: patLen(p), off: 0 }, { id: 'b', track: P.tracks[1].id, pattern: p.id, start: 0, len: 12, off: 0 }]; changed(); const one = P.clips[0].len; edit(() => { Object.values(p.notes)[0].push(N(40, 2, 60)); }); const two = P.clips.map((c) => c.len).join(); undo(); return [one, two, P.clips[0].len].join('|'); });
    rec('E19 줄인 클립 크기가 다음 클립에도, 짧게 붙은 클립도 줄어듦, 패턴 길이를 클립이 따라감', brush === '8,8' && tight === '1,2' && follow === '32|48,12|32', { brush, tight, follow });
    await ev(() => { S.ch = P.channels.find((c) => c.plugin).id; UI.tab = 'mixer'; renderPiano(); document.querySelector(`#prScroll [data-mk="pan"][data-id="${S.ch}"]`).scrollIntoView({ block: 'center' }); }); await page.click('#prScroll .mx-kn[data-mk="pan"] >> nth=3', { button: 'right' }); await page.click('#plugMenu [data-pick="auto"]'); await wait(100);
    const id = await ev(() => P.clips.find((c) => c.auto).id); b = await at(`[data-clip="${id}"]`); await pull(b.x + 100, b.y + 30, 20, -6); const pts = await ev(() => P.clips.find((c) => c.auto).pts.length); await wait(); await page.mouse.click(b.x + 200, b.y + 46); const four = await ev(() => P.clips.find((c) => c.auto).pts.length); await wait(); await page.mouse.click(b.x + 200, b.y + 46, { button: 'right' }); await wait(80); const back = await ev(() => P.clips.find((c) => c.auto).pts.length);
    const out2 = await ev(async () => { const c = P.channels.find((x) => x.plugin), pt = P.patterns[1]; P.channels = [c]; P.clips = [0, 32].map((s) => ({ id: 'x' + s, track: P.tracks[0].id, pattern: pt.id, start: s, len: 32, off: 0 })); P.clips.push({ id: 'au', track: P.tracks[1].id, start: 0, len: 32, off: 0, auto: { ch: c.id, k: 'vol' }, pts: [[0, 0.8], [32, 0.8], [32, 0]] }); changed(); await ensureSamples();
      const r = await renderSong(), d = r.getChannelData(0), sd = stepSec() * r.sampleRate, rms = (a, z) => { let s = 0, n = 0; for (let i = Math.floor(a * sd); i < z * sd; i++, n++) s += d[i] * d[i]; return Math.sqrt(s / n); }; const v = [rms(0, 30), rms(40, 60)]; P.channels = []; changed(); return [...v, P.clips.filter((x) => x.auto).length]; });
    rec('E20 노브 우클릭 › Automate: 점 찍기·지우기, WAV 에서도 볼륨이 내려가고, 악기를 지우면 선도 없어짐', pts === 3 && four === 4 && back === 3 && out2[0] > 0.01 && out2[1] < out2[0] * 0.25 && out2[2] === 0, { pts, four, back, out2 });
    await ev(() => { while (undoS.length) undo(); PL.sw = 12; S.pat = P.patterns[0].id; S.ch = P.channels[0].id; UI.tab = 'each'; renderAll(); }); const sc = await at('#plScroll'); await pull(sc.x + 700, sc.y + 200, -300, -80, 'middle'); const pan = await ev(() => $('#plScroll').scrollLeft);
    await page.keyboard.down('Control'); await pull(sc.x + 300, sc.y + 60, 300, 60, 'right'); const zoom = await ev(() => PL.sw); await page.mouse.click(sc.x + 300, sc.y + 200, { button: 'right' }); await page.keyboard.up('Control'); await wait(80); const fit = await ev(() => [$('#plScroll').scrollLeft, PL.sw < 30].join());
    b = await at('#eachGrid .st'); await pull(b.x + b.width - 2, b.y + 8, 40, 0); const el = await ev(() => notesOf(P.channels[0])[0].len), n1 = await ev(() => notesOf(P.channels[0]).length); await wait(); await page.mouse.click(b.x + 5, b.y + 8, { button: 'right' }); await wait(80); const n2 = await ev(() => notesOf(P.channels[0]).length);
    const steps = await ev(() => { fillSteps(P.channels[0].id, 8); shiftSteps(P.channels[0].id, 1); const a = notesOf(P.channels[0]).map((n) => n.t).join(); shiftSteps(P.channels[0].id, -2); return a + '|' + notesOf(P.channels[0]).map((n) => n.t).sort((x, y) => x - y).join(); });
    rec('E21 가운데 버튼으로 옮기기·상자 확대·전부 보기, Each 칸 늘이기·우클릭 지우기, 칸 채우기·밀기', pan === 300 && zoom > 12 && fit === '0,true' && el === 3 && n2 === n1 - 1 && steps === '1,9,17,25|7,15,23,31', { pan, zoom, fit, el, n1, n2, steps });
    await ev(() => { showFiles(true); }); await wait(300); await ev(() => { FP.lib = ['Kick - Deep', 'Kick - Hard', 'Snare - Air'].map((n, i) => ({ id: 'l:' + i, kind: 'audio', name: n + '.wav', key: 'k' + i, cat: 'All' })); FP.ready = true; FP.tab = 'cloud'; renderFiles(); });
    await page.fill('#fpQ', 'kick'); await page.press('#fpQ', 'ArrowDown'); await page.keyboard.press('ArrowRight'); const fq = await ev(() => [$$('#fp .ft').length, FP.byId.get(FP.cur).name].join());
    rec('E22 파일 검색과 화살표로 옮겨 다니기, 오류 없음', fq === '2,Kick - Hard.wav' && !errors.length, { fq, errors }); await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }); const { page, errors } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(2500); await page.click('#newRow [data-new="preset1"]'); await page.waitForSelector('#editor:not([hidden])'); await page.waitForTimeout(400);
    const cdp = await ctx.newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), got = [];
    for (const d of [-18, 36]) {
      await page.evaluate(() => { const c = P.clips[0]; c.start = 0; c.len = 8; S.clips = new Set([c.id]); S.clip = c.id; changed(); renderAll(); }); await page.waitForTimeout(450);
      const g = await page.locator('#plGe').boundingBox(), x = g.x + g.width / 2, y = g.y + 20; await touch('touchStart', x, y); for (let i = 1; i <= 6; i++) await touch('touchMove', x + d * i / 6, y); await touch('touchEnd'); await page.waitForTimeout(100);
      got.push(await page.evaluate(() => [P.clips[0].start, P.clips[0].len]));
    }
    rec('E23 휴대폰: 짧은 클립을 손가락으로 줄이고 늘임(옮겨지지 않음)', got[0][0] === 0 && got[0][1] < 8 && got[1][0] === 0 && got[1][1] > 8 && !errors.length, { got, errors }); await ctx.close(); }
  { cloud.opts.down = 403; const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: U }, email: 'other@x.com' });
    await page.goto(base + '/'); await page.waitForTimeout(2500); await page.click('#newRow [data-new="nothing"]'); await page.waitForSelector('#editor:not([hidden])'); if (await page.isHidden('#fp')) await page.click('[data-ui="files"]'); await page.waitForTimeout(500);
    const n = await page.evaluate(async () => { await refreshLib(); return { on: CLOUD.on, add: !!document.querySelector('#fp [data-fa="add"]') }; });
    rec('E9 Cloud 를 쓸 수 없는 계정 → 오류 없이 이 브라우저 저장으로 동작', n.on === false && n.add && !errors.length, { n, errors }); await ctx.close(); cloud.opts.down = 0; }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
