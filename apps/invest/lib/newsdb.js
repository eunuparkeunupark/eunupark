'use strict';
// 종목별 사건 저장소: 새 기사만 AI 로 정리 → 기존 사건과 병합 → Firestore(없으면 메모리) 저장.
const crypto = require('crypto');
const store = require('./store');
const { collectNews } = require('./news');
const { digestIncremental, hasKey } = require('./digest');
const { classify } = require('./analyze');
const { bg } = require('./bg');

const LOCK_MS = 3 * 60e3;               // 다른 서버가 갱신 중이면 3분 대기
const kstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const isFresh = (doc) => !!doc && doc.day === kstDay(); // 하루 1회(KST) 갱신
const KEEP_MS = 14 * 86400 * 1000;    // 14일 지난 사건·기록 정리
const MAX_EVENTS = 60;
const inflight = new Map();

const hashOf = (t) => crypto.createHash('sha1').update(String(t).toLowerCase().replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16);
const article = (n) => ({ title: n.title, url: n.url || null, source: n.source || null, time: n.time || Date.now() });

function emptyDoc() {
  return { updatedAt: 0, sources: {}, headline: { ko: '', en: '' }, seen: {}, events: [], digest: null, lastVerdict: null };
}

function prune(doc) {
  const now = Date.now();
  doc.events = doc.events.filter((e) => now - (e.lastSeen || 0) < KEEP_MS)
    .sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0)).slice(0, MAX_EVENTS);
  for (const [h, t] of Object.entries(doc.seen)) if (now - t > KEEP_MS) delete doc.seen[h];
}

function keywordEvent(n, now) {
  const c = classify(`${n.title} ${n.desc || ''}`);
  return {
    id: hashOf(n.title), firstSeen: n.time || now, lastSeen: n.time || now, scope: n.scope === 'filing' ? 'company' : (n.scope || 'company'), score: c.score,
    ko: null, en: { title: n.title, desc: String(n.desc || '').slice(0, 200) }, articles: [article(n)], count: 1, ai: false,
  };
}

async function refresh(symbol, name, pre = null) {
  const doc = (await store.getDoc('events', symbol)) || emptyDoc();
  try { await store.mergeDoc('events', symbol, { lock: Date.now() }); } catch { /* 무시 */ }
  const col = pre || await collectNews(symbol, name);
  const now = Date.now();
  const fresh = col.items.filter((n) => !doc.seen[hashOf(n.title)]);
  // 회사(공시 포함) 최대 14 + 간접 최대 6 → 정리 속도 우선
  const direct = fresh.filter((n) => ['company', 'filing'].includes(n.scope || 'company')).slice(0, 14);
  const indirect = fresh.filter((n) => !['company', 'filing'].includes(n.scope || 'company')).slice(0, 6);
  const batch = [...direct, ...indirect];
  // 임시(원문) 사건은 AI 정리본으로 교체
  const batchIds = new Set(batch.map((n) => hashOf(n.title)));
  if (hasKey()) doc.events = doc.events.filter((e) => e.ai || !batchIds.has(e.id));

  if (batch.length && hasKey()) {
    const existing = doc.events.slice(0, 25);
    const dg = await digestIncremental(batch, existing, { symbol, name });
    if (dg && dg.ok) {
      const newIds = {};
      for (const x of dg.items) {
        const n = batch[x.i];
        doc.seen[hashOf(n.title)] = now;
        if (!x.relevant) continue;
        const ref = x.same_as && x.same_as.startsWith('new:') ? newIds[x.same_as.slice(4)] : x.same_as;
        const target = ref && doc.events.find((e) => e.id === ref);
        if (target) {
          if (target.articles.length < 5) target.articles.push(article(n));
          target.count = (target.count || target.articles.length) + 1;
          target.lastSeen = Math.max(target.lastSeen || 0, n.time || now);
          newIds[x.i] = target.id;
          continue;
        }
        const ev = {
          id: hashOf(n.title),
          firstSeen: n.time || now,
          lastSeen: n.time || now,
          scope: ['company', 'competitor', 'industry', 'macro'].includes(x.scope) ? x.scope : 'company',
          score: Math.max(-1, Math.min(1, Number(x.sentiment) || 0)),
          ko: { title: String(x.title_ko).trim(), desc: String(x.summary_ko).trim() },
          en: { title: String(x.title_en).trim(), desc: String(x.summary_en).trim() },
          articles: [article(n)],
          count: 1,
          ai: true,
        };
        doc.events.push(ev);
        newIds[x.i] = ev.id;
      }
      if (dg.headline && (dg.headline.ko || dg.headline.en)) doc.headline = dg.headline;
      doc.digest = { ok: true, provider: dg.provider, t: now };
    } else {
      doc.digest = { ok: false, provider: dg && dg.provider, error: dg ? dg.error : 'unknown', t: now };
    }
  } else if (batch.length) {
    // AI 키 없음: 회사 뉴스만 키워드 점수로 사건화 (한국어는 표시 때 번역)
    for (const n of direct) {
      doc.seen[hashOf(n.title)] = now;
      doc.events.push(keywordEvent(n, now));
    }
    doc.digest = { ok: false, error: 'AI API key not set', t: now };
  }

  prune(doc);
  doc.updatedAt = now;
  doc.day = kstDay();
  doc.lock = null;
  doc.errorAt = null;
  doc.sources = col.sources;
  doc.profile = col.profile || null;
  await store.setDoc('events', symbol, doc);
  return doc;
}

