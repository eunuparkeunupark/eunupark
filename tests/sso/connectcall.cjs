// Connect 채팅 통화 브라우저 테스트: 두 창이 진짜 WebRTC(가짜 캠·마이크)로 이어진다
const { chromium } = require('playwright');
const { base, setup, U, SEED } = require('./connect-kit.cjs')();
(async () => {
  const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  // 채팅 통화: 두 사람(두 브라우저 창)이 진짜 WebRTC 로 이어진다. 통화·채팅 문서만 서로에게 옮겨 준다
  { const two = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
    const seed = { ...SEED, 'diary_users/u1': { username: 'eunu', name: '박은우', bio: '', avatar: null, accountType: 'anyone', commentPolicy: 'allowed', entryCount: 0, postCount: 0 }, 'diary_usernames/eunu': { uid: 'u1' }, 'connect_chats/u1_u2': { uids: ['u1', 'u2'], last: { text: 'hi', from: 'u2' }, at: 1, reads: { u1: 2, u2: 2 } } };
    const U2 = { user: { uid: 'u2', email: 'd@x.com', name: 'Johnson David', picture: null }, customToken: 'CT2' };
    const P = {};
    const join = async (k, session, size) => { const ctx = await two.newContext({ viewport: size }), nav = [];
      await ctx.exposeBinding('__out', async (src, l) => { const x = l.filter(([p]) => /^(connect_calls|connect_chats|chill_rooms)\//.test(p)), o = P[k === 'a' ? 'b' : 'a']; if (x.length && o) await o.page.evaluate((y) => window.__in(y), x).catch(() => {}); });
      const r = await setup(ctx, { session: { value: session }, seed, nav }); P[k] = { ...r, nav, ctx }; return P[k]; };
    const A = await join('a', U, { width: 1280, height: 800 }), B = await join('b', U2, { width: 390, height: 844 }), a = A.page, b = B.page;
    await b.goto(base + '/#/'); await a.goto(base + '/#/chat/jdavid'); await a.locator('.chat-call button').first().waitFor(); await b.locator('#bar').waitFor(); await b.waitForTimeout(800);
    const pic = async (p, n) => { if (process.env.SHOT) await p.screenshot({ path: `${process.env.SHOT}/connect-${n}.png` }); };
    a.setDefaultTimeout(8000); b.setDefaultTimeout(8000); if (process.env.DBG) for (const [n, p] of [['a', a], ['b', b]]) { p.on('console', (m) => console.log(n, m.text())); p.on('pageerror', (e) => console.log(n, 'ERROR', e.stack)); };
    const status = (p) => p.locator('.cl-status').innerText({ timeout: 8000 }).catch(() => ''), talking = (p) => p.waitForFunction(() => /^\d+:\d\d/.test(document.querySelector('.cl-status')?.textContent), null, { timeout: 20000 }).then(() => true, () => false);
    const gone = (p) => p.locator('.call').waitFor({ state: 'detached', timeout: 8000 }).then(() => true, () => false);
    await pic(a, 'call-head');
    // 목소리 통화 → 거절
    await a.locator('.chat-call button').first().click(); await b.locator('.call').waitFor({ timeout: 10000 }).catch(() => {});
    const inc = await status(b), video = await b.locator('.cl-b[data-k=yesV]').isVisible(), out1 = await status(a); await pic(b, 'call-in'); await pic(a, 'call-out');
    await b.locator('.cl-b[data-k=no]').click(); const off1 = await gone(a) && await gone(b); await a.waitForTimeout(500);
    const miss = await a.locator('.bubble-call').last().innerText();
    rec('C19 채팅 머리의 전화 버튼: 상대 화면에 전화가 뜨고, 거절하면 둘 다 닫히고 채팅에 남음', inc === 'Incoming voice call' && !video && out1 === 'Calling…' && off1 && miss === 'No answer', { inc, video, out1, off1, miss });
    // 영상 통화 → 받기 → 서로 보임 → 접기 → 끊기
    await a.locator('.chat-call button').nth(1).click(); await b.locator('.cl-b[data-k=yesV]').click({ timeout: 10000 }); const on = await talking(a) && await talking(b);
    const seen = (p) => p.waitForFunction(() => { const v = document.querySelector('.cl-far'); return v && !v.hidden && v.videoWidth > 0 && !document.querySelector('.cl-near').hidden; }, null, { timeout: 15000 }).then(() => true, () => false);
    const vids = [await seen(a), await seen(b)]; await a.waitForTimeout(1200); await pic(a, 'call-video'); await pic(b, 'call-video-phone');
    await b.locator('.cl-b[data-k=mic]').click(); const mute = await a.waitForFunction(() => /muted/.test(document.querySelector('.cl-status').textContent), null, { timeout: 5000 }).then(() => true, () => false); await b.locator('.cl-b[data-k=mic]').click();
    await a.locator('.cl-small').click(); await a.locator('.chat-form textarea').fill('통화 중에 채팅'); await a.keyboard.press('Enter'); await a.waitForTimeout(500); await pic(a, 'call-mini');
    const mini = await a.locator('.msg.mine .bubble', { hasText: '통화 중에 채팅' }).count() === 1; await a.locator('.call').click({ position: { x: 20, y: 60 } }); const big = !(await a.locator('.call.mini').count());
    await b.locator('.cl-b[data-k=end]').click(); const off2 = await gone(a) && await gone(b); await a.waitForTimeout(600);
    const log = await a.locator('.bubble-call').last().innerText(), left = await a.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('__fakedb'))).filter((k) => /^connect_calls\/[^/]+(\/p\/.*)?$/.test(k)));
    rec('C19b 영상 통화: 서로 영상이 보이고, 음소거가 보이고, 접어 두고 채팅, 한쪽이 끊으면 둘 다 끝나고 통화 시간이 남음', on && vids.every(Boolean) && mute && mini && big && off2 && /^Video call · \d+:\d\d$/.test(log) && !left.length, { on, vids, mute, mini, big, off2, log, left });
    // EP Chill 로 옮기기: 둘 다 같은 방으로, 쓰던 마이크·캠 그대로
    await a.locator('.chat-call button').first().click(); await b.locator('.cl-b[data-k=yes]').click({ timeout: 10000 }); await talking(a); await talking(b);
    await b.locator('.cl-b[data-k=chill]').click(); await a.waitForURL(/chill\.eunupark/, { timeout: 10000 }).catch(() => {}); await b.waitForURL(/chill\.eunupark/, { timeout: 10000 }).catch(() => {});
    const q = [A.nav[0], B.nav[0]].map((x) => new URLSearchParams(x)); const w = await Promise.all([a, b].map((p) => p.goto(base + '/#/').then(() => p.waitForTimeout(700)).then(() => p.evaluate(() => JSON.parse(localStorage.getItem('__fakedb'))))));
    const room = q[0].get('r'), doc = w[0]['connect_calls/u1_u2'], made = w[1]['chill_rooms/' + room];
    rec('C20 통화 중 EP Chill: 방을 만들고 둘 다 그 방으로(&call·&m 으로 이어 감), 통화 문서는 chill 로', /^[a-z0-9]{12}$/.test(room) && q[1].get('r') === room && q.every((x) => x.get('call') === 'u1_u2' && x.get('m') === '10') && doc?.st === 'chill' && doc.room === room && made?.owner === 'u2' && !A.errors.length && !B.errors.length, { q: q.map(String), doc, made, e: [A.errors, B.errors] });
    await two.close(); }
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
