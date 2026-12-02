// AI 구조화 출력 스키마가 SDK에서 정상 변환되는지 확인 (API 호출 없음)
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ChronicleSchema, DirectorSchema } from "../server/claude";

for (const [name, s] of [["director", DirectorSchema], ["chronicle", ChronicleSchema]] as const) {
  const f = betaZodOutputFormat(s) as unknown as { type: string; schema: unknown; parse: (s: string) => unknown };
  console.log(name, f.type, JSON.stringify(f.schema).length, "bytes");
}
const sample = {
  mainIds: ["c03_kinder", "c03_talent"],
  randomId: null,
  worldId: "w_2008",
  intro: "test",
  line: null,
  events: [{ id: "c03_kinder", pick: null, mods: [{ index: 0, probDelta: 0.1, mult: 1.2, note: "n", win: "w", lose: "" }] }],
};
const f = betaZodOutputFormat(DirectorSchema) as unknown as { parse: (s: string) => unknown };
console.log("parse ok:", !!f.parse(JSON.stringify(sample)));
