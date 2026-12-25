#!/usr/bin/env bash
# يدفع الكوميتات المتراكمة باستخدام التوكن من /tmp/.secrets/gh_token (خارج الريبو).
# ملاحظة: رابط الـremote المُدار بيحمل توكن قديم، فبندفع برابط صريح من غير ما نغيّر الـremote.
set -u
cd "$(dirname "$0")/.." || exit 1
TOK=$(cat /tmp/.secrets/gh_token 2>/dev/null || echo "")
if [ -z "$TOK" ]; then echo "no-token-file"; exit 2; fi
REPO="https://x-access-token:${TOK}@github.com/mohamedfayznada-jpg/content-dashboard.git"
CODE=$(curl -s -m 20 -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $TOK" \
  https://api.github.com/repos/mohamedfayznada-jpg/content-dashboard)
if [ "$CODE" != "200" ]; then echo "token-bad:$CODE"; exit 2; fi
# بوابة JSON: مفيش دفع لملفات JSON بايظة أو فيها علامات تعارض
if ! python3 scripts/check-data-json.py >/dev/null 2>&1; then
  echo "json-bad-blocked"; python3 scripts/check-data-json.py; exit 4
fi
git fetch -q "$REPO" main:refs/remotes/origin/main 2>/dev/null
git -c user.name=views-bot -c user.email=actions@users.noreply.github.com \
  rebase -q origin/main 2>/dev/null || true
if git push -q "$REPO" main 2>/dev/null; then
  git fetch -q "$REPO" main:refs/remotes/origin/main 2>/dev/null
  echo "pushed:$(git log --oneline -1)"
  exit 0
fi
echo "push-failed"; exit 3
