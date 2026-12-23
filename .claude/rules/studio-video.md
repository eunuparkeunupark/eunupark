---
paths:
  - "apps/studio/video/**"
---

# studio/video (`apps/studio/video`, studio.eunupark.com/video/ (`/api/subs` 는 `apps/studio/api/subs.js`))

- 정적 단일 HTML 영상 편집기, SSO + Firestore `video_users/{uid}/projects`(타임라인 JSON).
- 미디어는 브라우저 IndexedDB·PC 폴더(File System Access), MP4 내보내기는 WebCodecs + `vendor/mp4-muxer.js`.
- AI VST 는 브라우저 MediaPipe, 자동 자막은 브라우저 Whisper + `/api/subs`(Claude Haiku, env `ANTHROPIC_API_KEY`)
