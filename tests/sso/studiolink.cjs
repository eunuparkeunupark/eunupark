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
    const changed = (await src()) !== before; await page.locator('.c-title').fill('t'); await page.locator('.composer [type=submit]').click(); await page.waitForURL(/#\/e\//);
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
    await page.locator('.c-title').fill('t'); await page.locator('.composer [type=submit]').click(); await page.waitForURL(/#\/e\//); const f = await page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fakedb'))).find(([k, v]) => /^diary_entries\/[^/]+$/.test(k) && v.uid === 'u1')[1].items[0]);
    rec('L3 글쓰기의 영상 → EP Studio Video(크기 그대로 새 프로젝트) → 돌려받아 올림', p === '320,180,clip' && closed && kinds === 1 && /Updated/.test(msg) && f.k === 'v' && f.w === 320 && /^clip\./.test(f.name) && !errors.length, { p, closed, msg, kinds, f, errors }); await ctx.close();
  };
  const fake = async () => { // 다른 창이 보낸 것은 무시
    const { ctx, page } = await open({ width: 1280, height: 800 }); await page.goto(base + '/#/new'); await page.locator('.c-addfile').waitFor(); const png = await page.screenshot({ clip: { x: 0, y: 0, width: 60, height: 40 } });
    await page.locator('.c-tiles-wrap input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png }); const src = () => page.locator('.c-slot.k-p img').getAttribute('src'); await page.locator('.c-slot.k-p').waitFor(); const before = await src(); const st = await edit(ctx, page.locator('.st-edit'));
    await page.evaluate(() => postMessage({ ep: 'studio', t: 'done', file: new File(['x'], 'x.txt') }, '*')); await st.evaluate(() => window.opener.postMessage({ ep: 'studio', t: 'done', file: new File(['x'], 'x.txt', { type: 'text/plain' }) }, 'https://whyconnect.eunupark.com')); await page.waitForTimeout(500);
    rec('L4 모르는 창·다른 종류의 파일은 받지 않음', (await src()) === before && (await page.locator('.c-slot.filled').count()) === 1 && !st.isClosed()); await ctx.close();
  };
  const all = async () => { // 글의 사진 여러 장을 한꺼번에
    const { ctx, page, errors } = await open({ width: 1280, height: 800 });
    await page.goto(base + '/#/new'); await page.locator('.c-addfile').waitFor();
    const pngs = await page.evaluate(() => [60, 110, 160, 200].map((v, i) => { const c = document.createElement('canvas'); c.width = i % 2 ? 480 : 640; c.height = i % 2 ? 640 : 480; const x = c.getContext('2d'); x.fillStyle = `hsl(${i * 80} 30% ${v / 2.55}%)`; x.fillRect(0, 0, 640, 640); x.fillStyle = '#fff'; x.fillRect(80, 80, 60, 60); x.fillStyle = '#111'; x.fillRect(180, 80, 60, 60); return c.toDataURL().split(',')[1]; }));
    const F = (i) => ({ name: `s${i}.png`, mimeType: 'image/png', buffer: Buffer.from(pngs[i], 'base64') }), input = page.locator('.c-tiles-wrap input[type=file]');
    await input.setInputFiles([F(0)]); await page.locator('.c-slot.k-p').waitFor(); const single = await page.locator('.c-all').count();
    await input.setInputFiles([{ name: 'song.wav', mimeType: 'audio/wav', buffer: WAV() }, F(1), F(2), F(3)]); await page.locator('.c-tile.item').nth(4).waitFor(); await page.waitForFunction(() => !document.querySelector('.c-tiles-wrap.loading'));
    await page.locator('.c-title').fill('네 장'); await page.locator('.c-itemcap').nth(2).fill('둘째 사진'); const srcs = () => page.locator('.c-slot.k-p img').evaluateAll((e) => e.map((x) => x.src)), before = await srcs(); if (SHOT) await page.screenshot({ path: `${SHOT}/link-all-tiles.png` });
    const st = await edit(ctx, page.locator('.c-all')), ev = (f) => st.evaluate((x) => window.eval(x), f), ready = () => st.waitForFunction(() => window.eval('!!(P && IMG && ENG)'));
    await ready(); const n0 = await ev('({ n: store.list.length, strip: document.querySelectorAll("#setFilm button").length, all: SET.all, i: P.set.i })');
    // 전체: 프리셋과 노출이 모두에. 자동 보정은 사진마다 다르게
    await st.locator('[data-cat=best]').click(); await st.locator('[data-look="gold200"]').click(); await st.locator('#pTabs [data-tab=basic]').click(); await st.locator('[data-v="exposure"]').fill('0.5'); await st.locator('[data-v="exposure"]').press('Enter');
    const vals = () => ev('SET.list.map((p) => { const s = p === P ? S : normalize(p.s); return [s.film, +s.exposure.toFixed(2), s.contrast, p.hist.length].join() }).join("|")'); const v1 = await vals();
    // 이 사진만: 둘째 사진만 대비를 바꾸고, 다시 전체로 채도를 바꿔도 그 대비는 남음
    await st.locator('#setFilm button').nth(1).click(); await st.waitForFunction(() => window.eval('P.set.i === 1 && !!IMG')); await st.locator('[data-scope=one]').click(); await st.locator('[data-v="contrast"]').fill('30'); await st.locator('[data-v="contrast"]').press('Enter'); const v2 = await vals(), copyBtn = await st.locator('#setCopy').isVisible();
    await st.locator('[data-scope=all]').click(); await st.locator('[data-v="saturation"]').fill('-40'); await st.locator('[data-v="saturation"]').press('Enter'); const sat = () => ev('SET.list.map((p) => (p === P ? S : normalize(p.s)).saturation).join()'); const s1 = await sat(), v3 = await vals();
    await st.keyboard.press('Escape'); await st.locator('#bUndo').click(); const s2 = await sat(); await st.locator('#bRedo').click(); const s3 = await sat();
    await ev('applyAuto()'); await st.waitForFunction(() => window.eval('SET.list.every((p) => p.hist[p.hi].l === "자동 톤")')); const auto = new Set((await vals()).split('|').map((x) => x.split(',')[1])).size; await st.locator('#bUndo').click(); const v4 = await vals();
    // 자동 느낌도 사진마다 따로 풀고, 그 뒤에 움직인 노출은 움직인 만큼만 모두에
    const look = () => ev('SET.list.map((p) => { const s = p === P ? S : normalize(p.s); return [s.look && s.look.id, s.look && s.look.v ? s.exposure : null]; })');
    await ev('pickLook("")'); await ev('applyAuto()'); await st.waitForFunction(() => window.eval('SET.list.every((p) => /^자동: /.test(p.hist[p.hi].l))'), null, { timeout: 15000 }); const k1 = await look();
    await ev('S.exposure = Math.round((S.exposure + 0.2) * 100) / 100; presetState = null; commit("노출")'); const k2 = await look(); for (let i = 0; i < 3; i++) await st.locator('#bUndo').click(); const v5 = await vals();
    rec('L6 묶음의 자동: 같은 느낌을 사진마다 다른 값으로, 더한 노출은 그만큼만, 되돌리기도 같이', new Set(k1.map((x) => x[0])).size === 1 && /^a:/.test(k1[0][0]) && new Set(k1.map((x) => x[1])).size > 1 && k2.every((x, i) => Math.abs(x[1] - k1[i][1] - 0.2) < 0.011) && v5.split('|').map((x) => x.split(',').slice(0, 3).join()).join('|') === v4.split('|').map((x) => x.split(',').slice(0, 3).join()).join('|'), { k1, k2, v4, v5 });
    await ev('setBusy'); await st.waitForTimeout(400); if (SHOT) await st.screenshot({ path: `${SHOT}/link-all.png` });
    await st.waitForTimeout(1200); await st.reload(); await st.locator('#bConnect').waitFor(); await ready(); await st.waitForFunction(() => window.eval('!!SET')); const again = [await ev('store.list.length'), await ev('P.set.i'), await vals()];
    await st.keyboard.press('Shift+ArrowRight'); await st.waitForFunction(() => window.eval('P.set.i === 2 && !!IMG'));
    if (SHOT) { await st.setViewportSize({ width: 390, height: 844 }); await st.waitForTimeout(700); await st.locator('[data-scope=one]').click(); await st.screenshot({ path: `${SHOT}/link-all-phone.png` }); await st.locator('[data-scope=all]').click(); await st.setViewportSize({ width: 1280, height: 800 }); await st.waitForTimeout(300); }
    // 넷째 사진은 원래대로 → 돌아가지 않음. 그동안 Connect 에서 순서를 바꿔도 제자리
    await st.locator('[data-scope=one]').click(); await st.locator('#setFilm button').nth(3).click(); await st.waitForFunction(() => window.eval('P.set.i === 3 && !!IMG')); await ev('S = fresh(); commit("원래대로")');
    await page.locator('.c-tile.item').nth(0).locator('.c-order button').last().click(); const closed = await send(st); await page.waitForFunction(() => /photos updated/.test(document.querySelector('#toast').innerText), null, { timeout: 15000 }).catch(() => {});
    const now = await srcs(), msg = await page.locator('#toast').innerText(), capsNow = await page.locator('.c-itemcap').evaluateAll((e) => e.map((x) => x.value).join('/')); await page.locator('.composer [type=submit]').click(); await page.waitForURL(/#\/e\//);
    const e = await page.evaluate(() => Object.entries(JSON.parse(localStorage.getItem('__fakedb'))).find(([k, v]) => /^diary_entries\/[^/]+$/.test(k) && v.uid === 'u1')[1]);
    const same = (a, b) => a.split('|').map((x) => x.split(',').slice(0, 3).join()).join('|') === b;
    rec('L5 글의 사진을 한꺼번에 → 한 탭에 한 줄로, 전체/이 사진만, 같이 되돌리기, 새로고침해도 이어지고, 고친 것만 제자리로(순서·캡션 그대로)', single === 0 && n0.n === 4 && n0.strip === 4 && n0.all && n0.i === 0 && same(v1, Array(4).fill('gold200,0.5,0').join('|')) && same(v2, ['gold200,0.5,0', 'gold200,0.5,30', 'gold200,0.5,0', 'gold200,0.5,0'].join('|')) && copyBtn && s1 === '-40,-40,-40,-40' && same(v3, 'gold200,0.5,0|gold200,0.5,30|gold200,0.5,0|gold200,0.5,0') && s2 === '0,0,0,0' && s3 === s1 && auto > 1 && v4.split('|').every((x) => x.split(',')[1] === '0.5') && again[0] === 4 && again[1] === 1 && again[2] === v5
      && closed && /^3 photos updated/.test(msg) && now[0] !== before[0] && now[1] !== before[1] && now[2] !== before[2] && now[3] === before[3] && capsNow === '//둘째 사진//' && e.items.map((x) => x.k).join('') === 'apppp' && e.caps[2] === '둘째 사진' && e.title === '네 장' && !errors.length, { single, n0, v1, v2, copyBtn, s1, v3, s2, s3, auto, v4, again, closed, msg, diff: now.map((x, i) => x !== before[i]), capsNow, items: e.items, caps: e.caps, errors }); await ctx.close();
  };
  for (const f of [photo, music, video, fake, all]) await f().catch((e) => rec(f.name, false, e.message.slice(0, 500)));
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
