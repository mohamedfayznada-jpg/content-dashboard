#!/usr/bin/env bash
# يمنع أي دفع يشيل أو ينقل أو يبوّظ ملفات داتا/حالة.
DATA="content_plan.json content_today.json config.json comments.json matrix.json metrics.json views.json status_seed.json agents_feed.json hr_feed.json chain.json pipeline_last.json plan_holds.json youtube_kinds.json council_transcript.json deliveries/index.json"
BASE="${1:-origin/main}"
bad=0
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
python3 scripts/check-data-json.py || bad=1
[ "$bad" = 0 ] && echo "ok: ملفات الداتا سليمة"
exit $bad
