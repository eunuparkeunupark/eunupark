---
paths:
  - "apps/group/**"
---

# group (`apps/group`, group.eunupark.com)

- 정적 HTML + ES 모듈(`js/`), Discord/Band 같은 그룹: 채널 채팅·통화(WebRTC mesh P2P, Firestore 신호 `call`/`call_signals`, STUN 만·TURN 없음)·플랜 달력·Log.
- 가입은 초대 링크 `?join=<코드>`(`group_invites/{code}` + 규칙이 `joins/{uid}` 의 코드 확인).
- SSO + Firestore `group_groups/{gid}`(channels/messages·plans·log·reads·call).
- `*.eunupark.com` 밖에서는 브라우저 저장 데모(`js/store-local.js`)
