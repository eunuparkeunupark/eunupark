import type { RivalPersona } from "../engine/types";

export const RIVALS: RivalPersona[] = [
  { id: "yolo", name: "영끌러 민준", emoji: "🔥", desc: "레버리지와 한 방을 믿는 공격형 투자자", risk: 0.8, bias: { invest: 1.2, coin: 0.8, re: 1, risky: 0.6, luxury: 0.3, safe: -0.8 } },
  { id: "safe", name: "적금왕 서연", emoji: "🏦", desc: "리스크는 질색. 아끼고 모으는 안정형", risk: -0.8, bias: { safe: 1.2, frugal: 1, edu: 0.4, risky: -1, coin: -1, luxury: -1 } },
  { id: "gambler", name: "도박사 태호", emoji: "🎲", desc: "확률은 무시, 감으로 사는 승부사", risk: 1, bias: { risky: 1.2, coin: 1.2, fame: 0.4, safe: -1 } },
  { id: "scholar", name: "학벌러 지우", emoji: "🎓", desc: "공부와 자격증이 답이라는 스펙형", risk: -0.3, bias: { edu: 1.4, safe: 0.4, global: 0.6, risky: -0.3 } },
  { id: "ceo", name: "창업가 하린", emoji: "🚀", desc: "월급으론 부자 못 된다. 무조건 사업", risk: 0.5, bias: { biz: 1.4, tech: 0.6, risky: 0.3, fame: 0.3 } },
  { id: "heir", name: "금수저 도윤", emoji: "👑", desc: "물려받을 게 많아 여유로운 한량", risk: 0.2, bias: { luxury: 1, happy: 0.8, fame: 0.5, frugal: -1 } },
];
