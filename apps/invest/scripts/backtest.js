#!/usr/bin/env node
'use strict';
// 가격 요인(추세)만으로 과거 판정을 재현해 이후 20거래일 수익률과 비교. 로컬 PC 에서 실행:
//   node scripts/backtest.js TSLA AAPL MSFT        (Yahoo 5년 일봉)
//   node scripts/backtest.js --synthetic           (네트워크 없이 무작위 데이터로 동작 확인)
// 한계: 과거 뉴스·애널리스트·밸류 데이터가 없어 그 요인은 검증 불가. 투자 성과를 보장하지 않음.
const { trendFactor, toShares } = require('../lib/analyze');

const HORIZON = 20;

async function closesOf(sym) {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=5y&interval=1d`;
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`${sym}: HTTP ${res.status}`);
  const j = await res.json();
  const r = j.chart.result[0];
  return r.indicators.quote[0].close.filter((x) => x != null);
}

function synthetic(seed) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const out = [100];
  let drift = 0;
  for (let i = 1; i < 1260; i++) {
    if (i % 120 === 0) drift = (rnd() - 0.5) * 0.004;
    const z = Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
    out.push(out[i - 1] * Math.exp(drift + 0.02 * z));
  }
  return out;
}

function run(closes) {
  const st = { buy: [], hold: [], sell: [] };
  const all = [];
  for (let t = 260; t + HORIZON < closes.length; t++) {
    const hist = closes.slice(Math.max(0, t - 252), t + 1);
    const hi52 = Math.max(...hist);
    const tf = trendFactor(hist, closes[t], hi52);
    if (!tf) continue;
    const p = toShares(tf.c);
    const v = Object.keys(p).sort((a, b) => p[b] - p[a])[0];
    const fwd = closes[t + HORIZON] / closes[t] - 1;
    st[v].push({ fwd, band: tf.vol * Math.sqrt(HORIZON) });
    all.push(fwd);
  }
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
  const rows = Object.entries(st).map(([k, a]) => {
    const hit = a.filter((x) => (k === 'buy' ? x.fwd > 0 : k === 'sell' ? x.fwd < 0 : Math.abs(x.fwd) < x.band)).length;
    return { verdict: k, days: a.length, avgFwd20d: `${(avg(a.map((x) => x.fwd)) * 100).toFixed(2)}%`, hitRate: a.length ? `${((hit / a.length) * 100).toFixed(1)}%` : '-' };
  });
  return { rows, baseline: `${(avg(all) * 100).toFixed(2)}%`, baseUp: `${((all.filter((x) => x > 0).length / all.length) * 100).toFixed(1)}%` };
}

(async () => {
  const args = process.argv.slice(2);
  const syms = args.length ? args : ['TSLA', 'AAPL', 'MSFT', 'NVDA', 'META'];
  for (const sym of syms) {
    try {
      const closes = sym === '--synthetic' ? synthetic(42) : await closesOf(sym);
      const r = run(closes);
      console.log(`\n== ${sym} (${closes.length}일, 기준: 전체 평균 20일 수익 ${r.baseline}, 상승 비율 ${r.baseUp})`);
      console.table(r.rows);
    } catch (e) {
      console.log(`\n== ${sym}: 실패 ${e.message}`);
    }
  }
  console.log('\n해석: buy 의 평균 수익이 기준보다 높고, sell 이 기준보다 낮아야 추세 요인이 의미 있음. hold 적중 = 20일 변동이 평소 변동폭 이내.');
})();
