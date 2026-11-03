'use strict';
// Claude 로 뉴스 요약: "어떤 사건인지" 짧은 제목 + 한 줄 요약 + 이 종목에 대한 호재/악재 점수.
// ANTHROPIC_API_KEY 가 없으면 null 반환(호출 측이 키워드 분류 + 번역으로 대체).
const Anthropic = require('@anthropic-ai/sdk');

const MODEL = process.env.WHYINVEST_MODEL || 'claude-opus-5-5';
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
- title: 사건 이름. 한국어 18자 이내 명사형 (예: "테슬라 로드스터 충돌 사고", "10월 중국 판매 10% 증가").
- summary: 무슨 일이고 주가에 왜 중요한지 한 문장, 한국어 45자 이내, "~함/~임" 같은 간결체.
- sentiment: 이 종목 주가에 대한 영향. -1(강한 악재) ~ 0(중립) ~ 1(강한 호재).
- relevant: 이 종목(회사)과 직접 관련 없는 기사(다른 회사 위주, 업계 일반 광고성 리포트 등)는 false.
- 회사명·티커·숫자는 정확히 유지. 기사에 없는 내용은 지어내지 않는다.`,
  en: `You are the news editor of a stock app. Make each item show at a glance what event happened.
- title: event name, max 8 words (e.g. "Tesla Roadster crash", "China sales up 10% in October").
- summary: one sentence, max 15 words: what happened and why it matters for the stock.
- sentiment: impact on this stock's price, -1 (strongly negative) to 0 (neutral) to 1 (strongly positive).
- relevant: false if the article is not directly about this company (mostly about other companies, generic industry promo reports, etc.).
- Keep company names, tickers and numbers exact. Do not invent facts not in the article.`,
};

/**
 * @param {{title:string,desc:string,time:number|null,url:string|null}[]} news
 * @returns {Promise<{ok:boolean, items?:object[], error?:string}|null>}
 */
async function digest(news, { symbol, name, lang }) {
  if (!process.env.ANTHROPIC_API_KEY || !news.length) return null;
  const key = `${lang}|${symbol}|${news.map((n) => n.title).join('|')}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return { ok: true, items: hit.items };

  const input = news.map((n, i) => ({ i, title: n.title, text: String(n.desc || '').slice(0, 600) }));
  try {
    const res = await getClient().beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM[lang] || SYSTEM.ko,
      messages: [{ role: 'user', content: `Stock: ${name} (${symbol})\nNews (JSON):\n${JSON.stringify(input)}` }],
    });
    if (res.stop_reason === 'refusal') return { ok: false, error: 'refusal' };
    if (res.stop_reason === 'max_tokens') return { ok: false, error: 'max_tokens' };
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    const parsed = JSON.parse(text);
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
    if (!items.length) return { ok: false, error: 'empty digest' };
    cache.set(key, { t: Date.now(), items });
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    return { ok: true, items };
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return { ok: false, error: 'invalid ANTHROPIC_API_KEY' };
    if (e instanceof Anthropic.RateLimitError) return { ok: false, error: 'rate limited' };
    if (e instanceof Anthropic.APIError) return { ok: false, error: `API ${e.status}: ${e.message}` };
    return { ok: false, error: e.message || String(e) };
  }
}

module.exports = { digest };
