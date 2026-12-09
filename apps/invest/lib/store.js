'use strict';
// 저장소: FIREBASE_SERVICE_ACCOUNT(서비스 계정 JSON 원문 또는 base64) 있으면 Firestore, 없으면 인스턴스 메모리.
let db = null;
let mode = null; // 'firestore' | 'memory' | 'failed'
let initError = null;
const mem = new Map();

/** 환경변수 값 → 서비스 계정 객체. 따옴표·KEY= 접두어·BOM·base64·"\\n" 두 글자 형태를 모두 허용 */
function parseServiceAccount(raw) {
  let t = String(raw).replace(/^\uFEFF/, '').trim();
  t = t.replace(/^[A-Z_]+\s*=\s*/, ''); // FIREBASE_SERVICE_ACCOUNT= 접두어
  for (let i = 0; i < 2; i++) {
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) t = t.slice(1, -1).trim();
  }
  let json = null;
  const tries = [t, t.replace(/\\"/g, '"')]; // 따옴표로 감싸며 이스케이프된 경우
  for (const c of tries) {
    if (c.startsWith('{')) { try { json = JSON.parse(c); break; } catch { /* 다음 시도 */ } }
  }
  if (!json) {
    const dec = Buffer.from(t, 'base64').toString('utf8').trim();
    if (dec.startsWith('{')) json = JSON.parse(dec);
  }
  if (!json) {
    const kind = t.startsWith('{') ? 'brace(JSON 파손)' : /^[A-Za-z0-9+/=]+$/.test(t.slice(0, 40)) ? 'base64 형태지만 JSON 아님' : `기타(첫 글자 코드 ${t.charCodeAt(0)})`;
    throw new Error(`FIREBASE_SERVICE_ACCOUNT 형식 오류: 길이 ${t.length}, ${kind}. JSON 파일 내용을 { 부터 } 까지 전체 붙여넣어야 함`);
  }
  if (typeof json.private_key === 'string') json.private_key = json.private_key.replace(/\\n/g, '\n');
  return json;
}

function init() {
  if (mode) return db;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) { mode = 'memory'; return null; }
  try {
    const { initializeApp, getApps, cert } = require('firebase-admin/app');
    const { getFirestore } = require('firebase-admin/firestore');
    const json = parseServiceAccount(raw);
    const app = getApps().length ? getApps()[0] : initializeApp({ credential: cert(json) });
    db = getFirestore(app);
    try { db.settings({ ignoreUndefinedProperties: true }); } catch { /* 이미 설정됨 */ }
    mode = 'firestore';
  } catch (e) {
    mode = 'failed';
    initError = e.message;
    db = null;
  }
  return db;
}

// 통합 Firebase 프로젝트(whyhot-60910)에서 다른 앱과 컬렉션 이름이 겹치지 않게 모든 컬렉션에 접두사를 붙인다.
const NS = 'invest_';

async function getDoc(col, id) {
  const d = init();
  if (!d) return mem.has(`${col}/${id}`) ? structuredClone(mem.get(`${col}/${id}`)) : null;
  const snap = await d.collection(NS + col).doc(id).get();
  return snap.exists ? snap.data() : null;
}

async function setDoc(col, id, data) {
  const d = init();
  if (!d) { mem.set(`${col}/${id}`, structuredClone(data)); return; }
  await d.collection(NS + col).doc(id).set(data);
}

async function mergeDoc(col, id, data) {
  const d = init();
  if (!d) { mem.set(`${col}/${id}`, { ...(mem.get(`${col}/${id}`) || {}), ...structuredClone(data) }); return; }
  await d.collection(NS + col).doc(id).set(data, { merge: true });
}

/** 모든 사용자 즐겨찾기 종목 합집합 (Firestore 일 때만) */
async function listFavSymbols() {
  const d = init();
  if (!d) return [];
  const snap = await d.collection(NS + 'users').get(); // 클라이언트 즐겨찾기(public/auth.js)가 쓰는 컬렉션
  const set = new Set();
  snap.forEach((doc) => { const f = doc.get('favs'); if (Array.isArray(f)) f.forEach((s) => typeof s === 'string' && set.add(s)); });
  return [...set];
}

/** 읽기→계산→쓰기를 원자적으로. fn(현재값|null) 이 새 문서를 반환(throw 하면 쓰기 안 함) */
let memChain = Promise.resolve();
async function transact(col, id, fn) {
  const d = init();
  if (!d) {
    const run = memChain.then(async () => {
      const cur = mem.has(`${col}/${id}`) ? structuredClone(mem.get(`${col}/${id}`)) : null;
      const next = await fn(cur);
      mem.set(`${col}/${id}`, structuredClone(next));
      return next;
    });
    memChain = run.catch(() => {});
    return run;
  }
  const ref = d.collection(NS + col).doc(id);
  return d.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const next = await fn(snap.exists ? snap.data() : null);
    tx.set(ref, next);
    return next;
  });
}

/** Firebase ID 토큰 검증 → {uid,...}. 서비스 계정(FIREBASE_SERVICE_ACCOUNT) 연결이 있어야 가능 */
async function verifyIdToken(token) {
  if (!init()) throw Object.assign(new Error(mode === 'failed' ? `store failed: ${initError}` : 'FIREBASE_SERVICE_ACCOUNT 없음'), { status: 503 });
  const { getApps } = require('firebase-admin/app');
  const { getAuth } = require('firebase-admin/auth');
  return getAuth(getApps()[0]).verifyIdToken(token);
}

const storeInfo = () => { init(); return { mode, error: initError }; };

module.exports = { parseServiceAccount, getDoc, setDoc, mergeDoc, transact, verifyIdToken, listFavSymbols, storeInfo };
