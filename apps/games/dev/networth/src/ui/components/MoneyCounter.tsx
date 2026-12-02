import { useEffect, useRef, useState } from "react";
import { formatMoney } from "../../engine/money";

/** 숫자가 올라가는/내려가는 애니메이션 */
export function MoneyCounter({ value, duration = 900, className = "" }: { value: number; duration?: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    const b = value;
    if (a === b) return;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      // 픽셀 느낌: 12단계로 끊어서
      const stepped = Math.round(e * 12) / 12;
      setShown(a + (b - a) * stepped);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = b;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      from.current = b;
    };
  }, [value, duration]);
  return <span className={className}>{formatMoney(shown)}</span>;
}
