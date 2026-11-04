'use strict';
// Claude 로 뉴스 요약: "어떤 사건인지" 짧은 제목 + 한 줄 요약 + 이 종목에 대한 호재/악재 점수.
// 제공자: ANTHROPIC_API_KEY → Claude, 없으면 OPENAI_API_KEY → OpenAI. 둘 다 없으면 null(키워드 분류 + 번역으로 대체).
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = process.env.WHYINVEST_MODEL || 'claude-opus-5-5';
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const cache = new Map(); // key -> {t, items}
const TTL = 30 * 60 * 1000;

let client = null;
const getClient = () => (client ||= new Anthropic.default({ timeout: 12000, maxRetries: 0 }));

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
          title: { type: 'string' },
          summary: { type: 'string' },
          sentiment: { type: 'number' },
        },
        required: ['i', 'relevant', 'title', 'summary', 'sentiment'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
};

const SYSTEM = {
  ko: `너는 주식 앱의 뉴스 편집자다. 각 뉴스가 "어떤 사건인지" 한눈에 보이게 정리한다.
- title: 신문 헤드라인처럼 짧은 사건 이름. 한국어 16자 이내, 명사로 끝냄, 조사·서술어 최소화 (예: "전문가 테슬라 EV 점유율 경고", "테슬라 로드스터 충돌 사고", "10월 중국 판매 10% 증가"). 기사 제목을 그대로 번역하지 말 것.
- summary: 마우스를 올렸을 때 보이는 자세한 설명. 누가/무엇을/왜 + 주가에 왜 중요한지, 한국어 2문장 100자 이내, "~함/~임" 간결체.
- sentiment: 이 종목 주가에 대한 영향. -1(강한 악재) ~ 0(중립) ~ 1(강한 호재).
- relevant: 이 회사가 기사의 주요 대상이거나, 회사의 사업·실적·주가에 영향을 줄 만한 내용(거래, 경쟁사 동향, 규제, 업계 수요 등)이면 true. 회사 이름이 목록에 한 번 스치듯 나오거나 무관한 광고성 리포트만 false.
- 같은 사건을 다룬 기사가 여러 개면 가장 자세한 하나만 relevant=true, 나머지는 false.
- 회사명·티커·숫자는 정확히 유지. 기사에 없는 내용은 지어내지 않는다.`,
  en: `You are the news editor of a stock app. Make each item show at a glance what event happened.
- title: a short headline-style event name, max 6 words (e.g. "Analyst warns on Tesla EV share", "Tesla Roadster crash", "China sales up 10% in October"). Do not just copy the article title.
- summary: the detail shown on hover: who/what/why and why it matters for the stock, max 2 sentences, 35 words.
- sentiment: impact on this stock's price, -1 (strongly negative) to 0 (neutral) to 1 (strongly positive).
- relevant: true if the company is a main subject, or the news could affect its business, earnings or stock (deals, competitors, regulation, industry demand). false only for passing mentions or unrelated promo reports.
- If several articles cover the same event, mark only the most detailed one relevant; mark the duplicates false.
- Keep company names, tickers and numbers exact. Do not invent facts not in the article.`,
};

/**
 * @param {{title:string,desc:string,time:number|null,url:string|null}[]} news
 * @returns {Promise<{ok:boolean, items?:object[], error?:string}|null>}
 */
async function digest(news, { symbol, name, lang }) {
  if ((!process.env.ANTHROPIC_API_KEY && !process.env.OPENAI_API_KEY) || !news.length) return null;
  const key = `${lang}|${symbol}|${news.map((n) => n.title).join('|')}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return { ok: true, provider: hit.provider, items: hit.items };

  const input = news.map((n, i) => ({ i, title: n.title, text: String(n.desc || '').slice(0, 400) }));
  const userMsg = `Stock: ${name} (${symbol})\nNews (JSON):\n${JSON.stringify(input)}`;
  const system = SYSTEM[lang] || SYSTEM.ko;
  const provider = process.env.ANTHROPIC_API_KEY ? 'claude' : 'openai';
  try {
    const parsed = provider === 'claude' ? await viaClaude(system, userMsg) : await viaOpenAI(system, userMsg);
    const items = (parsed.items || [])
      .filter((x) => Number.isInteger(x.i) && news[x.i])
      .map((x) => ({
        ...news[x.i],
        origTitle: news[x.i].title,
        title: String(x.title).trim(),
        desc: String(x.summary).trim(),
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

async function viaClaude(system, userMsg) {
  try {
    const res = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 6000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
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
async function viaOpenAI(system, userMsg) {
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      messages: [{ role: 'system', content: system }, { role: 'user', content: userMsg }],
      response_format: { type: 'json_schema', json_schema: { name: 'news_digest', strict: true, schema: SCHEMA } },
    }),
    signal: AbortSignal.timeout(12000),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (j.error && j.error.message) || `HTTP ${res.status}`;
    if (res.status === 401) throw new Error('invalid OPENAI_API_KEY');
    if (res.status === 429) throw new Error(`OpenAI 429: ${msg}`);
    throw new Error(`OpenAI ${res.status}: ${msg}`);
  }
  const choice = j.choices && j.choices[0];
  if (!choice || !choice.message) throw new Error('OpenAI: empty response');
  if (choice.message.refusal) throw new Error('refusal');
  if (choice.finish_reason === 'length') throw new Error('max_tokens');
  return JSON.parse(choice.message.content);
}

module.exports = { digest };
