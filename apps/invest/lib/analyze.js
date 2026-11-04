'use strict';
// 뉴스 분류(악/중/상) + 매도/관망/매수 비율 계산.
// 투자 조언 아님. 키워드 사전 + 가격 모멘텀 기반 단순 휴리스틱.

const POS_EN = new Set(`surge surges surged surging soar soars soared jump jumps jumped rally rallies rallied
beat beats record upgrade upgrades upgraded raise raises raised growth profit profits gain gains gained strong
stronger bullish outperform outperforms win wins won approval approved approves launch launches launched unveil
unveils unveiled partnership expands expansion boost boosts breakthrough dividend buyback tops climbs climb rises
rise rose higher optimism optimistic rebound rebounds`.split(/\s+/));

const NEG_EN = new Set(`plunge plunges plunged drop drops dropped fall falls fell slump slumps miss misses missed
downgrade downgrades downgraded cut cuts lawsuit lawsuits sue sues sued probe investigation investigations recall
recalls recalled crash crashes crashed collision accident fraud layoffs layoff loss losses weak weaker bearish
warning warns warned decline declines declined fine fined ban banned delay delays delayed halt halts halted
concern concerns risk risks tumble tumbles tumbled sink sinks sank slide slides slid resign resigns resigned
shortfall lower worries worry fears fear selloff downturn recession tariff tariffs`.split(/\s+/));

const POS_KR = ['급등', '상승', '호조', '최대', '신제품', '공개', '승인', '돌파', '호재', '뜨겁', '증가', '흑자', '개선', '성장', '수주'];
const NEG_KR = ['급락', '하락', '충돌', '사고', '소송', '리콜', '부진', '적자', '우려', '악재', '감소', '지연', '중단', '조사', '벌금', '빚', '파업'];

function labelOf(score) {
  if (score >= 0.25) return '상';
  if (score <= -0.25) return '악';
  return '중';
}

