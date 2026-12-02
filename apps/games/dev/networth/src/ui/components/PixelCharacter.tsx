import { useMemo } from "react";
import { PALETTES, spriteDataUrl, stageForAge, type Mood } from "../pixel/sprites";

interface Props {
  age: number;
  mood?: Mood;
  /** 플레이어 순서 (색상) */
  slot?: number;
  size?: number;
  className?: string;
  bob?: boolean;
}

export function PixelCharacter({ age, mood = "normal", slot = 0, size = 160, className = "", bob = true }: Props) {
  const stage = stageForAge(age);
  const src = useMemo(() => spriteDataUrl(stage, mood, PALETTES[slot % PALETTES.length]), [stage, mood, slot]);
  return (
    <img
      src={src}
      alt={`${age}살 캐릭터`}
      className={`pixel ${bob ? "bob" : ""} ${className}`}
      style={{ width: size, height: (size * 24) / 16 }}
      draggable={false}
    />
  );
}
