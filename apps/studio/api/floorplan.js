'use strict';
// Vercel serverless function: 도면 사진을 Claude 가 보고 벽·문·창·방을 좌표로 읽어 준다(House 의 "AI 로 다시 그리기").
// API 키는 브라우저에 가지 않는다.
// Env vars (Vercel → Settings → Environment Variables):
//   ANTHROPIC_API_KEY   required
//   AI_MODEL_VISION     optional, default claude-opus-5-5
//   ALLOWED_EMAILS      optional, 쉼표 구분 (기본 tcoaep@gmail.com)
// 로그인한 허용 계정만 부를 수 있다(Firebase ID 토큰 확인, SSO 커스텀 토큰은 sso_email 클레임).

const FB_KEY = process.env.FIREBASE_WEB_API_KEY || 'AIzaSyC45mUKnz-HcurgLFqzkgT7S5j8ma0ede0';
const ALLOWED = (process.env.ALLOWED_EMAILS || 'tcoaep@gmail.com').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const MODEL = process.env.AI_MODEL_VISION || 'claude-opus-5-5';

async function verify(req) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return { why: 'Sign in first' };
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FB_KEY}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return { why: 'Couldn’t check your sign-in' };
  const u = ((await r.json()).users || [])[0];
  if (!u) return { why: 'Couldn’t check your sign-in' };
  let email = u.emailVerified ? u.email : '';
  if (!email) {
    // SSO(커스텀 토큰) 로그인: 위에서 Google 이 토큰을 받아들였으니 페이로드의 클레임을 믿어도 된다.
    try { const c = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')); if (c.sso_email && c.sso_email_verified) email = c.sso_email; } catch { /* 클레임 없음 */ }
  }
  if (!email || !ALLOWED.includes(String(email).toLowerCase())) return { why: `This account can’t use AI yet (${email || 'no email'})` };
  return { email };
}

const SYSTEM = `You read architectural floor plan images and return the plan as geometry for a floor plan editor.
Coordinates are image pixels: origin at the top-left corner, x to the right, y down. The image size is given.

Walls
- Return every wall as its centerline segment (x1,y1)-(x2,y2) with its drawn thickness in pixels. Include exterior and interior walls, and short wall pieces between openings.
- Walls run straight through door and window openings: draw one wall across the opening, and list the opening separately. Do not break a wall at a door or window.
- Where walls meet (corners, T-junctions), make the endpoints meet exactly on the other wall's centerline. Walls that look horizontal or vertical must be exactly horizontal or vertical.
- Ignore furniture, fixtures, dimension lines, hatching, text, grid lines and the drawing border.

Doors and windows
- Each one is a span along a wall: the two pixel points where the opening starts and ends, on the wall centerline.
- Door kind: "swing" (single leaf, usually drawn with an arc), "double" (two leaves), "sliding", or "opening" (a gap with no door).

Rooms
- For every enclosed room give a short English name (Living Room, Kitchen, Bedroom, Bathroom, Hallway, Balcony, Dining Room, Office, Closet, Laundry, Entry, Garage …; translate labels written in other languages) and a pixel point well inside it.

Scale
- cm_per_pixel: read it from dimension text or a scale bar when the plan has one (convert feet/inches or mm to cm). If not, estimate it from typical sizes (interior doors about 80–90 cm wide, exterior walls about 20–30 cm thick) and say so in scale_basis.
- If the user gives the real width of the whole plan, use that.

If the image is not a floor plan, return empty lists and explain in note.`;

const P = { type: 'number' };
const SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['is_floor_plan', 'cm_per_pixel', 'scale_basis', 'walls', 'doors', 'windows', 'rooms', 'note'],
  properties: {
    is_floor_plan: { type: 'boolean' },
    cm_per_pixel: P,
    scale_basis: { type: 'string' },
    walls: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['x1', 'y1', 'x2', 'y2', 'thickness_px', 'exterior'], properties: { x1: P, y1: P, x2: P, y2: P, thickness_px: P, exterior: { type: 'boolean' } } } },
    doors: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['x1', 'y1', 'x2', 'y2', 'kind'], properties: { x1: P, y1: P, x2: P, y2: P, kind: { type: 'string', enum: ['swing', 'double', 'sliding', 'opening'] } } } },
    windows: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['x1', 'y1', 'x2', 'y2'], properties: { x1: P, y1: P, x2: P, y2: P } } },
    rooms: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['name', 'x', 'y'], properties: { name: { type: 'string' }, x: P, y: P } } },
    note: { type: 'string' },
  },
};

async function claude(content) {
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json',
      'anthropic-beta': 'server-side-fallback-2026-07-01', // 거절되면 서버가 알맞은 모델로 다시
    },
    body: JSON.stringify({
      model: MODEL, max_tokens: 16000, system: SYSTEM, messages: [{ role: 'user', content }],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || `Anthropic API ${r.status}`), { status: 502 });
  if (j.usage) console.log('[ai-usage]', JSON.stringify({ app: 'house', task: 'floorplan', model: j.model || MODEL, in: j.usage.input_tokens, out: j.usage.output_tokens }));
  if (j.stop_reason === 'refusal') throw Object.assign(new Error('The AI declined this image'), { status: 502 });
  if (j.stop_reason === 'max_tokens') throw Object.assign(new Error('The plan is too detailed to read in one go'), { status: 502 });
  const text = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('').trim();
  try { return JSON.parse(text); } catch { throw Object.assign(new Error('The answer came back broken. Try again.'), { status: 502 }); }
}

const num = (v) => (typeof v === 'number' && isFinite(v) ? v : NaN);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const who = await verify(req);
    if (!who.email) return res.status(401).json({ error: who.why });
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = null; } }
    const m = b && typeof b.image === 'string' ? b.image.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/) : null;
    if (!m) return res.status(400).json({ error: 'Send a JPEG, PNG or WebP image' });
    if (m[2].length > 4_000_000) return res.status(400).json({ error: 'The image is too large' });
    const W = Math.round(num(b.width)), H = Math.round(num(b.height));
    if (!(W > 16 && H > 16 && W <= 4000 && H <= 4000)) return res.status(400).json({ error: 'Image size is missing' });
    if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: 'ANTHROPIC_API_KEY is not set on the server' });
    const known = num(b.knownWidthCm);
    const text = `Image size: ${W} × ${H} pixels.` + (known > 50 && known < 100000 ? `\nThe whole plan (outer walls, left to right) is ${Math.round(known)} cm wide.` : '');
    const out = await claude([
      { type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } },
      { type: 'text', text },
    ]);
    return res.status(200).json(out);
  } catch (e) {
    console.error('floorplan', e);
    return res.status(e.status || 500).json({ error: String(e.message || e) });
  }
};
