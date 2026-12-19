#!/usr/bin/env bash
# runner.sh <role> <task-file> [context-file ...]
#
# PROFILE=A  → حساب mohamedfayeznada (الشغل الهندسي: TPM · كوتشينج · أثر باقي)
# PROFILE=B  → حساب mohamedfayznada  (الرعب + الأطفال)
# الافتراضي A. البروفايل = HOME منفصل، وكل واحد فيه جلسة Antigravity بتاعته.
set -uo pipefail
ROLE="$1"; TASK_FILE="$2"; shift 2

PROFILE="${PROFILE:-A}"
PROFILE_HOME="/home/sandbox/profiles/$PROFILE"
[ -d "$PROFILE_HOME" ] || { echo "profile $PROFILE مش موجود: $PROFILE_HOME" >&2; exit 1; }

AGY="${AGY:-$(command -v agy || echo /home/sandbox/.local/bin/agy)}"
AGENTS="$(cd "$(dirname "$0")" && pwd)"
RUNS="${RUNS:-/tmp/team/runs}"
WORK="${WORK:-/tmp/team/work}"
mkdir -p "$RUNS" "$WORK"

STAMP=$(date +%H%M%S)
OUT="$RUNS/${STAMP}-${ROLE}.md"
PROMPT="/tmp/team/.p-${STAMP}-${ROLE}.txt"

{
  echo "إنت وكيل في فريق إنتاج محتوى. دورك: $(sed -n 's/^title: //p' "$AGENTS/$ROLE.md")"
  echo "التعليمات دي بتاعة دورك، التزم بيها حرفيًا:"
  echo "-----"
  awk 'BEGIN{n=0} /^---$/{n++; next} n>=2' "$AGENTS/$ROLE.md"
  echo "-----"
  echo "=== المهمة ==="
  cat "$TASK_FILE"
  for c in "$@"; do echo; echo "=== مدخل من وكيل سابق: $(basename "$c") ==="; cat "$c"; done
  echo
  echo "=== قواعد الإخراج ==="
  echo "اكتب الناتج النهائي بس بالعربي المصري المهني، من غير مقدمات ومن غير تعليق على نفسك."
  echo "لو محتاج معلومة من مصدر ومش لاقيها، اكتب «مفيش بيانات» بدل ما تألّف."
  echo "متعدّلش أي ملف بره مجلد العمل. في آخر سطر اكتب: DONE"
} > "$PROMPT"

cd "$WORK" || exit 1
# -p الأول وقيمته ملزوقة فيه — أي فلاج قبله هيتاخد كأنه البرومت
HOME="$PROFILE_HOME" timeout 240 "$AGY" -p "$(cat "$PROMPT")" \
  --model gemini-helium-medium --dangerously-skip-permissions > "$OUT" 2>"$OUT.err"
echo "exit=$?" >> "$OUT.err"
echo "$OUT"
