'use strict';
// 뉴스 번역 (Claude 요약이 안 될 때의 대체). Google 번역 비공식 엔드포인트(키 불필요, 제한/차단 가능).
// 둘 다 실패하면 원문을 그대로 돌려주고 ok=false 로 표시.
const cache = new Map(); // `${target}|${text}` -> translated
const MAX_CACHE = 2000;
const OVERALL_MS = 8000;

async function viaGoogle(texts, target) {
  const one = async (t) => {
    if (!t) return '';
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(t)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`google HTTP ${res.status}`);
    const j = await res.json();
    const out = ((j && j[0]) || []).map((s) => (s && s[0]) || '').join('');
    if (!out) throw new Error('empty translation');
    return out;
  };
  return Promise.all(texts.map(one));
}

async function viaMyMemory(texts, target) {
  const one = async (t) => {
    if (!t) return '';
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(t.slice(0, 480))}&langpair=en|${encodeURIComponent(target)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`mymemory HTTP ${res.status}`);
    const j = await res.json();
    const out = j && j.responseData && j.responseData.translatedText;
    if (!out || Number(j.responseStatus) !== 200) throw new Error(`mymemory ${j && j.responseStatus}: ${j && j.responseDetails}`);
    return out;
  };
  return Promise.all(texts.map(one));
}

async function run(texts, target) {
  const need = [...new Set(texts.filter((t) => t && !cache.has(`${target}|${t}`)))];
  let provider = null;
  let error = null;
  if (need.length) {
    for (const [name, fn] of [['google', viaGoogle], ['mymemory', viaMyMemory]]) {
      try {
        const r = await fn(need, target);
        if (!r) continue;
        need.forEach((t, i) => cache.set(`${target}|${t}`, r[i] || t));
        if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
        provider = name;
        break;
      } catch (e) {
        error = `${error ? `${error}; ` : ''}${name}: ${e.message}`;
      }
    }
  } else {
    provider = 'cache';
  }
  const out = texts.map((t) => (t && cache.get(`${target}|${t}`)) || t);
  const ok = texts.every((t) => !t || cache.has(`${target}|${t}`));
  return { texts: out, ok, provider: ok ? provider : null, error: ok ? null : error };
}

/** @returns {{texts:string[], ok:boolean, provider:string|null, error:string|null}} 항상 resolve */
async function translateBatch(texts, target = 'ko') {
  let timer;
  const cap = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ texts, ok: false, provider: null, error: 'timeout' }), OVERALL_MS);
  });
  try {
    return await Promise.race([run(texts, target), cap]);
  } catch (e) {
    return { texts, ok: false, provider: null, error: e.message };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { translateBatch };
