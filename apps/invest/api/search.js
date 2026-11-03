'use strict';
const { handle } = require('../lib/service');

module.exports = async (req, res) => {
  try {
    const r = await handle('search', req.query && req.query.q);
    res.setHeader('Cache-Control', r.status === 200 ? 's-maxage=300, stale-while-revalidate=600' : 'no-store');
    res.status(r.status).json(r.body);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(500).json({ error: `internal: ${e && e.message}` });
  }
};
