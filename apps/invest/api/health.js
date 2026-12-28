'use strict';
// 누구나: { ok, paper.ready } 만. 자세한 진단(키 설정 여부·저장소·AI 사용량, ?test=1 이면 AI 정리·번역 1회 시험)은 CRON_SECRET 이 있어야 한다:
//   curl -H "Authorization: Bearer $CRON_SECRET" 'https://invest.eunupark.com/api/health?test=1'
const crypto = require('node:crypto');
const { digestIncremental } = require('../lib/digest');
const { translateBatch } = require('../lib/translate');
const store = require('../lib/store');
const krx = require('../lib/krx');
const dart = require('../lib/dart');

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const allowed = (req) => !!process.env.CRON_SECRET && crypto.timingSafeEqual(sha((req.headers && req.headers.authorization) || ''), sha(`Bearer ${process.env.CRON_SECRET}`));

let last = null;
module.exports = async (req, res) => {
  const q = req.query || {};
  res.setHeader('Cache-Control', 'no-store');
  if (!allowed(req)) return res.status(200).json({ ok: true, paper: { ready: store.storeInfo().mode === 'firestore' } });
  const out = {
    ok: true,
    keys: {
      ANTHROPIC_API_KEY: !!process.env.ANTHROPIC_API_KEY,
      OPENAI_API_KEY: !!process.env.OPENAI_API_KEY,
      FIREBASE_SERVICE_ACCOUNT: !!process.env.FIREBASE_SERVICE_ACCOUNT,
      CRON_SECRET: !!process.env.CRON_SECRET,
      DART_API_KEY: !!process.env.DART_API_KEY,
    },
    provider: process.env.ANTHROPIC_API_KEY ? 'claude' : process.env.OPENAI_API_KEY ? 'openai' : null,
    model: process.env.ANTHROPIC_API_KEY ? process.env.WHYINVEST_MODEL || 'claude-haiku-5-5' : process.env.OPENAI_MODEL || 'gpt-5.4-mini',
    newsModel: process.env.ANTHROPIC_API_KEY ? process.env.WHYINVEST_MODEL || 'claude-haiku-5-5' : process.env.OPENAI_NEWS_MODEL || process.env.OPENAI_MODEL || 'gpt-5.4-mini',
    store: store.storeInfo(),
    paper: { ready: store.storeInfo().mode === 'firestore', note: '모의투자는 Firestore(FIREBASE_SERVICE_ACCOUNT) 필요' },
    firebaseValue: (() => { const v = process.env.FIREBASE_SERVICE_ACCOUNT; if (!v) return null; const t = v.trim(); return { length: v.length, first: t[0] === '{' ? 'brace' : /^["']/.test(t) ? 'quote' : 'other' }; })(),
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
  try { out.aiUsage = await store.getDoc('meta', 'aiusage'); } catch { out.aiUsage = null; }
  try {
    const [us, kr] = await Promise.all([store.getDoc('issues', 'US'), store.getDoc('issues', 'KR')]);
    const sum = (d) => (d ? { t: d.t || null, day: d.day || null, count: (d.list || []).length, builds: d.builds || 0, ms: d.ms || null, reduced: !!d.reduced, error: d.error || null, errorAt: d.errorAt || null } : null);
    out.issues = { US: sum(us), KR: sum(kr) };
  } catch (e) { out.issues = { error: e.message }; }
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
    // 국장: KRX 목록 건수, DART 공시 시험(삼성전자)
    try { const list = await krx.getList(); out.test.krx = { count: list.length, sample: list.find((x) => x.code === '005930') || null, ...krx.krxInfo() }; } catch (e) { out.test.krx = { error: e.message }; }
    if (process.env.DART_API_KEY) {
      const f = await dart.dartFilings('005930', '삼성전자');
      out.test.dart = { filings: f.length, first: f[0] ? f[0].title : null, ...dart.dartInfo() };
    } else out.test.dart = { key: false };
  }
  res.status(200).json(out);
};
