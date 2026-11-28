#!/usr/bin/env bash
# End-to-end smoke test against a running `npm run dev` (default http://127.0.0.1:8787).
# Usage: ./scripts/smoke-test.sh [base_url]
set -uo pipefail
BASE="${1:-http://127.0.0.1:8787}"
API="$BASE/api/v1"
TMP="$(mktemp -d)"
EMAIL="smoke$(date +%s)$RANDOM@example.com"
PASS=0; FAIL=0

check() { # name expected actual
  if [[ "$2" == "$3" ]]; then echo "PASS  $1"; PASS=$((PASS+1)); else echo "FAIL  $1 (expected $2, got $3) body: $(head -c 300 "$TMP/body" 2>/dev/null)"; FAIL=$((FAIL+1)); fi
}
code() { curl -s -o "$TMP/body" -w '%{http_code}' "$@"; }
json() { node -e "try{const d=JSON.parse(require('fs').readFileSync('$TMP/body','utf8'));console.log($1)}catch{console.log('')}"; }

check "health"                       200 "$(code "$API/../../health")"
check "readiness (D1/R2/KV)"         200 "$(code "$BASE/health/ready")"
check "unknown route -> 404"         404 "$(code "$API/nope")"

H="$(curl -s -D - -o /dev/null "$BASE/health")"
grep -qi "strict-transport-security" <<<"$H"; check "HSTS header" 0 $?
grep -qi "content-security-policy: default-src 'none'" <<<"$H"; check "CSP header" 0 $?
grep -qi "x-frame-options: DENY" <<<"$H"; check "X-Frame-Options" 0 $?
grep -qi "x-request-id" <<<"$H"; check "X-Request-Id header" 0 $?

B="{\"email\":\"$EMAIL\",\"name\":\"A\",\"password\":\"short\"}"
check "register: weak password -> 400" 400 "$(code -X POST "$API/auth/register" -H 'content-type: application/json' -d "$B")"
check "register: cross-site form -> 403" 403 "$(code -X POST "$API/auth/register" -H 'content-type: text/plain' -d 'x')"
B="{\"email\":\"$EMAIL\",\"name\":\"Smoke\",\"password\":\"CorrectHorse42\",\"client\":\"mobile\"}"
check "register: mobile -> 201"        201 "$(code -X POST "$API/auth/register" -H 'content-type: application/json' -d "$B")"
ACCESS="$(json d.accessToken)"; REFRESH="$(json d.refreshToken)"
B="{\"email\":\"$EMAIL\",\"name\":\"Smoke\",\"password\":\"CorrectHorse42\"}"
check "register: duplicate -> 409"     409 "$(code -X POST "$API/auth/register" -H 'content-type: application/json' -d "$B")"

B="{\"email\":\"$EMAIL\",\"password\":\"WrongPass99\"}"
check "login: wrong password -> 401"   401 "$(code -X POST "$API/auth/login" -H 'content-type: application/json' -d "$B")"
B="{\"email\":\"nobody$RANDOM@example.com\",\"password\":\"WrongPass99\"}"
check "login: unknown email -> 401"    401 "$(code -X POST "$API/auth/login" -H 'content-type: application/json' -d "$B")"
B="{\"email\":\"$EMAIL\",\"password\":\"CorrectHorse42\"}"
H="$(curl -s -D - -o "$TMP/body" -X POST "$API/auth/login" -H 'content-type: application/json' -d "$B")"
grep -qiE "set-cookie: refresh_token=.*HttpOnly.*Secure.*SameSite=Strict|set-cookie: refresh_token=.*SameSite=Strict" <<<"$H"; check "login (web): HttpOnly refresh cookie" 0 $?
check "login (web): no refresh token in body" "undefined" "$(json d.refreshToken)"

check "me: no token -> 401"            401 "$(code "$API/auth/me")"
check "me: forged token -> 401"        401 "$(code "$API/auth/me" -H 'authorization: Bearer aaa.bbb.ccc')"
check "me: valid token -> 200"         200 "$(code "$API/auth/me" -H "authorization: Bearer $ACCESS")"
check "admin as user -> 403"           403 "$(code "$API/admin/users" -H "authorization: Bearer $ACCESS")"

