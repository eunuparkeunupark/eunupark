const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://whyhot.eunupark.com:8766';
const baseNet = 'http://whyhot.net:8766';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const idToken = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: 'https://securetoken.google.com/wae-test', aud: 'wae-test', auth_time: now, user_id: 'u1', sub: 'u1', iat: now, exp: now + 3600, firebase: { identities: {}, sign_in_provider: 'custom' } })}.sig`;

async function setup(browser, { session, authDown }) {
  const page = await browser.newPage();
  const errors = [], reqs = [], fb = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname === '127.0.0.1' || u.hostname === 'whyhot.eunupark.com' || u.hostname === 'whyhot.net') {
      if (u.pathname.startsWith('/api/')) return r.fulfill({ status: 404, body: '{}' });
      return r.continue();
    }
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      if (authDown && u.pathname !== '/client.js') return r.abort(); // 정적 파일은 뜨고 API 만 실패하는 장애
      const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'cache-control': 'no-store' };
      const J = b => r.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(b) });
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/session') return J(session.value);
      if (u.pathname === '/api/logout') { session.value = { user: null }; return J({ ok: true }); }
      if (u.pathname === '/login') return r.fulfill({ status: 200, headers: { 'content-type': 'text/html' }, body: '<h1>login</h1>' });
      return r.abort();
    }
    if (u.hostname === 'identitytoolkit.googleapis.com') {
      fb.push(u.pathname.split('/').pop());
      const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      if (u.pathname.endsWith('signInWithCustomToken')) return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ idToken, refreshToken: 'r', expiresIn: '3600' }) });
      if (u.pathname.endsWith('accounts:lookup')) return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ users: [{ localId: 'u1', providerUserInfo: [], lastLoginAt: '1', createdAt: '1' }] }) });
      return r.fulfill({ status: 200, headers: cors, body: '{}' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname)) return r.continue();
    return r.abort(); // 그 외 외부(폰트, 파이어스토어 등) 차단
  });
  return { page, errors, reqs, fb };
}
const text = p => p.evaluate(() => document.body.innerText);
const { avatarInitial, gateShown, clickGateLogin, signOut } = require('./ui.cjs');
const named = p => avatarInitial(p).then(t => t === '박');
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whyhot.eunupark.com 127.0.0.1, MAP whyhot.net 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);

  { const { page, errors } = await setup(browser, { authDown: true });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const gated = await gateShown(page);
    rec('A 인증 서버 불가 + 저장된 로그인 없음 → 로그인 화면(게이트)', gated && !errors.length, { errors, gated }); await page.close(); }

  { const { page, errors, reqs } = await setup(browser, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const gated = await gateShown(page);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await clickGateLogin(page);
    await nav; const url = page.url();
    rec('B 세션 없음 → 로그인 화면(게이트), 클릭 시 auth 로그인으로 이동(return 포함)',
      gated && url === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && reqs.includes('GET /api/session') && !errors.length, { url, reqs, errors }); await page.close(); }

  { const session = { value: { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' } };
    const { page, errors, reqs, fb } = await setup(browser, { session });
    await page.goto(base + '/'); await page.waitForTimeout(3500);
    await require('./ui.cjs').shot(page, 'hot');
    const nm = await named(page);
    rec('C 세션 있음 → 진짜 SDK 로 custom token 로그인, 아바타에 세션 프로필 이름(이니셜)',
      fb.includes('accounts:signInWithCustomToken') && nm && !(await gateShown(page)) && !errors.length, { fb, nm, errors });
    await signOut(page); await page.waitForTimeout(1500);
    rec('D 로그아웃 → POST /api/logout, 로그인 화면', reqs.includes('POST /api/logout') && await gateShown(page), { reqs });
    await page.close(); }

  { // G: 저장된 로그인이 있는 상태에서 다른 곳에서 로그아웃 → 새로고침하면 이 서비스도 로그아웃돼야 한다
    const ctx = await browser.newContext();
    const session = { value: { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' } };
    let s1 = await setup(ctx, { session });
    await s1.page.goto(base + '/'); await s1.page.waitForTimeout(3500);
    const loggedIn = await named(s1.page);
    await s1.page.close();
    // 같은 세션이 유효한 채로 재방문 → 다시 로그인(토큰 교환) 하지 않아야 한다
    let s2 = await setup(ctx, { session });
    await s2.page.goto(base + '/'); await s2.page.waitForTimeout(3500);
    const stillIn = await named(s2.page);
    rec('G1 로그인 유지 + 재방문 시 불필요한 토큰 로그인 없음', loggedIn && stillIn && !s2.fb.includes('accounts:signInWithCustomToken'), { loggedIn, stillIn, fb: s2.fb });
    await s2.page.close();
    session.value = { user: null }; // 다른 곳에서 로그아웃
    let s3 = await setup(ctx, { session });
    await s3.page.goto(base + '/'); await s3.page.waitForTimeout(3500);
    rec('G2 다른 곳에서 로그아웃 → 새로고침하면 저장된 로그인도 정리되어 로그인 화면', !(await named(s3.page)) && await gateShown(s3.page), {});
    await s3.page.close(); await ctx.close();
  }
  { // 서버 장애일 때는 저장된 로그인을 건드리지 않는다
    const ctx = await browser.newContext();
    const session = { value: { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' } };
    let s1 = await setup(ctx, { session }); await s1.page.goto(base + '/'); await s1.page.waitForTimeout(3500); await s1.page.close();
    let s2 = await setup(ctx, { authDown: true }); await s2.page.goto(base + '/'); await s2.page.waitForTimeout(3500);
    const gated = await gateShown(s2.page); const av = await avatarInitial(s2.page);
    rec('G3 인증 서버 장애 + 저장된 로그인 → 로그아웃으로 오인하지 않음(게이트 없이 프로필 유지)', !gated && av !== null, { gated, av });
    await s2.page.close(); await ctx.close();
  }
  { // E: whyhot.net 에서는 SSO 비활성 — 인증 서버로 아무 요청도 보내지 않아야 한다
    const { page, errors, reqs } = await setup(browser, { session: { value: { user: { uid: 'u1', email: 'x@x.com', name: 'X' }, customToken: 'CT' } } });
    await page.goto(baseNet + '/'); await page.waitForTimeout(2500);
    const t = await text(page);
    rec('E whyhot.net → SSO 꺼짐(인증 서버 요청 0건, 로그인 상태로 오인하지 않음)', reqs.length === 0 && !t.includes('X') && !errors.length, { reqs, errors }); await page.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
