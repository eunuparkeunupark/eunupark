'use strict';
// 응답 후에도 작업 계속: Vercel 에선 waitUntil, 로컬 서버에선 그냥 비동기 실행.
let waitUntil = null;
try { ({ waitUntil } = require('@vercel/functions')); } catch { /* 로컬 */ }

function bg(promise) {
  const p = Promise.resolve(promise).catch((e) => console.error('[bg]', e && e.message));
  try { if (waitUntil) waitUntil(p); } catch { /* 요청 컨텍스트 밖 */ }
  return p;
}

module.exports = { bg };
