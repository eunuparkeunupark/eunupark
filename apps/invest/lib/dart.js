'use strict';
// 금감원 OpenDART 공시 (DART_API_KEY 필요). 종목코드 → 고유번호(corp_code) 매핑은 corpCode.xml(zip)에서 상장사만 추려 7일 캐시.
const zlib = require('zlib');
const store = require('./store');

const KEY = () => process.env.DART_API_KEY;
let mapMem = null; // {t, map:{stock_code: corp_code}}
let lastError = null;

/** zip 안 첫 파일 꺼내기 (중앙 디렉터리 기준, deflate/stored) */
function unzipFirst(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('zip: no EOCD');
  const cdOff = buf.readUInt32LE(eocd + 16);
  if (buf.readUInt32LE(cdOff) !== 0x02014b50) throw new Error('zip: bad central dir');
  const method = buf.readUInt16LE(cdOff + 10);
  const csize = buf.readUInt32LE(cdOff + 20);
  const lho = buf.readUInt32LE(cdOff + 42);
  if (buf.readUInt32LE(lho) !== 0x04034b50) throw new Error('zip: bad local header');
  const start = lho + 30 + buf.readUInt16LE(lho + 26) + buf.readUInt16LE(lho + 28);
  const data = buf.subarray(start, start + csize);
  if (method === 0) return data;
  if (method === 8) return zlib.inflateRawSync(data);
  throw new Error(`zip: method ${method}`);
}

function parseCorpXml(xml) {
  const map = {};
  for (const m of xml.matchAll(/<list>([\s\S]*?)<\/list>/g)) {
    const corp = (m[1].match(/<corp_code>\s*(\d{8})\s*<\/corp_code>/) || [])[1];
    const stock = (m[1].match(/<stock_code>\s*(\d{6})\s*<\/stock_code>/) || [])[1];
    if (corp && stock) map[stock] = corp;
  }
  return map;
}

async function corpMap() {
  if (mapMem && Date.now() - mapMem.t < 7 * 86400e3) return mapMem.map;
  try {
    const doc = await store.getDoc('meta', 'dartmap');
    if (doc && Date.now() - doc.t < 7 * 86400e3 && doc.map) { mapMem = { t: doc.t, map: doc.map }; return mapMem.map; }
  } catch { /* 저장소 없음 */ }
  const res = await fetch(`https://opendart.fss.or.kr/api/corpCode.xml?crtfc_key=${encodeURIComponent(KEY())}`, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`DART corpCode HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.readUInt32LE(0) !== 0x04034b50) throw new Error(`DART corpCode: ${buf.toString('utf8', 0, 200).replace(/\s+/g, ' ')}`);
  const map = parseCorpXml(unzipFirst(buf).toString('utf8'));
  mapMem = { t: Date.now(), map };
  try { await store.setDoc('meta', 'dartmap', { t: mapMem.t, map }); } catch { /* 무시 */ }
  return map;
}

const ymd = (ms) => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');

/** 최근 14일 공시 → 뉴스 항목 형태. 키 없으면 [] */
async function dartFilings(code6, nameKo) {
  if (!KEY()) return [];
  try {
    const map = await corpMap();
    const corp = map[code6];
    if (!corp) return [];
    const url = `https://opendart.fss.or.kr/api/list.json?crtfc_key=${encodeURIComponent(KEY())}&corp_code=${corp}&bgn_de=${ymd(Date.now() - 14 * 86400e3)}&end_de=${ymd(Date.now())}&page_count=30`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const j = await res.json();
    if (j.status === '013') return []; // 조회 결과 없음
    if (j.status !== '000') throw new Error(`DART ${j.status}: ${j.message}`);
    lastError = null;
    return (j.list || []).slice(0, 10).map((x) => {
      const d = String(x.rcept_dt || '');
      const t = Date.UTC(+d.slice(0, 4), +d.slice(4, 6) - 1, +d.slice(6, 8), 0) || Date.now(); // 접수일 09:00 KST
      return {
        title: `${nameKo || x.corp_name} 공시: ${String(x.report_nm || '').trim()}`,
        desc: x.flr_nm ? `제출인 ${x.flr_nm}` : '',
        url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${x.rcept_no}`,
        time: t,
        source: 'DART',
      };
    });
  } catch (e) {
    lastError = e.message;
    return [];
  }
}

const dartInfo = () => ({ key: !!KEY(), mapped: mapMem ? Object.keys(mapMem.map).length : 0, error: lastError });

module.exports = { dartFilings, dartInfo, unzipFirst, parseCorpXml };