B="{\"refreshToken\":\"$REFRESH\",\"client\":\"mobile\"}"
check "refresh: rotate -> 200"         200 "$(code -X POST "$API/auth/refresh" -H 'content-type: application/json' -d "$B")"
NEW_REFRESH="$(json d.refreshToken)"; ACCESS="$(json d.accessToken)"
B="{\"refreshToken\":\"$REFRESH\",\"client\":\"mobile\"}"
check "refresh: reuse old -> 401"      401 "$(code -X POST "$API/auth/refresh" -H 'content-type: application/json' -d "$B")"
B="{\"refreshToken\":\"$NEW_REFRESH\",\"client\":\"mobile\"}"
check "refresh: family revoked -> 401" 401 "$(code -X POST "$API/auth/refresh" -H 'content-type: application/json' -d "$B")"

printf 'hello from r2 smoke test\n' > "$TMP/hello.txt"
check "upload: html blocked -> 415"    415 "$(code -X POST "$API/files" -H "authorization: Bearer $ACCESS" -H 'content-type: text/html' --data-binary @"$TMP/hello.txt")"
check "upload: no auth -> 401"         401 "$(code -X POST "$API/files" -H 'content-type: text/plain' --data-binary @"$TMP/hello.txt")"
check "upload: txt -> 201"             201 "$(code -X POST "$API/files" -H "authorization: Bearer $ACCESS" -H 'content-type: text/plain' -H 'x-file-name: ..%2F..%2Fetc%2Fhello.txt' --data-binary @"$TMP/hello.txt")"
FILE_ID="$(json d.file.id)"
check "upload: filename sanitized"     "hello.txt" "$(json d.file.file_name)"
check "list files -> 200"              200 "$(code "$API/files" -H "authorization: Bearer $ACCESS")"
check "list contains upload"           1 "$(json d.files.length)"
check "download -> 200"                200 "$(code "$API/files/$FILE_ID/download" -H "authorization: Bearer $ACCESS")"
check "download content matches"       "hello from r2 smoke test" "$(cat "$TMP/body")"
check "download range -> 206"          206 "$(code "$API/files/$FILE_ID/download" -H "authorization: Bearer $ACCESS" -H 'range: bytes=0-4')"
check "range content"                  "hello" "$(cat "$TMP/body")"
check "bad file id -> 400"             400 "$(code "$API/files/not-a-uuid" -H "authorization: Bearer $ACCESS")"
check "other id -> 404"                404 "$(code "$API/files/00000000-0000-4000-8000-000000000000" -H "authorization: Bearer $ACCESS")"
check "delete -> 204"                  204 "$(code -X DELETE "$API/files/$FILE_ID" -H "authorization: Bearer $ACCESS")"
check "deleted -> 404"                 404 "$(code "$API/files/$FILE_ID" -H "authorization: Bearer $ACCESS")"

check "logout -> 204"                  204 "$(code -X POST "$API/auth/logout" -H "authorization: Bearer $ACCESS" -H 'content-type: application/json' -d '{}')"
check "revoked access token -> 401"    401 "$(code "$API/auth/me" -H "authorization: Bearer $ACCESS")"

check "CORS: allowed origin echoed" "http://localhost:3000" "$(curl -s -D - -o /dev/null -X OPTIONS "$API/auth/login" -H 'origin: http://localhost:3000' -H 'access-control-request-method: POST' | tr -d '\r' | awk -F': ' 'tolower($1)=="access-control-allow-origin"{print $2}')"
check "CORS: evil origin not echoed" "" "$(curl -s -D - -o /dev/null -X OPTIONS "$API/auth/login" -H 'origin: https://evil.example' -H 'access-control-request-method: POST' | tr -d '\r' | awk -F': ' 'tolower($1)=="access-control-allow-origin"{print $2}')"

# Lockout + rate limit: hammer login with a bad password (auth limit is 20/min per IP).
B="{\"email\":\"$EMAIL\",\"password\":\"WrongPass99\"}"
LAST=""; for _ in $(seq 1 25); do LAST="$(code -X POST "$API/auth/login" -H 'content-type: application/json' -d "$B")"; done
check "rate limit -> 429"              429 "$LAST"

echo; echo "$PASS passed, $FAIL failed"
rm -rf "$TMP"
[[ $FAIL -eq 0 ]]
