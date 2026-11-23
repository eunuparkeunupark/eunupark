const { chromium } = require('playwright');
const fs = require('fs');
const CLIENT = fs.readFileSync(require('path').join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://whystudy.eunupark.com:8768';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const idToken = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ iss: 'https://securetoken.google.com/wae-test', aud: 'wae-test', auth_time: now, user_id: 'u1', sub: 'u1', iat: now, exp: now + 3600, firebase: { identities: {}, sign_in_provider: 'custom' } })}.sig`;
async function setup(ctx, { session, authDown }) {
  const page = await ctx.newPage(); const errors = [], reqs = [], fb = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.hostname === 'whystudy.eunupark.com') return u.pathname.startsWith('/api/') ? r.fulfill({ status: 404, body: '{}' }) : r.continue();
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
  return { page, errors, reqs, fb };
}
const text = p => p.evaluate(() => document.body.innerText);
module.exports = { setup, text, base, chromium };
if (require.main === module) (async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whystudy.eunupark.com 127.0.0.1'] });
  for (const [label, sess] of [['세션 없음', { value: { user: null } }], ['허용 이메일 세션', { value: { user: { uid: 'u1', email: 'tcoaep@gmail.com', name: '박은우', picture: null }, customToken: 'CT' } }], ['다른 이메일 세션', { value: { user: { uid: 'u2', email: 'other@x.com', name: '남', picture: null }, customToken: 'CT' } }]]) {
    const ctx = await browser.newContext(); const { page, errors, fb } = await setup(ctx, { session: sess });
    await page.goto(base + '/'); await page.waitForTimeout(3500);
    console.log('=====', label, '| errors:', errors.length, '| fb:', fb.join(','));
    console.log((await text(page)).replace(/\n+/g, ' | ').slice(0, 260));
    await ctx.close();
  }
  await browser.close();
})();
