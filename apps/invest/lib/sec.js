'use strict';
// SEC EDGAR 공시(8-K/10-Q/10-K). SEC 정책: User-Agent 에 연락처 필요.
const UA = process.env.SEC_USER_AGENT || 'WhyInvest tcoaep@gmail.com';
const ITEMS = {
  '1.01': 'Material agreement', '1.02': 'Agreement terminated', '1.03': 'Bankruptcy', '2.01': 'Acquisition or disposition',
  '2.02': 'Earnings results', '2.03': 'New debt obligation', '2.05': 'Restructuring costs', '2.06': 'Impairment',
  '3.01': 'Delisting notice', '4.01': 'Auditor change', '4.02': 'Restatement', '5.01': 'Control change',
  '5.02': 'Executive/director change', '5.03': 'Bylaw change', '5.07': 'Shareholder vote results', '7.01': 'Reg FD disclosure', '8.01': 'Other events',
};
let tickerMap = null;
let tickerAt = 0;

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`SEC HTTP ${res.status}`);
  return res.json();
}

async function cikOf(symbol) {
  if (!tickerMap || Date.now() - tickerAt > 24 * 3600e3) {
    const j = await get('https://www.sec.gov/files/company_tickers.json');
    tickerMap = {};
    for (const k of Object.keys(j)) tickerMap[String(j[k].ticker).toUpperCase()] = j[k].cik_str;
    tickerAt = Date.now();
  }
  return tickerMap[symbol.toUpperCase().replace('.', '-')] || null;
}

/** 최근 14일 주요 공시 → 뉴스 항목 형태 */
async function secFilings(symbol) {
  const cik = await cikOf(symbol);
  if (!cik) return [];
  const pad = String(cik).padStart(10, '0');
  const j = await get(`https://data.sec.gov/submissions/CIK${pad}.json`);
  const r = (j.filings && j.filings.recent) || {};
  const out = [];
  const since = Date.now() - 14 * 86400e3;
  for (let i = 0; i < (r.form || []).length && out.length < 6; i++) {
    const form = r.form[i];
    if (!['8-K', '10-Q', '10-K', '6-K'].includes(form)) continue;
    const t = Date.parse(r.acceptanceDateTime ? r.acceptanceDateTime[i] : r.filingDate[i]);
    if (!(t >= since)) continue;
    const items = String((r.items && r.items[i]) || '').split(',').map((x) => x.trim()).filter((x) => ITEMS[x] && x !== '9.01');
    const what = form === '8-K' ? (items.map((x) => ITEMS[x]).join(', ') || 'Current report') : form === '10-Q' ? 'Quarterly report' : form === '10-K' ? 'Annual report' : 'Foreign issuer report';
    const acc = String(r.accessionNumber[i]).replace(/-/g, '');
    out.push({
      title: `${j.name || symbol} SEC ${form}: ${what}`,
      desc: r.primaryDocDescription ? r.primaryDocDescription[i] || '' : '',
      url: `https://www.sec.gov/Archives/edgar/data/${cik}/${acc}/${r.primaryDocument[i]}`,
      time: t,
      source: 'SEC EDGAR',
    });
  }
  return out;
}

module.exports = { secFilings };
