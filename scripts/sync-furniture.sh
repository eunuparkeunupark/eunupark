#!/usr/bin/env bash
# EP Studio House 의 가구·문·창·바닥/벽 무늬 코드(apps/studio/house/js)를 EP World 의 집(apps/world/js/home)이 쓰게 복사한다.
# 앱마다 자기 폴더만 배포되므로 복사본을 커밋한다. apps/world/js/house 는 직접 고치지 말고 정본(studio/house)을 고친 뒤 이 스크립트를 돌린다.
#   scripts/sync-furniture.sh          복사
#   scripts/sync-furniture.sh --check  복사본이 정본과 같은지만 확인(다르면 exit 1)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="$ROOT/apps/studio/house/js"; DST="$ROOT/apps/world/js/house"
FILES="catalog.js kit.js props.js openings.js tex.js pix.js texwork.js plan.js util.js"
bad=0; mkdir -p "$DST"
for f in $FILES; do
  # three 는 world 의 importmap 것을 쓴다(두 번 받지 않게)
  out="$(sed "s#'../vendor/three.module.min.js'#'three'#" "$SRC/$f"; echo x)"; out="${out%x}"
  if [ "${1:-}" = "--check" ]; then
    printf '%s' "$out" | cmp -s - "$DST/$f" || { echo "다름: apps/world/js/house/$f (scripts/sync-furniture.sh 실행 필요)"; bad=1; }
  else printf '%s' "$out" > "$DST/$f"; fi
done
exit $bad
