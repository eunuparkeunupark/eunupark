// village.cjs·villagemine.cjs 가 같이 쓰는 것: 브라우저 켜기, 가짜 로그인 서버·Firebase 로 잇기.
const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const FAKE = require('./fire-fake.cjs');
module.exports = (port) => {
  const base = 'http://whygames.eunupark.com:' + port;
  async function setup(ctx, { session, authDown }) {
    const page = await ctx.newPage(); page.setDefaultTimeout(15000); const errors = [], reqs = [];
    if (process.env.SLOW) await (await ctx.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW }); // SLOW=6: 느린 CI 러너 흉내
    if (process.env.FRAME) await page.addInitScript((ms) => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => setTimeout(() => raf(f), ms); }, +process.env.FRAME); // FRAME=450: 한 장에 0.5초 걸리는 CI 러너의 화면 흉내(게임 시계는 한 장에 0.05초까지만 가서 여기서만 걸리는 일이 많다)
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(() => { const log = (window.__input = []); for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'pointerlockchange', 'pointerlockerror', 'blur', 'wheel']) window.addEventListener(t, (e) => { if (t === 'blur' && e.target !== window) return; log.push(`${Math.round(performance.now())} ${t} ${e.target?.id || e.target?.nodeName || 'window'}`); if (log.length > 14) log.shift(); }, { capture: true, passive: true }); });
    await page.route('**/*', r => {
      const u = new URL(r.request().url());
      if (['whygames.eunupark.com', '127.0.0.1'].includes(u.hostname)) return r.continue();
      if (u.hostname === 'www.gstatic.com') return r.fulfill({ status: 200, headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' }, body: FAKE[u.pathname.split('/').pop()] || '' });
      if (u.hostname === 'auth.eunupark.com') {
        reqs.push(r.request().method() + ' ' + u.pathname);
        if (authDown && u.pathname !== '/client.js') return r.abort(); // 정적 파일은 뜨고 API 만 실패하는 장애
        const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
        const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
        if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
        if (u.pathname === '/api/session') return J(session.value);
        if (u.pathname === '/api/config') return J({ apiKey: 'fake', authDomain: 'wae.firebaseapp.com', projectId: 'wae-test', appId: '1:1:web:1' });
        if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
        if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
      }
      if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname)) return r.continue();
      return r.abort();
    });
    return { page, errors, reqs };
  }
  const launch = () => chromium.launch({ args: ['--host-resolver-rules=MAP whygames.eunupark.com 127.0.0.1', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ready = p => p.waitForFunction(() => window.village && !document.body.classList.contains('boot'), null, { timeout: 60000 });
  const enter = async (p, n) => { await p.fill('#lbName', n); await p.click('#lbGo'); await p.waitForFunction(() => village.mode === 'play'); };
  // 기다리다 멈췄을 때: CI 에서만 나는 실패도 까닭을 알 수 있게 그때의 상태와 마지막 입력을 같이 던진다
  const stuck = async (p, errors, what) => {
    const s = await p.evaluate(() => { const v = village, q = v.turf.near(v.P.x, v.P.z, v.P.ry), u = document.getElementById('use'); return { P: v.P, goods: v.own.goods, bar: v.own.bar, on: v.own.on, act: v.act?.k, use: u.hidden ? null : u.textContent, plot: q && [q.i, q.j, q.left, q.gone], lock: !!document.pointerLockElement, focus: document.hasFocus(), now: Math.round(performance.now()), input: window.__input }; }).catch((x) => x.message);
    throw new Error(`멈춤: ${what} ${JSON.stringify({ s, errors })}`);
  };
  return { base, setup, launch, ready, enter, stuck };
};
