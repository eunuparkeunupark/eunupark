const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://whypin.eunupark.com:8770';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const idToken = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: 'https://securetoken.google.com/whyhot-60910', aud: 'whyhot-60910', auth_time: now, user_id: 'u1', sub: 'u1', iat: now, exp: now + 3600, firebase: { identities: {}, sign_in_provider: 'custom' } })}.sig`;
async function setup(ctx, { session, authDown }) {
  const page = await ctx.newPage(); const errors = [], reqs = [], fb = [], fs_ = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname === 'whypin.eunupark.com' || u.hostname === '127.0.0.1') return r.continue();
    if (u.hostname === 'firestore.googleapis.com') { fs_.push(u.pathname + ' ' + decodeURIComponent((r.request().postData() || '').replace(/%(?![0-9A-Fa-f]{2})/g, '%25'))); return r.abort(); }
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
      const h = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
      if (u.pathname.endsWith('signInWithCustomToken')) return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ idToken, refreshToken: 'r', expiresIn: '3600' }) });
      if (u.pathname.endsWith('accounts:lookup')) return r.fulfill({ status: 200, headers: h, body: JSON.stringify({ users: [{ localId: 'u1', providerUserInfo: [], lastLoginAt: '1', createdAt: '1' }] }) });
      return r.fulfill({ status: 200, headers: h, body: '{}' });
    }
    if (process.env.SHOT && /^fonts\.(googleapis|gstatic)\.com$/.test(new URL(r.request().url()).hostname)) return r.continue();
    return r.abort();
  });
  return { page, errors, reqs, fb, fs: fs_ };
}
const U = { user: { uid: 'u1', email: 'me@x.com', name: '박은우', picture: null }, customToken: 'CT' };
const { avatarInitial, gateShown, clickGateLogin } = require('./ui.cjs');
const hasName = p => avatarInitial(p).then(t => t === '박');
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whypin.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext(); const { page, errors, fb, fs: f } = await setup(ctx, { session: { value: U } });
    await page.goto(base + '/'); await page.waitForTimeout(3500);
    await require('./ui.cjs').shot(page, 'pin');
    const joined = f.join('\n');
    rec('P1 세션 있음 → 진짜 SDK 로 토큰 로그인, 프로필 아바타에 세션 이름(이니셜)', fb.includes('accounts:signInWithCustomToken') && await hasName(page) && !errors.length, { fb, name: await hasName(page), errors });
    rec('P1b 클라우드 보드는 pin_users/{uid} 를 사용(users/{uid} 아님)', /pin_users\/u1/.test(joined) && !/documents\/users\/u1/.test(joined), { sample: joined.slice(0, 300) });
    await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    const gated = await gateShown(page);
    await clickGateLogin(page); await nav;
    rec('P2 세션 없음 → 로그인 화면(게이트), 버튼이 auth 로그인으로 이동(return 포함)', gated && page.url() === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && !errors.length, { url: page.url(), errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500); await s.page.close();
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500);
    const again = !s.fb.includes('accounts:signInWithCustomToken');
    rec('P3 재방문 → 로그인 유지 + 불필요한 토큰 로그인 없음', await hasName(s.page) && again, { fb: s.fb }); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500);
    rec('P4 다른 곳에서 로그아웃 → 새로고침하면 로그인 화면', !(await hasName(s.page)) && await gateShown(s.page), {}); await s.page.close();
    await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: U };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500);
    rec('P5 인증 서버 장애 → 저장된 로그인과 이름 유지', await hasName(s.page), {}); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, reqs } = await setup(ctx, { session: { value: U } });
    await page.goto('http://127.0.0.1:8770/'); await page.waitForTimeout(2500);
    rec('P6 *.eunupark.com 이 아닌 호스트 → SSO 꺼짐(인증 서버 요청 0건)', reqs.length === 0, { reqs }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
