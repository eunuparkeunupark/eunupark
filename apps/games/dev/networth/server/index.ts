import "dotenv/config";
import Anthropic from "@anthropic-ai/sdk";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MODEL, RefusalError, aiEnabled, runChronicle, runDirector } from "./claude";

const app = express();
app.use(express.json({ limit: "1mb" }));

const PASS = process.env.NETWORTH_PASS || "1010"; // 임시 비밀번호 (배포 함수와 동일 규칙)
const passOk = (req: express.Request) => req.get("x-networth-pass") === PASS;

app.get("/api/networth/health", (req, res) => {
  res.json({ ai: aiEnabled(), passOk: passOk(req), model: MODEL });
});

function handleError(res: express.Response, err: unknown, label: string) {
  if (err instanceof RefusalError) {
    console.warn(`[${label}] refusal:`, err.message);
    return res.status(422).json({ error: "refusal" });
  }
  if (err instanceof Anthropic.AuthenticationError) {
    console.error(`[${label}] API 키가 유효하지 않습니다.`);
    return res.status(401).json({ error: "auth" });
  }
  if (err instanceof Anthropic.RateLimitError) {
    console.warn(`[${label}] rate limited`);
    return res.status(429).json({ error: "rate_limit" });
  }
  if (err instanceof Anthropic.APIError) {
    console.error(`[${label}] API error ${err.status}:`, err.message);
    return res.status(502).json({ error: "api" });
  }
  console.error(`[${label}]`, err);
  return res.status(500).json({ error: "internal" });
}

app.post("/api/networth/director", async (req, res) => {
  if (!aiEnabled()) return res.status(503).json({ error: "ai_disabled" });
  if (!passOk(req)) return res.status(401).json({ error: "pass" });
  const t = Date.now();
  try {
    const out = await runDirector(req.body);
    console.log(`[director] ch${req.body?.chapter?.n} ${req.body?.role} ${Date.now() - t}ms`);
    res.json(out);
  } catch (err) {
    handleError(res, err, "director");
  }
});

app.post("/api/networth/chronicle", async (req, res) => {
  if (!aiEnabled()) return res.status(503).json({ error: "ai_disabled" });
  if (!passOk(req)) return res.status(401).json({ error: "pass" });
  const t = Date.now();
  try {
    const out = await runChronicle(req.body);
    console.log(`[chronicle] ${Date.now() - t}ms`);
    res.json(out);
  } catch (err) {
    handleError(res, err, "chronicle");
  }
});

// 프로덕션: 빌드된 클라이언트 서빙
if (process.env.NODE_ENV === "production") {
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
  app.use(express.static(dist));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(dist, "index.html")));
}

const port = Number(process.env.PORT || 8787);
app.listen(port, () => {
  console.log(`LIFE FORTUNE server :${port} · AI ${aiEnabled() ? `ON (${MODEL})` : "OFF (로컬 Director 사용)"}`);
});
