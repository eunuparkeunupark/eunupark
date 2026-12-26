'use strict';
const { handle } = require('../lib/service');

module.exports = async (req, res) => {
  try {
    const q = req.query || {};
    const r = await handle('stock', q.symbol, undefined, q.lang);
    const busy = r.body && (r.body.stale || r.body.pending);
    res.setHeader('Cache-Control', r.status === 200 && !busy ? 's-maxage=30, stale-while-revalidate=60' : 'no-store');
    res.status(r.status).json(r.body);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    console.error('[stock]', e && e.message);
    res.status(500).json({ error: 'internal' });
  }
};
