const { setup, text, base, chromium } = require('./study-lib.cjs');
const OWNER = { user: { uid: 'u1', email: 'tcoaep@gmail.com', name: '박은우', picture: null }, customToken: 'CT' };
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP whystudy.eunupark.com 127.0.0.1'] }); const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);
  { const ctx = await browser.newContext(); const { page, errors, reqs } = await setup(ctx, { session: { value: { user: null } } });
    await page.goto(base + '/'); await page.waitForTimeout(2500);
    const nav = page.waitForURL(/auth\.eunupark\.com\/login/, { timeout: 6000 }).catch(() => null);
    await page.getByText('Google로 로그인').first().click(); await nav;
    rec('S1 세션 없음 → 로그인 버튼이 auth 로그인으로 이동(return 포함, 팝업 없음)', page.url() === 'https://auth.eunupark.com/login?return=' + encodeURIComponent(base + '/') && !errors.length, { url: page.url(), errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page, errors, fb } = await setup(ctx, { session: { value: OWNER } });
    await page.goto(base + '/'); await page.waitForTimeout(3500); await require('./ui.cjs').shot(page, 'study'); const t = await text(page);
    rec('S2 허용 이메일(세션 프로필) → 토큰 로그인 후 메인 화면(접근 거부/로그인 화면 아님)', fb.includes('accounts:signInWithCustomToken') && !/접근 권한|Google로 로그인/.test(t) && /Test|Words/.test(t) && !errors.length, { fb, sample: t.slice(0, 100), errors }); await ctx.close(); }
  { const ctx = await browser.newContext(); const { page } = await setup(ctx, { session: { value: { user: { uid: 'u2', email: 'other@x.com', name: '남', picture: null }, customToken: 'CT' } } });
    await page.goto(base + '/'); await page.waitForTimeout(3500); const t = await text(page);
    rec('S3 허용 목록에 없는 이메일 → 접근 거부 화면(앱이 열리지 않음)', /접근 권한/.test(t) && !/Words/.test(t), { sample: t.slice(0, 100) }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: OWNER };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500); await s.page.close();
    session.value = { user: null };
    s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500); const t = await text(s.page);
    rec('S4 다른 곳에서 로그아웃 → 새로고침하면 로그인 화면(저장된 로그인 정리)', /Google로 로그인/.test(t) && !/Words/.test(t), { sample: t.slice(0, 100) }); await ctx.close(); }
  { const ctx = await browser.newContext(); const session = { value: OWNER };
    let s = await setup(ctx, { session }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500); await s.page.close();
    s = await setup(ctx, { authDown: true }); await s.page.goto(base + '/'); await s.page.waitForTimeout(3500); const t = await text(s.page);
    rec('S5 인증 서버 장애 → 저장된 로그인은 유지(로그아웃으로 오인하지 않음)', /Words|Test/.test(t) && !/Google로 로그인/.test(t), { sample: t.slice(0, 100) }); await ctx.close(); }
  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
