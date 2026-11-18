'use strict';
// AI 뉴스 정리: 사건 제목 + 자세한 설명 + 이 종목 주가 영향 점수 + 범주(회사/경쟁사/업계/거시).
// 제공자: ANTHROPIC_API_KEY → Claude, 없으면 OPENAI_API_KEY → OpenAI. 둘 다 없으면 null(키워드 분류 + 번역으로 대체).
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = process.env.WHYINVEST_MODEL || 'claude-haiku-5-5'; // 모든 AI 작업이 이 모델을 씀
const OPENAI_MODEL = process.env.OPENAI_NEWS_MODEL || process.env.OPENAI_MODEL || 'gpt-5.4-mini';
const store = require('./store');
const hasKey = () => !!(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY);
const providerName = () => (process.env.ANTHROPIC_API_KEY ? 'claude' : 'openai');

let client = null;
const getClient = () => (client ||= new Anthropic.default({ timeout: 40000, maxRetries: 0 }));

// ---------- 공통 호출 (JSON 스키마 강제) ----------
async function viaClaude(system, userMsg, schema, maxTokens, opt = {}) {
  try {
    const model = opt.claudeModel || MODEL;
    const params = {
      model,
      max_tokens: maxTokens,
      output_config: { effort: opt.effort || 'low', format: { type: 'json_schema', schema } },
      system,
      messages: [{ role: 'user', content: userMsg }],
    };
    // 서버측 fallback 옵션은 Haiku 에서 지원되지 않으므로 Opus/Sonnet 에서만 붙임
    if (!/haiku/i.test(model)) { params.betas = ['server-side-fallback-2026-07-01']; params.fallbacks = 'default'; }
    const res = await getClient().beta.messages.create(params);
    if (res.stop_reason === 'refusal') throw new Error('refusal');
    if (res.stop_reason === 'max_tokens') throw new Error('max_tokens');
    return JSON.parse(res.content.filter((b) => b.type === 'text').map((b) => b.text).join(''));
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error('invalid ANTHROPIC_API_KEY');
    if (e instanceof Anthropic.RateLimitError) throw new Error('rate limited');
    if (e instanceof Anthropic.APIError) throw new Error(`API ${e.status}: ${e.message}`);
    throw e;
  }
}

// OpenAI Chat Completions + Structured Outputs(json_schema, strict)
// OpenAI Chat Completions + Structured Outputs(json_schema, strict). reasoning_effort 미지원 모델이면 빼고 재시도
async function viaOpenAI(system, userMsg, schema, maxTokens, name, opt = {}) {
  const send = async (withEffort) => {
    const body = {
      model: opt.model || OPENAI_MODEL,
      max_completion_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }],
      response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
    };
    if (withEffort) body.reasoning_effort = opt.effort || 'low';
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opt.timeout || 40000),
    });
    const j = await res.json().catch(() => ({}));
    return { res, j };
  };
  let { res, j } = await send(true);
  if (res.status === 400 && /reasoning/i.test(JSON.stringify(j.error || ''))) ({ res, j } = await send(false));
  if (!res.ok) {
    const msg = (j.error && j.error.message) || `HTTP ${res.status}`;
    if (res.status === 401) throw new Error('invalid OPENAI_API_KEY');
    throw new Error(`OpenAI ${res.status}: ${msg}`);
  }
  const choice = j.choices && j.choices[0];
  if (!choice || !choice.message) throw new Error('OpenAI: empty response');
  if (choice.message.refusal) throw new Error('refusal');
  if (choice.finish_reason === 'length') throw new Error('max_tokens');
  return JSON.parse(choice.message.content);
}

const DAILY_CAP = Number(process.env.AI_DAILY_CALL_CAP) || 300; // 하루 AI 호출 상한(안전장치)
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
let localCount = { day: '', n: 0 };

/** 오늘 호출 수 +1 (Firestore, 없으면 메모리). 상한 넘으면 throw */
async function countCall(name) {
  const day = kstDay();
  let d = null;
  try { d = await store.getDoc('meta', 'aiusage'); } catch { /* 저장소 없음 */ }
  if (!d || d.day !== day) d = { day, n: 0, by: {} };
  if (d.n >= DAILY_CAP) throw new Error(`daily AI call cap reached (${DAILY_CAP})`);
  d.n += 1;
  d.by[name] = (d.by[name] || 0) + 1;
  try { await store.setDoc('meta', 'aiusage', d); } catch { /* 무시 */ }
  localCount = { day, n: d.n };
}

const callJson = async (system, userMsg, schema, maxTokens, name, opt = {}) => {
  await countCall(name);
  return process.env.ANTHROPIC_API_KEY ? viaClaude(system, userMsg, schema, maxTokens, opt) : viaOpenAI(system, userMsg, schema, maxTokens, name, opt);
};