function classify(text) {
  const t = String(text || '').toLowerCase();
  let pos = 0;
  let neg = 0;
  for (const tok of t.match(/[a-z']+/g) || []) {
    if (POS_EN.has(tok)) pos++;
    else if (NEG_EN.has(tok)) neg++;
  }
  for (const w of POS_KR) if (t.includes(w)) pos++;
  for (const w of NEG_KR) if (t.includes(w)) neg++;
  const score = (pos - neg) / (pos + neg + 1);
  return { score: +score.toFixed(3), label: labelOf(score) };
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- 판정 v2 ----------
const SCOPE_W = { company: 1, filing: 1, competitor: 0.6, industry: 0.5, macro: 0.4 };
const W = { news: 0.35, trend: 0.3, analyst: 0.2, value: 0.15 };

function mean(a) { return a.reduce((x, y) => x + y, 0) / a.length; }
function stdev(a) { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); }

/** 가격 요인만 (백테스트에서도 재사용) */
function trendFactor(closes, price, hi52) {
  if (!closes || closes.length < 60) return null;
  const c = closes;
  const p = price ?? c[c.length - 1];
  const rets = [];
  for (let i = 1; i < c.length; i++) if (c[i - 1] > 0 && c[i] > 0) rets.push(Math.log(c[i] / c[i - 1]));
  const vol = Math.max(stdev(rets.slice(-252)), 0.005); // 일간 변동성
  const at = (n) => c[Math.max(0, c.length - 1 - n)];
  const z1 = Math.log(p / at(21)) / (vol * Math.sqrt(21));
  const z3 = Math.log(p / at(63)) / (vol * Math.sqrt(63));
  const ma = (n) => mean(c.slice(-n));
  const m50 = Math.tanh((p / ma(Math.min(50, c.length)) - 1) / (vol * Math.sqrt(50)));
  const m200 = c.length >= 200 ? Math.tanh((p / ma(200) - 1) / (vol * Math.sqrt(200))) : null;
  let t = 0.3 * Math.tanh(z1 / 1.5) + 0.3 * Math.tanh(z3 / 1.5) + 0.2 * m50 + (m200 == null ? 0 : 0.2 * m200);
  if (m200 == null) t /= 0.8;
  // 52주 고점 근처 + 단기 추세 꺾임 → 감점(소진 신호)
  const nearHigh = hi52 ? p >= 0.95 * hi52 : false;
  if (nearHigh && z1 < 0) t -= 0.2;
  return { c: clamp(t, -1, 1), z1, z3, ret1m: p / at(21) - 1, ret3m: p / at(63) - 1, aboveMa200: m200 == null ? null : m200 > 0, nearHigh, vol };
}

/** 소프트맥스 비중 (가격 전용 판정에도 재사용) */
function toShares(S) {
  const a = 2.2;
  const lb = Math.exp(a * S);
  const ls = Math.exp(-a * S);
  const lh = Math.exp(0.35);
  const Z = lb + ls + lh;
  return { sell: (ls / Z) * 100, hold: (lh / Z) * 100, buy: (lb / Z) * 100 };
}

/**
 * @param {object} i
 * @param {{score:number,scope?:string,time?:number,count?:number}[]} i.events
 * @param {number[]|null} i.closes  1년 일봉 종가
 * @param {{target?:number, rating?:number, analysts?:number}} i.analyst
 * @param {{trailing?:number, forward?:number}} i.pe
 * @param {{verdict:string}|null} i.prev  직전 판정(히스테리시스)
 */
function buildSignal({ events = [], closes = null, price = null, hi52 = null, changePct = null, analyst = {}, pe = {}, lang = 'ko', prev = null, deep = null }) {
  const en = lang === 'en';
  const now = Date.now();
  const comps = [];
  const reasons = [];
  const pct = (x, d = 1) => `${x >= 0 ? '+' : ''}${(x * 100).toFixed(d)}%`;

  // 1) 뉴스: 범주 가중 × 최신성 × 기사 수, 건수 수축
  if (events.length) {
    let ws = 0;
    let ss = 0;
    for (const e of events) {
      const ageH = e.time ? Math.max(0, (now - e.time) / 3.6e6) : 0;
      const w = (SCOPE_W[e.scope] ?? 1) * Math.exp(-ageH / 72) * (1 + Math.log(Math.max(1, e.count || 1)));
      ws += w;
      ss += w * e.score;
    }
    const raw = ws ? ss / ws : 0;
    const neff = ws;
    const n = raw * (neff / (neff + 3));
    comps.push({ key: 'news', w: W.news, c: clamp(n, -1, 1) });
    reasons.push(en ? `News ${n >= 0 ? '+' : ''}${n.toFixed(2)} (${events.length} events)` : `뉴스 ${n >= 0 ? '+' : ''}${n.toFixed(2)} (사건 ${events.length}개)`);
  }

  // 2) 추세 (변동성 보정 1·3개월 수익률 + 50/200일선)
  const tf = trendFactor(closes, price, hi52);
  if (tf) {
    comps.push({ key: 'trend', w: W.trend, c: tf.c });
    reasons.push(en ? `1M ${pct(tf.ret1m)} · 3M ${pct(tf.ret3m)}` : `1개월 ${pct(tf.ret1m)} · 3개월 ${pct(tf.ret3m)}`);
    if (tf.aboveMa200 != null) reasons.push(en ? (tf.aboveMa200 ? 'Above 200-day avg' : 'Below 200-day avg') : (tf.aboveMa200 ? '200일선 위' : '200일선 아래'));
    if (tf.nearHigh && tf.z1 < 0) reasons.push(en ? 'Near 52-wk high, momentum fading' : '52주 고점 근처 + 단기 약세');
  } else if (changePct != null) {
    comps.push({ key: 'trend', w: W.trend * 0.5, c: Math.tanh(changePct / 3) });
  }

  // 3) 애널리스트 (목표가 상승여력 + 평균 의견, 3명 이상일 때)
  if (analyst && analyst.target && price && (analyst.analysts || 0) >= 3) {
    const up = analyst.target / price - 1;
    let c = 0.6 * Math.tanh(up / 0.2);
    if (analyst.rating) c += 0.4 * clamp((3 - analyst.rating) / 2, -1, 1);
    else c /= 0.6;
    comps.push({ key: 'analyst', w: W.analyst, c: clamp(c, -1, 1) });
    reasons.push(en ? `Analyst target ${pct(up)} (${analyst.analysts})` : `목표가 대비 ${pct(up)} (애널리스트 ${analyst.analysts}명)`);
  }

  // 4) 밸류에이션: 이익 성장 기대(trailing PE / forward PE)
  if (pe && pe.trailing != null && pe.forward != null && pe.forward > 0) {
    if (pe.trailing <= 0) {
      comps.push({ key: 'value', w: W.value, c: 0.2 });
      reasons.push(en ? 'Loss now, profit expected' : '현재 적자, 흑자 전환 예상');
    } else {
      const g = pe.trailing / pe.forward - 1;
      comps.push({ key: 'value', w: W.value, c: clamp(Math.tanh(g / 0.3) * 0.8, -1, 1) });
      reasons.push(en ? `Expected EPS growth ${pct(g, 0)}` : `예상 이익 성장 ${pct(g, 0)}`);
    }
  } else if (pe && pe.trailing != null && pe.trailing <= 0) {
    comps.push({ key: 'value', w: W.value, c: -0.3 });
    reasons.push(en ? 'Loss-making' : '적자');
  }

  // 5) AI 심층 판단: 3일 이내 결과만, 전체의 25% (나머지 요인은 비율 유지하며 75%로)
  if (deep && deep.t && Date.now() - deep.t < 3 * 86400e3 && comps.length) {
    const wOthers = comps.reduce((a, x) => a + x.w, 0);
    comps.push({ key: 'ai', w: wOthers / 3, c: clamp(deep.stance * (0.5 + 0.5 * (deep.confidence ?? 0.5)), -1, 1) });
    const vName = en ? { sell: 'Sell', hold: 'Hold', buy: 'Buy' }[deep.verdict] : { sell: '매도', hold: '관망', buy: '매수' }[deep.verdict];
    reasons.push(en ? `AI deep view: ${vName} (conf ${Math.round((deep.confidence || 0) * 100)}%)` : `AI 심층 판단 ${vName} (확신 ${Math.round((deep.confidence || 0) * 100)}%)`);
  }

  const wsum = comps.reduce((a, x) => a + x.w, 0);
  const S = wsum ? comps.reduce((a, x) => a + x.w * x.c, 0) / wsum : 0;

  // 신뢰도: 데이터 충실도 × 요인 일치도
  const coverage = Math.min(1, comps.filter((x) => x.key !== 'ai').reduce((a, x) => a + x.w, 0) / (W.news + W.trend + W.analyst + W.value));
  const disagree = wsum ? comps.reduce((a, x) => a + x.w * Math.abs(x.c - S), 0) / wsum : 1;
  const conf = clamp(coverage * coverage * (1 - Math.min(1, disagree)), 0, 1); // 요인이 적으면 신뢰도 크게 낮춤
  const confidence = conf >= 0.55 ? 'high' : conf >= 0.3 ? 'mid' : 'low';

  const p = toShares(S);
  const width = 4 + 12 * (1 - conf); // 신뢰도 낮을수록 넓게(±%p)
  const out = {};
  for (const k of ['sell', 'hold', 'buy']) {
    const q = p[k] / 100;
    const m = width * Math.sqrt(q * (1 - q)) * 2;
    out[k] = { lo: Math.max(0, Math.round(p[k] - m)), hi: Math.min(100, Math.round(p[k] + m)), mid: Math.round(p[k]) };
  }
  const order = Object.keys(p).sort((x, y) => p[y] - p[x]);
  let verdict = order[0];
  let held = false;
  if (prev && prev.verdict && prev.verdict !== verdict && p[verdict] - p[prev.verdict] < 5) {
    verdict = prev.verdict; // 차이 5%p 미만이면 직전 판정 유지
    held = true;
  }
  const factors = comps.map((x) => ({ key: x.key, value: +x.c.toFixed(3), weight: +(x.w / wsum).toFixed(3) }));
  return { ...out, verdict, held, score: +S.toFixed(3), confidence, conf: +conf.toFixed(2), factors, reasons, method: 'v2' };
}

module.exports = { classify, labelOf, buildSignal, trendFactor, toShares };
