'use strict';
// "?" 화면: 시장별 중요 사건 → 영향 받은 업종·기업. 하루 1회(KST) 생성, issues/{US|KR} 저장.
// 숫자: 사건 이후 실제 주가 변화가 있으면 실제 등락률, 아직 반영 전이면 AI 예상치(predicted).
const crypto = require('crypto');
const store = require('./store');
const yahoo = require('./yahoo');
const krx = require('./krx');
const { gnewsUrl } = require('./news');
const { callJson, hasKey } = require('./digest');
const { bg } = require('./bg');

const MAX_BUILDS_PER_DAY = 3;
const RETRY_AFTER_ERROR_MS = 15 * 60e3; // 실패 후 15분 뒤 재시도
const LOCK_MS = 3 * 60e3; // 다른 인스턴스가 만드는 중이면 3분간 대기
const inflight = new Map();
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const idOf = (t) => crypto.createHash('sha1').update(String(t)).digest('hex').slice(0, 10);

const SOURCES = {
  US: [
    ['https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en', 'Google News'],
    [gnewsUrl('(tariffs OR "Federal Reserve" OR inflation OR "oil prices" OR regulation OR sanctions OR "export controls") when:2d', 'en'), 'Google News'],
  ],
  KR: [
    ['https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=ko&gl=KR&ceid=KR:ko', 'Google 뉴스'],
    [gnewsUrl('(기준금리 OR 원달러 환율 OR 수출 OR 관세 OR 정부 정책 OR 규제) when:2d', 'ko'), 'Google 뉴스'],
  ],
};

const SECTOR_CO = {
  type: 'object',
  properties: { ticker: { type: 'string' }, market: { type: 'string', enum: ['US', 'KR'] }, name: { type: 'string' }, impact: { type: 'number' } },
  required: ['ticker', 'market', 'name', 'impact'], additionalProperties: false,
};
const SCHEMA = {
  type: 'object',
  properties: {
    issues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title_ko: { type: 'string' }, title_en: { type: 'string' }, summary_ko: { type: 'string' }, summary_en: { type: 'string' },
          importance: { type: 'number' }, articleIdx: { type: 'array', items: { type: 'integer' } },
          sectors: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name_ko: { type: 'string' }, name_en: { type: 'string' }, direction: { type: 'integer' },
                expected_lo: { type: 'number' }, expected_hi: { type: 'number' },
                companies: { type: 'array', items: SECTOR_CO },
              },
              required: ['name_ko', 'name_en', 'direction', 'expected_lo', 'expected_hi', 'companies'], additionalProperties: false,
            },
          },
        },
        required: ['title_ko', 'title_en', 'summary_ko', 'summary_en', 'importance', 'articleIdx', 'sectors'], additionalProperties: false,
      },
    },
  },
  required: ['issues'], additionalProperties: false,
};

const SYSTEM = (market) => `You are a markets editor. From the given headlines pick the most important market-moving EVENTS (policy, macro, industry shocks, big corporate news) — up to 6, most important first.
For each event list up to 3 affected SECTORS and, per sector, up to 5 publicly listed companies that are most exposed.
Rules:
- Only events supported by the input articles (cite their indexes in articleIdx). Merge duplicates.
- Companies must be real listed companies. ${market === 'KR' ? 'Prefer Korean listed companies (market "KR", ticker = 6-digit KRX code, e.g. "005930"); US companies only if clearly affected.' : 'Prefer US-listed companies (market "US", ticker = exact US ticker, e.g. "PEP"); Korean companies only if clearly affected (6-digit KRX code).'} If unsure of a ticker, leave the company out.
- direction: -1 if the sector is hurt, 1 if helped. impact per company: -1..1 (sign = good/bad for that company, size = exposure).
- expected_lo/expected_hi: a rough ESTIMATE of the sector's price reaction in percent over the next weeks (e.g. -12 and -3). It is shown to users labeled as an estimate; keep it modest and never claim certainty.
- title_ko ≤ 18 chars headline style (e.g. "트럼프 관세 강화 발표"), title_en ≤ 8 words. summary_ko 2-3 sentences terse "~함/~임" style; summary_en 2-3 sentences. name_ko/name_en: short sector names (e.g. "식료품" / "Packaged food").
- importance 0..1. Never invent facts not in the articles.`;

async function fetchArticles(market) {
  const lists = await Promise.all(SOURCES[market].map(([u, src]) => yahoo.getRss(u, src).catch(() => [])));
  let items = yahoo.mergeNews(...lists);
  // 저장된 종목 사건 중 거시·업계(있으면)는 생략: 비즈니스 헤드라인으로 충분, 비용 우선
  items = items.filter((n) => !n.time || Date.now() - n.time < 7 * 86400e3).slice(0, 60); // 최근 1주
  return items;
}

