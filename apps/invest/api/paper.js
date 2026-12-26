'use strict';
// 모의투자: GET = 계좌, POST {action:'reset',capital} | {action:'order',side,symbol,qty}. Authorization: Bearer <Firebase ID 토큰>
const { handlePaper } = require('../lib/paper');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const q = req.query || {};
    const r = await handlePaper(req.method, req.headers.authorization, req.body, q.lang);
    res.status(r.status).json(r.body);
  } catch (e) {
    console.error('[paper]', e && e.message);
    res.status(500).json({ error: 'internal' });
  }
};
