'use strict';
const { handle } = require('../lib/service');

module.exports = async (req, res) => {
  try {
    const q = req.query || {};
    const r = await handle('quote', q.symbol, undefined, q.lang);
    res.setHeader('Cache-Control', r.status === 200 ? 's-maxage=20, stale-while-revalidate=40' : 'no-store');
    res.status(r.status).json(r.body);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    console.error('[quote]', e && e.message);
    res.status(500).json({ error: 'internal' });
  }
};
