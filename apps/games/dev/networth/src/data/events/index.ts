import type { GameEvent } from "../../engine/types";
import { CH01 } from "./ch01";
import { CH02 } from "./ch02";
import { CH03 } from "./ch03";
import { CH04 } from "./ch04";
import { CH05 } from "./ch05";
import { CH06 } from "./ch06";
import { CH07 } from "./ch07";
import { CH08 } from "./ch08";
import { CH09 } from "./ch09";
import { CH10 } from "./ch10";
import { CH11 } from "./ch11";
import { CH12 } from "./ch12";
import { CH13 } from "./ch13";
import { CH14 } from "./ch14";
import { CH15 } from "./ch15";
import { EXTRA_A } from "./extraA";
import { EXTRA_B } from "./extraB";
import { EXTRA_C } from "./extraC";

const BASE: Record<number, GameEvent[]> = {
  1: CH01,
  2: CH02,
  3: CH03,
  4: CH04,
  5: CH05,
  6: CH06,
  7: CH07,
  8: CH08,
  9: CH09,
  10: CH10,
  11: CH11,
  12: CH12,
  13: CH13,
  14: CH14,
  15: CH15,
};

/** 챕터별 메인 이벤트 풀 (기본 + 추가 팩) */
export const CHAPTER_EVENTS: Record<number, GameEvent[]> = Object.fromEntries(
  Object.entries(BASE).map(([k, list]) => [k, [...list, ...(EXTRA_A[+k] ?? []), ...(EXTRA_B[+k] ?? []), ...(EXTRA_C[+k] ?? [])]]),
);
