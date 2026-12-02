import { useMemo } from "react";
import { iconUrl } from "../pixel/icons";

/** 16×16 픽셀 아이콘을 원하는 크기로 (계단 현상 유지) */
export function PixelIcon({ name, size = 48, className = "" }: { name: string; size?: number; className?: string }) {
  const src = useMemo(() => iconUrl(name), [name]);
  return <img src={src} alt="" aria-hidden="true" className={`pixel ${className}`} style={{ width: size, height: size, display: "block" }} draggable={false} />;
}
