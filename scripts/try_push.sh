#!/usr/bin/env bash
# يدفع الكوميتات المتراكمة باستخدام التوكن من /tmp/.secrets/gh_token بدون وضعه في رابط الريموت.
set -euo pipefail
cd "$(dirname "$0")/.."
SECRETS_DIR="${CD_SECRETS_DIR:-/tmp/.secrets}"
TOK="$(cat "$SECRETS_DIR/gh_token" 2>/dev/null || true)"
if [ -z "$TOK" ]; then echo "no-token-file"; exit 2; fi

CODE=$(curl -s -m 20 -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $TOK" \
  https://api.github.com/repos/mohamedfayznada-jpg/content-dashboard)
if [ "$CODE" != "200" ]; then echo "token-bad:$CODE"; exit 2; fi

if ! python3 scripts/check-data-json.py >/dev/null 2>&1; then
  echo "json-bad-blocked"
  python3 scripts/check-data-json.py
  exit 4
fi

HDR="Authorization: Basic $(printf 'x-access-token:%s' "$TOK" | base64 -w0 2>/dev/null || printf 'x-access-token:%s' "$TOK" | base64 | tr -d '\n')"
git -c "http.https://github.com/.extraheader=$HDR" fetch -q origin main
if ! git merge-base --is-ancestor origin/main HEAD 2>/dev/null; then
  if ! git -c user.name=views-bot -c user.email=actions@users.noreply.github.com rebase -q origin/main; then
    git rebase --abort 2>/dev/null || true
    echo "rebase-conflict"
    exit 5
  fi
fi
if git -c "http.https://github.com/.extraheader=$HDR" push -q origin main; then
  echo "pushed:$(git log --oneline -1)"
  exit 0
fi
echo "push-failed"
exit 3
