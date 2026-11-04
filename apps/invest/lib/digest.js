'use strict';
// AI 뉴스 정리: 사건 제목 + 자세한 설명 + 이 종목 주가 영향 점수 + 범주(회사/경쟁사/업계/거시).
// 제공자: ANTHROPIC_API_KEY → Claude, 없으면 OPENAI_API_KEY → OpenAI. 둘 다 없으면 null(키워드 분류 + 번역으로 대체).
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = process.env.WHYINVEST_MODEL || 'claude-opus-5-5';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const hasKey = () => !!(process.env.ANTHROPIC_API_KEY || process.env.OPENAI_API_KEY);
const providerName = () => (process.env.ANTHROPIC_API_KEY ? 'claude' : 'openai');

let client = null;
const getClient = () => (client ||= new Anthropic.default({ timeout: 25000, maxRetries: 0 }));

// ---------- 공통 호출 (JSON 스키마 강제) ----------
async function viaClaude(system, userMsg, schema, maxTokens) {
  try {
    const res = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: maxTokens,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      system,
      messages: [{ role: 'user', content: userMsg }],
    });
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
async function viaOpenAI(system, userMsg, schema, maxTokens, name) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      max_tokens: maxTokens,
      messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }],
      response_format: { type: 'json_schema', json_schema: { name, strict: true, schema } },
    }),
    signal: AbortSignal.timeout(25000),
  });
  const j = await res.json().catch(() => ({}));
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

const callJson = (system, userMsg, schema, maxTokens, name) =>
  process.env.ANTHROPIC_API_KEY ? viaClaude(system, userMsg, schema, maxTokens) : viaOpenAI(system, userMsg, schema, maxTokens, name);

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
  if (hit && Date.now() - hit.t < 24 * 3600e3) return hit.v;
  const v = await callJson(
    'You help a stock news app build search queries. Answer with well-known facts only.',
    `Company: ${name} (${symbol}).\ncompetitors: up to 4 main publicly known competitor company names (short names, e.g. "BYD").\nthemes: up to 3 short English news-search phrases for industry factors that move this stock (e.g. "EV demand", "AI chips export rules").`,
    RELATED_SCHEMA, 400, 'related',
  );
  const out = { competitors: (v.competitors || []).slice(0, 4).map(String), themes: (v.themes || []).slice(0, 3).map(String) };
  relCache.set(symbol, { t: Date.now(), v: out });
  return out;
}

// ---------- 2) 뉴스 정리 ----------
const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          i: { type: 'integer' },
          relevant: { type: 'boolean' },
          scope: { type: 'string', enum: ['company', 'competitor', 'industry', 'macro'] },
          title: { type: 'string' },
          summary: { type: 'string' },
          sentiment: { type: 'number' },
        },
        required: ['i', 'relevant', 'scope', 'title', 'summary', 'sentiment'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
};

const SYSTEM = {
  ko: `너는 주식 앱의 뉴스 편집자다. 이 종목 주가에 영향을 줄 수 있는 모든 뉴스를 골라 "어떤 사건인지" 한눈에 보이게 정리한다.
- 입력의 hint 는 수집 경로(회사/경쟁사/업계/거시)다. 실제 내용을 보고 scope 를 정한다: company(이 회사 자체), competitor(경쟁사 동향), industry(업계·공급망·규제·수요), macro(금리·물가·관세·증시 전반).
- relevant: 직접 계약·언급이 없어도 이 종목의 사업·실적·주가에 영향을 줄 수 있으면 true. 영향이 사실상 없는 기사, 광고성 리포트만 false.
- 같은 사건을 다룬 기사가 여러 개면 가장 자세한 하나만 relevant=true, 나머지는 false.
- title: 신문 헤드라인처럼 짧은 사건 이름. 한국어 16자 이내, 명사로 끝냄 (예: "전문가 테슬라 EV 점유율 경고", "BYD 유럽 가격 인하", "미 연준 금리 동결"). 기사 제목을 그대로 번역하지 말 것.
- summary: 마우스를 올렸을 때 보이는 설명. 무슨 일인지 + 이 종목에 왜 영향이 있는지, 한국어 2문장 100자 이내, "~함/~임" 간결체.
- sentiment: 이 종목 주가에 대한 영향. -1(강한 악재) ~ 0(중립) ~ 1(강한 호재). 간접 뉴스(경쟁사·업계·거시)는 영향이 약하면 0에 가깝게.
- 회사명·티커·숫자는 정확히 유지. 기사에 없는 내용은 지어내지 않는다.`,
  en: `You are the news editor of a stock app. Pick every news item that could move this stock and make it show at a glance what happened.
- hint is how the item was collected (company/competitor/industry/macro). Decide scope from the content: company (this company itself), competitor (rival moves), industry (supply chain, regulation, demand), macro (rates, inflation, tariffs, overall market).
- relevant: true if it could affect this stock's business, earnings or price even without a direct deal or mention. false only for items with practically no impact or promo reports.
- If several items cover the same event, mark only the most detailed one relevant; mark duplicates false.
- title: short headline-style event name, max 6 words (e.g. "Analyst warns on Tesla EV share", "BYD cuts prices in Europe", "Fed holds rates"). Do not just copy the article title.
- summary: shown on hover: what happened and why it matters for this stock, max 2 sentences, 35 words.
- sentiment: impact on this stock's price, -1 (strongly negative) to 0 (neutral) to 1 (strongly positive). Keep indirect news near 0 when the effect is weak.
- Keep names, tickers and numbers exact. Do not invent facts not in the article.`,
};

const cache = new Map(); // key -> {t, items, provider}
const TTL = 30 * 60 * 1000;

/**
 * @param {{title:string,desc:string,time:number|null,url:string|null,scope?:string,source?:string}[]} news
 * @returns {Promise<{ok:boolean, provider:string, items?:object[], error?:string}|null>}
 */
async function digest(news, { symbol, name, lang }) {
  if (!hasKey() || !news.length) return null;
  const key = `${lang}|${symbol}|${news.map((n) => n.title).join('|')}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return { ok: true, provider: hit.provider, items: hit.items };

  const input = news.map((n, i) => ({ i, hint: n.scope || 'company', source: n.source || null, title: n.title, text: String(n.desc || '').slice(0, 300) }));
  const provider = providerName();
  try {
    const parsed = await callJson(SYSTEM[lang] || SYSTEM.ko, `Stock: ${name} (${symbol})\nNews (JSON):\n${JSON.stringify(input)}`, SCHEMA, 8000, 'news_digest');
    const items = (parsed.items || [])
      .filter((x) => Number.isInteger(x.i) && news[x.i])
      .map((x) => ({
        ...news[x.i],
        origTitle: news[x.i].title,
        title: String(x.title).trim(),
        desc: String(x.summary).trim(),
        scope: ['company', 'competitor', 'industry', 'macro'].includes(x.scope) ? x.scope : 'company',
        score: Math.max(-1, Math.min(1, Number(x.sentiment) || 0)),
        relevant: x.relevant !== false,
      }));
    if (!items.length) return { ok: false, provider, error: 'empty digest' };
    cache.set(key, { t: Date.now(), items, provider });
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    return { ok: true, provider, items };
  } catch (e) {
    return { ok: false, provider, error: e.message || String(e) };
  }
}

module.exports = { digest, related };
