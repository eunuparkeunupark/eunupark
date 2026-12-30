#!/usr/bin/env bash
# EP Chill 의 통화 엔진(apps/chill/js/call.js)을 Connect 의 채팅 통화가 쓰게 복사한다.
# 앱마다 자기 폴더만 배포되므로 복사본을 커밋한다. apps/connect/public/call/engine.js 는 직접 고치지 말고 Chill 것을 고친 뒤 이 스크립트를 돌린다.
#   scripts/sync-call.sh          복사
#   scripts/sync-call.sh --check  복사본이 정본과 같은지만 확인(다르면 exit 1)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/apps/chill/js/call.js"; DST="$ROOT/apps/connect/public/call/engine.js"
if [ "${1:-}" = "--check" ]; then
  cmp -s "$SRC" "$DST" || { echo "다름: apps/connect/public/call/engine.js (scripts/sync-call.sh 실행 필요)"; exit 1; }
else mkdir -p "$(dirname "$DST")"; cp "$SRC" "$DST"; fi