/** 갱신 실행: 실패하면 오류 시각을 기록하고 잠금 해제(15분 뒤 재시도) */
function runRefresh(symbol, name, pre) {
  return refresh(symbol, name, pre).catch(async (e) => {
    try { await store.mergeDoc('events', symbol, { errorAt: Date.now(), lock: null, error: e.message }); } catch { /* 무시 */ }
    throw e;
  });
}

/** 저장본 반환. 오늘(KST) 갱신된 게 없으면 갱신(실패 시 이전 저장본) — cron·강제 갱신용 */
async function getEvents(symbol, name, { force = false } = {}) {
  let doc = null;
  try { doc = await store.getDoc('events', symbol); } catch { doc = null; }
  if (doc && !force && isFresh(doc)) return doc;
  if (!inflight.has(symbol)) {
    inflight.set(symbol, runRefresh(symbol, name, null).finally(() => inflight.delete(symbol)));
  }
  try {
    return await inflight.get(symbol);
  } catch (e) {
    if (doc) return { ...doc, refreshError: e.message };
    throw e;
  }
}

/**
 * 화면용: 기다리지 않음.
 * - 저장본 있음: 그대로 반환, 1시간 지났으면 { stale:true } + 백그라운드 갱신
 * - 저장본 없음: 뉴스만 모아 원문 헤드라인(키워드 점수)으로 즉시 반환 { pending:true } + 백그라운드 AI 정리
 */
async function getEventsFast(symbol, name) {
  let doc = null;
  try { doc = await store.getDoc('events', symbol); } catch { doc = null; }
  const startBg = (pre) => {
    if (!inflight.has(symbol)) inflight.set(symbol, runRefresh(symbol, name, pre).finally(() => inflight.delete(symbol)));
    bg(inflight.get(symbol));
  };
  if (doc && (doc.events || []).length) {
    const stale = !isFresh(doc);
    const locked = doc.lock && Date.now() - doc.lock < LOCK_MS;
    if (stale && !locked && !(doc.errorAt && Date.now() - doc.errorAt < 15 * 60e3)) startBg(null);
    return { ...doc, stale, pending: stale && (inflight.has(symbol) || !!locked) && !doc.digest };
  }
  if (inflight.has(symbol)) { bg(inflight.get(symbol)); }
  const col = await collectNews(symbol, name, { quick: true });
  const now = Date.now();
  const temp = { ...emptyDoc(), events: col.items.filter((n) => ['company', 'filing'].includes(n.scope || 'company')).slice(0, 20).map((n) => keywordEvent(n, now)), sources: col.sources, updatedAt: 0 };
  startBg(null); // 전체 수집(경쟁사·업계·거시 포함) + AI 정리
  if (!hasKey()) return { ...temp, pending: false };
  return { ...temp, pending: true };
}

async function saveVerdict(symbol, verdict) {
  try { await store.mergeDoc('events', symbol, { lastVerdict: { verdict, t: Date.now() } }); } catch { /* 무시 */ }
}

module.exports = { getEvents, getEventsFast, saveVerdict, isFresh, hashOf };
