// Games · Networth AI 함수 공용 코드 (Vercel Functions, CommonJS)
// 환경변수 (Vercel → whygames → Settings → Environment Variables):
//   ANTHROPIC_API_KEY  필수. 없으면 503 → 게임은 로컬 Director로 진행
//   NETWORTH_PASS      필수. AI 사용 비밀번호. 기본값 없음(저장소가 공개라 코드에 적힌 값은 비밀이 아니다). 없으면 AI 꺼짐
//   NETWORTH_MODEL     선택. 기본 claude-haiku-5-5 (가장 저렴)
// 프롬프트·스키마는 _spec.json (apps/games/dev/networth/scripts/gen-api.ts 로 생성)
const crypto = require("node:crypto");
const SPEC = require("./_spec.json");

const MODEL = process.env.NETWORTH_MODEL || "claude-haiku-5-5";
const PASS = process.env.NETWORTH_PASS || "";
const MAX_BODY = 60_000; // 게임이 보내는 상태보다 넉넉한 상한(긴 글을 보내 AI 비용을 쓰는 것을 막음)
const BASE = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "");

// 서버 측 거절 폴백은 Opus/Sonnet/Fable만 지원 (Haiku는 미지원)
const FALLBACK = !/haiku/i.test(MODEL);

const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY && PASS);
const sha = (s) => crypto.createHash("sha256").update(String(s)).digest();
const same = (req) => Boolean(PASS) && crypto.timingSafeEqual(sha(req.headers["x-networth-pass"] || ""), sha(PASS));

// 비밀번호를 연달아 틀리면 10분 동안 그 주소는 막는다(함수 인스턴스마다 셈: 마구 찍어 보는 속도를 늦추는 용도)
const misses = new Map();
const ipOf = (req) => String(req.headers["x-real-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim();
function passOk(req) {
  const ip = ipOf(req), now = Date.now(), m = misses.get(ip);
  if (m && now - m.at > 600_000) misses.delete(ip);
  else if (m && m.n >= 10) return false;
  if (same(req)) { misses.delete(ip); return true; }
  if (req.headers["x-networth-pass"]) {
    if (misses.size > 2000) misses.clear();
    const x = misses.get(ip) || { n: 0, at: now }; x.n += 1; misses.set(ip, x);
  }
  return false;
}

const tooBig = () => Object.assign(new Error("too big"), { status: 413 });
async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body);
  const chunks = [];
  let size = 0;
  for await (const c of req) { size += c.length; if (size > MAX_BODY) break; chunks.push(c); }
  if (size > MAX_BODY) throw tooBig();
  return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
}

async function callClaude(kind, payload) {
  const spec = SPEC[kind];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 55_000);
  try {
    const r = await fetch(`${BASE}/v1/messages`, {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        // 안전 분류기 거절 시 서버에서 자동으로 다른 모델로 재시도 (지원 모델만)
        ...(FALLBACK ? { "anthropic-beta": "server-side-fallback-2026-07-01" } : {}),
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: spec.maxTokens,
        ...(FALLBACK ? { fallbacks: "default" } : {}),
        system: [{ type: "text", text: spec.system, cache_control: { type: "ephemeral" } }],
        output_config: { effort: "low", format: { type: "json_schema", schema: spec.schema } },
        messages: [{ role: "user", content: JSON.stringify(payload) }],
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const err = new Error((j.error && j.error.message) || `Anthropic API ${r.status}`);
      err.status = r.status;
      throw err;
    }
    if (j.stop_reason === "refusal") {
      const err = new Error("refusal");
      err.status = 422;
      throw err;
    }
    const text = (j.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

/** POST 핸들러 생성 (director / chronicle) */
function aiHandler(kind) {
  return async (req, res) => {
    if (req.method !== "POST") return res.status(405).json({ error: "method" });
    if (!hasKey()) return res.status(503).json({ error: "ai_disabled" });
    if (!passOk(req)) return res.status(401).json({ error: "pass" });
    const t = Date.now();
    try {
      const body = await readBody(req);
      if (JSON.stringify(body).length > MAX_BODY) throw tooBig();
      const out = await callClaude(kind, body);
      console.log(`[networth/${kind}] ${Date.now() - t}ms`);
      return res.status(200).json(out);
    } catch (e) {
      console.error(`[networth/${kind}]`, e.status || "", e.message);
      const code = e.status === 422 || e.status === 413 ? e.status : e.status === 429 ? 429 : e.name === "AbortError" ? 504 : 502;
      return res.status(code).json({ error: e.status === 422 ? "refusal" : "api" });
    }
  };
}

module.exports = { MODEL, hasKey, passOk, aiHandler };
