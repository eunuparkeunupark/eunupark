#!/usr/bin/env bash
# PreToolUse(Bash) 가드. Claude 가 실행하려는 셸 명령을 보고:
#   - git commit: 바뀐 내용에 비밀값(개인키, API 토큰)이 있으면 막는다
#   - git push  : scripts/check.sh 가 실패하면 막는다
# 막을 때는 exit 2 + stderr 로 이유를 Claude 에게 돌려준다. 그 밖의 명령은 바로 통과.
set -u
input=$(cat)
cmd=$(printf '%s' "$input" | jq -r '.tool_input.command // ""' 2>/dev/null)
[ -z "$cmd" ] && exit 0
root="${CLAUDE_PROJECT_DIR:-$(git rev-parse --show-toplevel 2>/dev/null || pwd)}"

# "git", 선택적 -c/-C 옵션들, 그리고 하위 명령. 앞에 cd ... &&, 세미콜론, 반복문 등이 와도 잡는다.
is_git() { printf '%s' "$cmd" | grep -Eq "(^|[;&|({[:space:]])git([[:space:]]+-[cC][[:space:]]+[^[:space:]]+)*[[:space:]]+$1([[:space:]]|$)"; }

# Firebase 웹 API 키(AIza…)는 공개 값이라 막지 않는다. 테스트 파일(*.test.js)의 가짜 키와 이 hook 자체는 검사에서 뺀다.
SECRET_RE='-----BEGIN [A-Z ]*PRIVATE KEY-----|"private_key"[[:space:]]*:|sk-ant-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[bpas]-[A-Za-z0-9-]{10,}'

if is_git commit; then
  cd "$root" || exit 0
  # 같은 명령 안의 git add 가 아직 실행 전일 수 있어, 추적 중인 변경 전체 + 새 파일을 본다.
  hits=$( { git diff HEAD -U0 -- . ':(exclude)*.test.js' ':(exclude).claude/hooks/*' 2>/dev/null | grep -E '^\+' ; git ls-files --others --exclude-standard -z 2>/dev/null | xargs -0 -r grep -IlE -- "$SECRET_RE" 2>/dev/null | sed 's/^/새 파일: /'; } | grep -E -- "$SECRET_RE|^새 파일: " | head -5)
  if [ -n "$hits" ]; then
    echo "커밋 차단: 비밀값으로 보이는 내용이 있다. 키·토큰은 저장소가 아니라 Vercel 환경변수에 넣을 것." >&2
    echo "$hits" | sed -E 's/(PRIVATE KEY-----|sk-ant-|ghp_|github_pat_|AKIA|xox[bpas]-).{0,6}.*/\1… (가림)/' >&2
    exit 2
  fi
fi

if is_git push; then
  if ! out=$("$root/scripts/check.sh" 2>&1); then
    echo "푸시 차단: scripts/check.sh 가 실패했다. 고친 뒤 다시 푸시할 것." >&2
    echo "$out" | tail -40 >&2
    exit 2
  fi
fi
exit 0
