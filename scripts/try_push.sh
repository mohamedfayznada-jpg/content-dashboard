#!/usr/bin/env bash
# يحاول يدفع الكوميتات المتراكمة لو توكن جيت هاب شغال. لو مرفوض، بيخرج بكود 2 من غير ما يعمل حاجة.
set -u
cd "$(dirname "$0")/.." || exit 1
TOK=$(cat /tmp/.secrets/gh_token 2>/dev/null || echo "")
if [ -z "$TOK" ]; then echo "no-token-file"; exit 2; fi
CODE=$(curl -s -m 20 -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $TOK" \
  https://api.github.com/repos/mohamedfayznada-jpg/content-dashboard)
if [ "$CODE" != "200" ]; then echo "token-bad:$CODE"; exit 2; fi
git fetch -q origin main 2>/dev/null && git -c user.name=views-bot -c user.email=actions@users.noreply.github.com \
  pull -q --rebase --no-edit origin main 2>/dev/null
if git push -q origin main 2>/dev/null; then
  echo "pushed:$(git log --oneline -1)"
  exit 0
fi
echo "push-failed"; exit 3
