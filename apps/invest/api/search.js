'use strict';
const { handle } = require('../lib/service');

module.exports = async (req, res) => {
  try {
    const q = req.query || {};
    const r = await handle('search', q.q, undefined, q.lang);
    res.setHeader('Cache-Control', r.status === 200 ? 's-maxage=300, stale-while-revalidate=600' : 'no-store');
    res.status(r.status).json(r.body);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    console.error('[search]', e && e.message);
    res.status(500).json({ error: 'internal' });
  }
};
