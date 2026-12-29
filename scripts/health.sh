#!/usr/bin/env bash
# 모든 서비스가 열리는지 + 로그인 서버·DB·새 오류(.github/workflows/health.yml). 문제를 한 줄씩 출력하고, 있으면 1 로 끝남
set -u
get() { curl -sS -L -m 20 --retry 3 --retry-delay 10 --retry-all-errors -w '\n%{http_code}' "$1" 2>/dev/null; }
check() { local c; c=$(get "https://$1" | tail -1); [ "$c" = 200 ] || echo "- $1 이 안 열려요 (${c:-응답 없음})"; }
export -f get check
out=$(printf '%s\n' eunupark.com auth.eunupark.com/login {admin,memo,whyhot,study,invest,pin,connect,games,studio,fitness,group,world,chill}.eunupark.com | xargs -P 8 -I{} bash -c 'check {}')
h=$(get https://auth.eunupark.com/api/record?health=1 | head -n -1)
if ! grep -q '"ok":true' <<<"$h"; then out+=$'\n''- 로그인 서버나 데이터베이스가 응답하지 않아요'
else n=$(grep -oE '"newErrors":[0-9]+' <<<"$h" | cut -d: -f2); [ "${n:-0}" -gt 0 ] && out+=$'\n'"- 새 화면 오류 ${n}종류: https://admin.eunupark.com/reports 의 오류 탭"; fi
# Chill 손님 입장·푸시 알림이 있는 함수: 알림 공개 키(누구나 받는 값)가 나오면 살아 있고 서명 키도 만들어진다
g=$(curl -sS -m 20 --retry 3 --retry-delay 10 --retry-all-errors -X POST -H 'Origin: https://chill.eunupark.com' -H 'Content-Type: application/json' -d '{"push":{"a":"key"}}' https://auth.eunupark.com/api/guest 2>/dev/null)
grep -qE '"key":"[A-Za-z0-9_-]{87}"' <<<"$g" || out+=$'\n''- Chill 손님 입장·푸시 알림 서버가 응답하지 않아요'
out=$(sed '/^$/d' <<<"$out")
[ -z "$out" ] && { echo "모두 정상"; exit 0; }
echo "$out"; exit 1
