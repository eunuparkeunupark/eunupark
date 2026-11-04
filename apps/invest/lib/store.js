'use strict';
// 저장소: FIREBASE_SERVICE_ACCOUNT(서비스 계정 JSON 원문 또는 base64) 있으면 Firestore, 없으면 인스턴스 메모리.
let db = null;
let mode = null; // 'firestore' | 'memory' | 'failed'
let initError = null;
const mem = new Map();

function init() {
  if (mode) return db;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) { mode = 'memory'; return null; }
  try {
    const { initializeApp, getApps, cert } = require('firebase-admin/app');
    const { getFirestore } = require('firebase-admin/firestore');
    const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const json = JSON.parse(text);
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

async function getDoc(col, id) {
  const d = init();
  if (!d) return mem.has(`${col}/${id}`) ? structuredClone(mem.get(`${col}/${id}`)) : null;
  const snap = await d.collection(col).doc(id).get();
  return snap.exists ? snap.data() : null;
}

async function setDoc(col, id, data) {
  const d = init();
  if (!d) { mem.set(`${col}/${id}`, structuredClone(data)); return; }
  await d.collection(col).doc(id).set(data);
}

async function mergeDoc(col, id, data) {
  const d = init();
  if (!d) { mem.set(`${col}/${id}`, { ...(mem.get(`${col}/${id}`) || {}), ...structuredClone(data) }); return; }
  await d.collection(col).doc(id).set(data, { merge: true });
}

/** 모든 사용자 즐겨찾기 종목 합집합 (Firestore 일 때만) */
async function listFavSymbols() {
  const d = init();
  if (!d) return [];
  const snap = await d.collection('users').get();
  const set = new Set();
  snap.forEach((doc) => { const f = doc.get('favs'); if (Array.isArray(f)) f.forEach((s) => typeof s === 'string' && set.add(s)); });
  return [...set];
}

const storeInfo = () => { init(); return { mode, error: initError }; };

module.exports = { getDoc, setDoc, mergeDoc, listFavSymbols, storeInfo };
