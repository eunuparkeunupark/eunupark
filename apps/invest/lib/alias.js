'use strict';
// 한글/별칭 → 티커. 검색창에서 "테슬라" 처럼 입력해도 찾도록 하는 최소 사전.
const ALIASES = [
  { symbol: 'TSLA', name: 'Tesla Inc', ko: ['테슬라'] },
  { symbol: 'AAPL', name: 'Apple Inc', ko: ['애플'] },
  { symbol: 'NVDA', name: 'NVIDIA Corp', ko: ['엔비디아', '엔비디아'] },
  { symbol: 'MSFT', name: 'Microsoft Corp', ko: ['마이크로소프트', '마소'] },
  { symbol: 'GOOGL', name: 'Alphabet Inc', ko: ['구글', '알파벳'] },
  { symbol: 'AMZN', name: 'Amazon.com Inc', ko: ['아마존'] },
  { symbol: 'META', name: 'Meta Platforms Inc', ko: ['메타', '페이스북'] },
  { symbol: 'NKE', name: 'Nike Inc', ko: ['나이키'] },
  { symbol: 'V', name: 'Visa Inc', ko: ['비자'] },
  { symbol: 'NFLX', name: 'Netflix Inc', ko: ['넷플릭스'] },
  { symbol: 'PLTR', name: 'Palantir Technologies', ko: ['팔란티어'] },
  { symbol: 'AMD', name: 'Advanced Micro Devices', ko: ['에이엠디'] },
  { symbol: 'INTC', name: 'Intel Corp', ko: ['인텔'] },
  { symbol: 'KO', name: 'Coca-Cola Co', ko: ['코카콜라'] },
  { symbol: 'DIS', name: 'Walt Disney Co', ko: ['디즈니'] },
  { symbol: 'SBUX', name: 'Starbucks Corp', ko: ['스타벅스'] },
  { symbol: 'AVGO', name: 'Broadcom Inc', ko: ['브로드컴'] },
  { symbol: 'COIN', name: 'Coinbase Global', ko: ['코인베이스'] },
];

function searchAlias(q) {
  const s = String(q).trim().toLowerCase();
  if (!s) return [];
  return ALIASES.filter(
    (a) => a.symbol.toLowerCase().startsWith(s) || a.name.toLowerCase().includes(s) || a.ko.some((k) => k.includes(s)),
  ).map((a) => ({ symbol: a.symbol, name: a.name, exchange: '' }));
}

const koNameOf = (symbol) => { const a = ALIASES.find((x) => x.symbol === symbol); return a ? a.ko[0] : null; };

module.exports = { searchAlias, koNameOf };
