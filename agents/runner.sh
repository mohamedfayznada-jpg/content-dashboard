#!/usr/bin/env bash
# runner.sh <role> <task-file> [context-file ...]
set -euo pipefail
if [ "$#" -lt 2 ]; then
  echo "usage: $0 <role> <task-file> [context-file ...]" >&2
  exit 2
fi
ROLE="$1"
TASK_FILE="$2"
shift 2

# منع path traversal في اسم الدور
if [[ ! "$ROLE" =~ ^[a-z0-9-]+$ ]]; then
  echo "invalid role name: $ROLE" >&2
  exit 2
fi

PROFILE="${PROFILE:-A}"
PROFILE_HOME="${PROFILE_BASE:-/home/sandbox/profiles}/$PROFILE"
[ -d "$PROFILE_HOME" ] || { echo "profile $PROFILE مش موجود: $PROFILE_HOME" >&2; exit 1; }

AGY="${AGY:-$(command -v agy || echo /home/sandbox/.local/bin/agy)}"
AGENTS="$(cd "$(dirname "$0")" && pwd)"
ROLE_FILE="$AGENTS/$ROLE.md"
[ -f "$ROLE_FILE" ] || { echo "role file not found: $ROLE_FILE" >&2; exit 1; }
[ -f "$TASK_FILE" ] || { echo "task file not found: $TASK_FILE" >&2; exit 1; }

RUNS="${RUNS:-/tmp/team/runs}"
WORK="${WORK:-/tmp/team/work}"
mkdir -p "$RUNS" "$WORK"

STAMP=$(date +%H%M%S)
OUT="$RUNS/${STAMP}-${ROLE}.md"
PROMPT="$(mktemp /tmp/team/.p-${STAMP}-${ROLE}.XXXXXX)"
trap 'rm -f "$PROMPT"' EXIT

{
  echo "إنت وكيل في فريق إنتاج محتوى. دورك: $(sed -n 's/^title: //p' "$ROLE_FILE")"
  echo "التعليمات دي بتاعة دورك، التزم بيها حرفيًا:"
  echo "-----"
  awk 'BEGIN{n=0} /^---$/{n++; next} n>=2' "$ROLE_FILE"
  echo "-----"
  echo "=== المهمة ==="
  cat "$TASK_FILE"
  for c in "$@"; do
    echo
    echo "=== مدخل من وكيل سابق: $(basename "$c") ==="
    cat "$c"
  done
  echo
  echo "=== قواعد الإخراج ==="
  echo "اكتب الناتج النهائي بس بالعربي المصري المهني، من غير مقدمات ومن غير تعليق على نفسك."
  echo "لو محتاج معلومة من مصدر ومش لاقيها، اكتب «مفيش بيانات» بدل ما تألّف."
  echo "متعدّلش أي ملف بره مجلد العمل. في آخر سطر اكتب: DONE"
} > "$PROMPT"

cd "$WORK"
HOME="$PROFILE_HOME" timeout 240 "$AGY" -p "$(cat "$PROMPT")" \
  --model gemini-helium-medium --dangerously-skip-permissions > "$OUT" 2>"$OUT.err" || true
echo "exit=$?" >> "$OUT.err"
echo "$OUT"
