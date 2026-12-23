---
paths:
  - "apps/studio/photo/**"
---

# studio/photo (`apps/studio/photo`, studio.eunupark.com/photo/)

- 정적 단일 HTML 사진 보정 앱(Lightroom Develop 목표), SSO + Firestore `imageedit_users/{uid}/projects`(보정값·기록 JSON + 썸네일)·`presets`.
- 원본 사진은 브라우저 IndexedDB(`epimage`), 보정은 `grade.js` WebGL 셰이더(미리보기·내보내기 공용)
