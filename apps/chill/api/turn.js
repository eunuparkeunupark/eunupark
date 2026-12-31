'use strict';
// Vercel serverless function: 통화용 TURN 서버 임시 인증 정보. STUN 만으로는 서로 직접 연결이 안 되는 망(휴대폰 데이터·
// 회사·학교 와이파이)에서 소리·캠이 아예 안 이어지던 것을 TURN 중계로 잇는다. 키는 브라우저에 가지 않는다.
// Env vars (Vercel → chill 프로젝트 → Settings → Environment Variables), 둘 중 하나:
//   CF_TURN_KEY_ID + CF_TURN_API_TOKEN   Cloudflare Realtime TURN(대시보드 Realtime → TURN Server 에서 만든 키 ID·API 토큰)
//   TURN_URLS(쉼표 구분) + TURN_USERNAME + TURN_CREDENTIAL   고정 인증 정보를 주는 다른 TURN 서비스
// 로그인한 사람(SSO·손님 모두 Firebase 사용자)만: Firebase ID 토큰을 확인한다. 설정이 없으면 빈 목록(브라우저는 STUN 만).
// 비용 안전장치:
//   - 인증 정보는 2시간짜리(TTL). 브라우저에서 빼 가도 금방 못 쓴다. 통화는 90분마다 새로 받아 이어 간다(js/call.js).
//   - 하루 발급 상한 TURN_DAILY_MAX(기본 500): Firestore chill_turn/{한국 날짜}.n 을 부른 사람의 토큰으로 1씩 올리고
//     넘으면 그날은 빈 목록. 셀 수 없으면(규칙 미게시 등) 안 준다.
//   - 중계(relay)로 이어진 연결은 브라우저가 캠을 가장 낮은 화질로 보낸다(js/call.js 의 camRate).
const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const TTL = 7200;
const PROJECT = 'whyhot-60910';
const MAX = Number(process.env.TURN_DAILY_MAX) > 0 ? Number(process.env.TURN_DAILY_MAX) : 500;
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜

async function verify(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return null;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return null;
  return ((await r.json()).users || [])[0] ? token : null;
}

// 오늘 발급 수를 1 올리고 올린 뒤 값을 돌려준다(규칙이 +1 만 허락)
async function bump(token) {
  const db = `projects/${PROJECT}/databases/(default)/documents`;
  const r = await fetch(`https://firestore.googleapis.com/v1/${db}:commit`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ writes: [{ transform: { document: `${db}/chill_turn/${today()}`, fieldTransforms: [{ fieldPath: 'n', increment: { integerValue: '1' } }] } }] }),
  });
  if (!r.ok) throw new Error(`count ${r.status} ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const v = j.writeResults && j.writeResults[0] && j.writeResults[0].transformResults && j.writeResults[0].transformResults[0];
  const n = Number(v && v.integerValue);
  if (!Number.isFinite(n)) throw new Error('count result');
  return n;
}
const configured = () => !!((process.env.CF_TURN_KEY_ID && process.env.CF_TURN_API_TOKEN) || process.env.TURN_URLS);

// 브라우저는 53번 포트를 막아서 그 주소로는 시간만 끈다(Cloudflare 안내)
const no53 = (s) => {
  const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => typeof u === 'string' && !/:53(\?|$)/.test(u));
  return urls.length ? { ...s, urls } : null;
};

async function servers() {
  const { CF_TURN_KEY_ID: id, CF_TURN_API_TOKEN: tok } = process.env;
  if (id && tok) {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ttl: TTL }),
    });
    if (!r.ok) throw new Error(`cloudflare ${r.status}`);
    const j = await r.json();
    const list = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [];
    return list.map(no53).filter(Boolean);
  }
  const urls = (process.env.TURN_URLS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (urls.length) return [{ urls, username: process.env.TURN_USERNAME || '', credential: process.env.TURN_CREDENTIAL || '' }];
  return [];
}

// Connect 의 채팅 통화도 같은 TURN 을 쓴다(apps/connect/public/data.js 의 callStore)
const ORIGINS = ['https://connect.eunupark.com', 'https://whyconnect.eunupark.com'];

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Vary', 'Origin');
  if (ORIGINS.includes(req.headers.origin)) {
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization');
    if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Max-Age', '86400'); res.statusCode = 204; return res.end(); }
  }
  if (req.method !== 'GET' && req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  try {
    const token = await verify(req);
    if (!token) { res.statusCode = 401; return res.end(JSON.stringify({ error: 'sign in' })); }
    let iceServers = [];
    if (configured()) {
      let n = Infinity;
      try { n = await bump(token); } catch (e) { console.error('turn count', e); }
      if (n <= MAX) iceServers = await servers();
      else console.warn('turn: daily cap', n, MAX);
    }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ iceServers, ttl: TTL }));
  } catch (e) {
    console.error('turn', e);
    res.statusCode = 502; res.end(JSON.stringify({ error: 'turn' }));
  }
};
