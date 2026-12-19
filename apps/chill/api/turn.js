'use strict';
// Vercel serverless function: 통화용 TURN 서버 임시 인증 정보. STUN 만으로는 서로 직접 연결이 안 되는 망(휴대폰 데이터·
// 회사·학교 와이파이)에서 소리·캠이 아예 안 이어지던 것을 TURN 중계로 잇는다. 키는 브라우저에 가지 않는다.
// Env vars (Vercel → chill 프로젝트 → Settings → Environment Variables), 둘 중 하나:
//   CF_TURN_KEY_ID + CF_TURN_API_TOKEN   Cloudflare Realtime TURN(대시보드 Realtime → TURN Server 에서 만든 키 ID·API 토큰)
//   TURN_URLS(쉼표 구분) + TURN_USERNAME + TURN_CREDENTIAL   고정 인증 정보를 주는 다른 TURN 서비스
// 로그인한 사람(SSO·손님 모두 Firebase 사용자)만: Firebase ID 토큰을 확인한다. 설정이 없으면 빈 목록(브라우저는 STUN 만).
const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const TTL = 86400;

async function verify(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return false;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return false;
  return !!((await r.json()).users || [])[0];
}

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

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') { res.statusCode = 405; return res.end(); }
  try {
    if (!(await verify(req))) { res.statusCode = 401; return res.end(JSON.stringify({ error: 'sign in' })); }
    const iceServers = await servers();
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ iceServers, ttl: TTL }));
  } catch (e) {
    console.error('turn', e);
    res.statusCode = 502; res.end(JSON.stringify({ error: 'turn' }));
  }
};
