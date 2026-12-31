// Connect 의 움직임: 카드 → 글 전환, 뒤로 가면 보던 자리, 바로 바뀌는 좋아요, 사진 넘기기·끌어 닫기, 휴대폰 시트, 동작 줄이기
const { chromium } = require('playwright');
const { base, setup, U, SEED } = require('./connect-kit.cjs')(8794);
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whyconnect.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  // 색 그림 셋 + 글 열두 개(셋 중 하나는 사진 세 장)
  const p0 = await browser.newPage(); const pics = await p0.evaluate(() => [['#c96', 400, 300], ['#69c', 300, 400], ['#6a7', 360, 360]].map(([c, w, h]) => { const k = document.createElement('canvas'); k.width = w; k.height = h; const g = k.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, w, h); return k.toDataURL('image/jpeg', 0.8); })); await p0.close();
  const seed = { ...SEED };
  for (let i = 1; i <= 12; i++) { const ph = i % 3 === 1 ? pics : [pics[i % 3]]; seed[`diary_entries/70000000000${10 + i}a`] = { uid: 'u2', type: 'mixed', seq: i, date: '2026-12-20', title: `Post ${i}`, body: `Body ${i}`, thumbs: ph, items: ph.map(() => ({ k: 'p' })), caps: ph.map((_, k) => `Cap ${k + 1}`), mood: 0, visibility: 'anyone', likes: 4, views: 1, comments: 0, createdAt: Date.now() - i * 1e6 }; }
  const PC = { viewport: { width: 1280, height: 800 } }; const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const open = async (opt) => { const ctx = await browser.newContext(opt); const s = await setup(ctx, { session: { value: U }, seed }); await s.page.goto(base + '/#/u/jdavid'); await s.page.locator('.grid a.card').nth(11).waitFor(); await s.page.waitForTimeout(500);
    const cdp = await ctx.newCDPSession(s.page); const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const drag = async (a, b, { ms = 12, hold = 0, up = true } = {}) => { await send('touchStart', ...a); for (let i = 1; i <= 10; i++) { await send('touchMove', a[0] + (b[0] - a[0]) * i / 10, a[1] + (b[1] - a[1]) * i / 10); await s.page.waitForTimeout(ms); } if (hold) await s.page.waitForTimeout(hold); if (up) await send('touchEnd'); };
    return { ...s, ctx, cdp, send, drag, y: () => s.page.evaluate(() => Math.round(scrollY)) }; };
  const pcSide = async () => {
    const { page, errors, ctx, y } = await open(PC);
    const spy = () => page.evaluate(() => { window.__go = []; if (!window.__spy) { window.__spy = 1; new MutationObserver(() => { const g = document.documentElement.dataset.go; if (g) window.__go.push(g); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-go'] }); } });
    await spy(); await page.evaluate(() => scrollTo(0, 420)); await page.waitForTimeout(150); const y0 = await y();
    // 서버가 아주 느려도(3초) 받아 둔 글이라 바로 열린다
    await page.evaluate(() => { window.__lag = 3000; }); const name = await page.locator('.grid a.card .film-title').nth(6).innerText(); await page.locator('.grid a.card').nth(6).click({ position: { x: 40, y: 40 } });
    await page.locator('.entry .e-title', { hasText: name }).waitFor({ timeout: 1200 }); const top = await y(); await page.evaluate(() => { window.__lag = 0; }); await page.waitForTimeout(700);
    await page.evaluate(() => { window.__fb.reads.length = 0; }); await page.locator('.back').click(); await page.locator('.profile h1').waitFor({ timeout: 1000 }); await page.waitForTimeout(700); const y1 = await y();
    const reads = await page.evaluate(() => window.__fb.reads.filter((r) => /list:diary_entries$/.test(r)).length); const go = await page.evaluate(() => window.__go.join());
    rec('M1 카드를 누르면 기다리지 않고 그 카드가 글로 커지고, 뒤로 가면 다시 받지 않고 보던 자리로', y0 > 300 && top === 0 && y1 === y0 && !reads && go === 'morph,morph', { y0, top, y1, reads, go });
    await page.locator('.back').count(); await page.goForward(); await page.locator('.entry .e-title', { hasText: name }).waitFor(); await page.waitForTimeout(700);
    // 느리면: 옛 화면이 튀지 않고 그대로 있다가 뼈대 → 내용
    await page.evaluate(() => { window.__lag = 700; }); await page.goto(base + '/#/u/jdavid'); await page.waitForTimeout(60); const still = await page.locator('.entry').count(); await page.locator('.bones').first().waitFor({ timeout: 600 }); await page.locator('.profile h1').waitFor({ timeout: 6000 }); const bones = await page.locator('.bones').count(); await page.evaluate(() => { window.__lag = 0; });
    rec('M2 느릴 때는 옛 화면이 남아 있다가 뼈대가 뜨고 내용으로 바뀐다', still === 1 && bones === 0, { still, bones });
    // 좋아요: 바로 바뀌고, 실패하면 되돌아온다
    await page.waitForTimeout(500); await page.locator('.grid a.card').nth(3).click({ position: { x: 40, y: 40 } }); await page.locator('.entry .like-btn').waitFor(); await page.waitForTimeout(600);
    const like = page.locator('.entry .like-btn'); const st = async () => `${await like.getAttribute('aria-pressed')} ${await like.innerText()}`; const L0 = await st();
    await page.evaluate(() => { window.__lag = 1500; }); await like.click(); await page.waitForTimeout(120); const L1 = await st(); await page.evaluate(() => { window.__lag = 0; });
    await page.waitForFunction(() => window.__fb.writes.some((w) => /likes\/u1/.test(w)), null, { timeout: 8000 }); await page.waitForTimeout(300); await page.evaluate(() => { window.__fail = 1; }); await like.click(); await page.waitForTimeout(500); const L2 = await st(); await page.evaluate(() => { window.__fail = 0; });
    await page.locator('.back').click(); await page.waitForTimeout(600);
    rec('M3 좋아요는 누른 순간 바뀌고, 서버가 안 되면 되돌아온다', L0.startsWith('false') && L1 === `true ${+L0.split(' ')[1] + 1}` && L2 === 'true 1' /* 가짜 서버는 더하기 1 을 1 로 적는다 */, { L0, L1, L2 });
    // PC 확대: 휠은 마우스 자리로, 끌어서 둘러보기, 더블클릭으로 되돌리기, 화살표로 넘기면 원래 크기
    await page.waitForTimeout(300); await page.evaluate(() => { location.hash = '#/e/7000000000011a'; }); await page.locator('.entry .e-photo').first().click(); await page.locator('.viewer .on img').waitFor(); await page.waitForTimeout(700);
    const pose = () => page.evaluate(() => { const im = document.querySelector('.viewer .on img'); const b = im.getBoundingClientRect(); return { k: +(im.style.scale || 1), l: Math.round(b.left), t: Math.round(b.top), w: b.width }; });
    const p0 = await pose(); const at = [p0.l + p0.w * 0.25, 300]; const under = (p) => (at[0] - p.l) / p.w; await page.mouse.move(...at); for (let j = 0; j < 8; j++) { await page.mouse.wheel(0, -60); await page.waitForTimeout(20); } const p1 = await pose();
    await page.mouse.down(); await page.mouse.move(at[0] - 120, 260, { steps: 6 }); await page.waitForTimeout(120); await page.mouse.up(); await page.waitForTimeout(600); const p2 = await pose(); const open1 = await page.locator('.viewer').count();
    await page.mouse.dblclick(...at); await page.waitForTimeout(600); const p3 = await pose(); await page.mouse.dblclick(...at); await page.waitForTimeout(600); const p4 = await pose(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(900); const p5 = await pose(); await page.keyboard.press('Escape'); await page.waitForTimeout(500); const gone = await page.locator('.viewer').count();
    rec('M12 PC 확대: 휠은 마우스 자리로, 끌어서 둘러보기, 더블클릭으로 되돌리고 키우기, 넘기면 원래 크기', p1.k > 3 && Math.abs(under(p1) - under(p0)) < 0.08 /* 화면보다 작은 동안은 가운데에 붙어 조금 어긋난다 */ && p2.l < p1.l - 90 && open1 === 1 && p3.k === 1 && p4.k === 2.5 && p5.k === 1 && gone === 0, { p0, p1, p2, open1, p3, p4, p5, gone });
    // 빠르게 여러 칸을 눌러도 마지막에 누른 곳이 남는다
    for (const k of ['home', 'chat', 'me', 'today', 'home', 'chat']) await page.locator(`#bar [data-k=${k}]`).click({ delay: 0 });
    await page.waitForTimeout(900); const last = [await page.locator('.chat').count(), await page.locator('#app > *').count(), await page.locator('#bar [aria-current]').getAttribute('data-k'), await page.evaluate(() => document.documentElement.dataset.go || '')].join();
    rec('M4 툴바를 빠르게 여러 번 눌러도 마지막 칸이 남고 겹치지 않는다', last === '1,1,chat,', last);
    // 모서리: 카드는 연속 곡선, 알약·동그라미는 그대로
    await page.locator('#bar [data-k=home]').click(); await page.locator('.entry .orig-btn, .entry .e-title').first().waitFor(); /* 뼈대 말고 진짜 글 */ await page.locator('.entry .avatar').first().waitFor(); const cs = await page.evaluate(() => ['.entry', '.w-fab', '.btn, .orig-btn', '.avatar'].map((q) => { const e = document.querySelector(q); return e && getComputedStyle(e).cornerShape; }).join('|'));
    rec('M5 카드 모서리는 연속 곡선, 알약·동그라미는 둥근 그대로', /^superellipse\(1\.7\)(\|(round|superellipse\(1\))){3}$/.test(cs), cs);
    rec('M5b PC 에서 오류 없음', errors.length === 0, errors); await ctx.close();
  };
  const phoneSide = async () => {
    const { page, errors, ctx, cdp, drag, send } = await open(PHONE);
    const i = await page.locator('.grid a.card').evaluateAll((l) => l.findIndex((c) => c.querySelector('.multi'))); await page.locator('.grid a.card').nth(i).tap(); await page.locator('.entry .e-stage').waitFor(); await page.waitForTimeout(300); await page.waitForFunction(() => !document.documentElement.dataset.go); /* 전환이 끝나야 손가락을 받는다 */ await page.waitForTimeout(400);
    const box = await page.locator('.entry .e-stage').boundingBox(); const c = [box.x + box.width / 2, box.y + box.height / 2]; const tap = async (p) => { await send('touchStart', ...p); await send('touchEnd'); }; const tap2 = (p) => Promise.all(['touchStart', 'touchEnd', 'touchStart', 'touchEnd'].map((t) => send(t, ...p))); // 사이를 띄우지 않고 두 번
    const like = page.locator('.entry .like-btn'); await tap2(c); await page.waitForTimeout(60); const heart = await page.locator('.burst').count(); await page.waitForTimeout(500);
    const dbl = [await like.getAttribute('aria-pressed'), await page.locator('.viewer').count(), heart].join(); await tap2(c); await page.waitForTimeout(500); const again = await like.getAttribute('aria-pressed');
    await tap(c); await page.locator('.viewer .on img').waitFor({ timeout: 1500 }); await page.waitForTimeout(700); const one = await page.locator('.viewer-count').innerText();
    rec('M6 사진을 두 번 두드리면 하트가 튀고 좋아요(또 두드려도 안 풀림), 한 번이면 크게 보기', dbl === 'true,0,1' && again === 'true' && one === '1 / 3', { dbl, again, one });
    const mid = [195, 420]; await drag([330, 420], [40, 420], { ms: 8 }); await page.waitForTimeout(900); const two = await page.locator('.viewer-count').innerText();
    // 조금 끌면 제자리, 많이 끌거나 던지면 닫힌다
    await drag(mid, [195, 500], { hold: 120, up: false }); const moved = await page.evaluate(() => document.querySelector('.viewer .on img').style.translate); await send('touchEnd'); await page.waitForTimeout(600); const back = [await page.locator('.viewer').count(), await page.evaluate(() => document.querySelector('.viewer .on img').style.translate)].join();
    await drag(mid, [195, 780], { ms: 6 }); await page.waitForTimeout(600); const closed = await page.locator('.viewer').count();
    rec('M7 크게 보기: 옆으로 밀어 넘기고, 조금 끌면 제자리·많이 내리면 닫힘', two === '2 / 3' && /px 7\d|px 6\d|px 8\d/.test(moved) && back === '1,' && closed === 0, { two, moved, back, closed });
    // 확대: 벌리기 → 끌어 둘러보기(다음 사진으로 안 넘어감) → 두 번 두드려 되돌리기 → 오므리면 닫힘
    await tap(c); await page.locator('.viewer .on img').waitFor(); await page.waitForTimeout(700);
    const pose = () => page.evaluate(() => { const im = document.querySelector('.viewer .on img'); if (!im) return null; const b = im.getBoundingClientRect(); return { k: +(im.style.scale || 1), l: Math.round(b.left), r: Math.round(b.right), n: document.querySelector('.viewer-count').textContent }; });
    const two2 = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 195 - d, y: 420, id: 1 }, { x: 195 + d, y: 420, id: 2 }] });
    const spread = async (a, b) => { await two2('touchStart', a); for (let j = 1; j <= 8; j++) { await two2('touchMove', a + (b - a) * j / 8); await page.waitForTimeout(12); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: 195 - b, y: 420, id: 1 }] }); await page.waitForTimeout(30); await two2('touchEnd'); await page.waitForTimeout(700); }; // 손가락은 하나씩 떨어진다
    await spread(40, 120); const z1 = await pose(); await drag([300, 420], [60, 420], { hold: 100 }); await page.waitForTimeout(700); const z2 = await pose(); await drag([300, 420], [-600, 420], { hold: 100 }); await page.waitForTimeout(700); const z3 = await pose();
    await tap2(mid); await page.waitForTimeout(700); const z4 = await pose(); await tap2(mid); await page.waitForTimeout(700); const z5 = await pose();
    await tap2(mid); await page.waitForTimeout(700); await drag([330, 420], [40, 420], { ms: 8 }); await page.waitForTimeout(900); const z6 = await pose(); await spread(140, 30); const shut = await page.locator('.viewer').count(); await tap(c); await page.locator('.viewer .on img').waitFor(); await page.waitForTimeout(700); await spread(20, 170); const z7 = await pose(); await page.locator('.viewer-close').tap(); await page.waitForTimeout(500); const page1 = await page.evaluate(() => visualViewport.scale);
    rec('M11 사진 확대: 벌리면 커지고 끌어 둘러보며 끝에서 멈춤, 두 번 두드리면 커지고 되돌아옴, 되돌린 뒤엔 넘기기, 오므리면 닫힘', Math.abs(z1.k - 3) < 0.05 && z2.l < z1.l - 200 && z3.r === 390 && [z2, z3].every((q) => q.n === z1.n && q.k === z1.k) && z4.k === 1 && z5.k === 2.5 && z6.k === 1 && z6.n === '2 / 3' && shut === 0 && z7.k === 5 && page1 === 1, { z7, z1, z2, z3, z4, z5, z6, shut, page1 });
    // 아래 시트
    await page.locator('.back').tap(); await page.locator('.p-share').waitFor(); await page.waitForTimeout(500); await page.locator('.w-avatar').tap(); await page.getByRole('menuitem', { name: 'Edit profile' }).first().tap(); await page.waitForTimeout(700);
    const sheet = await page.evaluate(() => { const r = document.querySelector('.modal').getBoundingClientRect(); return [r.left, Math.round(r.right), Math.round(r.bottom), document.activeElement.tagName].join(); });
    const r = await page.locator('.modal').boundingBox(); const h0 = [195, r.y + 40]; await drag(h0, [195, h0[1] + 60], { hold: 120 }); await page.waitForTimeout(600); const stay = await page.locator('.modal').count(); const sy = (await page.locator('.modal').boundingBox()).y;
    await page.evaluate(() => { document.querySelector('.modal').scrollTop = 200; }); await drag([195, 600], [195, 760], { ms: 6 }); await page.waitForTimeout(500); const scrolls = [await page.locator('.modal').count(), await page.evaluate(() => document.querySelector('.modal').scrollTop < 200)].join(); await page.evaluate(() => { document.querySelector('.modal').scrollTop = 0; });
    await page.waitForTimeout(200); await drag(h0, [195, h0[1] + 480], { ms: 6 }); await page.waitForTimeout(600); const gone = await page.locator('.modal').count();
    rec('M8 휴대폰 창은 아래 시트: 키보드가 안 뜨고, 조금 내리면 제자리·많이 내리면 닫힘, 스크롤 중에는 안 닫힘', sheet === '0,390,844,DIV' && stay === 1 && Math.abs(sy - r.y) < 2 && scrolls === '1,true' && gone === 0, { sheet, stay, sy, y: r.y, scrolls, gone });
    rec('M8b 휴대폰에서 오류 없음', errors.length === 0, errors); await ctx.close();
  };
  const calmSide = async () => {
    const { page, errors, ctx, y } = await open({ ...PC, reducedMotion: 'reduce' }); await page.evaluate(() => { window.__vt = 0; const o = document.startViewTransition; document.startViewTransition = function f(...a) { window.__vt += 1; return o.apply(this, a); }; });
    await page.evaluate(() => scrollTo(0, 420)); await page.waitForTimeout(100); await page.locator('.grid a.card').nth(6).click({ position: { x: 40, y: 40 } }); await page.locator('.entry').waitFor(); await page.locator('.entry .e-photo').first().click(); await page.locator('.viewer .on img').waitFor(); await page.keyboard.press('Escape'); await page.waitForTimeout(250); const v = await page.locator('.viewer').count();
    await page.locator('.back').click(); await page.waitForTimeout(200); const d = [await page.evaluate(() => window.__vt), v, await y()].join();
    rec('M9 동작 줄이기: 전환 없이 바로 바뀌고 자리는 그대로 기억', d === '0,0,420' && errors.length === 0, { d, errors }); await ctx.close();
  };
  const lateSide = async () => { // 느린 서버에서 연달아 옮기면 마지막 화면만 남는다(늦게 온 옛 화면이 덮지 않는다)
    const { page, errors, ctx } = await open(PC); await page.evaluate(() => { window.__lag = 700; });
    for (const [to, ms] of [['#/search?q=Post', 300], ['#/e/7000000000011a', 200], ['#/u/jdavid', 0]]) { await page.evaluate((x) => { location.hash = x; }, to); await page.waitForTimeout(ms); }
    await page.waitForTimeout(150); await page.evaluate(() => { window.__lag = 0; }); await page.waitForTimeout(2500); const d = [await page.locator('.profile h1').count(), await page.locator('.search-body, .bones').count(), await page.title()].join();
    rec('M10 느린 서버에서 연달아 옮겨도 마지막 화면이 남는다', d === '1,0,Johnson David · Connect' && errors.length === 0, { d, errors }); await ctx.close();
  };
  const bad = (n) => (e) => rec(`${n} 실행`, false, e.message.slice(0, 400));
  await Promise.all([pcSide().catch(bad('PC')), phoneSide().catch(bad('휴대폰')), calmSide().catch(bad('동작 줄이기')), lateSide().catch(bad('느린 서버'))]);
  await browser.close(); let fail = 0;
  for (const [n, ok, d] of out) { console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(d))); if (!ok) fail++; }
  process.exit(fail ? 1 : 0);
})();
