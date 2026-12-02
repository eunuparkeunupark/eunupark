import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { CHRONICLE_SYSTEM, DIRECTOR_SYSTEM } from "./prompts";

export const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";

export function aiEnabled(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let client: Anthropic | null = null;
function getClient() {
  if (!client) client = new Anthropic({ timeout: 45_000, maxRetries: 1 });
  return client;
}

// ── 스키마 (서버 → 클라 응답 형태). 수치 범위는 클라 엔진이 다시 클램프한다.
const ModSchema = z.object({
  index: z.number().int(),
  probDelta: z.number(),
  mult: z.number(),
  note: z.string(),
  win: z.string(),
  lose: z.string(),
});

export const DirectorSchema = z.object({
  mainIds: z.array(z.string()),
  randomId: z.string().nullable(),
  worldId: z.string().nullable(),
  intro: z.string(),
  line: z.string().nullable(),
  events: z.array(
    z.object({
      id: z.string(),
      pick: z.number().int().nullable(),
      mods: z.array(ModSchema),
    }),
  ),
});

export const ChronicleSchema = z.object({
  headline: z.string(),
  players: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      epilogue: z.string(),
      lines: z.array(z.object({ index: z.number().int(), text: z.string() })),
    }),
  ),
});

export class RefusalError extends Error {}

async function call<T extends z.ZodType>(system: string, schema: T, payload: unknown, maxTokens: number): Promise<z.infer<T>> {
  const res = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: maxTokens,
    // 안전 분류기 거절 시 서버에서 자동으로 다른 모델로 재시도 (Haiku는 미지원)
    ...(/haiku/i.test(MODEL) ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    output_config: { effort: "low", format: betaZodOutputFormat(schema) },
    messages: [{ role: "user", content: JSON.stringify(payload) }],
  });
  if (res.stop_reason === "refusal") throw new RefusalError(res.stop_details?.explanation ?? "refused");
  if (!res.parsed_output) throw new Error(`parse failed (stop_reason=${res.stop_reason})`);
  return res.parsed_output as z.infer<T>;
}

export function runDirector(payload: unknown) {
  return call(DIRECTOR_SYSTEM, DirectorSchema, payload, 8000);
}

export function runChronicle(payload: unknown) {
  return call(CHRONICLE_SYSTEM, ChronicleSchema, payload, 12000);
}
