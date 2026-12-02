// 클라이언트 → 서버(/api/networth/*) AI 호출.
// 비밀번호(임시)가 맞을 때만 AI를 쓰고, 틀림/실패/타임아웃/키 없음이면 항상 로컬 결과로 폴백.
import { sanitizePlan, type DirectorPlan, type DirectorRequest, type RawPlan } from "./director";

export interface AiStatus {
  /** 서버에 API 키가 있는지 */
  ai: boolean;
  /** 비밀번호가 맞았는지 */
  passOk?: boolean;
  model?: string;
}

const API = "/api/networth";
const PASS_KEY = "networth.pass";
let status: AiStatus | null = null;
let pass = "";
try {
  pass = localStorage.getItem(PASS_KEY) ?? "";
} catch {
  /* 저장소 사용 불가 */
}

export function setPass(p: string) {
  pass = p;
  try {
    if (p) localStorage.setItem(PASS_KEY, p);
    else localStorage.removeItem(PASS_KEY);
  } catch {
    /* 저장소 사용 불가 */
  }
}

export function hasPass() {
  return !!pass;
}

function headers(json = false): Record<string, string> {
  const h: Record<string, string> = {};
  if (json) h["Content-Type"] = "application/json";
  if (pass) h["x-networth-pass"] = pass;
  return h;
}

export async function checkAi(): Promise<AiStatus> {
  try {
    const r = await fetchWithTimeout(`${API}/health`, { method: "GET", headers: headers() }, 5000);
    status = r.ok ? ((await r.json()) as AiStatus) : { ai: false };
  } catch {
    status = { ai: false };
  }
  return status;
}

export function aiOn() {
  return !!status?.ai && !!status?.passOk;
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

async function postJson<T>(url: string, body: unknown, ms: number): Promise<T | null> {
  try {
    const r = await fetchWithTimeout(url, { method: "POST", headers: headers(true), body: JSON.stringify(body) }, ms);
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

export async function requestPlan(req: DirectorRequest, fallback: DirectorPlan): Promise<DirectorPlan> {
  if (!aiOn()) return fallback;
  const raw = await postJson<RawPlan>(`${API}/director`, req, 55_000);
  if (!raw) return fallback;
  return sanitizePlan(raw, req, fallback);
}

export interface ChronicleOut {
  headline: string;
  players: { id: string; title: string; epilogue: string; lines: { index: number; text: string }[] }[];
}

export async function requestChronicle(payload: unknown): Promise<ChronicleOut | null> {
  if (!aiOn()) return null;
  return postJson<ChronicleOut>(`${API}/chronicle`, payload, 58_000);
}
