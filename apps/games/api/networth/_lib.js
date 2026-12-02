// WhyGames · Networth AI 함수 공용 코드 (Vercel Functions, CommonJS)
// 환경변수 (Vercel → whygames → Settings → Environment Variables):
//   ANTHROPIC_API_KEY  필수. 없으면 503 → 게임은 로컬 Director로 진행
//   NETWORTH_PASS      선택. AI 사용 비밀번호 (임시 기본값 1010)
//   NETWORTH_MODEL     선택. 기본 claude-haiku-5-5 (가장 저렴)
// 프롬프트·스키마는 _spec.json (apps/games/dev/networth/scripts/gen-api.ts 로 생성)
const SPEC = require("./_spec.json");

const MODEL = process.env.NETWORTH_MODEL || "claude-haiku-5-5";
const PASS = process.env.NETWORTH_PASS || "1010";
const BASE = (process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "");

// 서버 측 거절 폴백은 Opus/Sonnet/Fable만 지원 (Haiku는 미지원)
const FALLBACK = !/haiku/i.test(MODEL);

const hasKey = () => Boolean(process.env.ANTHROPIC_API_KEY);
const passOk = (req) => String(req.headers["x-networth-pass"] || "") === PASS;

async function readBody(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") return JSON.parse(req.body);
  const chunks = [];
  for await (const c of req) chunks.push(c);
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
      const out = await callClaude(kind, await readBody(req));
      console.log(`[networth/${kind}] ${Date.now() - t}ms`);
      return res.status(200).json(out);
    } catch (e) {
      console.error(`[networth/${kind}]`, e.status || "", e.message);
      const code = e.status === 422 ? 422 : e.status === 429 ? 429 : e.name === "AbortError" ? 504 : 502;
      return res.status(code).json({ error: e.status === 422 ? "refusal" : "api" });
    }
  };
}

module.exports = { MODEL, hasKey, passOk, aiHandler };
