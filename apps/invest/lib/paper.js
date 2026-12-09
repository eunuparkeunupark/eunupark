'use strict';
// 모의투자: 실제 시세(Yahoo)로 가상 매수·매도. 체결은 서버에서만(가격·장 상태를 클라이언트가 정하지 못하게).
// 저장: Firestore invest_paper/{uid} (Admin SDK 전용, 클라이언트 규칙 없음 = 거부). 금액 단위 원(KRW), 정수 반올림. AI 호출 없음.
const yahoo = require('./yahoo');
const store = require('./store');
const krx = require('./krx');

// 수수료·세금 (간단 반영)
// - 국내 매매 수수료 0.015%: 단순 가정값(증권사마다 다름).
// - 국내 매도 증권거래세: 코스피 0.05% + 농어촌특별세 0.15% = 0.20%, 코스닥 0.20% (2026-01 이후 매도분).
//   출처: 증권거래세법 제8조 + 같은 법 시행령 제5조(https://www.law.go.kr/%EB%B2%95%EB%A0%B9/%EC%A6%9D%EA%B6%8C%EA%B1%B0%EB%9E%98%EC%84%B8%EB%B2%95),
//         정책브리핑 "새해 증권거래세율 0.20%"(https://korea.kr/news/policyNewsView.do?newsId=148910029).
// - 미국 주식: 수수료 0 (가정).
const FEES = { krCommission: 0.00015, krSellTax: 0.002, usCommission: 0 };
const CAP_MIN = 10_000;
const CAP_MAX = 100_000_000_000;
const MAX_TRADES = 300;
const SYMBOL_RE = /^[A-Z0-9][A-Z0-9.\-^=]{0,11}$/;
const DEV_AUTH = process.env.WHYINVEST_DEV_AUTH === '1';

const fail = (status, ko, en) => Object.assign(new Error(ko), { status, ko, en });

// ---------- 인증 ----------
async function verifyUser(authHeader) {
  const m = String(authHeader || '').match(/^Bearer\s+(.+)$/i);
  if (!m) throw fail(401, '로그인 필요', 'Sign-in required');
  const tok = m[1].trim();
  // 로컬 테스트 전용: 메모리 저장소 + WHYINVEST_DEV_AUTH=1 일 때만 'dev:<uid>' 허용
  if (DEV_AUTH && store.storeInfo().mode === 'memory' && tok.startsWith('dev:')) return tok.slice(4) || 'dev';
  try {
    const u = await store.verifyIdToken(tok);
    return u.uid;
  } catch (e) {
    if (e.status === 503) throw fail(503, `모의투자 서버 설정 필요: ${e.message}`, `Paper trading needs server setup: ${e.message}`);
    throw fail(401, '로그인 확인 실패. 다시 로그인', 'Sign-in check failed. Sign in again');
  }
}

// ---------- 시세·환율 ----------
const pcache = new Map();
async function livePrice(sym) {
  const hit = pcache.get(sym);
  if (hit && Date.now() - hit.t < 15_000) return hit.v;
  const c = await yahoo.getChart(sym, '1D');
  const pts = c.points;
  if (!pts.length) throw new Error('no price');
  const m = c.meta;
  const lastTs = pts[pts.length - 1][0];
  const { state, session } = yahoo.marketStateOf(m, lastTs);
  let name = m.longName || m.shortName || sym;
  if (krx.isKr(sym)) { const k = await krx.infoOf(sym).catch(() => null); if (k && k.name) name = k.name; }
  const v = {
    symbol: sym,
    name,
    price: m.regularMarketPrice ?? pts[pts.length - 1][1],
    currency: m.currency || (krx.isKr(sym) ? 'KRW' : 'USD'),
    marketState: state,
    sessionEnd: session ? session.end : null,
    lastTs,
  };
  pcache.set(sym, { t: Date.now(), v });
  if (pcache.size > 300) pcache.delete(pcache.keys().next().value);
  return v;
}

