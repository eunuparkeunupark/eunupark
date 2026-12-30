// Connect ↔ EP Studio 브라우저 테스트: 글쓰기·채팅의 사진·영상·음악을 Photo·Video·Music 에서 고쳐 돌려받는다
const { chromium } = require('playwright');
const { base, setup, U, SEED } = require('./connect-kit.cjs')();
// 1초짜리 소리(WAV)
const WAV = () => { const n = 44100, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(44100, 24); b.writeUInt32LE(88200, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 20) * 9000), 44 + i * 2); return b; };
const SHOT = process.env.SHOT;
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  const open = async (viewport) => {
    const ctx = await browser.newContext({ viewport }); ctx.setDefaultTimeout(15000); const errors = [];
    const { page } = await setup(ctx, { session: { value: U }, seed: SEED });
    ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message))); page.on('pageerror', (e) => errors.push(e.message));
    return { ctx, page, errors };
  };
  const edit = async (ctx, btn) => { const [st] = await Promise.all([ctx.waitForEvent('page'), btn.click()]); await st.locator('#bConnect').waitFor(); return st; };
  const send = async (st) => { const closed = st.waitForEvent('close', { timeout: 40000 }).then(() => true, () => false); await st.waitForFunction(() => !document.querySelector('#bConnect').disabled); await st.locator('#bConnect').click(); return closed; };
  const photo = async () => {
    const { ctx, page, errors } = await open({ width: 1280, height: 800 });
    await page.goto(base + '/#/new'); await page.locator('.c-addfile').waitFor(); const png = await page.screenshot({ clip: { x: 0, y: 0, width: 640, height: 400 } });
    await page.locator('.c-tiles-wrap input[type=file]').setInputFiles({ name: 'walk.png', mimeType: 'image/png', buffer: png });
    const tile = page.locator('.c-slot.k-p'), src = () => tile.locator('img').getAttribute('src'); await tile.waitFor(); const before = await src(); if (SHOT) await page.screenshot({ path: `${SHOT}/link-tile.png` });
    const st = await edit(ctx, tile.locator('.st-edit')); await st.waitForFunction(() => window.eval('!!(P && IMG && ENG)')); const name = await st.locator('#pName').inputValue(), url = st.url();
    await st.evaluate(() => window.eval("S.exposure = 2; afterEdit()")).catch(() => {}); if (SHOT) await st.screenshot({ path: `${SHOT}/link-photo.png` });
    // 새로고침해도 프로젝트를 또 만들지 않고 이어짐
    await st.waitForTimeout(1200); await st.reload(); await st.locator('#bConnect').waitFor(); await st.waitForFunction(() => window.eval('!!(P && IMG && ENG)')); const n = await st.evaluate(() => window.eval('store.list.length'));
    const closed = await send(st); await page.waitForFunction((b) => document.querySelector('.c-slot.k-p img').src !== b, before, { timeout: 8000 }).catch(() => {});
    const changed = (await src()) !== before; await page.locator('.composer [type=submit]').click(); await page.waitForURL(/#\/e\//);
    rec('L1 글쓰기의 사진 → EP Studio Photo 새 탭에 열리고(새로고침해도 하나), Send to Connect 로 고친 사진이 그 칸에 들어와 글로 올라감', name === 'walk' && /\/photo\/\?connect/.test(url) && n === 1 && closed && changed && !errors.length, { name, url, n, closed, changed, errors }); await ctx.close();
  };
  const music = async () => {
    const { ctx, page, errors } = await open({ width: 390, height: 844 });
    await page.goto(base + '/#/chat/jdavid'); await page.locator('.chat-form').waitFor(); await page.locator('.chat-form input[type=file]').setInputFiles({ name: 'song.wav', mimeType: 'audio/wav', buffer: WAV() });
    await page.locator('.tray-item .st-edit').waitFor(); if (SHOT) await page.screenshot({ path: `${SHOT}/link-tray.png` });
    const st = await edit(ctx, page.locator('.tray-item .st-edit')); await st.waitForFunction(() => window.__epm.P?.clips.length === 1); await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(300); if (SHOT) await st.screenshot({ path: `${SHOT}/link-music.png` });
    const fit = await st.evaluate(() => { const r = document.querySelector('#bConnect').getBoundingClientRect(); return r.width > 40 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; });
    const closed = await send(st); await page.waitForTimeout(600); const t = await page.locator('.tray-item').innerText(), one = await page.locator('.tray-item').count();
    await page.locator('.chat-form [type=submit]').click(); await page.locator('.msg.mine .bubble-file.k-a').waitFor(); const f = await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('__fakedb'))).find((v) => v.file?.k === 'a').file);
    rec('L2 채팅의 음악 → EP Studio Music(휴대폰에서도 버튼이 보임) → 돌려받아 보냄', fit && closed && one === 1 && f.dur === 1 && /^song\.(m4a|wav)$/.test(f.name) && !errors.length, { fit, closed, t, one, f, errors }); await ctx.close();
  };
  const video = async () => {
    const { ctx, page, errors } = await open({ width: 1280, height: 800 });
    await page.goto(base + '/#/new'); await page.locator('.c-addfile').waitFor();
    const b64 = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'), rec = new MediaRecorder(c.captureStream(20), { mimeType: 'video/webm' }), out = []; rec.ondataavailable = (e) => out.push(e.data); rec.start(); for (let i = 0; i < 24; i++) { x.fillStyle = `hsl(${i * 15} 80% 50%)`; x.fillRect(0, 0, 320, 180); await new Promise((r) => setTimeout(r, 50)); } await new Promise((r) => { rec.onstop = r; rec.stop(); }); const a = new Uint8Array(await new Blob(out).arrayBuffer()); let s = ''; for (const v of a) s += String.fromCharCode(v); return btoa(s); });
    await page.locator('.c-tiles-wrap input[type=file]').setInputFiles({ name: 'clip.webm', mimeType: 'video/webm', buffer: Buffer.from(b64, 'base64') }); const tile = page.locator('.c-slot.k-v'); await tile.waitFor();
    const st = await edit(ctx, tile.locator('.st-edit')); await st.waitForFunction(() => window.__epv.P?.clips.length === 1); const p = await st.evaluate(() => [window.__epv.P.w, window.__epv.P.h, window.__epv.P.name].join()); if (SHOT) await st.screenshot({ path: `${SHOT}/link-video.png` });
    const closed = await send(st); await page.waitForTimeout(800); const msg = await page.locator('#toast').innerText(), kinds = await page.locator('.c-slot.k-v').count();
    await page.locator('.composer [type=submit]').click(); await page.waitForURL(/#\/e\//); const f = await page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fakedb'))).find(([k, v]) => /^diary_entries\/[^/]+$/.test(k) && v.uid === 'u1')[1].items[0]);
    rec('L3 글쓰기의 영상 → EP Studio Video(크기 그대로 새 프로젝트) → 돌려받아 올림', p === '320,180,clip' && closed && kinds === 1 && /Updated/.test(msg) && f.k === 'v' && f.w === 320 && /^clip\./.test(f.name) && !errors.length, { p, closed, msg, kinds, f, errors }); await ctx.close();
  };
  const fake = async () => { // 다른 창이 보낸 것은 무시
    const { ctx, page } = await open({ width: 1280, height: 800 }); await page.goto(base + '/#/new'); await page.locator('.c-addfile').waitFor(); const png = await page.screenshot({ clip: { x: 0, y: 0, width: 60, height: 40 } });
    await page.locator('.c-tiles-wrap input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png }); const src = () => page.locator('.c-slot.k-p img').getAttribute('src'); await page.locator('.c-slot.k-p').waitFor(); const before = await src(); const st = await edit(ctx, page.locator('.st-edit'));
    await page.evaluate(() => postMessage({ ep: 'studio', t: 'done', file: new File(['x'], 'x.txt') }, '*')); await st.evaluate(() => window.opener.postMessage({ ep: 'studio', t: 'done', file: new File(['x'], 'x.txt', { type: 'text/plain' }) }, 'https://whyconnect.eunupark.com')); await page.waitForTimeout(500);
    rec('L4 모르는 창·다른 종류의 파일은 받지 않음', (await src()) === before && (await page.locator('.c-slot.filled').count()) === 1 && !st.isClosed()); await ctx.close();
  };
  for (const f of [photo, music, video, fake]) await f().catch((e) => rec(f.name, false, e.message.slice(0, 500)));
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
