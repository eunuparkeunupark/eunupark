#!/usr/bin/env bash
# 저장소 검사. 푸시 전 hook(.claude/hooks/guard-git.sh)과 CI(.github/workflows/ci.yml)가 같이 쓴다.
#   scripts/check.sh          빠른 검사: 인증 서버 테스트, 정적 JS 문법, (firebase/ 가 바뀌었으면) 규칙 테스트
#   scripts/check.sh --rules  빠른 검사 + 규칙 테스트 항상(CI 의 checks 작업. 빌드·브라우저 테스트는 CI 가 따로 나눠 동시에 돌린다)
#   scripts/check.sh --full   전체 검사: 위 + 규칙 테스트 항상 + React 앱 빌드(hot, pin, study) + SSO 브라우저 테스트
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
FULL=0; RULES=0
case "${1:-}" in --full) FULL=1; RULES=1 ;; --rules) RULES=1 ;; esac
fail=0
step() { printf '\n▶ %s\n' "$1"; }
ok()   { printf '  ✓ %s\n' "$1"; }
bad()  { printf '  ✗ %s\n' "$1"; fail=1; }
deps() { [ -d "$1/node_modules" ] || (cd "$1" && npm ci --no-audit --no-fund --silent >/dev/null 2>&1) || (cd "$1" && npm install --no-audit --no-fund --silent >/dev/null 2>&1); }

step "인증 서버 테스트 (apps/auth)"
deps apps/auth
if out=$(cd apps/auth && npm test 2>&1); then ok "$(echo "$out" | grep -E '^# pass' | head -1)"; else bad "apps/auth 테스트 실패"; echo "$out" | grep -E '^not ok|# (pass|fail)' | head -20; fi

