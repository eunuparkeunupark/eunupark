'use strict';
// 시장별 중요 사건을 매일 아침 미리 생성 (Vercel Cron). ?market=US|KR, Authorization: Bearer CRON_SECRET
const issues = require('../lib/issues');
const store = require('../lib/store');

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  const market = String((req.query && req.query.market) || '').toUpperCase();
  if (!['US', 'KR'].includes(market)) { res.status(400).json({ error: 'market must be US or KR' }); return; }
  const t0 = Date.now();
  try {
    await issues.refreshIssues(market);
    const doc = await store.getDoc('issues', market);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ market, ms: Date.now() - t0, count: doc && doc.list ? doc.list.length : 0, day: doc && doc.day, error: doc && doc.error });
  } catch (e) {
    res.status(500).json({ market, error: e.message });
  }
};
