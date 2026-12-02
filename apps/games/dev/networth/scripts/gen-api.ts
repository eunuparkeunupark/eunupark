// 배포용 Vercel 함수가 쓰는 프롬프트·스키마를 TS 정본(server/)에서 생성한다.
//   npx tsx scripts/gen-api.ts  →  apps/games/api/networth/_spec.json
// (npm run build 가 자동으로 실행)
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { writeFileSync } from "node:fs";
import { ChronicleSchema, DirectorSchema } from "../server/claude";
import { CHRONICLE_SYSTEM, DIRECTOR_SYSTEM } from "../server/prompts";

const schema = (s: Parameters<typeof betaZodOutputFormat>[0]) => (betaZodOutputFormat(s) as unknown as { schema: unknown }).schema;
const spec = {
  director: { system: DIRECTOR_SYSTEM, schema: schema(DirectorSchema), maxTokens: 8000 },
  chronicle: { system: CHRONICLE_SYSTEM, schema: schema(ChronicleSchema), maxTokens: 12000 },
};
writeFileSync(new URL("../../../api/networth/_spec.json", import.meta.url), JSON.stringify(spec, null, 1) + "\n");
console.log("api/networth/_spec.json 생성");
