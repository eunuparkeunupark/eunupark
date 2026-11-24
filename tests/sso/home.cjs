// 메인(eunupark.com) 왼쪽 위 점 → WAE 가입자 목록(관리자) / 편집 비밀번호(그 외)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const CLIENT = fs.readFileSync(path.join(__dirname, '../../apps/auth/public/client.js'), 'utf8');
const base = 'http://eunupark.com:8775';
const MEMBERS = [
  { uid: 'b', email: 'b@x.com', name: '<img src=x onerror="window.__xss=1">', picture: null, createdAt: '2026-04-01T00:00:00Z', lastLoginAt: '2026-05-01T03:04:00Z', loginCount: 3, services: ['whymemo.eunupark.com', 'eunupark.com'] },
  { uid: 'a', email: 'a@x.com', name: '박은우', picture: null, createdAt: '2026-01-01T00:00:00Z', lastLoginAt: null, loginCount: 0, services: [] },
];
async function setup(ctx, { members }) {
  const page = await ctx.newPage(); const errors = [], reqs = [], dialogs = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => { dialogs.push(d.type() + ':' + d.message()); d.dismiss(); });
  await page.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === 'eunupark.com') return r.continue();
    if (u.hostname === 'auth.eunupark.com') {
      reqs.push(r.request().method() + ' ' + u.pathname);
      const cors = { 'access-control-allow-origin': base, 'access-control-allow-credentials': 'true', 'content-type': 'application/json' };
      if (u.pathname === '/client.js') return r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'text/javascript' }, body: CLIENT });
      if (u.pathname === '/api/session') return r.fulfill({ status: 200, headers: cors, body: JSON.stringify({ user: null }) });
      if (u.pathname === '/api/members') {
        if (members === 'down') return r.abort();
        return r.fulfill({ status: members.status, headers: cors, body: JSON.stringify(members.body) });
      }
      return r.abort();
    }
    return r.abort();
  });
  await page.goto(base + '/'); await page.waitForTimeout(800);
  return { page, errors, reqs, dialogs };
}
const rowsText = (p) => p.$$eval('.mb-table tbody tr', (trs) => trs.map((t) => t.innerText.replace(/\s+/g, ' ').trim()));
(async () => {
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP eunupark.com 127.0.0.1'] });
  const out = []; const rec = (n, ok, d) => out.push([n, ok, d]);

  { const ctx = await browser.newContext(); const { page, errors, reqs, dialogs } = await setup(ctx, { members: { status: 200, body: { members: MEMBERS, total: 2 } } });
    await page.click('#unlock'); await page.waitForTimeout(500);
    const open = await page.evaluate(() => !!document.querySelector('.mb-dlg[open]'));
    const rows = await rowsText(page); const count = await page.textContent('.mb-count');
    const xss = await page.evaluate(() => window.__xss === 1 || !!document.querySelector('.mb-table img[src="x"]'));
    rec('H1 관리자 → 점을 누르면 가입자 표(이름·이메일·가입일·로그인·서비스), 비밀번호 창 없음',
      open && rows.length === 2 && count === '2명' && /b@x\.com/.test(rows[0]) && /2026-04-01/.test(rows[0]) && /whymemo, main/.test(rows[0]) && /박은우/.test(rows[1]) && !dialogs.length && reqs.includes('GET /api/members') && !errors.length,
      { open, rows, count, dialogs, errors });
    rec('H1b 이름에 HTML 이 있어도 글자로만 표시(XSS 없음)', !xss && rows[0].includes('<img src=x'), { xss, row: rows[0] });
    await page.fill('.mb-q', '박은'); await page.waitForTimeout(100);
    const f = await rowsText(page);
    rec('H1c 검색 → 걸러진 줄만, 개수 표시', f.length === 1 && /박은우/.test(f[0]) && (await page.textContent('.mb-count')) === '1 / 2명', { f });
    await page.click('text=편집 모드'); await page.waitForTimeout(300);
    rec('H1d "편집 모드" → 창 닫고 편집 비밀번호', !(await page.evaluate(() => !!document.querySelector('.mb-dlg[open]'))) && dialogs.some((d) => d.startsWith('prompt:Password')), { dialogs });
    await ctx.close(); }

  for (const [label, members] of [['로그인 안 함(401)', { status: 401, body: { error: 'not_signed_in' } }], ['관리자 아님(403)', { status: 403, body: { error: 'not_admin' } }], ['인증 서버 장애', 'down']]) {
    const ctx = await browser.newContext(); const { page, dialogs } = await setup(ctx, { members });
    await page.click('#unlock'); await page.waitForTimeout(500);
    const open = await page.evaluate(() => !!document.querySelector('.mb-dlg[open]'));
    rec(`H2 ${label} → 표 없이 예전처럼 편집 비밀번호`, !open && dialogs.length === 1 && dialogs[0].startsWith('prompt:Password'), { open, dialogs });
    await ctx.close();
  }

  { const ctx = await browser.newContext(); const { page, dialogs } = await setup(ctx, { members: { status: 403, body: { error: 'admin_not_configured' } } });
    await page.click('#unlock'); await page.waitForTimeout(500);
    const msg = await page.evaluate(() => { const p = document.querySelector('.mb-msg'); return p && !p.hidden ? p.textContent : ''; });
    const tableHidden = await page.evaluate(() => document.querySelector('.mb-wrap').hidden);
    rec('H3 서버에 관리자 미설정 → 설정 방법 안내(목록 없음)', /ADMIN_EMAILS/.test(msg) && tableHidden && !dialogs.length, { msg, dialogs });
    await ctx.close(); }

  await browser.close();
  for (const [n, ok, d] of out) console.log(ok ? 'PASS' : 'FAIL', n, ok ? '' : JSON.stringify(d));
})();