/** 일봉에서 사건 이후 등락률. 사건 이후 종가가 없으면 null */
function moveSince(points, eventMs) {
  if (!points || points.length < 2) return null;
  const closeMs = (ts) => ts * 1000 + 6.5 * 3600e3; // 일봉 시작 + 정규장 길이 ≈ 종가 시각
  let base = null;
  let after = 0;
  for (const [ts, c] of points) {
    if (closeMs(ts) <= eventMs) base = c; else after++;
  }
  if (base == null || !after) return null;
  const last = points[points.length - 1][1];
  return ((last / base) - 1) * 100;
}

async function mapLimit(arr, n, fn) {
  const out = new Array(arr.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, arr.length) }, async () => {
    while (i < arr.length) { const k = i++; out[k] = await fn(arr[k]).catch(() => null); }
  }));
  return out;
}

async function build(market, { maxIssues = 6 } = {}) {
  const articles = await fetchArticles(market);
  if (!articles.length) throw new Error('no articles');
  const input = articles.map((n, i) => ({ i, title: n.title, source: n.source || null, ageHours: n.time ? Math.round((Date.now() - n.time) / 3.6e6) : null }));
  const sys = SYSTEM(market).replace('up to 6', `up to ${maxIssues}`);
  const out = await callJson(sys, JSON.stringify(input), SCHEMA, 32000, 'issues', { effort: 'low', timeout: 42000 });

  // 기업 검증 + 시세
  const krList = await krx.getList();
  const krMap = new Map(krList.map((x) => [x.code, x]));
  const cands = new Map(); // symbol -> {symbol,name,market}
  const symOf = (c) => {
    if (c.market === 'KR') {
      const code = String(c.ticker).replace(/\D/g, '').padStart(6, '0');
      const k = krMap.get(code);
      if (!k) return null;
      return { symbol: code + (k.market === 'KOSDAQ' ? '.KQ' : '.KS'), name: k.name, market: 'KR' };
    }
    const t = String(c.ticker).toUpperCase().replace(/[^A-Z0-9.\-]/g, '');
    return t ? { symbol: t, name: c.name, market: 'US' } : null;
  };
  for (const is of out.issues || []) for (const se of is.sectors || []) for (const c of se.companies || []) { const s = symOf(c); if (s) cands.set(s.symbol, s); }
  const syms = [...cands.keys()];
  const charts = await mapLimit(syms, 8, (s) => yahoo.getChart(s, '1M'));
  const quote = new Map();
  syms.forEach((s, i) => { const c = charts[i]; if (c && c.points && c.points.length) quote.set(s, c); });

  const list = [];
  for (const is of (out.issues || []).slice(0, maxIssues)) {
    const arts = (is.articleIdx || []).map((k) => articles[k]).filter(Boolean);
    const times = arts.map((a) => a.time).filter(Boolean);
    const date = times.length ? Math.min(...times) : Date.now();
    const sectors = [];
    for (const se of (is.sectors || []).slice(0, 3)) {
      const companies = [];
      for (const c of (se.companies || []).slice(0, 5)) {
        const s = symOf(c);
        if (!s || !quote.has(s.symbol)) continue; // 존재 확인 실패 → 제거
        const ch = quote.get(s.symbol);
        const pct = moveSince(ch.points, date);
        const impact = Math.max(-1, Math.min(1, Number(c.impact) || 0));
        if (s.market === 'US') s.name = ch.meta.shortName || ch.meta.longName || s.name;
        companies.push({ ...s, pct: pct == null ? null : +pct.toFixed(2), impact });
      }
      if (!companies.length) continue;
      sectors.push({
        ko: se.name_ko, en: se.name_en, direction: Number(se.direction) < 0 ? -1 : 1,
        expLo: Number(se.expected_lo) || 0, expHi: Number(se.expected_hi) || 0, companies,
      });
    }
    if (!sectors.length) continue;
    list.push({
      id: idOf(is.title_en + date), date, importance: Math.max(0, Math.min(1, Number(is.importance) || 0)),
      ko: { title: is.title_ko, summary: is.summary_ko }, en: { title: is.title_en, summary: is.summary_en },
      articles: arts.slice(0, 5).map((a) => ({ title: a.title, url: a.url, source: a.source || null, time: a.time || null })),
      sectors,
    });
  }
  return list;
}

