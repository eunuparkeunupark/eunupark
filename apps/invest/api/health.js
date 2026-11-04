'use strict';
// 진단: 키 설정 여부(값 노출 없음), 저장소 상태, ?test=1 이면 AI 정리·번역 1회 시험(60초 캐시).
const { digestIncremental } = require('../lib/digest');
const { translateBatch } = require('../lib/translate');
const store = require('../lib/store');

let last = null;
module.exports = async (req, res) => {
  const q = req.query || {};
  const out = {
    ok: true,
    keys: {
      ANTHROPIC_API_KEY: !!process.env.ANTHROPIC_API_KEY,
      OPENAI_API_KEY: !!process.env.OPENAI_API_KEY,
      FIREBASE_SERVICE_ACCOUNT: !!process.env.FIREBASE_SERVICE_ACCOUNT,
      CRON_SECRET: !!process.env.CRON_SECRET,
    },
    provider: process.env.ANTHROPIC_API_KEY ? 'claude' : process.env.OPENAI_API_KEY ? 'openai' : null,
    model: process.env.ANTHROPIC_API_KEY ? process.env.WHYINVEST_MODEL || 'claude-opus-5-5' : process.env.OPENAI_MODEL || 'gpt-5.4-mini',
    store: store.storeInfo(),
    demo: process.env.WHYINVEST_DEMO === '1',
    aiEnvNames: Object.keys(process.env).filter((k) => /OPENAI|ANTHROPIC|CLAUDE|GPT|FIREBASE|CRON|(^|_)AI(_|$)/i.test(k)).sort(),
    vercelEnv: process.env.VERCEL_ENV || null,
  };
  try {
    const cron = await store.getDoc('meta', 'cron');
    out.cron = cron || null;
  } catch (e) {
    out.cron = { error: e.message };
  }
  if (q.symbol) {
    try {
      const doc = await store.getDoc('events', String(q.symbol).toUpperCase());
      out.symbol = doc ? { updatedAt: doc.updatedAt, events: (doc.events || []).length, sources: doc.sources, digest: doc.digest } : null;
    } catch (e) {
      out.symbol = { error: e.message };
    }
  }
  if (q.test === '1') {
    if (!last || Date.now() - last.t > 60000) {
      const sample = [{ title: `Tesla recalls 2,000 Cybertrucks over loose trim panel (${Date.now()})`, desc: 'The recall affects vehicles built in 2024.', time: Date.now(), scope: 'company', source: 'test' }];
      const [d, t] = await Promise.all([
        digestIncremental(sample, [], { symbol: 'TSLA', name: 'Tesla' }),
        translateBatch(['Tesla shares rise after earnings.'], 'ko'),
      ]);
      const it = d && d.items && d.items[0];
      last = { t: Date.now(), digest: d ? { ok: d.ok, provider: d.provider, error: d.error || null, sample: it ? { ko: it.title_ko, en: it.title_en, sentiment: it.sentiment } : null } : { ok: false, error: 'no AI key' }, translate: t };
    }
    out.test = { digest: last.digest, translate: last.translate };
  }
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json(out);
};
