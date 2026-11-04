'use strict';
// 국내 상장 종목 목록(KRX KIND, 키 불필요) → 한글명·종목코드·시장 검색.
// KIND 응답은 EUC-KR HTML 표. 하루 1회 갱신, Firestore meta/krx(없으면 메모리) 캐시.
const store = require('./store');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const DAY = 24 * 3600e3;
let mem = null; // {t, list}
let lastError = null;

const strip = (h) => String(h).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const isKr = (sym) => /\.(KS|KQ)$/i.test(String(sym));
const suffixOf = (market) => (market === 'KOSPI' ? '.KS' : market === 'KOSDAQ' ? '.KQ' : null);
const mapMarket = (m) => {
  const s = String(m || '');
  if (/유가|KOSPI/i.test(s)) return 'KOSPI';
  if (/코스닥|KOSDAQ/i.test(s)) return 'KOSDAQ';
  if (/코넥스|KONEX/i.test(s)) return 'KONEX';
  return null;
};

function parseTable(html) {
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((m) => m[1]);
  if (!rows.length) return [];
  const header = [...rows[0].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((m) => strip(m[1]));
  const iName = header.findIndex((h) => /회사명|기업명/.test(h));
  const iCode = header.findIndex((h) => /종목코드/.test(h));
  const iMkt = header.findIndex((h) => /시장구분/.test(h));
  if (iName < 0 || iCode < 0) return [];
  const out = [];
  for (const r of rows.slice(1)) {
    const cells = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((m) => strip(m[1]));
    const code = (cells[iCode] || '').replace(/\D/g, '').padStart(6, '0');
    const name = cells[iName];
    if (!name || !/^\d{6}$/.test(code)) continue;
    out.push({ code, name, market: iMkt >= 0 ? mapMarket(cells[iMkt]) : null });
  }
  return out;
}

async function fetchKind(extra = '') {
  const url = `https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&searchType=13${extra}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`KIND HTTP ${res.status}`);
  const html = new TextDecoder('euc-kr').decode(await res.arrayBuffer());
  return parseTable(html);
}

async function download() {
  let list = await fetchKind();
  if (!list.length) throw new Error('KIND: empty table');
  // 시장구분 열이 없으면 시장별 목록으로 분류
  if (list.every((x) => !x.market)) {
    const [kospi, kosdaq] = await Promise.all([fetchKind('&marketType=stockMkt').catch(() => []), fetchKind('&marketType=kosdaqMkt').catch(() => [])]);
    const ks = new Set(kospi.map((x) => x.code));
    const kq = new Set(kosdaq.map((x) => x.code));
    list = list.map((x) => ({ ...x, market: ks.has(x.code) ? 'KOSPI' : kq.has(x.code) ? 'KOSDAQ' : null }));
  }
  return list.filter((x) => x.market !== 'KONEX');
}

async function getList() {
  if (mem && Date.now() - mem.t < DAY) return mem.list;
  try {
    const doc = await store.getDoc('meta', 'krx');
    if (doc && Date.now() - doc.t < DAY && Array.isArray(doc.list) && doc.list.length) {
      mem = { t: doc.t, list: doc.list };
      return mem.list;
    }
  } catch { /* 저장소 없음 */ }
  try {
    const list = await download();
    mem = { t: Date.now(), list };
    lastError = null;
    try { await store.setDoc('meta', 'krx', { t: mem.t, list }); } catch { /* 무시 */ }
    return list;
  } catch (e) {
    lastError = e.message;
    if (mem) return mem.list;
    return [];
  }
}

/** 한글명 일부·종목코드 앞자리로 검색 → [{symbol,name,exchange,code,market}] */
async function search(q, limit = 8) {
  const s = String(q || '').trim();
  if (!s) return [];
  const list = await getList();
  const low = s.toLowerCase();
  const digits = /^\d{1,6}$/.test(s);
  const scored = [];
  for (const x of list) {
    let sc = -1;
    if (digits) { if (x.code === s.padStart(6, '0')) sc = 100; else if (x.code.startsWith(s)) sc = 50; }
    else {
      const n = x.name.toLowerCase();
      if (n === low) sc = 100; else if (n.startsWith(low)) sc = 70; else if (n.includes(low)) sc = 40;
    }
    if (sc >= 0) scored.push([sc - x.name.length * 0.1, x]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  const out = scored.slice(0, limit).map(([, x]) => ({ symbol: x.code + (suffixOf(x.market) || '.KS'), name: x.name, exchange: x.market || '', code: x.code, market: x.market }));
  // 목록을 못 받았고 6자리 코드면 코스피/코스닥 두 후보 제공
  if (!out.length && /^\d{6}$/.test(s)) {
    out.push({ symbol: `${s}.KS`, name: 'KOSPI', exchange: 'KOSPI', code: s, market: 'KOSPI' }, { symbol: `${s}.KQ`, name: 'KOSDAQ', exchange: 'KOSDAQ', code: s, market: 'KOSDAQ' });
  }
  return out;
}

/** '005930.KS' → {code,name,market} | null */
async function infoOf(symbol) {
  if (!isKr(symbol)) return null;
  const code = String(symbol).split('.')[0];
  const list = await getList();
  return list.find((x) => x.code === code) || null;
}

const krxInfo = () => ({ count: mem ? mem.list.length : 0, t: mem ? mem.t : null, error: lastError });

module.exports = { search, infoOf, isKr, getList, krxInfo, parseTable };
