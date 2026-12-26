#!/usr/bin/env bash
# packages/wae-ui (공통 디자인 규격) 를 각 앱으로 복사한다.
# 앱마다 Vercel 프로젝트의 Root Directory 가 apps/<name> 이고, 자기 폴더가 바뀐 커밋만 배포하므로
# 공통 파일을 앱 밖에서 불러오지 않고 복사본을 커밋한다. 정본을 고친 뒤 이 스크립트를 돌린다.
#   scripts/sync-ui.sh          복사
#   scripts/sync-ui.sh --check  복사본이 정본과 같은지만 확인(다르면 exit 1)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/packages/wae-ui"
# 대상 폴더 : 복사할 파일들
TARGETS=(
  "apps/auth/public/wae:wae.css"
  "apps/home/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/admin/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/memo/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/studio/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/studio/design/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/studio/video/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/studio/music/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/studio/photo/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/studio/house/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/fitness/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/group/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/tbh/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/chill/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js wae-peer.js"
  "apps/world/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js wae-peer.js"
  "apps/lightworld/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js wae-peer.js"
  "apps/games/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/connect/public/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/invest/public/wae:wae.css wae-shell.js wae-lang.js wae-fullscreen.js"
  "apps/hot/src/wae:wae.css wae-lang.js wae-fullscreen.js"
  "apps/study/src/wae:wae.css wae-lang.js wae-lang.d.ts"
  "apps/pin/src/wae:wae.css wae-lang.js wae-fullscreen.js"
)
check=0; [ "${1:-}" = "--check" ] && check=1
bad=0
for t in "${TARGETS[@]}"; do
  dir="${t%%:*}"; files="${t#*:}"
  for f in $files; do
    if [ $check -eq 1 ]; then
      cmp -s "$SRC/$f" "$ROOT/$dir/$f" || { echo "다름: $dir/$f (scripts/sync-ui.sh 실행 필요)"; bad=1; }
    else
      mkdir -p "$ROOT/$dir"; cp "$SRC/$f" "$ROOT/$dir/$f"
    fi
  done
done
exit $bad