let fxState = null;
async function fx() {
  if (fxState && Date.now() - fxState.t < 60_000) return fxState.v;
  const c = await yahoo.getChart('KRW=X', '1D');
  const rate = c.meta.regularMarketPrice ?? (c.points.length ? c.points[c.points.length - 1][1] : null);
  if (!rate || !(rate > 100)) throw new Error('no fx');
  const v = { rate, at: c.points.length ? c.points[c.points.length - 1][0] * 1000 : Date.now() };
  fxState = { t: Date.now(), v };
  return v;
}
const rateFor = async (currency) => (currency === 'KRW' ? 1 : currency === 'USD' ? (await fx()).rate : null);

// ---------- 계산 ----------
/** 주문 금액(원). 매수: total=지불액, 매도: total=받는 돈 */
function costOf({ side, price, qty, rate, kr }) {
  const gross = Math.round(price * qty * rate);
  const fee = kr ? Math.round(gross * FEES.krCommission) : Math.round(gross * FEES.usCommission);
  const tax = kr && side === 'sell' ? Math.round(gross * FEES.krSellTax) : 0;
  return { gross, fee, tax, total: side === 'buy' ? gross + fee : gross - fee - tax };
}

const emptyDoc = (capital) => ({ capital, cash: capital, realized: 0, positions: [], trades: [], createdAt: Date.now(), updatedAt: Date.now() });

// ---------- 동작 ----------
async function reset(uid, capitalRaw) {
  const capital = Math.round(Number(capitalRaw));
  if (!Number.isFinite(capital) || capital < CAP_MIN || capital > CAP_MAX) {
    throw fail(400, `시작 재산은 ${CAP_MIN.toLocaleString('ko-KR')}원 ~ ${CAP_MAX.toLocaleString('ko-KR')}원`, `Starting cash must be ₩${CAP_MIN.toLocaleString('en-US')} – ₩${CAP_MAX.toLocaleString('en-US')}`);
  }
  await store.setDoc('paper', uid, emptyDoc(capital));
  return getPortfolio(uid);
}

async function order(uid, { side, symbol, qty: qtyRaw }) {
  if (side !== 'buy' && side !== 'sell') throw fail(400, '잘못된 주문', 'Bad order');
  const sym = String(symbol || '').toUpperCase().trim();
  if (!SYMBOL_RE.test(sym)) throw fail(400, '잘못된 종목', 'Bad symbol');
  const qty = Number(qtyRaw);
  if (!Number.isInteger(qty) || qty < 1 || qty > 1e8) throw fail(400, '수량은 1 이상 정수', 'Quantity must be a whole number ≥ 1');

  let q;
  try { q = await livePrice(sym); } catch (e) {
    if (e && e.notFound) throw fail(404, '종목을 찾을 수 없음', 'Symbol not found');
    throw fail(502, `시세 불러오기 실패: ${e.message}`, `Could not load price: ${e.message}`);
  }
  if (q.marketState !== 'REGULAR') throw fail(409, '장 마감 중. 정규장 시간에만 주문 가능', 'Market closed. Orders only during regular hours');
  let rate;
  try { rate = await rateFor(q.currency); } catch (e) { throw fail(502, `환율 불러오기 실패: ${e.message}`, `Could not load FX rate: ${e.message}`); }
  if (!rate) throw fail(400, `지원하지 않는 통화: ${q.currency}`, `Unsupported currency: ${q.currency}`);
  const kr = q.currency === 'KRW';
  const c = costOf({ side, price: q.price, qty, rate, kr });

  let trade = null;
  await store.transact('paper', uid, (doc) => {
    if (!doc) throw fail(409, '먼저 시작 재산을 설정', 'Set starting cash first');
    const positions = Array.isArray(doc.positions) ? doc.positions : [];
    const i = positions.findIndex((p) => p.symbol === sym);
    const pos = i >= 0 ? positions[i] : null;
    let realized = 0;
    if (side === 'buy') {
      if (doc.cash < c.total) throw fail(409, `현금 부족 (필요 ${c.total.toLocaleString('ko-KR')}원)`, `Not enough cash (need ₩${c.total.toLocaleString('en-US')})`);
      doc.cash -= c.total;
      if (pos) {
        const n = pos.qty + qty;
        pos.avgKrw = (pos.avgKrw * pos.qty + c.total) / n;
        pos.avgLocal = (pos.avgLocal * pos.qty + q.price * qty) / n;
        pos.qty = n;
        pos.name = q.name;
      } else {
        positions.push({ symbol: sym, name: q.name, currency: q.currency, qty, avgKrw: c.total / qty, avgLocal: q.price });
      }
    } else {
      if (!pos || pos.qty < qty) throw fail(409, `보유 수량 부족 (보유 ${pos ? pos.qty : 0}주)`, `Not enough shares (you hold ${pos ? pos.qty : 0})`);
      realized = Math.round(c.total - pos.avgKrw * qty);
      doc.cash += c.total;
      doc.realized = (doc.realized || 0) + realized;
      pos.qty -= qty;
      if (pos.qty === 0) positions.splice(i, 1);
    }
    trade = { t: Date.now(), side, symbol: sym, name: q.name, qty, price: q.price, currency: q.currency, rate, gross: c.gross, fee: c.fee, tax: c.tax, total: c.total, realized: side === 'sell' ? realized : null };
    doc.positions = positions;
    doc.trades = [trade, ...(doc.trades || [])].slice(0, MAX_TRADES);
    doc.updatedAt = Date.now();
    return doc;
  });
  return { trade, portfolio: await getPortfolio(uid) };
}

