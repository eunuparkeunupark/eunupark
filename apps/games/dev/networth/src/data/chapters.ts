import type { Chapter } from "../engine/types";

export const CHAPTERS: Chapter[] = [
  { n: 1, age: 0, title: "출생", next: 3 },
  { n: 2, age: 3, title: "영유아기", next: 5 },
  { n: 3, age: 5, title: "유치원", next: 8 },
  { n: 4, age: 8, title: "초등학교 입학", next: 11 },
  { n: 5, age: 11, title: "초등 고학년", next: 14 },
  { n: 6, age: 14, title: "중학교", next: 17 },
  { n: 7, age: 17, title: "고등학교", next: 19 },
  { n: 8, age: 19, title: "입시", next: 21 },
  { n: 9, age: 21, title: "대학 · 군대", next: 25 },
  { n: 10, age: 25, title: "취업", next: 29 },
  { n: 11, age: 29, title: "독립", next: 33 },
  { n: 12, age: 33, title: "결혼 · 가족", next: 42 },
  { n: 13, age: 42, title: "커리어 · 투자", next: 55 },
  { n: 14, age: 55, title: "중년의 갈림길", next: 70 },
  { n: 15, age: 70, title: "노년 · 유산", next: 80 },
];
