'use strict';
const { handle } = require('../lib/service');

module.exports = async (req, res) => {
  const r = await handle('stock', req.query && req.query.symbol);
  res.setHeader('Cache-Control', r.status === 200 ? 's-maxage=30, stale-while-revalidate=60' : 'no-store');
  res.status(r.status).json(r.body);
};
