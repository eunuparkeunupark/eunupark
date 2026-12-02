import { CHAPTERS } from "../../data/chapters";
import { PixelCharacter } from "./PixelCharacter";

export function ChapterBar({ index, age, slot = 0 }: { index: number; age: number; slot?: number }) {
  const n = CHAPTERS.length;
  const pos = (i: number) => 6 + (i / (n - 1)) * 88;
  const left = `clamp(52px, ${pos(index)}%, calc(100% - 52px))`;
  return (
    <div className="chapter-bar" role="progressbar" aria-valuemin={1} aria-valuemax={n} aria-valuenow={index + 1}>
      <div className="fill" style={{ width: left }} />
      {CHAPTERS.map((c, i) => (
        <div key={c.n} className="tick" style={{ left: `${pos(i)}%` }} title={`${c.title} (${c.age}살)`} />
      ))}
      <div className="marker" style={{ left }}>
        <PixelCharacter age={age} slot={slot} size={22} bob={false} />
      </div>
      <div className="pill" style={{ left }}>
        챕터 {CHAPTERS[index]?.n ?? n}
      </div>
    </div>
  );
}
