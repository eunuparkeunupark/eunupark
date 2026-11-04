'use strict';
// AI 심층 판단: 좋은 모델이 사건·가격·지표를 종합해 매도/관망/매수 의견. 종목당 하루 1회 + 큰 사건 시 재분석(6시간 간격), 하루 최대 2회.
// 결과는 deep/{SYM} 에 저장, 항상 백그라운드 실행.
const store = require('./store');
const { callJson, hasKey } = require('./digest');

const DEEP_MODEL = process.env.OPENAI_DEEP_MODEL || 'gpt-6.1-sol';
const DEEP_EFFORT = process.env.OPENAI_DEEP_EFFORT || 'medium';
const MAX_PER_DAY = 2;
const inflight = new Set();

const list = { type: 'array', items: { type: 'string' } };
const SCHEMA = {
  type: 'object',
  properties: {
    stance: { type: 'number' },
    verdict: { type: 'string', enum: ['sell', 'hold', 'buy'] },
    confidence: { type: 'number' },
    headline_ko: { type: 'string' }, headline_en: { type: 'string' },
    thesis_ko: { type: 'string' }, thesis_en: { type: 'string' },
    bull_ko: list, bear_ko: list, watch_ko: list,
    bull_en: list, bear_en: list, watch_en: list,
  },
  required: ['stance', 'verdict', 'confidence', 'headline_ko', 'headline_en', 'thesis_ko', 'thesis_en', 'bull_ko', 'bear_ko', 'watch_ko', 'bull_en', 'bear_en', 'watch_en'],
  additionalProperties: false,
};

const SYSTEM = `You are a careful equity analyst for a stock app. Using ONLY the data given (recent events with AI impact scores, price trend, analyst and valuation numbers, and a rule-based factor score), judge the stock's outlook for the next 1-3 months.
- Weigh how big, how certain and how new each event is; separate company-specific news from industry/macro noise. Do not double count the same event.
- stance: -1 (clearly sell) .. 0 (hold) .. 1 (clearly buy). verdict must match stance (|stance| < 0.2 → hold). confidence 0..1: lower when data is thin or signals conflict.
- headline_*: one line naming the key tension (ko max 30 chars, en max 10 words), e.g. "실적 호조 vs 고평가 부담".
- thesis_*: 3-5 short sentences: the main reasons for the verdict and what would change it. Korean in terse "~함/~임" style.
- bull/bear/watch: 1-3 short items each (ko max 25 chars per item, en max 8 words).
- Never invent numbers or events that are not in the input. This is not investment advice; be balanced.`;

const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

async function getDeep(symbol) {
  try { return await store.getDoc('deep', symbol); } catch { return null; }
}

/** 조건 맞으면 실행. ctx = { name, events[], price:{...}, factors[], analyst, pe } */
async function maybeRun(symbol, ctx, { force = false } = {}) {
  if (!hasKey() || inflight.has(symbol) || !ctx.events || !ctx.events.length) return null;
  const cur = await getDeep(symbol);
  const day = kstDay();
  const count = cur && cur.day === day ? cur.count || 0 : 0;
  if (!force && count >= MAX_PER_DAY) return null;
  if (!force && cur && cur.lastErrorAt && Date.now() - cur.lastErrorAt < 3600e3) return null; // 실패 직후 1시간 재시도 금지(비용 방지)
  const age = Date.now() - ((cur && cur.t) || 0);
  const big = ctx.events.some((e) => Math.abs(e.score || 0) >= 0.6 && (e.firstSeen || 0) > ((cur && cur.t) || 0));
  if (!force && !(age > 24 * 3600e3 || (big && age > 6 * 3600e3))) return null;
  inflight.add(symbol);
  try {
    const input = {
      stock: `${ctx.name} (${symbol})`,
      events: ctx.events.slice(0, 20).map((e) => ({ scope: e.scope, impact: e.score, articles: e.count || 1, ageHours: e.time ? Math.round((Date.now() - e.time) / 3.6e6) : null, title: e.enTitle || e.title, summary: e.enDesc || e.desc })),
      price: ctx.price,
      analyst: ctx.analyst,
      valuation: ctx.pe,
      ruleFactors: ctx.factors,
    };
    const out = await callJson(SYSTEM, JSON.stringify(input), SCHEMA, 6000, 'deep_view', { model: DEEP_MODEL, effort: DEEP_EFFORT, claudeModel: 'claude-opus-5-5', timeout: 55000 });
    const clampN = (x, a, b) => Math.max(a, Math.min(b, Number(x) || 0));
    const arr = (x) => (Array.isArray(x) ? x.slice(0, 3).map(String) : []);
    const doc = {
      t: Date.now(), day, count: count + 1, model: process.env.ANTHROPIC_API_KEY ? 'claude-opus-5-5' : DEEP_MODEL,
      stance: clampN(out.stance, -1, 1), verdict: ['sell', 'hold', 'buy'].includes(out.verdict) ? out.verdict : 'hold', confidence: clampN(out.confidence, 0, 1),
      ko: { headline: String(out.headline_ko || ''), thesis: String(out.thesis_ko || ''), bull: arr(out.bull_ko), bear: arr(out.bear_ko), watch: arr(out.watch_ko) },
      en: { headline: String(out.headline_en || ''), thesis: String(out.thesis_en || ''), bull: arr(out.bull_en), bear: arr(out.bear_en), watch: arr(out.watch_en) },
    };
    await store.setDoc('deep', symbol, doc);
    return doc;
  } catch (e) {
    try { await store.mergeDoc('deep', symbol, { lastError: e.message, lastErrorAt: Date.now() }); } catch { /* 무시 */ }
    return null;
  } finally {
    inflight.delete(symbol);
  }
}

module.exports = { getDeep, maybeRun, DEEP_MODEL };