/** 생성 1회: 잘림(max_tokens)이면 사건 수를 줄여 1회 재시도 */
async function buildWithRetry(market) {
  const t0 = Date.now();
  try {
    return { list: await build(market), ms: Date.now() - t0 };
  } catch (e) {
    if (/max_tokens/.test(e.message) && Date.now() - t0 < 30000) return { list: await build(market, { maxIssues: 3 }), ms: Date.now() - t0, reduced: true };
    throw e;
  }
}

/** 저장본 반환(없으면 null). 날짜가 바뀌었거나 없으면 백그라운드 생성 */
async function getIssues(market) {
  let doc = null;
  try { doc = await store.getDoc('issues', market); } catch { doc = null; }
  const day = kstDay();
  const builds = doc && doc.buildDay === day ? doc.builds || 0 : 0;
  const due = !doc || !doc.list || doc.day !== day;
  const coolingDown = doc && doc.errorAt && Date.now() - doc.errorAt < RETRY_AFTER_ERROR_MS;
  const locked = doc && doc.lock && Date.now() - doc.lock < LOCK_MS; // 다른 인스턴스가 생성 중
  if (due && hasKey() && builds < MAX_BUILDS_PER_DAY && !coolingDown && !locked && !inflight.has(market)) {
    const p = (async () => {
      try { await store.mergeDoc('issues', market, { lock: Date.now() }); } catch { /* 무시 */ }
      try {
        const r = await buildWithRetry(market);
        await store.setDoc('issues', market, { t: Date.now(), day, buildDay: day, builds: builds + 1, list: r.list, ms: r.ms, reduced: !!r.reduced, error: null, errorAt: null, lock: null });
      } catch (e) {
        // 실패해도 이전 목록은 유지
        await store.setDoc('issues', market, { ...(doc || {}), buildDay: day, builds: builds + 1, error: e.message, errorAt: Date.now(), lock: null });
      }
    })().finally(() => inflight.delete(market));
    inflight.set(market, p);
    bg(p);
  }
  return { doc, building: inflight.has(market) || !!locked };
}

/** 화면용 변환 (언어·실제/예상·색 진하기) */
function present(doc, lang) {
  return ((doc && doc.list) || []).map((is) => ({
    id: is.id, date: is.date, importance: is.importance, market: is.market,
    title: (is[lang] || is.en).title, summary: (is[lang] || is.en).summary, articles: is.articles,
    sectors: is.sectors.map((se) => {
      const act = se.companies.filter((c) => c.pct != null);
      const kind = act.length ? 'actual' : 'predicted';
      const vals = kind === 'actual' ? act.map((c) => c.pct) : [se.expLo, se.expHi];
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      return {
        name: lang === 'en' ? se.en : se.ko,
        direction: kind === 'actual' ? (avg < 0 ? -1 : 1) : se.direction,
        kind, lo: +Math.min(...vals).toFixed(1), hi: +Math.max(...vals).toFixed(1),
        companies: se.companies.map((c) => {
          const v = kind === 'actual' && c.pct != null ? c.pct : null;
          const mag = v != null ? Math.min(1, Math.abs(v) / 10) : Math.abs(c.impact);
          const sign = v != null ? Math.sign(v) || se.direction : Math.sign(c.impact) || se.direction;
          return { symbol: c.symbol, name: c.name, market: c.market, pct: c.pct, impact: c.impact, sign: sign < 0 ? -1 : 1, intensity: +(0.35 + 0.65 * mag).toFixed(2) };
        }).sort((a, b) => b.intensity - a.intensity),
      };
    }),
  }));
}

async function issuesFor(market, lang) {
  const mk = ['US', 'KR'].includes(market) ? [market] : ['US', 'KR'];
  const res = await Promise.all(mk.map((m) => getIssues(m).catch((e) => ({ doc: { error: e.message }, building: false }))));
  let list = [];
  res.forEach((r, i) => { list = list.concat(present(r.doc, lang).map((x) => ({ ...x, market: mk[i] }))); });
  list.sort((a, b) => b.importance - a.importance);
  return {
    t: Math.max(0, ...res.map((r) => (r.doc && r.doc.t) || 0)),
    building: res.some((r) => r.building) && !list.length,
    stale: res.some((r) => r.doc && r.doc.list && r.doc.day !== kstDay()),
    partial: res.some((r) => !(r.doc && r.doc.list && r.doc.list.length)) && list.length > 0,
    error: res.map((r) => r.doc && r.doc.error).find(Boolean) || null,
    list,
  };
}

/** cron 용: 생성 끝날 때까지 대기 */
async function refreshIssues(market) { await getIssues(market); if (inflight.has(market)) await inflight.get(market); }

module.exports = { issuesFor, getIssues, refreshIssues, build, moveSince };
