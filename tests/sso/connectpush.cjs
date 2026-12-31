// Connect 전화 알림 브라우저 테스트: 켜기·끄기·로그아웃, 전화를 걸면 받을 사람 기기로, 서비스 워커가 띄우는 알림
const { chromium } = require('playwright');
const { signOut } = require('./ui.cjs');
const { base, setup, U, SEED } = require('./connect-kit.cjs')(8793);
const SHOT = process.env.SHOT;
// 브라우저의 구독만 가짜(진짜는 구글 서버가 있어야 됨)
const PUSH = () => { let cur = null; const P = window.PushManager?.prototype; if (!P) return; const E = 'https://fcm.googleapis.com/fcm/send/abc';
  P.getSubscription = async () => cur; P.subscribe = async (o) => { cur = { endpoint: E, options: { applicationServerKey: o.applicationServerKey.buffer }, unsubscribe: async () => { cur = null; return true; }, toJSON: () => ({ endpoint: E, keys: { p256dh: 'PP', auth: 'AA' } }) }; return cur; }; };
(async () => {
  const browser = await chromium.launch({ channel: 'chromium', args: ['--host-resolver-rules=MAP whyconnect.eunupark.com 127.0.0.1', `--unsafely-treat-insecure-origin-as-secure=${base}`, '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  const seed = { ...SEED, 'connect_chats/u1_u2': { uids: ['u1', 'u2'], last: { text: 'hi', from: 'u2' }, at: 1, reads: { u1: 2, u2: 2 } } };
  const open = async (o = {}) => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...o }), push = []; ctx.setDefaultTimeout(10000); await ctx.grantPermissions(['notifications', 'microphone', 'camera'], { origin: base }); await ctx.addInitScript(PUSH); const r = await setup(ctx, { session: { value: U }, seed, push }); return { ctx, push, ...r }; };
  const run = (n, f) => f().catch((e) => rec(n, false, e.message.slice(0, 500)));
  await Promise.all([
    run('P1', async () => {
      const { ctx, page, push, errors, reqs } = await open(); await page.goto(base + '/#/chat'); const row = page.locator('.chat-list .push-row'); await row.waitFor(); await page.waitForTimeout(500); const quiet = push.length; if (SHOT) await page.screenshot({ path: `${SHOT}/push-hint.png` });
      await row.locator('.w-btn').click(); await row.waitFor({ state: 'hidden' }); const on = push.find((x) => x.a === 'on');
      await page.locator('#bell').click(); const pr = page.locator('#notif-panel .push-row'); await pr.waitFor(); const text = await pr.innerText(), fit = await page.evaluate(() => { const r = document.querySelector('#notif-panel').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 40; }); if (SHOT) await page.screenshot({ path: `${SHOT}/push-panel.png` });
      await pr.locator('.w-btn').click(); await page.waitForFunction(() => /Even when/.test(document.querySelector('#notif-panel .push-row').innerText)); await page.waitForTimeout(300); const off = push.filter((x) => x.a === 'off').length, stay = await page.locator('#notif-panel').isVisible();
      await pr.locator('.w-btn').click(); await page.waitForFunction(() => /On for this/.test(document.querySelector('#notif-panel .push-row').innerText)); await page.keyboard.press('Escape');
      await signOut(page); await page.waitForTimeout(1200); const order = push.filter((x) => x.a === 'off').length === 2 && reqs.includes('POST /api/logout'), kept = await page.evaluate(() => JSON.parse(localStorage.getItem('connect.push')));
      rec('P1 전화 알림: 누르기 전에는 묻지 않음, 켜면 서버에 이 기기 등록, 알림 창에서 끄고 켬, 로그아웃하면 이 기기 해제', quiet === 0 && on?.idToken === 'IDT' && /^(ko|en)$/.test(on.lang) && on.sub.endpoint.includes('fcm') && /^Call notifications\s+On for this device\s+Turn off$/.test(text) && fit && off === 1 && stay && order && kept.on === true && !kept.e && !errors.length, { quiet, on, text, fit, off, stay, order, kept, errors }); await ctx.close();
    }),
    run('P2', async () => {
      const { ctx, page, push, errors } = await open(); await page.goto(base + '/#/chat/jdavid'); await page.locator('.chat-call button').nth(1).click(); await page.waitForTimeout(1200); const a = push.map((x) => `${x.a}:${x.call}`).join();
      await page.locator('.cl-b[data-k=end]').click(); await page.waitForTimeout(500); const b = push.map((x) => x.a).join();
      // 받은 뒤에 끊으면 부재중이 아님
      await page.locator('.chat-call button').first().click(); await page.waitForTimeout(900); await page.evaluate(() => window.__put('connect_calls/u1_u2', { st: 'on' })); await page.waitForTimeout(400); await page.locator('.cl-b[data-k=end]').click(); await page.waitForTimeout(500); const c = push.map((x) => x.a).join();
      rec('P2 전화를 걸면 받을 사람 기기로 알림, 안 받아서 끊으면 부재중, 받은 뒤 끊으면 부재중 아님', a === 'ring:u1_u2' && b === 'ring,miss' && c === 'ring,miss,ring' && !errors.length, { a, b, c, errors }); await ctx.close();
    }),
  ]);
  await run('P3', async () => {
    const { ctx, page, errors } = await open(); await page.goto(base + '/#/chat'); await page.locator('.chat-list .push-row .w-btn').click(); await page.waitForFunction(() => navigator.serviceWorker.controller);
    const cdp = await ctx.newCDPSession(page); let reg = ''; cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { reg = e.registrations[0]?.registrationId || reg; }); await cdp.send('ServiceWorker.enable'); await page.waitForTimeout(500);
    const notes = (p) => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((x) => [x.title, x.tag, x.data.t, x.data.u].join('|')).join());
    const say = async (c, p, o) => { await c.send('ServiceWorker.deliverPushMessage', { origin: base, registrationId: reg, data: JSON.stringify({ id: 'u1_u2', u: 'jdavid', body: 'x', ...o }) }); await p.waitForTimeout(500); };
    await say(cdp, page, { t: 'ring', title: 'David is calling' }); const seen = await notes(page);
    // 다른 화면을 보는 동안: 알림이 뜨고, 안 받으면 부재중으로 바뀜
    const other = await ctx.newPage(); await other.goto('about:blank'); await page.close(); const c2 = await ctx.newCDPSession(other); await c2.send('ServiceWorker.enable'); await say(c2, other, { t: 'ring', title: 'David is calling' }); await say(c2, other, { t: 'miss', title: 'Missed call from David' }); await say(c2, other, { t: 'evil', title: 'x' });
    const back = await setup(ctx, { session: { value: U }, seed, push: [] }); await back.page.goto(base + '/#/'); await back.page.locator('#bar').waitFor(); const miss = await notes(back.page);
    await back.page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { t: 'chat', hash: '#/chat/jdavid' } }))); await back.page.waitForTimeout(400); const h = new URL(back.page.url()).hash;
    // 알림을 보고 열었을 때 아직 울리는 중이면 전화 화면이 뜨고, 거절하면 알림도 치움
    await back.page.evaluate(() => window.__put('connect_calls/u1_u2', { uids: ['u1', 'u2'], by: 'u2', to: 'u1', kind: 'a', sid: 'zz', st: 'ring', at: Date.now() - 20000 })); await back.page.locator('.cl-b[data-k=no]').click(); await back.page.waitForTimeout(400); const left = await notes(back.page);
    rec('P3 Connect 를 보고 있으면 알림 없이 화면으로, 아니면 진짜 알림 → 안 받으면 같은 자리가 부재중으로, 전화를 처리하면 알림도 치움', seen === '' && miss === 'Missed call from David|call-u1_u2|miss|jdavid' && h === '#/chat/jdavid' && left === '' && !errors.length && !back.errors.length, { seen, miss, h, left, errors: [errors, back.errors] }); await ctx.close();
  });
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
