#!/bin/sh
# بناء /preview2/.
# قاعدة: ملفات الداتا (matrix.json وأخواتها) بتتنسخ من جذر الموقع زي ما هي.
# الـbuild ممنوع يكتب نسخته الخاصة — أي نسخة تانية بتكسر الميرور وتطلع أرقام مختلفة.
set -e
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC="${CD_REACT_SRC:-/home/sandbox/cd-react}"
cd "$SRC" && npm run build
cp -r dist/. "$ROOT/preview2/"
for f in matrix.json chain.json views.json metrics.json agents_feed.json content_today.json content_plan.json pipeline_last.json; do
  if [ -f "$ROOT/$f" ]; then cp "$ROOT/$f" "$ROOT/preview2/$f"; fi
done
echo "preview2: اتبنى + الداتا اتنسخت من الجذر"
