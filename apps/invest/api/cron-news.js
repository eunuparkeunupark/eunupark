'use strict';
// 즐겨찾기된 모든 종목의 뉴스를 미리 수집·정리. Vercel Cron / GitHub Actions 가 호출.
const store = require('../lib/store');
const newsdb = require('../lib/newsdb');
const yahoo = require('../lib/yahoo');
const issues = require('../lib/issues');

const MAX_SYMBOLS = 40;
const BUDGET_MS = 50000;

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  const start = Date.now();
  const syms = (await store.listFavSymbols()).slice(0, MAX_SYMBOLS);
  const done = [];
  const failed = [];
  const queue = [...syms];
  async function worker() {
    while (queue.length && Date.now() - start < BUDGET_MS) {
      const sym = queue.shift();
      try {
        const doc = await store.getDoc('events', sym);
        // 50분 이내 갱신된 종목은 건너뜀
        if (doc && Date.now() - (doc.updatedAt || 0) < 50 * 60 * 1000) { done.push(`${sym}(skip)`); continue; }
        const c = await yahoo.getChart(sym, '1D').catch(() => null);
        const name = (c && (c.meta.longName || c.meta.shortName)) || sym;
        await newsdb.getEvents(sym, name, { force: true });
        done.push(sym);
      } catch (e) {
        failed.push({ sym, error: e.message });
      }
    }
  }
  // 이슈(? 화면): 하루 1회, 이미 생성됐으면 건너뜀
  const issueRun = Promise.all(['US', 'KR'].map((m) => issues.refreshIssues(m).catch(() => null)));
  await Promise.all([worker(), worker(), worker(), issueRun]);
  const summary = { t: Date.now(), ms: Date.now() - start, total: syms.length, done, failed, left: queue.length };
  try { await store.setDoc('meta', 'cron', summary); } catch { /* 무시 */ }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(summary);
};