// ---------- 1) 관련 기업/주제 (뉴스 검색어용, 24시간 캐시) ----------
const RELATED_SCHEMA = {
  type: 'object',
  properties: {
    competitors: { type: 'array', items: { type: 'string' } },
    themes: { type: 'array', items: { type: 'string' } },
  },
  required: ['competitors', 'themes'],
  additionalProperties: false,
};
const relCache = new Map();
async function related(symbol, name) {
  if (!hasKey()) return null;
  const hit = relCache.get(symbol);
  if (hit && Date.now() - hit.t < 7 * 24 * 3600e3) return hit.v;
  try {
    const d = await store.getDoc('related', symbol);
    if (d && Date.now() - d.t < 7 * 24 * 3600e3) { relCache.set(symbol, { t: d.t, v: d.v }); return d.v; }
  } catch { /* 저장소 없음 */ }
  const v = await callJson(
    'You help a stock news app build search queries. Answer with well-known facts only.',
    `Company: ${name} (${symbol}).\ncompetitors: up to 4 main publicly known competitor company names (short names, e.g. "BYD").\nthemes: up to 3 short English news-search phrases for industry factors that move this stock (e.g. "EV demand", "AI chips export rules").`,
    RELATED_SCHEMA, 400, 'related',
  );
  const out = { competitors: (v.competitors || []).slice(0, 4).map(String), themes: (v.themes || []).slice(0, 3).map(String) };
  relCache.set(symbol, { t: Date.now(), v: out });
  try { await store.setDoc('related', symbol, { t: Date.now(), v: out }); } catch { /* 무시 */ }
  return out;
}

// ---------- 2) 증분 뉴스 정리: 새 기사만, 한/영 동시, 기존 사건과 병합 ----------
const ITEM = {
  type: 'object',
  properties: {
    i: { type: 'integer' },
    relevant: { type: 'boolean' },
    same_as: { type: 'string' },
    scope: { type: 'string', enum: ['company', 'competitor', 'industry', 'macro'] },
    sentiment: { type: 'number' },
    title_ko: { type: 'string' },
    summary_ko: { type: 'string' },
    title_en: { type: 'string' },
    summary_en: { type: 'string' },
  },
  required: ['i', 'relevant', 'same_as', 'scope', 'sentiment', 'title_ko', 'summary_ko', 'title_en', 'summary_en'],
  additionalProperties: false,
};
const SCHEMA = {
  type: 'object',
  properties: {
    items: { type: 'array', items: ITEM },
    headline_ko: { type: 'string' },
    headline_en: { type: 'string' },
  },
  required: ['items', 'headline_ko', 'headline_en'],
  additionalProperties: false,
};

const SYSTEM = `You are the news editor of a stock app (Korean and English UI). For each NEW article decide whether it could move this stock, and write it as a short event.
Rules:
- hint = how the article was collected (company/competitor/industry/macro/filing). Decide scope from content: company (this company itself, incl. SEC filings), competitor (rival moves), industry (supply chain, regulation, demand), macro (rates, inflation, tariffs, overall market).
- relevant: true if it could affect this stock's business, earnings or price even without a direct deal or mention. false only for practically no impact or promo reports.
- same_as: if the article describes the SAME event as one of the EXISTING events (or as an earlier new article in this batch that is relevant), put that existing event id (or "new:<i>" of the earlier article). Otherwise "".
- title_ko: Korean headline-style event name, max 16 characters, ends with a noun (e.g. "전문가 테슬라 EV 점유율 경고", "BYD 유럽 가격 인하", "미 연준 금리 동결"). Do not literally translate the article title.
- summary_ko: Korean, max 2 sentences / 100 characters, terse style ending in "~함/~임": what happened + why it matters for this stock.
- title_en: max 6 words. summary_en: max 2 sentences / 35 words.
- sentiment: impact on this stock's price -1..1. Indirect news (competitor/industry/macro) stays near 0 when the effect is weak.
- headline_ko / headline_en: one line (ko max 30 chars, en max 10 words) naming the key issue(s) for the stock now across EXISTING + new relevant events, e.g. "실적 호조 vs 고평가 부담".
- Articles may be in Korean (Korean-listed stocks). DART/SEC filings (hint=filing) are company scope; name the filing type plainly (e.g. "유상증자 결정", "3분기 실적 공시").
- Keep names, tickers and numbers exact. Never invent facts that are not in the article.`;

/**
 * @param {object[]} fresh  새 기사 [{title,desc,url,time,scope,source}]
 * @param {object[]} existing 기존 사건 [{id, en:{title}, scope}]
 * @returns {Promise<{ok:boolean, provider:string, items?:object[], headline?:{ko,en}, error?:string}|null>}
 */
async function digestIncremental(fresh, existing, { symbol, name }) {
  if (!hasKey() || !fresh.length) return null;
  const input = fresh.map((n, i) => ({ i, hint: n.scope || 'company', source: n.source || null, title: n.title, text: String(n.desc || '').slice(0, 300) }));
  const ex = existing.map((e) => ({ id: e.id, scope: e.scope, title: (e.en && e.en.title) || '' }));
  const provider = providerName();
  try {
    const parsed = await callJson(SYSTEM, `Stock: ${name} (${symbol})\nEXISTING events (JSON):\n${JSON.stringify(ex)}\nNEW articles (JSON):\n${JSON.stringify(input)}`, SCHEMA, 12000, 'news_digest');
    const items = (parsed.items || []).filter((x) => Number.isInteger(x.i) && fresh[x.i]);
    return { ok: true, provider, items, headline: { ko: String(parsed.headline_ko || ''), en: String(parsed.headline_en || '') } };
  } catch (e) {
    return { ok: false, provider, error: e.message || String(e) };
  }
}

module.exports = { digestIncremental, related, hasKey, callJson };
