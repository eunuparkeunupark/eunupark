'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { handle, FORCE_DEMO } = require('./lib/service');
const { handlePaper } = require('./lib/paper');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');

// ---------- http ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.ico': 'image/x-icon', '.png': 'image/png',
};
const send = (res, status, body, type = 'application/json; charset=utf-8') => {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/health') return send(res, 200, { ok: true, demo: FORCE_DEMO });
      if (url.pathname === '/api/issues') {
        const r = await handle('issues', url.searchParams.get('market'), undefined, url.searchParams.get('lang'));
        return send(res, r.status, r.body);
      }
      if (url.pathname === '/api/search') {
        const r = await handle('search', url.searchParams.get('q'), undefined, url.searchParams.get('lang'));
        return send(res, r.status, r.body);
      }
      if (url.pathname === '/api/stock' || url.pathname === '/api/chart' || url.pathname === '/api/quote') {
        const r = await handle(url.pathname.slice(5), url.searchParams.get('symbol'), url.searchParams.get('range'), url.searchParams.get('lang'));
        return send(res, r.status, r.body);
      }
      if (url.pathname === '/api/paper') {
        let body = '';
        if (req.method === 'POST') for await (const ch of req) { body += ch; if (body.length > 1e4) break; }
        const r = await handlePaper(req.method, req.headers.authorization, body, url.searchParams.get('lang'));
        return send(res, r.status, r.body);
      }
      return send(res, 404, { error: 'not found' });
    }
    let rel = decodeURIComponent(url.pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, 'forbidden', 'text/plain');
    fs.readFile(file, (err, buf) => {
      if (err) return send(res, 404, 'not found', 'text/plain');
      send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream');
    });
  } catch (e) {
    if (e && e.notFound) return send(res, 404, { error: '종목을 찾을 수 없음' });
    send(res, e.status || 502, { error: e.message || 'upstream error' });
  }
});

server.listen(PORT, () => console.log(`WhyInvest → http://localhost:${PORT}${FORCE_DEMO ? '  (DEMO 모드)' : ''}`));
