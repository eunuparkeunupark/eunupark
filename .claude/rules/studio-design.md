---
paths:
  - "apps/studio/design/**"
---

# studio/design (`apps/studio/design`, studio.eunupark.com/design/)

- 정적 단일 HTML, SSO + Firestore `design_users/{uid}`.
- Figma 식 오른쪽 속성 패널(X·Y·W·H·회전 수식·스크럽·비율 잠금, 아무것도 안 고르면 페이지: 배경·크기·레이아웃 그리드·눈금자/가이드·문서 색·내보내기), 정렬/분배(Alt+A/D/H/W/S/V, Alt+Shift+H/V), 투명도(1…0)·블렌드·모서리·뒤집기(Shift+H/V)·잠금(Ctrl+Shift+L)·그라디언트(단색/그라디언트 탭, 선형/원형, 방향 버튼 8개)·이미지 보정(자른 모양 따라 안쪽 테두리)·글자 간격/대소문자/취소선·글자 일부만 크기/색/그라디언트/외곽선(run 키 `z`·`g`·`o`/`ow`, 박스 `tgrad`·`tsc`/`tsw`)·텍스트 그림자·스포이드·문서 색 `colors`, 눈금자(Shift+R)·가이드·그리드(Ctrl+') 스냅, Space/H 화면 이동, Alt 복제·거리 측정, 스타일 복사(Ctrl+Alt+C/V), 단축키 창(?), 내보내기 PNG(투명)·JPG·SVG·PDF × 1~3배.
- 새 속성은 DOM `elNode`·캔버스 `drawEl`·SVG `svgEl` 세 곳에 같이 넣는다(README)
