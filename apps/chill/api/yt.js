'use strict';
// Vercel serverless function: 플랜 탭 '유튜브 같이 보기'의 검색. GET /api/yt?q=말&l=ko|en → { items: [{ v, x 제목, c 채널, d 초, n 조회수, live }] }
// Env vars (Vercel → chill 프로젝트 → Settings → Environment Variables):
//   YOUTUBE_API_KEY   required. Google Cloud 에서 'YouTube Data API v3' 를 켜고 만든 API 키(이 API 만 쓰게 제한할 것). 무료
//   YT_USER_MAX       optional, 한 사람이 한 시간에 검색하는 횟수(기본 20)
// 무료 한도가 하루 검색 100번뿐이라: 같은 말은 CDN 이 하루 동안 답하고(그때는 이 함수가 안 불림), 새 말만 YouTube 에 묻는다.
// CDN 이 담아 두려면 Authorization 헤더를 못 써서 로그인 토큰은 X-Id-Token 으로 받는다(담아 둔 답은 누구 것도 아닌 공개 검색 결과).
const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const MAX = Number(process.env.YT_USER_MAX) > 0 ? Number(process.env.YT_USER_MAX) : 20;
const API = 'https://www.googleapis.com/youtube/v3/';
const fail = (status, code) => Object.assign(new Error(code), { status, code });
const used = new Map(); // uid → 이 시간에 검색한 때들(함수가 살아 있는 동안만)

async function verify(token) {
  if (!token) throw fail(401, 'login');
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }) });
  const u = r.ok ? ((await r.json()).users || [])[0] : null; if (!u) throw fail(401, 'login');
  return u.localId;
}
function limit(uid) {
  const now = Date.now(), l = (used.get(uid) || []).filter((t) => now - t < 3600e3); if (l.length >= MAX) throw fail(429, 'mine');
  l.push(now); used.set(uid, l); if (used.size > 5000) used.delete(used.keys().next().value);
}
async function ask(path, q) {
  const r = await fetch(`${API}${path}?${new URLSearchParams(q)}`, { headers: { 'X-Goog-Api-Key': process.env.YOUTUBE_API_KEY.trim() } }), j = await r.json().catch(() => ({}));
  if (r.ok) return j; const why = j.error?.errors?.[0]?.reason || j.error?.status || ''; console.error('yt', path, r.status, why, String(j.error?.message || '').slice(0, 200));
  throw r.status === 429 || /quota|rateLimit/i.test(why) ? fail(429, 'full') : fail(502, 'yt');
}
const secs = (d) => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d || ''); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' });
  try {
    const p = new URL(req.url, 'http://x').searchParams, q = (p.get('q') || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 80), ko = p.get('l') !== 'en';
    if (!q) throw fail(400, 'q'); if (!process.env.YOUTUBE_API_KEY) throw fail(503, 'off');
    limit(await verify(String(req.headers['x-id-token'] || '')));
    const s = await ask('search', { part: 'snippet', type: 'video', videoEmbeddable: 'true', safeSearch: 'moderate', maxResults: 24, q, relevanceLanguage: ko ? 'ko' : 'en', regionCode: ko ? 'KR' : 'US', fields: 'items(id/videoId)' });
    const ids = (s.items || []).map((x) => x.id && x.id.videoId).filter(Boolean); let items = [];
    if (ids.length) { // 제목·길이·조회수(한 번에 1단위)
      const v = await ask('videos', { part: 'snippet,contentDetails,statistics', id: ids.join(), fields: 'items(id,snippet(title,channelTitle,liveBroadcastContent),contentDetails/duration,statistics/viewCount)' }), by = new Map((v.items || []).map((x) => [x.id, x]));
      items = ids.map((i) => by.get(i)).filter(Boolean).map((x) => ({ v: x.id, x: x.snippet?.title || '', c: x.snippet?.channelTitle || '', d: secs(x.contentDetails?.duration), n: x.statistics?.viewCount != null ? +x.statistics.viewCount : null, live: x.snippet?.liveBroadcastContent === 'live' }));
    }
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=86400, stale-while-revalidate=86400');
    return res.status(200).json({ items });
  } catch (e) {
    if (!e.code) console.error('yt', e);
    return res.status(e.status || 500).json({ error: e.code || 'yt' });
  }
};