/** 현재가·현재 환율로 평가한 계좌 */
async function getPortfolio(uid) {
  const doc = await store.getDoc('paper', uid);
  if (!doc) return { exists: false, fees: FEES, limits: { min: CAP_MIN, max: CAP_MAX } };
  const fxv = await fx().catch(() => null);
  const positions = await Promise.all((doc.positions || []).map(async (p) => {
    let q = null;
    try { q = await livePrice(p.symbol); } catch { /* 평균가로 대체 */ }
    const price = q ? q.price : p.avgLocal;
    const rate = p.currency === 'KRW' ? 1 : fxv ? fxv.rate : null;
    const value = rate ? Math.round(price * p.qty * rate) : Math.round(p.avgKrw * p.qty);
    const cost = p.avgKrw * p.qty;
    return { ...p, price, value, pl: Math.round(value - cost), plPct: cost ? ((value - cost) / cost) * 100 : 0, marketState: q ? q.marketState : null, stale: !q || !rate };
  }));
  const invested = positions.reduce((a, p) => a + p.value, 0);
  const total = doc.cash + invested;
  return {
    exists: true,
    capital: doc.capital,
    cash: doc.cash,
    invested,
    total,
    pl: total - doc.capital,
    plPct: doc.capital ? ((total - doc.capital) / doc.capital) * 100 : 0,
    realized: doc.realized || 0,
    positions: positions.sort((a, b) => b.value - a.value),
    trades: (doc.trades || []).slice(0, 100),
    fx: fxv,
    fees: FEES,
    limits: { min: CAP_MIN, max: CAP_MAX },
    createdAt: doc.createdAt,
    asOf: Date.now(),
  };
}

/** 공통 요청 처리 → {status, body} */
async function handlePaper(method, authHeader, body, langRaw) {
  const en = langRaw === 'en';
  try {
    const uid = await verifyUser(authHeader);
    if (method === 'GET') return { status: 200, body: await getPortfolio(uid) };
    if (method !== 'POST') return { status: 405, body: { error: 'method not allowed' } };
    const b = typeof body === 'string' ? JSON.parse(body || '{}') : body || {};
    if (b.action === 'reset') return { status: 200, body: { portfolio: await reset(uid, b.capital) } };
    if (b.action === 'order') return { status: 200, body: await order(uid, b) };
    return { status: 400, body: { error: en ? 'Unknown action' : '알 수 없는 요청' } };
  } catch (e) {
    if (e instanceof SyntaxError) return { status: 400, body: { error: 'bad json' } };
    return { status: e.status || 500, body: { error: (en ? e.en : e.ko) || e.message || 'error' } };
  }
}

module.exports = { handlePaper, costOf, FEES, livePrice, fx };