step "Connect 단위 테스트 (함께 보낸 시간·추천·가족 트리)"
if out=$(cd apps/connect && node --test test/*.test.mjs 2>&1); then ok "$(echo "$out" | grep -E '^# pass' | head -1)"; else bad "apps/connect 테스트 실패"; echo "$out" | grep -E '^not ok|# (pass|fail)' | head -20; fi

step "보안 단위 테스트 (P2P 값 정리·AI API 입구·Networth 비밀번호·Music Cloud)"
if out=$(node --test tests/unit/*.test.mjs 2>&1); then ok "$(echo "$out" | grep -E '^(#|ℹ) pass' | head -1)"; else bad "tests/unit 실패"; echo "$out" | grep -E '^not ok|✖|(#|ℹ) (pass|fail)' | head -20; fi

step "공통 디자인 복사본 (packages/wae-ui → apps)"
if out=$(scripts/sync-furniture.sh --check 2>&1); then ok "World 집 가구(apps/world/js/house)가 Studio House 와 같음"; else bad "World 집 가구가 Studio House 와 다름: scripts/sync-furniture.sh 를 돌릴 것"; echo "$out" | head -20; fi
if out=$(scripts/sync-call.sh --check 2>&1); then ok "Connect 통화 엔진이 Chill 과 같음"; else bad "Connect 통화 엔진이 Chill 과 다름: scripts/sync-call.sh 를 돌릴 것"; echo "$out"; fi
if out=$(scripts/sync-ui.sh --check 2>&1); then ok "복사본이 정본과 같음"; else bad "복사본이 정본과 다름"; echo "$out" | head -20; fi

step "정적 JS 문법 (빌드 없는 앱들)"
for f in apps/studio/*.js apps/studio/design/assist.js apps/auth/public/*.js apps/invest/public/*.js apps/connect/public/*.js apps/connect/public/call/*.js apps/studio/video/grade.js apps/studio/photo/grade.js packages/wae-ui/*.js; do
  node --check --input-type=module < "$f" 2>/dev/null || { bad "문법 오류: $f"; continue; }
done
# ES 모듈은 --input-type=module 로(파일 경로로 주면 export 가 있는 파일의 문법 오류를 놓친다)
for f in apps/studio/video/js/*.js apps/studio/music/js/*.js apps/studio/photo/js/*.js apps/studio/house/js/*.js apps/group/js/*.js apps/chill/js/*.js apps/tbh/js/*.js apps/chill/js/*/*.js apps/world/js/*.js apps/world/js/*/*.js apps/world/light/js/*.js; do node --check --input-type=module < "$f" 2>/dev/null || bad "문법 오류: $f"; done
node apps/world/tools/make-preload.mjs --check >/dev/null 2>&1 || bad "apps/world/index.html modulepreload 목록이 최신이 아님: node apps/world/tools/make-preload.mjs"
node apps/world/tools/bake-people.cjs --check >/dev/null 2>&1 || bad "apps/world/data/people.bin 이 옷·머리 소스보다 옛것: node apps/world/tools/bake-people.cjs"
node --check apps/games/shared/whygames.js 2>/dev/null || bad "문법 오류: apps/games/shared/whygames.js"
for f in apps/invest/lib/*.js apps/invest/api/*.js apps/connect/api/*.js apps/connect/api/_lib/*.js apps/studio/api/*.js apps/studio/api/_lib/*.js apps/fitness/api/*.js apps/fitness/figures.js apps/fitness/coach.js apps/fitness/reps.js apps/fitness/calendar.js; do node --check "$f" 2>/dev/null || bad "문법 오류: $f"; done
for f in apps/chill/sw.js apps/connect/public/sw.js; do node --check "$f" 2>/dev/null || bad "문법 오류: $f"; done
node scripts/assetlinks.mjs --check >/dev/null || bad "assetlinks.json 이 서로 다르거나 손으로 고쳐짐: node scripts/assetlinks.mjs <SHA-256 지문…>"
[ $fail -eq 0 ] && ok "정적 JS 문법 통과"

# firebase/ 가 바뀌었으면(또는 --full) 규칙 테스트. 에뮬레이터에 Java 가 필요하다. 에뮬레이터는 로컬이라 HTTPS 프록시를 끄고 돌린다(Database 에뮬레이터 규칙 올리기가 프록시로 새면 막힘).
base=$(git merge-base HEAD origin/main 2>/dev/null || echo HEAD~1)
changed=$(git diff --name-only "$base" HEAD 2>/dev/null; git diff --name-only HEAD 2>/dev/null)
if [ $RULES -eq 1 ] || echo "$changed" | grep -q '^firebase/'; then
  step "Firestore·Database·Storage 규칙 테스트 (에뮬레이터)"
  if ! command -v java >/dev/null; then bad "java 가 없어 규칙 테스트를 못 돌림"; else
    deps firebase/test
    if out=$(cd firebase/test && env -u https_proxy -u HTTPS_PROXY -u GLOBAL_AGENT_HTTPS_PROXY npm test 2>&1); then ok "$(echo "$out" | grep -E '^# pass' | head -1)"; else bad "규칙 테스트 실패"; echo "$out" | grep -E '^not ok|# (pass|fail)|Error' | head -20; fi
  fi
fi

if [ $FULL -eq 1 ]; then
  for app in hot pin study; do
    step "빌드: apps/$app"
    deps "apps/$app"
    if out=$(cd "apps/$app" && npm run build 2>&1); then ok "빌드 통과"; else bad "apps/$app 빌드 실패"; echo "$out" | tail -15; fi
  done
fi

if [ $FULL -eq 1 ]; then
  step "SSO 브라우저 테스트 (tests/sso, Playwright)"
  deps tests/sso
  if out=$(node tests/sso/run.cjs 2>&1); then ok "$(echo "$out" | tail -1)"; else bad "SSO 브라우저 테스트 실패"; echo "$out" | grep -vE '^✓' | cut -c1-600 | head -60; fi
fi

echo
if [ $fail -eq 0 ]; then echo "모든 검사 통과"; else echo "검사 실패 — 위 ✗ 항목을 고친 뒤 다시 시도"; fi
exit $fail
