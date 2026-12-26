(() => {
  'use strict';

  const RANGE_KEYS = ['1D', '5D', '1M', '6M', 'YTD', '1Y', '5Y', 'Max'];
  const PER_PAGE = 4;
  const STALE_MS = 60_000;

  const state = {
    user: null,        // {uid,name,email,photo} | null
    authReady: false,
    authEnabled: false,
    favs: [],          // 로그인 사용자의 즐겨찾기 (Firestore users/{uid}.favs)
    pendingFav: null,  // 로그인 직후 추가할 종목
    page: 1,
    edit: false,
    data: {},   // sym -> {status:'loading'|'ok'|'err', d, err, t}
    range: {},  // sym -> '1D'...
    charts: {}, // `${sym}|${range}` -> chart payload
    geo: {},    // chart hover geometry
    evFilter: 'all',
    mkt: (() => { try { const v = localStorage.getItem('wi.mkt'); return ['US', 'KR', 'MIX'].includes(v) ? v : 'MIX'; } catch { return 'MIX'; } })(),
    issues: {}, // `${mkt}|${lang}` -> {status, d, t}
    ipage: 1,
    evPage: 0,
    chartBox: {}, // `${sym}|${mode}` -> {w,h} 차트 칸 실측 크기
    evSort: 'impact',
    paper: null,      // 모의투자 {status, d, t}
    paperBusy: false,
    oside: 'buy',
    oqty: 1,
    tpage: 1,
    tzMode: (() => { try { return localStorage.getItem('wi.tz') === 'kst' ? 'kst' : 'et'; } catch { return 'et'; } })(),
  };

  const $app = document.getElementById('app');
  const $banner = document.getElementById('banner');
  const $dlg = document.getElementById('dlg');
  const $toast = document.getElementById('toast');
  const $hero = document.getElementById('hero');
  const $hint = document.getElementById('hint');
  const $auth = document.getElementById('authBox');
  const $form = document.getElementById('searchForm');
  const $q = document.getElementById('q');
  const $sugg = document.getElementById('sugg');

  // ---------- i18n ----------
  const I18N = {
    ko: {
      logoAria: 'Invest 홈', placeholder: '어떤 종목이 궁금하세요?', searchAria: '종목 검색', hero: '아직 즐겨찾기한 종목이 없습니다',
      signin: 'Google 로그인', signout: '로그아웃', back: '목록', pages: '페이지',
      chartEmpty: '차트 데이터 없음', chartAria: (s, r) => `${s} ${r} 차트`, loading: '불러오는 중…', retry: '다시 시도',
      noEvents: '관련 사건(뉴스) 없음', score: '뉴스 점수', verdict: '종합 판단', sell: '매도', hold: '관망', buy: '매수',
      badge: { 악: '악', 중: '중', 상: '상' }, badgeWord: { 악: '악재', 중: '중립', 상: '호재' },
      open: '장중', post: '시간외', closed: '마감', ah: '시간외', today: '오늘', disclaimer: '안내', how: '산출 방식',
      stat: { open: '시가', high: '고가', low: '저가', cap: '시가총액', pe: 'PER', hi52: '52주 최고', lo52: '52주 최저', div: '배당수익률', divAmt: '분기 배당금' },
      note: '뉴스·추세·애널리스트·밸류 4개 요인으로 계산한 참고 값. 확률 아님, 투자 조언 아님. 신뢰도가 낮을수록 범위가 넓어짐.',
      trOk: '뉴스는 자동 번역됨 (제목에 마우스를 올리면 원문).', trFail: '뉴스 번역 실패 → 원문(영어) 표시.',
      aiOk: '뉴스는 AI가 사건별로 요약함 (제목에 마우스를 올리면 원문 제목).',
      aiBanner: (a, t) => `뉴스 AI 요약/번역 실패 → 영어 원문 표시. AI: ${a}${t ? ` / 번역: ${t}` : ''}`, aiOff: (e) => `AI 요약 꺼짐 (${e}) → 원문 기반 표시.`,
      fav: '즐겨찾기', del: '삭제', scopes: { company: '회사', competitor: '경쟁사', industry: '업계', macro: '거시' },
      shares: '의견 비중', conf: { high: '신뢰도 높음', mid: '신뢰도 중간', low: '신뢰도 낮음' },
      factorNames: { news: '뉴스', trend: '추세', analyst: '애널리스트', value: '밸류에이션' },
      modeFav: '즐겨찾기', modeIssues: '중요 사건', mktAll: '전체 시장', noFavMkt: '이 시장에 즐겨찾기한 종목이 없음', issuesBuilding: '오늘의 중요 사건을 정리하는 중… (처음 1회, 수십 초)', issuesEmpty: '정리된 사건이 없음', issuesStale: '오늘 업데이트에 실패해 이전 목록을 보여주는 중', issuesPartial: '일부 시장은 아직 준비 중', issuesErr: (e) => `사건 정리 실패: ${e}`, pred: '예상', actualNote: '숫자: 사건 이후 실제 주가 변화(다른 요인 포함). "예상"은 아직 반영 전이라 AI가 추정한 값임. 투자 조언 아님.', backIssues: '← 중요 사건', more2: '자세히', sources: '근거 기사',
      deepTitle: 'AI 심층 판단', bull: '상승 요인', bear: '하락 요인', watch: '지켜볼 것', analyzed: (a) => `${a} 분석`, newsBusy: '뉴스 정리 중…',
      held: '직전 판정 유지 (차이 5%p 미만)', all: '전체', sortImpact: '영향순', sortRecent: '최신순',
      ago: (m) => (m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.floor(m / 60)}시간 전` : `${Math.floor(m / 1440)}일 전`),
      articles: (n) => `기사 ${n}건`, more: '외', updated: (a) => `뉴스 ${a} 업데이트`, isNew: 'NEW',
      mktOpen: (m, t) => `${m} 개장 중 · 마감 ${t} KST`, mktClosed: (m, t) => `${m} 마감 · 다음 개장 ${t} KST`, mktUs: '미국장', mktKr: '국장', mktNote: '휴장일은 반영 안 됨',
      banner: (n) => `DEMO 데이터 — 표시 중인 가격·사건은 실제가 아님 (${n}). 투자 판단에 사용 금지.`, bannerNote: '실시간 연결 없음',
      tChart: (m) => `차트 로드 실패: ${m}`, tSave: (m) => `저장 실패: ${m}`, tAuthOff: '로그인 기능 미설정 (README의 Firebase 설정 참고)',
      tLogin: (m) => `로그인 실패: ${m}`, tFavLoad: (m) => `즐겨찾기 불러오기 실패: ${m}`, tNone: '검색 결과 없음', tLogout: (m) => `로그아웃 실패: ${m}`,
      confirmDel: (s) => `${s} 즐겨찾기에서 삭제?`, lang: '언어',
      paperSw: '모의', paperSwTitle: '모의투자 모드', pTitle: '모의투자', pLogin: '모의투자는 로그인 후 사용 가능',
      pSetupTitle: '시작 재산 설정', pSetupNote: '원하는 금액으로 가상 계좌를 만듦. 실제 시세로 사고팔며 실제 돈은 쓰지 않음.', pStart: '시작하기', pReset: '재설정',
      pResetTitle: '계좌 재설정', pResetWarn: '보유 종목과 거래 내역이 모두 지워지고 새 금액으로 다시 시작함.', pCancel: '취소',
      pTotal: '총 평가금액', pCash: '현금', pInvested: '주식 평가', pRealized: '실현 손익', pCapital: '시작 재산', pFx: '환율',
      pHold: '보유 종목', pTrades: '거래 내역', pNoHold: '보유 종목 없음. 위 검색창에서 종목을 찾아 매수.', pNoTrades: '거래 없음',
      cols: { sym: '종목', qty: '수량', avg: '평균단가', price: '현재가', value: '평가금액', pl: '손익' }, unit: '주',
      pBuy: '매수', pSell: '매도', pQty: '수량', pMax: '최대', pAmount: '주문 금액', pFee: '수수료', pTax: '거래세', pPay: '결제 금액', pGet: '받을 금액',
      pOrder: (sd) => (sd === 'buy' ? '매수 주문' : '매도 주문'), pOpen: '정규장 · 즉시 체결', pClosed: (t) => `장 마감 · 주문 불가${t ? ` (다음 개장 ${t} KST)` : ''}`,
      pHave: (n, avg) => `보유 ${n}주 · 평균 ${avg}`, pNone: '보유 없음', pAccNeed: '모의투자 계좌가 아직 없음', pGoSetup: '계좌 만들기', pBack: '← 모의투자',
      pFxNone: '환율 정보 없음 · 주문 불가', pFail: (m) => `모의투자 오류: ${m}`, pBadCap: '금액을 입력할 것', pResetDone: '계좌를 새로 시작함',
      pDone: (t) => `${t.side === 'buy' ? '매수' : '매도'} 체결: ${t.name} ${t.qty}주`, pNote: '모의 거래 · 정규장 시세로 즉시 체결 · 국내 수수료 0.015%, 매도 시 거래세 0.20% · 미국 수수료 0 · 원화 계좌(실시간 환율)',
      presets: [[1e7, '1천만'], [1e8, '1억'], [1e9, '10억']], won: '원', stalePx: '* 시세를 못 받아 마지막 체결가로 계산',
      dlgTitle: '안내 / 산출 방식', close: '닫기',
      dlg: ['시세는 지연되거나 틀릴 수 있음. 투자 조언 아님. 손익 책임은 본인.', '<b>의견 비중</b>은 확률이 아님. 4개 요인 점수를 매도/관망/매수 비중으로 바꾼 값. <b>종합 판단</b> = 중간값이 가장 큰 칸 (직전 판정과 차이 5%p 미만이면 직전 판정 유지).',
        '<b>뉴스 35%</b>: AI가 매긴 사건별 영향(-1~1) × 범주 가중(회사 1.0 · 경쟁사 0.6 · 업계 0.5 · 거시 0.4) × 최신성 × 기사 수. 사건이 적으면 비중을 줄임.',
        '<b>추세 30%</b>: 변동성으로 보정한 1·3개월 수익률 + 50/200일 이동평균 위치. 52주 고점 근처에서 단기 약세면 감점.',
        '<b>애널리스트 20%</b>: 평균 목표가 대비 상승여력 + 평균 의견 (3명 이상일 때). <b>밸류 15%</b>: 현재 PER ÷ 예상 PER (이익 성장 기대).',
        '<b>신뢰도</b> = 데이터가 얼마나 갖춰졌는지 × 요인끼리 방향이 일치하는지.',
        '추세 요인은 scripts/backtest.js 로 과거 검증 가능. 뉴스 요인은 과거 데이터가 없어 검증 못 함. 수익 보장 근거 없음.'],

    },
    en: {
      logoAria: 'Invest home', placeholder: 'Which stock are you curious about?', searchAria: 'Search stocks', hero: 'No favorite stocks yet',
      signin: 'Sign in with Google', signout: 'Sign out', back: 'List', pages: 'Pages',
      chartEmpty: 'No chart data', chartAria: (s, r) => `${s} ${r} chart`, loading: 'Loading…', retry: 'Retry',
      noEvents: 'No related news', score: 'News score', verdict: 'Verdict', sell: 'Sell', hold: 'Hold', buy: 'Buy',
      badge: { 악: '▼', 중: '–', 상: '▲' }, badgeWord: { 악: 'Negative', 중: 'Neutral', 상: 'Positive' },
      open: 'Market open', post: 'After hours', closed: 'Closed', ah: 'After hours', today: 'today', disclaimer: 'Disclaimer', how: 'How it works',
      stat: { open: 'Open', high: 'High', low: 'Low', cap: 'Mkt cap', pe: 'P/E ratio', hi52: '52-wk high', lo52: '52-wk low', div: 'Dividend', divAmt: 'Qtrly Div Amt' },
      note: 'Reference mix from 4 factors: news, trend, analysts, valuation. Not a probability, not investment advice. Lower confidence = wider ranges.',
      trOk: '', trFail: '',
      aiOk: 'News summarized per event by AI (hover a title for the original).',
      aiBanner: (a) => `AI news summary failed → showing original text. AI: ${a}.`, aiOff: (e) => `AI summary off (${e}) → showing original text.`,
      fav: 'Favorite', del: 'Remove', scopes: { company: 'Company', competitor: 'Rival', industry: 'Industry', macro: 'Macro' },
      shares: 'Opinion mix', conf: { high: 'High confidence', mid: 'Medium confidence', low: 'Low confidence' },
      factorNames: { news: 'News', trend: 'Trend', analyst: 'Analysts', value: 'Valuation' },
      modeFav: 'Favorites', modeIssues: 'Key events', mktAll: 'All markets', noFavMkt: 'No favorites in this market', issuesBuilding: 'Building today\'s key events… (first time only, tens of seconds)', issuesEmpty: 'No events yet', issuesStale: 'Today\'s update failed; showing the previous list', issuesPartial: 'Some markets are still being prepared', issuesErr: (e) => `Event build failed: ${e}`, pred: 'Est.', actualNote: 'Numbers: actual price change since the event (other factors included). "Est." = not priced in yet, AI estimate. Not investment advice.', backIssues: '← Key events', more2: 'Details', sources: 'Sources',
      deepTitle: 'AI deep view', bull: 'Upside', bear: 'Downside', watch: 'Watch', analyzed: (a) => `analyzed ${a}`, newsBusy: 'Summarizing news…',
      held: 'Kept previous verdict (gap under 5pt)', all: 'All', sortImpact: 'Impact', sortRecent: 'Latest',
      ago: (m) => (m < 1 ? 'just now' : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.floor(m / 60)}h ago` : `${Math.floor(m / 1440)}d ago`),
      articles: (n) => `${n} article${n > 1 ? 's' : ''}`, more: '+', updated: (a) => `News updated ${a}`, isNew: 'NEW',
      mktOpen: (m, t) => `${m} open · closes ${t} KST`, mktClosed: (m, t) => `${m} closed · opens ${t} KST`, mktUs: 'US market', mktKr: 'KR market', mktNote: 'Holidays not included',
      banner: (n) => `DEMO data — prices and events shown are not real (${n}). Do not use for investment decisions.`, bannerNote: 'no live connection',
      tChart: (m) => `Chart load failed: ${m}`, tSave: (m) => `Save failed: ${m}`, tAuthOff: 'Sign-in is not configured (see Firebase setup in README)',
      tLogin: (m) => `Sign-in failed: ${m}`, tFavLoad: (m) => `Could not load favorites: ${m}`, tNone: 'No results', tLogout: (m) => `Sign-out failed: ${m}`,
      confirmDel: (s) => `Remove ${s} from favorites?`, lang: 'Language',
      paperSw: 'Paper', paperSwTitle: 'Paper trading mode', pTitle: 'Paper trading', pLogin: 'Sign in to use paper trading',
      pSetupTitle: 'Starting balance', pSetupNote: 'Create a virtual account with any amount. Trade at real prices without real money.', pStart: 'Start', pReset: 'Reset',
      pResetTitle: 'Reset account', pResetWarn: 'All holdings and trades are erased and you start again with the new amount.', pCancel: 'Cancel',
      pTotal: 'Total value', pCash: 'Cash', pInvested: 'Stocks', pRealized: 'Realized P/L', pCapital: 'Starting balance', pFx: 'FX',
      pHold: 'Holdings', pTrades: 'Trades', pNoHold: 'No holdings. Search a stock above to buy.', pNoTrades: 'No trades',
      cols: { sym: 'Stock', qty: 'Qty', avg: 'Avg cost', price: 'Price', value: 'Value', pl: 'P/L' }, unit: ' sh',
      pBuy: 'Buy', pSell: 'Sell', pQty: 'Qty', pMax: 'Max', pAmount: 'Order amount', pFee: 'Fee', pTax: 'Tax', pPay: 'You pay', pGet: 'You get',
      pOrder: (sd) => (sd === 'buy' ? 'Place buy' : 'Place sell'), pOpen: 'Regular session · fills now', pClosed: (t) => `Market closed · no orders${t ? ` (opens ${t} KST)` : ''}`,
      pHave: (n, avg) => `${n} sh held · avg ${avg}`, pNone: 'None held', pAccNeed: 'No paper account yet', pGoSetup: 'Create account', pBack: '← Paper trading',
      pFxNone: 'No FX rate · orders disabled', pFail: (m) => `Paper trading error: ${m}`, pBadCap: 'Enter an amount', pResetDone: 'Account restarted',
      pDone: (t) => `${t.side === 'buy' ? 'Bought' : 'Sold'} ${t.qty} sh of ${t.name}`, pNote: 'Paper trades · fill at regular-session price · KR fee 0.015%, sell tax 0.20% · US fee 0 · KRW account (live FX)',
      presets: [[1e7, '₩10M'], [1e8, '₩100M'], [1e9, '₩1B']], won: 'KRW', stalePx: '* No live quote; valued at last fill price',
      dlgTitle: 'Notes / How it works', close: 'Close',
      dlg: ['Quotes may be delayed or wrong. Not investment advice. You are responsible for your gains and losses.', '<b>Opinion mix</b> is not a probability: 4 factor scores turned into Sell/Hold/Buy shares. <b>Verdict</b> = the box with the highest midpoint (the previous verdict is kept when the gap is under 5pt).',
        '<b>News 35%</b>: AI impact per event (-1..1) × scope weight (company 1.0 · rival 0.6 · industry 0.5 · macro 0.4) × recency × article count, shrunk when there are few events.',
        '<b>Trend 30%</b>: volatility-adjusted 1- and 3-month returns + position vs 50/200-day averages; penalty near the 52-week high when momentum fades.',
        '<b>Analysts 20%</b>: upside to mean target + average rating (3+ analysts). <b>Valuation 15%</b>: trailing PE ÷ forward PE (expected earnings growth).',
        '<b>Confidence</b> = data coverage × agreement between factors.',
        'The trend factor can be backtested with scripts/backtest.js; the news factor cannot (no historical data). No evidence it earns returns.'],

    },
  };
  // 공통 언어 설정(eunupark.com/settings, wae_lang 쿠키)을 고른 적 있으면 그것이 먼저다
  const waeLang = () => { const m = /(?:^|;\s*)wae_lang=(en|ko)(?:;|$)/.exec(document.cookie); return m ? m[1] : null; };
  const detectLang = () => {
    const w = waeLang();
    if (w) return w;
    let l = null;
    try { l = localStorage.getItem('wi.lang'); } catch { /* ignore */ }
    if (l === 'ko' || l === 'en') return l;
    return /^ko/i.test(navigator.language || '') ? 'ko' : 'en';
  };
  state.lang = detectLang();
  const L10 = () => I18N[state.lang];
  const locale = () => (state.lang === 'ko' ? 'ko-KR' : 'en-US');

  // ---------- utils ----------
  // 뉴스 등 밖에서 온 주소는 http(s) 만 링크로(javascript: 같은 주소 막기)
  const httpUrl = (u) => (/^https?:\/\//i.test(String(u ?? '').trim()) ? String(u).trim() : '#');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n, d = 2) => (n == null || isNaN(n) ? '-' : Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const signed = (n, d = 2) => (n == null || isNaN(n) ? '-' : `${n >= 0 ? '+' : '-'}${num(Math.abs(n), d)}`);
  const cap = (n) => (n == null ? '-' : n >= 1e12 ? `${(n / 1e12).toFixed(2)}T` : n >= 1e9 ? `${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : num(n, 0));
  const idOf = (s) => String(s).replace(/\W/g, '_');
  const dpOf = (cur) => (cur === 'KRW' || cur === 'JPY' ? 0 : 2);
  const isKrSym = (sym) => /\.(KS|KQ)$/.test(String(sym));
  const hueOf = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };

  async function api(path) {
    const res = await fetch(path);
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
    return j;
  }

  function toast(msg) {
    $toast.textContent = msg;
    $toast.hidden = false;
    clearTimeout(toast.t);
    toast.t = setTimeout(() => { $toast.hidden = true; }, 2600);
  }

  // ---------- time formatting ----------
  const fmtCache = {};
  const dtf = (tz, opts, loc = 'en-US') => {
    const k = loc + tz + JSON.stringify(opts);
    return (fmtCache[k] ||= new Intl.DateTimeFormat(loc, { timeZone: tz, ...opts }));
  };
  const fmtTime = (sec, tz) => dtf(tz, { hour: 'numeric', minute: '2-digit' }, locale()).format(sec * 1000);
  const fmtDate = (sec, tz) => dtf(tz, { month: 'short', day: 'numeric' }, locale()).format(sec * 1000);
  const fmtDateYear = (sec, tz) => dtf(tz, { month: 'short', year: 'numeric' }, locale()).format(sec * 1000);
  const tzAbbr = (sec, tz) => (dtf(tz, { timeZoneName: 'short' }).formatToParts(sec * 1000).find((p) => p.type === 'timeZoneName') || {}).value || '';
  function hm(sec, tz) {
    const p = dtf(tz, { hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).formatToParts(sec * 1000);
    const o = {};
    for (const x of p) o[x.type] = +x.value;
    return o;
  }

  // ---------- chart ----------
  function niceTicks(min, max, count = 5) {
    const span = max - min || Math.abs(max) * 0.01 || 1;
    const raw = span / (count - 1);
    const mag = 10 ** Math.floor(Math.log10(raw));
    const n = raw / mag;
    const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
    const out = [];
    for (let v = Math.floor(min / step) * step; v <= max + step * 0.999; v += step) out.push(+v.toFixed(10));
    return { ticks: out, step };
  }

  function chartSvg(sym, ch, mode) {
    const pts = (ch && ch.points) || [];
    if (pts.length < 2) return `<div class="empty">${L10().chartEmpty}</div>`;
    const tz = state.tzMode === 'kst' ? 'Asia/Seoul' : (ch.tz || 'America/New_York');
    const is1d = ch.range === '1D';
    const box = state.chartBox[`${sym}|${mode}`];
    const W = 560, H = box && box.w > 0 && box.h > 0 ? Math.max(110, Math.min(460, Math.round((560 * box.h) / box.w))) : (mode === 'grid' ? 250 : 190), L = Math.max(...pts.map((q) => q[1])) >= 10000 ? 46 : 34, R = is1d && ch.prevClose != null ? 54 : 8, T = 8, B = 22;
    const vals = pts.map((p) => p[1]);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    if (is1d && ch.prevClose != null) { lo = Math.min(lo, ch.prevClose); hi = Math.max(hi, ch.prevClose); }
    const { ticks, step } = niceTicks(lo, hi, 5);
    const y0 = ticks[0], y1 = ticks[ticks.length - 1];
    const Y = (v) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);

    let t0 = 0, t1 = 0, xs;
    if (is1d) {
      const s = ch.session;
      t0 = Math.min(pts[0][0], s ? s.start : pts[0][0]);
      t1 = Math.max(pts[pts.length - 1][0], s ? s.end + (isKrSym(sym) ? 0 : 4 * 3600) : pts[pts.length - 1][0]);
      xs = pts.map((p) => L + ((p[0] - t0) / (t1 - t0 || 1)) * (W - L - R));
    } else {
      xs = pts.map((_, i) => L + (i / (pts.length - 1)) * (W - L - R));
    }
    const ys = pts.map((p) => Y(p[1]));

    const inReg = (t) => !is1d || !ch.session || (t >= ch.session.start && t <= ch.session.end);
    const segs = [];
    pts.forEach((p, i) => {
      const reg = inReg(p[0]);
      let last = segs[segs.length - 1];
      if (!last || last.reg !== reg) {
        const seg = { reg, idx: [] };
        if (last) seg.idx.push(last.idx[last.idx.length - 1]);
        segs.push(seg);
        last = seg;
      }
      last.idx.push(i);
    });

    const regIdx = pts.map((p, i) => (inReg(p[0]) ? i : -1)).filter((i) => i >= 0);
    const lastReg = regIdx.length ? regIdx[regIdx.length - 1] : pts.length - 1;
    const ref = is1d && ch.prevClose != null ? ch.prevClose : pts[0][1];
    const up = pts[lastReg][1] >= ref;
    const col = up ? '#2f9e44' : '#e03131';
    const gid = `g_${idOf(sym)}`;
    const base = H - B;

    let svg = `<svg class="ch" data-sym="${esc(sym)}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(L10().chartAria(sym, ch.range))}">`;
    svg += `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".28"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>`;

    // y grid + labels
    const dec = step < 1 ? 2 : 0;
    for (const v of ticks) {
      const y = Y(v);
      svg += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#e4e4df"/><text x="0" y="${y + 3}">${num(v, dec)}</text>`;
    }
    svg += `<line x1="${L}" x2="${W - R}" y1="${base}" y2="${base}" stroke="#c8c8c2"/>`;

    // x labels
    if (is1d) {
      let n = 0;
      for (let t = Math.ceil(t0 / 3600) * 3600; t <= t1 && n < 8; t += 3600) {
        const k = hm(t, tz);
        if (k.minute !== 0 || k.hour % 2 !== 0) continue;
        const x = L + ((t - t0) / (t1 - t0)) * (W - L - R);
        svg += `<text x="${x}" y="${H - 6}" text-anchor="middle">${fmtTime(t, tz)}</text>`;
        n++;
      }
    } else {
      const longRange = ch.range === '5Y' || ch.range === 'MAX';
      for (let k = 0; k < 5; k++) {
        const i = Math.round((k * (pts.length - 1)) / 4);
        const anchor = k === 0 ? 'start' : k === 4 ? 'end' : 'middle';
        svg += `<text x="${xs[i]}" y="${H - 6}" text-anchor="${anchor}">${longRange ? fmtDateYear(pts[i][0], tz) : fmtDate(pts[i][0], tz)}</text>`;
      }
    }

    // previous close
    if (is1d && ch.prevClose != null) {
      const y = Y(ch.prevClose);
      svg += `<line x1="${L}" x2="${W - R}" y1="${y}" y2="${y}" stroke="#8a8e96" stroke-dasharray="1.5 3"/>`;
      svg += `<text x="${W - R + 4}" y="${y - 8}" font-size="8">Previous</text><text x="${W - R + 4}" y="${y + 2}" font-size="8">close</text><text x="${W - R + 4}" y="${y + 12}" font-size="8">${num(ch.prevClose, dpOf(state.data[sym] && state.data[sym].d && state.data[sym].d.currency))}</text>`;
    }

    // area + lines
    for (const seg of segs) {
      const d = seg.idx.map((i, k) => `${k ? 'L' : 'M'}${xs[i].toFixed(1)},${ys[i].toFixed(1)}`).join('');
      if (seg.reg) {
        const a = seg.idx[0], b = seg.idx[seg.idx.length - 1];
        svg += `<path d="${d}L${xs[b].toFixed(1)},${base}L${xs[a].toFixed(1)},${base}Z" fill="url(#${gid})"/>`;
        svg += `<path d="${d}" fill="none" stroke="${col}" stroke-width="1.6" stroke-linejoin="round"/>`;
      } else {
        svg += `<path d="${d}" fill="none" stroke="#c8c8c2" stroke-width="1.4" stroke-linejoin="round"/>`;
      }
    }
    svg += `<circle cx="${xs[lastReg].toFixed(1)}" cy="${ys[lastReg].toFixed(1)}" r="2.6" fill="${col}"/>`;
    // 사건 표시 (1D/5D/1M): 사건 첫 등장 시각에 점
    const evd = state.data[sym] && state.data[sym].d;
    if (evd && ['1D', '5D', '1M'].includes(ch.range)) {
      const pt0 = pts[0][0];
      const pt1 = pts[pts.length - 1][0];
      for (const e of evd.events.slice(0, 15)) {
        const ts = (e.firstSeen || e.time || 0) / 1000;
        if (!(ts >= pt0 && ts <= pt1)) continue;
        let x;
        if (is1d) x = L + ((ts - t0) / (t1 - t0 || 1)) * (W - L - R);
        else { let k = pts.findIndex((q) => q[0] >= ts); if (k < 0) k = pts.length - 1; x = xs[k]; }
        const c = e.label === '악' ? '#e03131' : e.label === '상' ? '#2f9e44' : '#8a8e96';
        svg += `<g class="evm"><circle cx="${x.toFixed(1)}" cy="${base - 5}" r="3.6" fill="${c}" stroke="#fff" stroke-width="1"/><title>${esc(e.title)}</title></g>`;
      }
    }
    svg += `<line class="xh" x1="0" x2="0" y1="${T}" y2="${base}" stroke="#8a8e96" stroke-width=".8" visibility="hidden"/><circle class="xd" r="3.2" fill="${col}" stroke="#fff" stroke-width="1.2" visibility="hidden"/>`;
    svg += '</svg><div class="tip" hidden></div>';

    state.geo[sym] = { xs, ys, pts, W, H, tz, range: ch.range, dp: dpOf(state.data[sym] && state.data[sym].d && state.data[sym].d.currency) };
    return svg;
  }

  // ---------- cells ----------
  const minsAgo = (t) => Math.max(0, Math.round((Date.now() - t) / 60000));
  function eventHtml(e) {
    const title = e.url ? `<a href="${esc(httpUrl(e.url))}" target="_blank" rel="noopener noreferrer">${esc(e.title)}</a>` : esc(e.title);
    const orig = e.origTitle ? ` title="${esc(e.origTitle)}"` : '';
    const scope = e.scope && e.scope !== 'company' ? `<span class="scope s-${esc(e.scope)}">${esc(L10().scopes[e.scope] || e.scope)}</span>` : '';
    const srcs = e.sources && e.sources.length ? e.sources : e.source ? [e.source] : [];
    const meta = [
      e.firstSeen || e.time ? L10().ago(minsAgo(e.firstSeen || e.time)) : null,
      (e.count || 1) > 1 ? L10().articles(e.count) : null,
      srcs.length ? `${srcs[0]}${srcs.length > 1 ? ` ${L10().more}${srcs.length - 1}` : ''}` : null,
    ].filter(Boolean).join(' · ');
    const imp = Math.round(Math.min(1, Math.abs(e.score || 0)) * 100);
    return `<article class="ev" tabindex="0"><h3${orig}>${scope}${title}</h3><p>${esc(e.desc)}</p><small class="meta">${esc(meta)}</small><span class="badge b-${e.label}" title="${esc(L10().badgeWord[e.label])} · ${L10().score} ${e.score}">${L10().badge[e.label]}</span><i class="imp b-${e.label}" style="--w:${imp}%" title="${imp}%"></i></article>`;
  }

  function eventsHtml(d, mode) {
    const slots = mode === 'detail' ? 5 : 4;
    const pad = (n) => '<div class="ev ph" aria-hidden="true"></div>'.repeat(Math.max(0, slots - n));
    if (!d.events.length && mode !== 'detail') return `<article class="ev empty">${L10().noEvents}</article>`;
    if (mode !== 'detail') { const top = d.events.slice(0, 4); return top.map(eventHtml).join('') + pad(top.length); }
    let evs = state.evFilter === 'all' ? d.events : d.events.filter((e) => (e.scope || 'company') === state.evFilter);
    if (state.evSort === 'recent') evs = [...evs].sort((a, b) => (b.firstSeen || b.time || 0) - (a.firstSeen || a.time || 0));
    const scopes = ['all', 'company', 'competitor', 'industry', 'macro'].filter((k) => k === 'all' || d.events.some((e) => (e.scope || 'company') === k));
    const chips = scopes.map((k) => `<button data-evf="${k}" class="${state.evFilter === k ? 'on' : ''}">${k === 'all' ? L10().all : L10().scopes[k]} ${k === 'all' ? d.events.length : d.events.filter((e) => (e.scope || 'company') === k).length}</button>`).join('');
    const sort = `<button data-evs="${state.evSort === 'impact' ? 'recent' : 'impact'}" class="sort">${state.evSort === 'impact' ? L10().sortImpact : L10().sortRecent} ⇅</button>`;
    const pages = Math.max(1, Math.ceil(evs.length / 5));
    state.evPage = Math.min(Math.max(0, state.evPage), pages - 1);
    const pageEvs = evs.slice(state.evPage * 5, state.evPage * 5 + 5);
    const list = pageEvs.length ? pageEvs.map(eventHtml).join('') + pad(pageEvs.length) : `<article class="ev empty">${L10().noEvents}</article>`;
    const pager = pages > 1
      ? `<div class="evpager"><button data-evp="-1" ${state.evPage === 0 ? 'disabled' : ''} aria-label="prev">←</button><span>${state.evPage + 1} / ${pages}</span><button data-evp="1" ${state.evPage >= pages - 1 ? 'disabled' : ''} aria-label="next">→</button></div>`
      : '';
    return `<div class="evctl"><div class="pillgroup">${chips}</div>${sort}</div><div class="evlist">${list}</div>${pager}`;
  }

  function statsHtml(s, dp = 2) {
    const L = L10().stat;
    const r = (k, v) => `<div class="r"><dt>${k}</dt><dd>${v}</dd></div>`;
    return `<div class="stats">
      <dl>${r(L.open, num(s.open, dp))}${r(L.high, num(s.high, dp))}${r(L.low, num(s.low, dp))}</dl>
      <dl>${r(L.cap, cap(s.cap))}${r(L.pe, num(s.pe))}${r(L.hi52, num(s.hi52, dp))}${r(L.lo52, num(s.lo52, dp))}</dl>
      <dl>${r(L.div, s.dividend != null ? `${num(s.dividend)}%` : '-')}${r(L.divAmt, s.divAmt != null ? num(s.divAmt, dp) : '-')}</dl>
    </div>`;
  }

  function metaLine(d) {
    const tz = d.tz || 'America/New_York';
    const t = d.lastTs;
    const when = `${fmtDate(t, tz)}, ${fmtTime(t, tz)} ${tzAbbr(t, tz)}`;
    if (d.marketState === 'REGULAR') return `${L10().open} • ${when}`;
    if (d.marketState === 'POST') return `${L10().post} • ${when}`;
    return `${L10().closed}: ${when}`;
  }

  function quoteHtml(sym, d, mode) {
    const rng = state.range[sym] || '1D';
    const ch = rng === '1D' ? d.chart : state.charts[`${sym}|${rng}`];
    const dir = d.change >= 0 ? 'up' : 'down';
    const ah = d.afterHours;
    const hue = hueOf(sym);
    const keys = mode === 'grid' ? ['1D', '5D', '1M', '6M', '1Y', '5Y'] : RANGE_KEYS;
    const tabs = keys.map((k) => `<button data-range="${k}" class="${k === rng ? 'on' : ''}">${k}</button>`).join('')
      + (mode === 'grid' || isKrSym(sym) ? '' : `<button data-tz class="tzbtn" title="ET / KST">${state.tzMode === 'kst' ? 'KST' : 'ET'}</button>`);
    // 1D 가 아니면 선택 기간 등락 표시
    let chg = d.change;
    let pct = d.changePct;
    let lbl = L10().today;
    if (rng !== '1D' && ch && ch.points && ch.points.length > 1) {
      const first = ch.points[0][1];
      chg = d.price - first;
      pct = (chg / first) * 100;
      lbl = rng;
    }
    const cdir = chg >= 0 ? 'up' : 'down';
    const head = mode === 'grid' ? '' : `<div class="q-head">
        <div class="avatar">${esc(sym.slice(0, 1))}</div>
        <div><div class="q-name">${esc(d.name)}</div><div class="q-sub">${esc(d.exchange ? `${d.exchange}: ` : '')}${esc(sym)}</div></div>
      </div>`;
    return `<div class="card quote ${cdir}">
      ${head}
      <div class="q-price">
        <span class="p">${num(d.price, dpOf(d.currency))}</span><span class="cur">${esc(d.currency)}</span>
        <span class="chip">${chg >= 0 ? '↑' : '↓'} ${num(Math.abs(pct))}%</span>
        <span class="q-abs txt ${cdir}">${signed(chg, dpOf(d.currency))} ${esc(lbl)}</span>
      </div>
      <div class="q-meta">${esc(metaLine(d))} • <button class="link" data-disc>${L10().disclaimer}</button></div>
      ${ah ? `<div class="q-meta">${L10().ah} ${num(ah.price, dpOf(d.currency))} <span class="txt ${ah.change >= 0 ? 'up' : 'down'}">${signed(ah.change, dpOf(d.currency))} (${num(Math.abs(ah.pct))}%)</span></div>` : ''}
      <div class="tabs">${tabs}</div>
      <div class="chart" data-chart>${ch ? chartSvg(sym, ch, mode) : `<div class="empty">${L10().loading}</div>`}</div>
      ${statsHtml(d.stats, dpOf(d.currency))}
    </div>`;
  }

  function trNote(d) {
    if (d.digest && d.digest.ok) return ` ${L10().aiOk}`;
    let out = '';
    if (d.digest && !d.digest.ok) out += ` ${L10().aiOff(d.digest.error)}`;
    if (state.lang === 'ko' && d.translate) out += ` ${d.translate.ok ? L10().trOk : L10().trFail}`;
    return out;
  }

  function signalHtml(d, mode) {
    const s = d.signal;
    const tile = (k, label) => `<div class="tile ${k} ${s.verdict === k ? 'top' : ''}">${s.verdict === k ? `<i class="flag">${L10().verdict}</i>` : ''}<b>${label}</b><span>${s[k].lo}~${s[k].hi}%</span></div>`;
    const fac = (s.factors || []).map((f) => {
      const w = Math.round(Math.min(1, Math.abs(f.value)) * 50);
      return `<div class="fac"><span>${esc(L10().factorNames[f.key] || f.key)} <small>${Math.round(f.weight * 100)}%</small></span><div class="bar"><i class="${f.value >= 0 ? 'pos' : 'neg'}" style="width:${w}%"></i></div><b class="${f.value >= 0 ? 'txt up' : 'txt down'}">${f.value >= 0 ? '+' : ''}${f.value.toFixed(2)}</b></div>`;
    }).join('');
    const head = `<div class="sig-head"><span>${L10().shares}</span>${s.confidence ? `<span class="conf c-${s.confidence}">${L10().conf[s.confidence]}</span>` : ''}</div>`;
    const tiles = `<div class="tiles">${tile('sell', L10().sell)}${tile('hold', L10().hold)}${tile('buy', L10().buy)}</div>`;
    if (mode !== 'detail') return `<div class="card signal">${head}${tiles}</div>`;
    return `<div class="card signal wide">
      <div class="sig-a">${head}${tiles}</div>
      <div class="sig-b">${fac ? `<div class="factors">${fac}</div>` : ''}${s.held ? `<p class="held">${L10().held}</p>` : ''}</div>
      <div class="sig-c"><ul class="why">${s.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        <p class="note">${L10().note}${trNote(d)} <button class="link" data-disc style="text-decoration:underline">${L10().how}</button></p></div>
    </div>`;
  }

  function cellHtml(sym, mode) {
    const st = state.data[sym];
    const fav = state.favs.includes(sym);
    const ex = st && st.d && st.d.exchange ? `${st.d.exchange}: ` : '';
    const label = isKrSym(sym) && st && st.d && st.d.code ? `${esc(ex)}${esc(st.d.name)} <small class="code">${esc(st.d.code)}</small>` : `${esc(ex)}${esc(sym)}`;
    const pill = `<div class="pill-row"><div class="pill">
      ${mode === 'grid' ? `<button class="sym" data-open="${esc(sym)}">${label}</button>` : `<span class="sym">${label}</span>`}
      <button class="heart ${fav ? 'on' : ''}" data-fav="${esc(sym)}" aria-label="${L10().fav}" aria-pressed="${fav}"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg></button>
      ${state.edit && mode === 'grid' ? `<button class="del" data-del="${esc(sym)}" aria-label="${L10().del}">×</button>` : ''}
    </div></div>`;

    let body;
    let sum = '';
    if (!st || st.status === 'loading') body = skeletonHtml();
    else if (st.status === 'err') body = `<div class="error" style="grid-column:1/-1">${esc(sym)}: ${esc(st.err)}<br><button data-retry="${esc(sym)}">${L10().retry}</button></div>`;
    else {
      const d = st.d;
      const vk = d.signal ? d.signal.verdict : null;
      sum = !vk
        ? `<div class="sumline"><small class="busy">${L10().newsBusy}</small></div>`
        : `<div class="sumline"><b class="v v-${vk}">${L10()[vk]}</b>${d.signal.confidence ? `<span>${L10().conf[d.signal.confidence]}</span>` : ''}${d.headline ? `<span class="hl">${esc(d.headline)}</span>` : ''}${d.pending || d.stale ? `<small class="busy">${L10().newsBusy}</small>` : d.newsUpdatedAt ? `<small>${esc(L10().updated(L10().ago(minsAgo(d.newsUpdatedAt))))}</small>` : ''}</div>`;
      const evs = d.signal ? eventsHtml(d, mode) : '<div class="sk sk-ev"></div>'.repeat(mode === 'detail' ? 5 : 4);
      const sig = d.signal ? signalHtml(d, mode) : '<div class="sk sk-sig"></div>';
      body = mode === 'detail'
        ? `<div class="events">${evs}</div><div class="side">${quoteHtml(sym, d, mode)}</div><div class="sigrow">${route().view === 'porder' ? orderHtml(sym, d) : sig}</div>`
        : `<div class="events">${evs}</div><div class="side">${quoteHtml(sym, d, mode)}${sig}</div>`;
    }
    const drag = state.edit && mode === 'grid' ? ' draggable="true"' : '';
    return `<section class="cell ${mode === 'grid' ? 'grid-mode' : 'detail-mode'}${drag ? ' dragging-ok' : ''}" data-sym="${esc(sym)}" data-mode="${mode}"${drag}><div class="chead">${pill}${sum}</div><div class="body">${body}</div></section>`;
  }

  function skeletonHtml() {
    const ev = '<div class="sk sk-ev"></div>'.repeat(4);
    return `<div class="events">${ev}</div><div class="side"><div class="sk sk-quote"></div><div class="sk sk-sig"></div></div>`;
  }

  function refreshCell(sym) {
    const qf = document.activeElement && document.activeElement.id === 'oqty';
    document.querySelectorAll(`.cell[data-sym="${CSS.escape(sym)}"]`).forEach((el) => {
      const mode = el.dataset.mode;
      const tmp = document.createElement('div');
      tmp.innerHTML = cellHtml(sym, mode);
      el.replaceWith(tmp.firstElementChild);
    });
    if (qf) { const q = document.getElementById('oqty'); if (q) { q.focus(); q.select(); } }
    updateBanner();
    scheduleFit();
  }

  // ---------- 한 화면 맞춤: 앱 높이 고정 + 차트를 칸 크기에 맞춰 다시 그림 ----------
  const canFit = () => window.innerWidth > 1000 && window.innerHeight >= 640;
  let fitTimer = 0;
  function scheduleFit() { cancelAnimationFrame(fitTimer); fitTimer = requestAnimationFrame(fitLayout); }
  // 검색창↔카드 간격과 카드↔바닥 간격을 같게(--gap-v)
  const gapV = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gap-v')) || 16;
  function fitLayout() {
    const fit = canFit();
    document.body.classList.toggle('fit', fit);
    if (fit) {
      const top = $app.getBoundingClientRect().top + window.scrollY;
      document.documentElement.style.setProperty('--app-h', `${Math.max(400, window.innerHeight - top - gapV())}px`);
    }
    document.querySelectorAll('.cell .chart[data-chart]').forEach((el) => {
      const cell = el.closest('.cell');
      if (!cell || !el.querySelector('svg')) return;
      const sym = cell.dataset.sym;
      const mode = cell.dataset.mode;
      const w = el.clientWidth;
      const h = fit ? el.clientHeight : 0;
      const key = `${sym}|${mode}`;
      const prev = state.chartBox[key];
      const want = h > 40 ? { w, h } : null;
      if (!want && !prev) return;
      if (want && prev && Math.abs(prev.h / prev.w - want.h / want.w) < 0.02) return;
      if (want) state.chartBox[key] = want; else delete state.chartBox[key];
      const d = state.data[sym] && state.data[sym].d;
      if (!d) return;
      const rng = state.range[sym] || '1D';
      const ch = rng === '1D' ? d.chart : state.charts[`${sym}|${rng}`];
      if (ch) el.innerHTML = chartSvg(sym, ch, mode);
    });
  }
  window.addEventListener('resize', () => { clearTimeout(fitLayout.t); fitLayout.t = setTimeout(fitLayout, 120); });

  function updateBanner() {
    const demo = Object.values(state.data).find((s) => s && s.d && s.d.source === 'demo');
    if (demo) {
      $banner.hidden = false;
      $banner.textContent = L10().banner(demo.d.note || L10().bannerNote);
      return;
    }
    // AI 요약 실패 + (한국어인데 번역도 실패) → 이유 표시
    const bad = Object.values(state.data).find((s) => s && s.d && s.d.events.length && s.d.digest && !s.d.digest.ok
      && (state.lang !== 'ko' || !(s.d.translate && s.d.translate.ok)));
    if (bad) {
      const d = bad.d;
      $banner.hidden = false;
      $banner.textContent = L10().aiBanner(d.digest.error, d.translate && d.translate.error);
      return;
    }
    $banner.hidden = true;
  }

  // ---------- data ----------
  // 마지막 결과를 브라우저에 저장 → 재방문 때 즉시 표시
  const ckey = (sym) => `wi.c.${state.lang}.${sym}`;
  const cacheGet = (sym) => { try { const v = JSON.parse(localStorage.getItem(ckey(sym))); return v && v.d && Date.now() - v.t < 3 * 86400e3 ? v.d : null; } catch { return null; } };
  const cacheSet = (sym, d) => { try { localStorage.setItem(ckey(sym), JSON.stringify({ t: Date.now(), d })); } catch { /* 용량 초과 등 무시 */ } };
  const retries = {};

  async function load(sym, force) {
    const cur = state.data[sym];
    if (!force && cur && cur.status === 'ok' && !cur.cached && Date.now() - cur.t < STALE_MS) return;
    if (!cur || cur.status !== 'ok') {
      const c = cacheGet(sym);
      state.data[sym] = c ? { status: 'ok', d: c, t: 0, cached: true } : { status: 'loading' };
      refreshCell(sym);
    }
    const lang = state.lang;
    let full = false;
    // 1) 시세 먼저 (빠름)
    api(`/api/quote?symbol=${encodeURIComponent(sym)}&lang=${lang}`).then((q) => {
      if (full || q.lang !== state.lang) return;
      const prev = state.data[sym];
      const d = prev && prev.status === 'ok' && prev.d && prev.d.signal
        ? { ...prev.d, price: q.price, prevClose: q.prevClose, change: q.change, changePct: q.changePct, chart: q.chart, stats: q.stats, afterHours: q.afterHours, marketState: q.marketState, lastTs: q.lastTs }
        : q;
      state.data[sym] = { status: 'ok', d, t: Date.now(), cached: !!(prev && prev.cached), partial: !d.signal };
      refreshCell(sym);
    }).catch(() => { /* 전체 응답에서 처리 */ });
    // 2) 뉴스·판정
    try {
      const d = await api(`/api/stock?symbol=${encodeURIComponent(sym)}&lang=${lang}`);
      if (d.lang !== state.lang) return; // 로딩 중 언어가 바뀐 경우 폐기
      full = true;
      state.data[sym] = { status: 'ok', d, t: Date.now() };
      if (!d.pending && d.source !== 'demo') cacheSet(sym, d);
      if ((d.pending || d.stale) && (retries[sym] || 0) < 3) {
        const n = retries[sym] || 0;
        retries[sym] = n + 1;
        setTimeout(() => load(sym, true), [8000, 12000, 20000][n]);
      } else if (!d.pending && !d.stale) retries[sym] = 0;
    } catch (e) {
      const now = state.data[sym];
      if (now && now.status === 'ok') { refreshCell(sym); return; } // 실패 시 기존(캐시·시세) 유지
      state.data[sym] = { status: 'err', err: e.message };
    }
    refreshCell(sym);
  }

  async function setRange(sym, key) {
    state.range[sym] = key;
    if (key !== '1D' && !state.charts[`${sym}|${key}`]) {
      try { state.charts[`${sym}|${key}`] = await api(`/api/chart?symbol=${encodeURIComponent(sym)}&range=${encodeURIComponent(key)}`); }
      catch (e) { toast(L10().tChart(e.message)); state.range[sym] = '1D'; }
    }
    refreshCell(sym);
  }

  // ---------- auth / favorites ----------
  const A = () => window.WIAuth;

  async function persistFavs(next, prev) {
    try { await A().saveFavs(next); }
    catch (e) { state.favs = prev; toast(L10().tSave(e.message)); render(); }
  }

  function toggleFav(sym) {
    if (!state.user) {
      if (!state.authEnabled) { toast(L10().tAuthOff); return; }
      state.pendingFav = sym;
      try { sessionStorage.setItem('wi.pendingFav', sym); } catch { /* ignore */ } // 리다이렉트 로그인 후에도 유지
      signIn();
      return;
    }
    const prev = state.favs;
    state.favs = prev.includes(sym) ? prev.filter((x) => x !== sym) : [...prev, sym];
    render();
    persistFavs(state.favs, prev);
  }

  async function signIn() {
    try { await A().signIn(); }
    catch (e) {
      state.pendingFav = null;
      try { sessionStorage.removeItem('wi.pendingFav'); } catch { /* ignore */ }
      if (e && /popup-closed|cancelled-popup/.test(e.code || '')) return;
      toast(L10().tLogin(e.code || e.message));
    }
  }

  async function onAuth(detail) {
    const user = detail && detail.user;
    if ((user && user.uid) !== (state.user && state.user.uid)) state.paper = null;
    state.authEnabled = !!(detail && detail.enabled);
    state.user = user || null;
    if (user) {
      try { state.favs = await A().loadFavs(); }
      catch (e) { state.favs = []; toast(L10().tFavLoad(e.message)); }
      let saved = null;
      try { saved = sessionStorage.getItem('wi.pendingFav'); sessionStorage.removeItem('wi.pendingFav'); } catch { /* ignore */ }
      if (state.pendingFav || saved) {
        const s = state.pendingFav || saved;
        state.pendingFav = null;
        if (!state.favs.includes(s)) {
          const prev = state.favs;
          state.favs = [...prev, s];
          persistFavs(state.favs, prev);
        }
      }
    } else {
      state.favs = [];
      state.edit = false;
    }
    state.authReady = true;
    renderAuth();
    render();
  }

  // 공통 셸(wae/wae-shell.js): 오른쪽 위 프로필 + 로그인 게이트. 로그인 전에는 서비스를 쓸 수 없다.
  let shell = null, gate = null, profileUi = null;
  import('./wae/wae-shell.js').then((m) => {
    shell = m;
    gate = m.createGate({ name: 'Invest', onLogin: () => { if (!state.authEnabled) { toast(L10().tAuthOff); return; } signIn(); } });
    renderAuth();
  }).catch((e) => console.error('wae-shell', e));
  function renderAuth() {
    if (!shell) return;
    profileUi?.destroy(); profileUi = null;
    $auth.innerHTML = '';
    if (!state.authReady) { gate.loading(); return; }
    // Firebase 를 못 쓰는 환경(설정 없음·로드 실패)은 게이트 없이 둔다(서버 장애를 로그아웃으로 보지 않음)
    if (!state.user) { if (state.authEnabled) gate.login(); else gate.hide(); return; }
    gate.hide();
    profileUi = shell.mountProfile($auth, {
      user: { name: state.user.name || state.user.email, picture: state.user.photo },
      onSignOut: () => A().signOut().catch((err) => toast(L10().tLogout(err.message))),
    });
  }

  window.addEventListener('wi-auth', (e) => onAuth(e.detail));
  window.addEventListener('wi-auth-error', (e) => toast(L10().tLogin(e.detail)));
  if (window.WIAuthLast) onAuth(window.WIAuthLast);
  // auth.js 가 로드되지 않으면(차단/오프라인) 로그아웃 상태로 진행
  setTimeout(() => { if (!state.authReady) onAuth({ user: null, enabled: false }); }, 4000);

  // ---------- language ----------
  function applyStatic() {
    document.documentElement.lang = state.lang;
    $q.placeholder = L10().placeholder;
    $q.setAttribute('aria-label', L10().searchAria);
    $hero.querySelector('p').textContent = L10().hero;
    document.querySelector('.logo').setAttribute('aria-label', L10().logoAria);
    renderToggles();
  }

  function renderToggles() {
    const v = route().view;
    const issuesOn = v === 'issues' || v === 'issue';
    document.getElementById('modeBox').innerHTML = `<button data-mode="fav" class="${issuesOn ? '' : 'on'}" title="${L10().modeFav}" aria-label="${L10().modeFav}"><svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg></button><button data-mode="issues" class="q ${issuesOn ? 'on' : ''}" title="${L10().modeIssues}" aria-label="${L10().modeIssues}">?</button>`;
    const paperOn = v === 'paper' || v === 'porder';
    const pb = document.getElementById('paperBox');
    if (pb) {
      pb.className = `psw ${paperOn ? 'on' : ''}`;
      pb.setAttribute('aria-checked', String(paperOn));
      pb.title = L10().paperSwTitle;
      pb.innerHTML = `<span>${L10().paperSw}</span><i class="trk"></i>`;
    }
    document.body.classList.toggle('paper-mode', paperOn);
    document.getElementById('mktBox').innerHTML = ['US', 'KR', 'MIX'].map((k) => `<button data-mkt="${k}" class="${state.mkt === k ? 'on' : ''}" title="${k === 'MIX' ? L10().mktAll : k}">${k}</button>`).join('');
  }

  window.addEventListener('wae:prefs', () => { const w = waeLang(); if (w) setLang(w); });

  function setLang(l) {
    if (l === state.lang) return;
    state.lang = l;
    try { localStorage.setItem('wi.lang', l); } catch { /* ignore */ }
    state.data = {}; // 뉴스/문구가 언어별이라 다시 로드
    hideSug();
    sugItems = [];
    applyStatic();
    renderAuth();
    render();
  }

  // ---------- views ----------
  function route() {
    const pp = location.hash.match(/^#\/paper(?:\/s\/([^/]+))?/);
    if (pp) return pp[1] ? { view: 'porder', sym: decodeURIComponent(pp[1]).toUpperCase() } : { view: 'paper' };
    const m = location.hash.match(/^#\/s\/([^/]+)/);
    if (m) return { view: 'detail', sym: decodeURIComponent(m[1]).toUpperCase() };
    const i = location.hash.match(/^#\/issues(?:\/([^/]+))?/);
    if (i) return { view: i[1] ? 'issue' : 'issues', id: i[1] ? decodeURIComponent(i[1]) : null };
    return { view: 'grid' };
  }
  const isKrS = (sym) => /\.(KS|KQ)$/.test(sym);
  const mktOk = (sym) => state.mkt === 'MIX' || (state.mkt === 'KR' ? isKrS(sym) : !isKrS(sym));

  function render() {
    const r = route();
    document.getElementById('editBtn')?.remove();
    const empty = r.view === 'grid' && state.authReady && state.favs.length === 0;
    $hero.hidden = !empty;
    document.body.classList.toggle('empty-mode', empty);
    $hint.hidden = true;

    let syms = [];
    if (r.view === 'detail' || r.view === 'porder') {
      if (state.lastDetail !== r.sym) { state.evFilter = 'all'; state.evPage = 0; state.lastDetail = r.sym; state.oqty = 1; }
      syms = [r.sym];
      const back = r.view === 'porder' ? `<a class="back" href="#/paper">${L10().pBack}</a>` : `<a class="back" href="#/">${L10().back}</a>`;
      $app.innerHTML = `<div class="detail-wrap">${back}${cellHtml(r.sym, 'detail')}</div>`;
      if (r.view === 'porder') loadPaper();
    } else if (r.view === 'paper') {
      $hero.hidden = true; document.body.classList.remove('empty-mode');
      renderPaper();
    } else if (r.view === 'issues' || r.view === 'issue') {
      $hero.hidden = true; $hint.hidden = true; document.body.classList.remove('empty-mode');
      renderIssues(r);
    } else if (!state.favs.length) {
      $app.innerHTML = '';
    } else if (!state.favs.some(mktOk)) {
      $app.innerHTML = `<div class="loading" style="max-width:520px;margin:30px auto">${L10().noFavMkt}</div>`;
    } else {
      const all = state.favs.filter(mktOk);
      const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
      state.page = Math.min(Math.max(1, state.page), pages);
      syms = all.slice((state.page - 1) * PER_PAGE, state.page * PER_PAGE);
      const pager = pages > 1
        ? `<nav class="pager" aria-label="${L10().pages}"><button data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>←</button>${Array.from({ length: pages }, (_, i) => `<button class="pg ${i + 1 === state.page ? 'on' : ''}" data-page="${i + 1}">${i + 1}</button>`).join('')}<button data-page="${state.page + 1}" ${state.page === pages ? 'disabled' : ''}>→</button></nav>`
        : '';
      $app.innerHTML = `<div class="grid ${syms.length === 1 ? 'one' : ''} ${syms.length > 2 ? 'rows2' : 'rows1'}">${syms.map((s) => cellHtml(s, 'grid')).join('')}</div>${pager}`;
      const b = document.createElement('button');
      b.id = 'editBtn';
      b.className = `edit-btn ${state.edit ? 'on' : ''}`;
      b.textContent = state.edit ? 'DONE' : 'EDIT';
      document.body.appendChild(b);
    }
    renderToggles();
    updateBanner();
    scheduleFit();
    syms.forEach((s) => load(s));
  }

  // ---------- 모의투자 ----------
  const krw = (n) => (state.lang === 'ko' ? `${num(n, 0)}원` : `₩${num(n, 0)}`);
  const sKrw = (n) => `${n >= 0 ? '+' : '-'}${krw(Math.abs(n))}`;
  const sPct = (n) => `${Math.abs(n) < 0.005 ? '' : n >= 0 ? '+' : '-'}${num(Math.abs(n))}%`;
  const updown = (n) => (n >= 0 ? 'up' : 'down');
  const kstDT = (ms) => dtf('Asia/Seoul', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, locale()).format(ms);

  async function paperApi(method, body) {
    if (!state.user || !A() || !A().idToken) throw new Error(L10().pLogin);
    const tok = await A().idToken();
    const res = await fetch(`/api/paper?lang=${state.lang}`, {
      method,
      headers: { Authorization: `Bearer ${tok}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error || `HTTP ${res.status}`);
    return j;
  }

  function afterPaper() {
    const r = route();
    if (r.view === 'paper') renderPaper();
    else if (r.view === 'porder') refreshCell(r.sym);
  }

  async function loadPaper(force) {
    if (!state.user || state.paperBusy) return;
    const cur = state.paper;
    if (!force && cur && (cur.status === 'ok' ? Date.now() - cur.t < 30000 : cur.status === 'err')) return;
    state.paperBusy = true;
    if (!cur || cur.status !== 'ok') state.paper = { status: 'loading' };
    try {
      state.paper = { status: 'ok', d: await paperApi('GET'), t: Date.now() };
    } catch (e) {
      state.paper = cur && cur.status === 'ok' ? cur : { status: 'err', err: e.message };
    }
    state.paperBusy = false;
    afterPaper();
  }

  function setupHtml(reset) {
    const L = L10();
    return `<h3>${reset ? L.pResetTitle : L.pSetupTitle}</h3><p>${reset ? L.pResetWarn : L.pSetupNote}</p>
      <div class="pillgroup">${L.presets.map(([v, lb]) => `<button data-pcap="${v}">${lb}</button>`).join('')}</div>
      <div class="o-row pf-in"><input class="pcap" type="text" inputmode="numeric" placeholder="10,000,000" maxlength="20" aria-label="${L.pCapital}"><span>${L.won}</span></div>
      <div class="o-row pf-go">${reset ? `<button class="btn" data-pcancel>${L.pCancel}</button>` : ''}<button class="btn primary" data-pstart>${reset ? L.pReset : L.pStart}</button></div>
      <p class="note">${krw(1e4)} ~ ${krw(1e11)}</p>`;
  }

  async function startPaper(btn) {
    const box = btn.closest('.pf-setup');
    const v = Number(String(box.querySelector('.pcap').value).replace(/[^\d]/g, ''));
    if (!v) { toast(L10().pBadCap); return; }
    btn.disabled = true;
    try {
      const r = await paperApi('POST', { action: 'reset', capital: v });
      state.paper = { status: 'ok', d: r.portfolio, t: Date.now() };
      state.tpage = 1;
      if ($dlg.open) { $dlg.close(); toast(L10().pResetDone); }
      afterPaper();
    } catch (e) { toast(L10().pFail(e.message)); btn.disabled = false; }
  }

  function renderPaper() {
    const L = L10();
    if (!state.authReady) { $app.innerHTML = `<div class="loading">${L.loading}</div>`; return; }
    if (!state.user) { $app.innerHTML = `<div class="card pf-gate"><h3>${L.pTitle}</h3><p>${L.pLogin}</p><button class="btn primary" data-signin>${L.signin}</button></div>`; return; }
    const P = state.paper;
    if (!P || P.status === 'loading') { $app.innerHTML = `<div class="loading">${L.loading}</div>`; if (!P) loadPaper(); return; }
    if (P.status === 'err') { $app.innerHTML = `<div class="error">${esc(L.pFail(P.err))}<br><button data-preload>${L.retry}</button></div>`; return; }
    const pf = P.d;
    if (!pf.exists) { $app.innerHTML = `<div class="card pf-gate pf-setup">${setupHtml(false)}</div>`; return; }
    const C = L.cols;
    const rows = pf.positions.map((p) => `<tr data-popen="${esc(p.symbol)}" tabindex="0">
        <td><b>${esc(p.name)}</b><small>${esc(p.symbol)}</small></td><td>${num(p.qty, 0)}</td><td>${num(p.avgLocal, dpOf(p.currency))}</td>
        <td>${num(p.price, dpOf(p.currency))}${p.stale ? '*' : ''}</td><td>${krw(p.value)}</td>
        <td class="txt ${updown(p.pl)}">${sKrw(p.pl)}<small class="txt ${updown(p.pl)}">${sPct(p.plPct)}</small></td></tr>`).join('');
    const hold = rows
      ? `<div class="pf-tw"><table class="pf-table"><thead><tr><th>${C.sym}</th><th>${C.qty}</th><th>${C.avg}</th><th>${C.price}</th><th>${C.value}</th><th>${C.pl}</th></tr></thead><tbody>${rows}</tbody></table></div>${pf.positions.some((p) => p.stale) ? `<p class="note">${L.stalePx}</p>` : ''}`
      : `<div class="pf-empty">${L.pNoHold}</div>`;
    const TP = 6;
    const tps = Math.max(1, Math.ceil(pf.trades.length / TP));
    state.tpage = Math.min(Math.max(1, state.tpage), tps);
    const trs = pf.trades.slice((state.tpage - 1) * TP, state.tpage * TP).map((t) => `<li>
        <span class="tside s-${t.side}">${t.side === 'buy' ? L.pBuy : L.pSell}</span>
        <div class="tl-m"><b>${esc(t.name)}</b><small>${num(t.qty, 0)}${L.unit} @ ${num(t.price, dpOf(t.currency))} ${esc(t.currency)} · ${esc(kstDT(t.t))} KST</small></div>
        <div class="tl-a"><b>${krw(t.total)}</b>${t.realized != null ? `<small class="txt ${updown(t.realized)}">${sKrw(t.realized)}</small>` : ''}</div></li>`).join('');
    const tpager = tps > 1 ? `<nav class="pager"><button data-tpage="${state.tpage - 1}" ${state.tpage === 1 ? 'disabled' : ''}>←</button><b>${state.tpage} / ${tps}</b><button data-tpage="${state.tpage + 1}" ${state.tpage === tps ? 'disabled' : ''}>→</button></nav>` : '';
    const fx = pf.fx ? `${num(pf.fx.rate)} <small>USD/KRW</small>` : '-';
    $app.innerHTML = `<div class="pf">
      <div class="card pf-sum">
        <div class="pf-total"><small>${L.pTotal}</small><div><b>${krw(pf.total)}</b><span class="chip ${updown(pf.pl)}">${sPct(pf.plPct)}</span><span class="txt ${updown(pf.pl)}">${sKrw(pf.pl)}</span></div></div>
        <dl class="pf-kv">
          <div><dt>${L.pCash}</dt><dd>${krw(pf.cash)}</dd></div>
          <div><dt>${L.pInvested}</dt><dd>${krw(pf.invested)}</dd></div>
          <div><dt>${L.pRealized}</dt><dd class="txt ${updown(pf.realized)}">${sKrw(pf.realized)}</dd></div>
          <div><dt>${L.pCapital}</dt><dd>${krw(pf.capital)}</dd></div>
          <div><dt>${L.pFx}</dt><dd>${fx}</dd></div>
        </dl>
        <button class="btn" data-preset>${L.pReset}</button>
      </div>
      <div class="pf-body">
        <section class="card pf-hold"><h4>${L.pHold} <small>${pf.positions.length}</small></h4>${hold}</section>
        <section class="card pf-trades"><h4>${L.pTrades} <small>${pf.trades.length}</small></h4>${trs ? `<ul class="tlist">${trs}</ul>` : `<div class="pf-empty">${L.pNoTrades}</div>`}${tpager}</section>
      </div>
      <p class="note pf-note">${L.pNote}</p>
    </div>`;
    scheduleFit();
  }

  // 주문 금액: 서버(lib/paper.js costOf)와 같은 식
  function pcost(side, price, qty, rate, kr, f) {
    const gross = Math.round(price * qty * rate);
    const fee = Math.round(gross * (kr ? f.krCommission : f.usCommission));
    const tax = kr && side === 'sell' ? Math.round(gross * f.krSellTax) : 0;
    return { gross, fee, tax, total: side === 'buy' ? gross + fee : gross - fee - tax };
  }
  function orderCtx(sym) {
    const st = state.data[sym];
    const P = state.paper;
    if (!st || !st.d || !P || P.status !== 'ok' || !P.d.exists) return null;
    const d = st.d;
    const pf = P.d;
    const kr = d.currency === 'KRW';
    const rate = kr ? 1 : d.currency === 'USD' && pf.fx ? pf.fx.rate : null;
    return { d, pf, kr, rate, pos: pf.positions.find((p) => p.symbol === sym) || null };
  }
  function maxQty(sym) {
    const c = orderCtx(sym);
    if (!c || !c.rate) return 0;
    if (state.oside === 'sell') return c.pos ? c.pos.qty : 0;
    const per = c.d.price * c.rate * (1 + (c.kr ? c.pf.fees.krCommission : c.pf.fees.usCommission));
    let n = Math.floor(c.pf.cash / per);
    while (n > 0 && pcost('buy', c.d.price, n, c.rate, c.kr, c.pf.fees).total > c.pf.cash) n--;
    return n;
  }
  function previewHtml(sym) {
    const L = L10();
    const c = orderCtx(sym);
    if (!c) return '';
    if (!c.rate) return `<dt>${L.pFxNone}</dt><dd></dd>`;
    const x = pcost(state.oside, c.d.price, state.oqty, c.rate, c.kr, c.pf.fees);
    return `<dt>${L.pAmount}</dt><dd>${num(c.d.price * state.oqty, dpOf(c.d.currency))} ${esc(c.d.currency)}</dd>
      ${c.kr ? '' : `<dt>${L.pFx}</dt><dd>× ${num(c.rate)}</dd>`}
      <dt>${L.pFee}</dt><dd>${krw(x.fee)}</dd>
      ${state.oside === 'sell' && c.kr ? `<dt>${L.pTax}</dt><dd>${krw(x.tax)}</dd>` : ''}
      <dt class="tot">${state.oside === 'buy' ? L.pPay : L.pGet}</dt><dd class="tot">${krw(x.total)}</dd>`;
  }
  function orderHtml(sym, d) {
    const L = L10();
    if (!state.user) return `<div class="card order gate"><span>${L.pLogin}</span><button class="btn primary" data-signin>${L.signin}</button></div>`;
    const P = state.paper;
    if (!P || P.status !== 'ok') return `<div class="card order gate"><span>${P && P.status === 'err' ? esc(L.pFail(P.err)) : L.loading}</span>${P && P.status === 'err' ? `<button class="btn" data-preload>${L.retry}</button>` : ''}</div>`;
    if (!P.d.exists) return `<div class="card order gate"><span>${L.pAccNeed}</span><a class="btn primary" href="#/paper">${L.pGoSetup}</a></div>`;
    const c = orderCtx(sym);
    const open = d.marketState === 'REGULAR';
    const kr = d.currency === 'KRW';
    const ms = marketState(kr ? 'Asia/Seoul' : 'America/New_York', kr ? [9, 0] : [9, 30], kr ? [15, 30] : [16, 0]);
    const status = open ? `<span class="o-open">${L.pOpen}</span>` : `<span class="o-closed">${esc(L.pClosed(ms && !ms.open ? kst(ms.at) : ''))}</span>`;
    const sd = state.oside;
    return `<div class="card order">
      <div class="o-a">
        <div class="o-row"><div class="pillgroup"><button data-oside="buy" class="${sd === 'buy' ? 'on' : ''}">${L.pBuy}</button><button data-oside="sell" class="${sd === 'sell' ? 'on' : ''}">${L.pSell}</button></div>${status}</div>
        <div class="o-row"><label class="o-qty">${L.pQty}<input id="oqty" type="number" min="1" step="1" inputmode="numeric" value="${state.oqty}"></label><button class="btn" data-omax>${L.pMax}</button>
          <button class="btn primary o-go" data-osubmit ${open && c && c.rate ? '' : 'disabled'}>${L.pOrder(sd)}</button></div>
      </div>
      <dl class="o-b" id="oprev">${previewHtml(sym)}</dl>
      <div class="o-c">
        <div>${c && c.pos ? esc(L.pHave(c.pos.qty, `${num(c.pos.avgLocal, dpOf(c.pos.currency))} ${c.pos.currency}`)) : L.pNone}</div>
        <div>${L.pCash} <b>${krw(P.d.cash)}</b></div>
        <p class="note">${L.pNote}</p>
      </div>
    </div>`;
  }
  async function submitOrder(sym, btn) {
    btn.disabled = true;
    try {
      const r = await paperApi('POST', { action: 'order', side: state.oside, symbol: sym, qty: state.oqty });
      state.paper = { status: 'ok', d: r.portfolio, t: Date.now() };
      toast(L10().pDone(r.trade));
    } catch (e) { toast(L10().pFail(e.message)); }
    refreshCell(sym);
  }
  document.addEventListener('input', (e) => {
    if (e.target.id === 'oqty') {
      state.oqty = Math.max(1, Math.floor(Number(e.target.value) || 1));
      const pv = document.getElementById('oprev');
      const cell = e.target.closest('.cell');
      if (pv && cell) pv.innerHTML = previewHtml(cell.dataset.sym);
    }
    if (e.target.classList && e.target.classList.contains('pcap')) {
      const v = String(e.target.value).replace(/[^\d]/g, '');
      e.target.value = v ? Number(v).toLocaleString('en-US') : '';
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('pcap')) e.target.closest('.pf-setup').querySelector('[data-pstart]').click();
    if (e.key === 'Enter' && e.target.matches && e.target.matches('tr[data-popen]')) location.hash = `#/paper/s/${encodeURIComponent(e.target.dataset.popen)}`;
  });
  document.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) return;
    const tr = e.target.closest('tr[data-popen]');
    if (tr) location.hash = `#/paper/s/${encodeURIComponent(tr.dataset.popen)}`;
  });

  // ---------- ? 화면: 중요 사건 ----------
  const fmtPct = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1).replace(/\.0$/, '')}`;
  const rangeTxt = (se) => (se.lo === se.hi ? `${fmtPct(se.lo)}%` : `${fmtPct(se.lo)}~${fmtPct(se.hi)}%`);
  function cpill(c, withPct) {
    const pct = withPct && c.pct != null ? ` <small>${fmtPct(c.pct)}%</small>` : '';
    return `<button class="cpill ${c.sign < 0 ? 'neg' : 'pos'}${c.intensity < 0.55 ? ' light' : ''}" style="--a:${c.intensity}" data-open="${esc(c.symbol)}" title="${esc(c.symbol)}">${esc(c.name)}${pct}</button>`;
  }
  function sectorHtml(se, n, withPct) {
    const lab = se.direction < 0 ? '악' : '상';
    return `<div class="isec"><div class="isec-h"><span class="nm">${esc(se.name)}</span><span class="sep">|</span>${se.kind === 'predicted' ? `<i class="pred">${L10().pred}</i>` : ''}<span class="rg">${rangeTxt(se)}</span><span class="badge b-${lab}">${L10().badge[lab]}</span></div>
      <div class="ico">${se.companies.slice(0, n).map((c) => cpill(c, withPct)).join('')}</div></div>`;
  }
  function issueCard(is) {
    return `<article class="icard" data-issue="${esc(is.id)}" tabindex="0"><h3>${state.mkt === 'MIX' ? `<span class="mk">${is.market}</span>` : ''}${esc(is.title)}</h3>${is.sectors.map((se) => sectorHtml(se, 3, false)).join('')}</article>`;
  }
  async function loadIssues(force) {
    const key = `${state.mkt}|${state.lang}`;
    const cur = state.issues[key];
    if (!force && cur && cur.status === 'ok' && Date.now() - cur.t < 5 * 60000) return;
    if (!cur) state.issues[key] = { status: 'loading', n: 0 };
    try {
      const d = await api(`/api/issues?market=${state.mkt}&lang=${state.lang}`);
      const n = (state.issues[key] && state.issues[key].n) || 0;
      state.issues[key] = { status: 'ok', d, t: Date.now(), n };
      if ((d.building || !d.list.length || d.partial) && n < 12 && !(d.error && !d.building && !d.partial)) { state.issues[key].n = n + 1; setTimeout(() => loadIssues(true), 8000); }
    } catch (e) {
      state.issues[key] = { status: 'err', err: e.message };
    }
    const r = route();
    if (r.view === 'issues' || r.view === 'issue') renderIssues(r);
  }
  function renderIssues(r) {
    const key = `${state.mkt}|${state.lang}`;
    const st = state.issues[key];
    if (!st) { $app.innerHTML = `<div class="grid rows2">${'<div class="sk icard-sk"></div>'.repeat(4)}</div>`; loadIssues(); scheduleFit(); return; }
    if (st.status === 'loading') { $app.innerHTML = `<div class="grid rows2">${'<div class="sk icard-sk"></div>'.repeat(4)}</div>`; scheduleFit(); return; }
    if (st.status === 'err') { $app.innerHTML = `<div class="error">${esc(st.err)}</div>`; return; }
    const d = st.d;
    if (!d.list.length) {
      $app.innerHTML = `<div class="loading" style="max-width:560px;margin:30px auto">${d.building ? L10().issuesBuilding : d.error ? esc(L10().issuesErr(d.error)) : L10().issuesEmpty}</div>`;
      return;
    }
    if (r.view === 'issue') {
      const is = d.list.find((x) => x.id === r.id);
      if (!is) { location.hash = '#/issues'; return; }
      const arts = (is.articles || []).map((a) => `<li><a href="${esc(httpUrl(a.url))}" target="_blank" rel="noopener noreferrer">${esc(a.title)}</a>${a.source ? ` <small>${esc(a.source)}</small>` : ''}</li>`).join('');
      $app.innerHTML = `<div class="idetail"><a class="back" href="#/issues">${L10().backIssues}</a>
        <article class="icard big"><h3>${esc(is.title)}</h3><p class="isum">${esc(is.summary)}</p><small class="idate">${esc(L10().ago(minsAgo(is.date)))} · ${is.market}</small>
        ${is.sectors.map((se) => sectorHtml(se, 8, true)).join('')}
        ${arts ? `<div class="iarts"><b>${L10().sources}</b><ul>${arts}</ul></div>` : ''}
        <p class="note">${L10().actualNote}</p></article></div>`;
      scheduleFit();
      return;
    }
    const pages = Math.max(1, Math.ceil(d.list.length / 4));
    state.ipage = Math.min(Math.max(1, state.ipage), pages);
    const items = d.list.slice((state.ipage - 1) * 4, state.ipage * 4);
    const pager = pages > 1 ? `<nav class="pager"><button data-ipage="${state.ipage - 1}" ${state.ipage === 1 ? 'disabled' : ''}>←</button>${Array.from({ length: pages }, (_, i) => `<button class="pg ${i + 1 === state.ipage ? 'on' : ''}" data-ipage="${i + 1}">${i + 1}</button>`).join('')}<button data-ipage="${state.ipage + 1}" ${state.ipage === pages ? 'disabled' : ''}>→</button></nav>` : '';
    const flags = [d.stale && d.error ? L10().issuesStale : '', d.partial ? L10().issuesPartial : ''].filter(Boolean).join(' · ');
    $app.innerHTML = `<div class="grid igrid ${items.length > 2 ? 'rows2' : 'rows1'}">${items.map(issueCard).join('')}</div>${pager}<p class="inote">${flags ? `<b class="iwarn">${esc(flags)}</b> · ` : ''}${L10().actualNote}</p>`;
    scheduleFit();
  }

  function disclaimer() {
    $dlg.innerHTML = `<h4>${L10().dlgTitle}</h4><ul>${L10().dlg.map((x) => `<li>${x}</li>`).join('')}</ul><button class="close" value="close">${L10().close}</button>`;
    $dlg.showModal();
  }

  // ---------- search ----------
  let sugTimer = null;
  let sugSeq = 0;
  let sugItems = [];
  const cleanQuery = (raw) => String(raw).split(':').pop().trim();
  const hideSug = () => { $sugg.hidden = true; $sugg.innerHTML = ''; };

  function showSug() {
    if (!sugItems.length) { hideSug(); return; }
    $sugg.innerHTML = sugItems.map((x) => `<li><button type="button" data-pick="${esc(x.symbol)}"><b>${esc(x.symbol)}</b><span>${esc([x.name, x.exchange].filter(Boolean).join(' · '))}</span></button></li>`).join('');
    $sugg.hidden = false;
  }

  async function fetchSug(v) {
    const seq = ++sugSeq;
    try {
      const j = await api(`/api/search?q=${encodeURIComponent(v)}&lang=${state.lang}`);
      if (seq !== sugSeq) return null;
      sugItems = j.results || [];
    } catch { if (seq !== sugSeq) return null; sugItems = []; }
    return sugItems;
  }

  function openSymbol(sym) {
    $q.value = '';
    hideSug();
    const v = route().view;
    const target = `${v === 'paper' || v === 'porder' ? '#/paper/s/' : '#/s/'}${encodeURIComponent(sym)}`;
    if (location.hash === target) render(); else location.hash = target;
  }

  $q.addEventListener('input', () => {
    clearTimeout(sugTimer);
    const v = cleanQuery($q.value);
    if (!v) { sugSeq++; hideSug(); return; }
    sugTimer = setTimeout(async () => { if (await fetchSug(v)) showSug(); }, 250);
  });
  $q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideSug();
    if (e.key === 'ArrowDown' && !$sugg.hidden) { e.preventDefault(); $sugg.querySelector('button')?.focus(); }
  });
  $sugg.addEventListener('keydown', (e) => {
    const btns = [...$sugg.querySelectorAll('button')];
    const i = btns.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); btns[Math.min(i + 1, btns.length - 1)]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); (i <= 0 ? $q : btns[i - 1]).focus(); }
    if (e.key === 'Escape') { hideSug(); $q.focus(); }
  });
  $form.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearTimeout(sugTimer);
    const v = cleanQuery($q.value);
    if (!v) return;
    const items = await fetchSug(v);
    if (items && items.length) openSymbol(items[0].symbol);
    else toast(L10().tNone);
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) hideSug(); });

  // ---------- events ----------
  // 뉴스 카드: 터치 기기는 탭으로 펼치기 (펼친 뒤 제목 링크 클릭 가능)
  document.addEventListener('click', (e) => {
    const ev = e.target.closest('.ev');
    if (!ev || ev.classList.contains('empty')) return;
    if (!ev.classList.contains('open') && window.matchMedia('(hover: none)').matches) {
      e.preventDefault();
      ev.parentElement.querySelectorAll('.ev.open').forEach((x) => x.classList.remove('open'));
      ev.classList.add('open');
    }
  }, true);

  document.addEventListener('click', (e) => {
    const t = e.target.closest('button, a');
    if (!t) return;
    const cell = t.closest('.cell');
    if (t.id === 'paperBox') { const v = route().view; location.hash = v === 'paper' || v === 'porder' ? '#/' : '#/paper'; return; }
    if (t.dataset.oside) { state.oside = t.dataset.oside; if (cell) refreshCell(cell.dataset.sym); return; }
    if (t.dataset.omax !== undefined && cell) { state.oqty = Math.max(1, maxQty(cell.dataset.sym)); refreshCell(cell.dataset.sym); return; }
    if (t.dataset.osubmit !== undefined && cell) { submitOrder(cell.dataset.sym, t); return; }
    if (t.dataset.tpage) { state.tpage = Number(t.dataset.tpage); renderPaper(); return; }
    if (t.dataset.pcap) { const box = t.closest('.pf-setup'); const inp = box && box.querySelector('.pcap'); if (inp) { inp.value = Number(t.dataset.pcap).toLocaleString('en-US'); inp.focus(); } return; }
    if (t.dataset.pstart !== undefined) { startPaper(t); return; }
    if (t.dataset.preset !== undefined) { $dlg.innerHTML = `<div class="pf-setup">${setupHtml(true)}</div>`; $dlg.showModal(); return; }
    if (t.dataset.pcancel !== undefined) { $dlg.close(); return; }
    if (t.dataset.preload !== undefined) { state.paper = null; loadPaper(); afterPaper(); return; }
    if (t.dataset.mode) { location.hash = t.dataset.mode === 'issues' ? '#/issues' : '#/'; return; }
    if (t.dataset.mkt) {
      state.mkt = t.dataset.mkt; state.page = 1; state.ipage = 1;
      try { localStorage.setItem('wi.mkt', state.mkt); } catch { /* ignore */ }
      render();
      return;
    }
    if (t.dataset.ipage) { state.ipage = Number(t.dataset.ipage); render(); return; }
    if (t.dataset.evf) { state.evFilter = t.dataset.evf; state.evPage = 0; if (cell) refreshCell(cell.dataset.sym); return; }
    if (t.dataset.evs) { state.evSort = t.dataset.evs; state.evPage = 0; if (cell) refreshCell(cell.dataset.sym); return; }
    if (t.dataset.evp) { state.evPage += Number(t.dataset.evp); if (cell) refreshCell(cell.dataset.sym); return; }
    if (t.dataset.tz !== undefined) {
      state.tzMode = state.tzMode === 'kst' ? 'et' : 'kst';
      try { localStorage.setItem('wi.tz', state.tzMode); } catch { /* ignore */ }
      document.querySelectorAll('.cell').forEach((el) => refreshCell(el.dataset.sym));
      return;
    }
    if (t.id === 'editBtn') { state.edit = !state.edit; render(); return; }
    if (t.dataset.pick) { openSymbol(t.dataset.pick); return; }
    if (t.dataset.open) { location.hash = `#/s/${encodeURIComponent(t.dataset.open)}`; return; }
    if (t.dataset.fav) { toggleFav(t.dataset.fav); return; }
    if (t.dataset.del) {
      const s = t.dataset.del;
      if (!confirm(L10().confirmDel(s))) return;
      const prev = state.favs;
      state.favs = prev.filter((x) => x !== s);
      render();
      persistFavs(state.favs, prev);
      return;
    }
    if (t.dataset.page) { state.page = Number(t.dataset.page); render(); return; }
    if (t.dataset.range && cell) { setRange(cell.dataset.sym, t.dataset.range); return; }
    if (t.dataset.retry) { load(t.dataset.retry, true); return; }
    if (t.dataset.disc !== undefined) { disclaimer(); return; }
    if (t.dataset.signin !== undefined) {
      if (!state.authEnabled) { toast(L10().tAuthOff); return; }
      signIn();
      return;
    }
    if (t.dataset.signout !== undefined) { A().signOut().catch((err) => toast(L10().tLogout(err.message))); return; }
    if (t.classList.contains('close')) $dlg.close();
  });

  // ---------- 미국장 상태 (휴장일 미반영) ----------
  const $mkt = document.getElementById('mkt');
  function zonedEpoch(y, m, d, h, mi, tz) {
    const guess = Date.UTC(y, m - 1, d, h, mi);
    const p = {};
    for (const x of dtf(tz, { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(guess)) p[x.type] = +x.value;
    return guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - guess);
  }
  const kst = (ms) => dtf('Asia/Seoul', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, 'en-US').format(ms).replace(',', '');
  function tzParts(ms, tz) {
    const p = {};
    for (const x of dtf(tz, { hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short' }).formatToParts(ms)) p[x.type] = x.value;
    return { y: +p.year, m: +p.month, d: +p.day, wd: p.weekday };
  }
  const kstTime = (ms) => dtf('Asia/Seoul', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, 'en-US').format(ms);
  /** {open, at}: 개장 중이면 마감 시각, 아니면 다음 개장 시각 */
  function marketState(tz, o, c) {
    const now = Date.now();
    for (let i = 0; i < 8; i++) {
      const p = tzParts(now + i * 86400e3, tz);
      if (p.wd === 'Sat' || p.wd === 'Sun') continue;
      const open = zonedEpoch(p.y, p.m, p.d, o[0], o[1], tz);
      const close = zonedEpoch(p.y, p.m, p.d, c[0], c[1], tz);
      if (now >= open && now < close) return { open: true, at: close };
      if (now < open) return { open: false, at: open };
    }
    return null;
  }
  function updateMarket() { // 헤더 장 상태 문구는 제거됨(#mkt 없음). 남겨 두면 #mkt 가 다시 생길 때만 동작
    if (!$mkt) return;
    const part = (label, st) => (st ? `<span class="${st.open ? 'on' : ''}">${esc(st.open ? L10().mktOpen(label, kstTime(st.at)) : L10().mktClosed(label, kst(st.at)))}</span>` : '');
    $mkt.innerHTML = [part(L10().mktUs, marketState('America/New_York', [9, 30], [16, 0])), part(L10().mktKr, marketState('Asia/Seoul', [9, 0], [15, 30]))].filter(Boolean).join('<i class="sep">|</i>');
    $mkt.className = 'mkt';
    $mkt.title = L10().mktNote;
  }

  // ---------- EDIT 모드: 드래그로 순서 변경 ----------
  let dragSym = null;
  $app.addEventListener('dragstart', (e) => {
    const c = e.target.closest && e.target.closest('.cell[draggable="true"]');
    if (!c) return;
    dragSym = c.dataset.sym;
    c.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
  });
  $app.addEventListener('dragend', (e) => { const c = e.target.closest && e.target.closest('.cell'); if (c) c.classList.remove('dragging'); });
  $app.addEventListener('dragover', (e) => { if (dragSym && e.target.closest('.cell')) e.preventDefault(); });
  $app.addEventListener('drop', (e) => {
    const c = e.target.closest('.cell');
    if (!dragSym || !c || c.dataset.sym === dragSym) { dragSym = null; return; }
    e.preventDefault();
    const prev = state.favs;
    const next = prev.filter((x) => x !== dragSym);
    next.splice(next.indexOf(c.dataset.sym) + (prev.indexOf(dragSym) < prev.indexOf(c.dataset.sym) ? 1 : 0), 0, dragSym);
    dragSym = null;
    state.favs = next;
    render();
    persistFavs(next, prev);
  });

  // ? 화면: 카드 빈 곳 클릭/Enter → 자세히
  document.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) return;
    const c = e.target.closest('.icard[data-issue]');
    if (c && !c.classList.contains('big')) location.hash = `#/issues/${encodeURIComponent(c.dataset.issue)}`;
  });
  document.addEventListener('keydown', (e) => {
    const c = e.target.closest && e.target.closest('.icard[data-issue]');
    if (c && e.key === 'Enter' && !c.classList.contains('big')) location.hash = `#/issues/${encodeURIComponent(c.dataset.issue)}`;
  });

  // 차트 hover
  $app.addEventListener('mousemove', (e) => {
    const svg = e.target.closest('svg.ch');
    if (!svg) return;
    const g = state.geo[svg.dataset.sym];
    if (!g) return;
    const rect = svg.getBoundingClientRect();
    const vx = ((e.clientX - rect.left) / rect.width) * g.W;
    let best = 0;
    for (let i = 1; i < g.xs.length; i++) if (Math.abs(g.xs[i] - vx) < Math.abs(g.xs[best] - vx)) best = i;
    const line = svg.querySelector('.xh'), dot = svg.querySelector('.xd'), tip = svg.parentElement.querySelector('.tip');
    line.setAttribute('x1', g.xs[best]); line.setAttribute('x2', g.xs[best]); line.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', g.xs[best]); dot.setAttribute('cy', g.ys[best]); dot.setAttribute('visibility', 'visible');
    const [ts, price] = g.pts[best];
    const when = g.range === '1D' || g.range === '5D' ? `${fmtDate(ts, g.tz)}, ${fmtTime(ts, g.tz)}` : fmtDate(ts, g.tz) + (g.range === '5Y' || g.range === 'MAX' ? `, ${new Date(ts * 1000).getUTCFullYear()}` : '');
    tip.innerHTML = `${num(price, g.dp ?? 2)}<small>${esc(when)}</small>`;
    tip.hidden = false;
    tip.style.left = `${(g.xs[best] / g.W) * rect.width}px`;
    tip.style.top = `${(g.ys[best] / g.H) * rect.height}px`;
  });
  $app.addEventListener('mouseout', (e) => {
    const svg = e.target.closest && e.target.closest('svg.ch');
    if (!svg || svg.contains(e.relatedTarget)) return;
    svg.querySelector('.xh')?.setAttribute('visibility', 'hidden');
    svg.querySelector('.xd')?.setAttribute('visibility', 'hidden');
    const tip = svg.parentElement.querySelector('.tip');
    if (tip) tip.hidden = true;
  });

  window.addEventListener('hashchange', render);
  setInterval(() => {
    if (document.hidden) return;
    document.querySelectorAll('.cell').forEach((el) => load(el.dataset.sym, true));
    const v = route().view;
    if (v === 'paper' || v === 'porder') loadPaper(true);
  }, STALE_MS);

  applyStatic();
  render();
})();
