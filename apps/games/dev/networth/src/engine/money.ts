/** 50억 / 14억 2000만원 / 3200만원 / 85만원 / 0원 */
export function formatMoney(won: number): string {
  if (!Number.isFinite(won)) return "0원";
  const neg = won < 0;
  let v = Math.abs(Math.round(won));
  const jo = Math.floor(v / 1e12);
  v -= jo * 1e12;
  const eok = Math.floor(v / 1e8);
  v -= eok * 1e8;
  const man = Math.floor(v / 1e4);
  const parts: string[] = [];
  if (jo) parts.push(`${jo}조`);
  if (eok) parts.push(`${eok}억`);
  if (man && !jo) parts.push(`${man}만`);
  let s: string;
  if (parts.length === 0) s = `${Math.abs(Math.round(won)).toLocaleString("ko-KR")}원`;
  else if (man && !jo) s = parts.join(" ") + "원";
  else s = parts.join(" ");
  return (neg ? "-" : "") + s;
}

/** +1억 2000만원 / -350만원 */
export function formatDelta(won: number): string {
  if (Math.abs(won) < 1) return "±0원";
  return (won > 0 ? "+" : "") + formatMoney(won);
}

/** 짧은 표기: 14.2억 / 3200만 */
export function formatShort(won: number): string {
  const a = Math.abs(won);
  const sign = won < 0 ? "-" : "";
  if (a >= 1e12) return `${sign}${(a / 1e12).toFixed(1).replace(/\.0$/, "")}조`;
  if (a >= 1e8) return `${sign}${(a / 1e8).toFixed(1).replace(/\.0$/, "")}억`;
  if (a >= 1e4) return `${sign}${Math.round(a / 1e4)}만`;
  return `${sign}${Math.round(a)}원`;
}
