#!/bin/sh
# يمنع أي دفع يشيل أو ينقل ملفات داتا/حالة من جذر الريبو.
DATA="content_plan.json content_today.json config.json comments.json matrix.json metrics.json views.json status_seed.json agents_feed.json hr_feed.json chain.json pipeline_last.json"
BASE="${1:-origin/main}"
bad=0
# المرحلة المسموح فحصها: لو فيه تغييرات مضافة (staged) نفحصها هي، وإلا الفرق مع الأصل.
if git diff --cached --quiet 2>/dev/null; then
  DIFF_ARGS="$BASE"
else
  DIFF_ARGS="--cached $BASE"
fi
for f in $DATA; do
  st=$(git diff --name-status $DIFF_ARGS -- "$f" 2>/dev/null | awk '{print $1}' | tr '\n' ' ')
  case "$st" in
    *D*|*R*) echo "STOP: $f اتشال أو اتنقل ($st)"; bad=1 ;;
  esac
done
# حارس تاني: أي علامة تعارض جيت جوه ملف داتا = الملف مش JSON سليم والصفحة هتقع
for f in $DATA; do
  if [ -f "$f" ] && grep -q "^<<<<<<< " "$f"; then
    echo "STOP: $f فيه علامات تعارض جيت"; bad=1
  fi
done
for f in $DATA; do
  case "$f" in
    *.json) if [ -f "$f" ] && ! python3 -c "import json,sys;json.load(open(sys.argv[1],encoding='utf-8'))" "$f" 2>/dev/null; then
      echo "STOP: $f مش JSON سليم"; bad=1
    fi ;;
  esac
done
[ "$bad" = 0 ] && echo "ok: ملفات الداتا سليمة"
exit $bad
