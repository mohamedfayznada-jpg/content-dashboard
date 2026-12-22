#!/bin/sh
# يمنع أي دفع يشيل أو ينقل ملفات داتا/حالة من جذر الريبو.
DATA="content_plan.json content_today.json config.json comments.json matrix.json metrics.json views.json status_seed.json"
BASE="${1:-origin/main}"
bad=0
for f in $DATA; do
  st=$(git diff --name-status "$BASE"..HEAD -- "$f" 2>/dev/null | awk '{print $1}' | tr '\n' ' ')
  case "$st" in
    *D*|*R*) echo "STOP: $f اتشال أو اتنقل ($st)"; bad=1 ;;
  esac
done
[ "$bad" = 0 ] && echo "ok: ملفات الداتا سليمة"
exit $bad
