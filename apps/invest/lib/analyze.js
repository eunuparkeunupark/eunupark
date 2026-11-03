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

/**
 * @param {object} i
 * @param {{score:number,time?:number}[]} i.events  점수가 매겨진 뉴스 전체
 * @param {number|null} i.changePct   당일 등락률(%)
 * @param {number|null} i.ret1m       1개월 수익률(소수, 0.08 = 8%)
 * @param {number|null} i.price
 * @param {number|null} i.hi52
 * @param {number|null} i.lo52
 * @param {number|null} i.pe
 */
function buildSignal({ events, changePct, ret1m, price, hi52, lo52, pe, lang = 'ko' }) {
  const en = lang === 'en';
  const comps = []; // {w, c, why}
  const reasons = [];
  const now = Date.now();

  // 1) 뉴스 (가중 0.45, 최근일수록 가중↑, 반감기 약 50시간)
  if (events.length) {
    let ws = 0;
    let ss = 0;
    for (const e of events) {
      const ageH = e.time ? Math.max(0, (now - e.time) / 3.6e6) : 0;
      const w = Math.exp(-ageH / 72);
      ws += w;
      ss += w * e.score;
    }
    const n = ws ? ss / ws : 0;
    comps.push({ w: 0.45, c: clamp(n, -1, 1) });
    reasons.push(en ? `News score ${n >= 0 ? '+' : ''}${n.toFixed(2)} (${events.length} items)` : `뉴스 점수 ${n >= 0 ? '+' : ''}${n.toFixed(2)} (${events.length}건)`);
  } else {
    reasons.push(en ? 'No news → news not used' : '뉴스 없음 → 뉴스 반영 안 함');
  }

  // 2) 모멘텀 (가중 0.30): 1개월 60% + 당일 40%
  if (ret1m != null || changePct != null) {
    const a = ret1m != null ? Math.tanh(ret1m / 0.15) : 0;
    const b = changePct != null ? Math.tanh(changePct / 100 / 0.03) : 0;
    const m = ret1m != null && changePct != null ? 0.6 * a + 0.4 * b : ret1m != null ? a : b;
    comps.push({ w: 0.3, c: m });
    if (ret1m != null) reasons.push(`${en ? '1-month return' : '1개월 수익률'} ${ret1m >= 0 ? '+' : ''}${(ret1m * 100).toFixed(1)}%`);
    if (changePct != null) reasons.push(`${en ? 'Today' : '당일'} ${changePct >= 0 ? '+' : ''}${changePct.toFixed(2)}%`);
  }

  // 3) 52주 범위 위치 (가중 0.15): 고점 근처일수록 감점, 저점 근처일수록 가점
  if (price != null && hi52 != null && lo52 != null && hi52 > lo52) {
    const p = clamp((price - lo52) / (hi52 - lo52), 0, 1);
    comps.push({ w: 0.15, c: (0.5 - p) * 1.2 });
    reasons.push(`${en ? 'Position in 52-week range' : '52주 범위 내 위치'} ${Math.round(p * 100)}%`);
  }

  // 4) 밸류에이션 (가중 0.10): trailing P/E 구간
  if (pe != null && isFinite(pe)) {
    const c = pe <= 0 ? -0.3 : pe < 15 ? 0.4 : pe < 25 ? 0.1 : pe < 40 ? -0.1 : pe < 80 ? -0.4 : -0.7;
    comps.push({ w: 0.1, c });
    reasons.push(`P/E ${pe.toFixed(1)}${pe >= 80 ? (en ? ' (rich valuation)' : ' (고평가 구간)') : pe <= 0 ? (en ? ' (loss-making)' : ' (적자)') : ''}`);
  }

  const wsum = comps.reduce((s, x) => s + x.w, 0);
  const S = wsum ? comps.reduce((s, x) => s + x.w * x.c, 0) / wsum : 0;

  // softmax: buy=+a*S, sell=-a*S, hold=상수 (S≈0 일 때 관망 우세)
  const a = 2.2;
  const lb = Math.exp(a * S);
  const ls = Math.exp(-a * S);
  const lh = Math.exp(0.35);
  const Z = lb + ls + lh;
  const p = { sell: (ls / Z) * 100, hold: (lh / Z) * 100, buy: (lb / Z) * 100 };

  // 범위: 이항 표준오차 형태. 뉴스 건수가 적을수록 넓어짐.
  const neff = 4 * (events.length + 5);
  const out = {};
  for (const k of ['sell', 'hold', 'buy']) {
    const q = p[k] / 100;
    const m = Math.sqrt((q * (1 - q)) / neff) * 100;
    out[k] = {
      lo: Math.max(0, Math.round(p[k] - m)),
      hi: Math.min(100, Math.round(p[k] + m)),
      mid: Math.round(p[k]),
    };
  }
  const verdict = Object.keys(p).sort((x, y) => p[y] - p[x])[0];
  return { ...out, verdict, score: +S.toFixed(3), reasons, method: 'v1' };
}

module.exports = { classify, labelOf, buildSignal };
