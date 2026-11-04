'use strict';
// 종목별 사건 저장소: 새 기사만 AI 로 정리 → 기존 사건과 병합 → Firestore(없으면 메모리) 저장.
const crypto = require('crypto');
const store = require('./store');
const { collectNews } = require('./news');
const { digestIncremental, hasKey } = require('./digest');
const { classify } = require('./analyze');

const FRESH_MS = 60 * 60 * 1000;      // 1시간 지나면 갱신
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

async function refresh(symbol, name) {
  const doc = (await store.getDoc('events', symbol)) || emptyDoc();
  const col = await collectNews(symbol, name);
  const now = Date.now();
  const fresh = col.items.filter((n) => !doc.seen[hashOf(n.title)]);
  // 회사(공시 포함) 최대 20 + 간접 최대 10
  const direct = fresh.filter((n) => ['company', 'filing'].includes(n.scope || 'company')).slice(0, 20);
  const indirect = fresh.filter((n) => !['company', 'filing'].includes(n.scope || 'company')).slice(0, 10);
  const batch = [...direct, ...indirect];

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
      const c = classify(`${n.title} ${n.desc || ''}`);
      doc.events.push({
        id: hashOf(n.title), firstSeen: n.time || now, lastSeen: n.time || now, scope: 'company', score: c.score,
        ko: null, en: { title: n.title, desc: String(n.desc || '').slice(0, 200) }, articles: [article(n)], count: 1, ai: false,
      });
    }
    doc.digest = { ok: false, error: 'AI API key not set', t: now };
  }

  prune(doc);
  doc.updatedAt = now;
  doc.sources = col.sources;
  doc.profile = col.profile || null;
  await store.setDoc('events', symbol, doc);
  return doc;
}

/** 저장본 반환. 1시간 지났거나 없으면 갱신(실패 시 이전 저장본) */
async function getEvents(symbol, name, { force = false } = {}) {
  let doc = null;
  try { doc = await store.getDoc('events', symbol); } catch { doc = null; }
  if (doc && !force && Date.now() - (doc.updatedAt || 0) < FRESH_MS) return doc;
  if (!inflight.has(symbol)) {
    inflight.set(symbol, refresh(symbol, name).finally(() => inflight.delete(symbol)));
  }
  try {
    return await inflight.get(symbol);
  } catch (e) {
    if (doc) return { ...doc, refreshError: e.message };
    throw e;
  }
}

async function saveVerdict(symbol, verdict) {
  try { await store.mergeDoc('events', symbol, { lastVerdict: { verdict, t: Date.now() } }); } catch { /* 무시 */ }
}

module.exports = { getEvents, saveVerdict, FRESH_MS };
