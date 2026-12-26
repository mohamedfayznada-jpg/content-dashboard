#!/usr/bin/env bash
# دورة الأبلكيشن الكاملة — سكربت واحد بيتشغّل بجدولة كل ٢٠ دقيقة.
# الترتيب: sync → metrics → agents-feed → hr-github → refresh_matrix
# كل خطوة بتسجّل نتيجتها؛ اللي بيفشل ما بيوقّفش اللي بعده.
# المفاتيح بتتقرا من البيئة (SUPABASE_SERVICE_KEY / GH_TOKEN) وبتتكتب في /tmp/.secrets
# (بره الريبو) عشان السكربتات القديمة تشتغل زي ما هي.
set -u
cd "$(dirname "$0")/.." || exit 1
ROOT="$(pwd)"

# الدورة بتشتغل في worktree منفصل عشان محدش يعمل reset --hard على النسخة الحيّة.
# النسخة الحيّة (ROOT) بتفضل للقراءة بس؛ الدورة بتحسب في WT وبتدفع من هناك.
if [ -z "${CD_CYCLE_WT:-}" ]; then
  WT="${CD_CYCLE_WT_PATH:-/tmp/cd-cycle-wt}"
  if [ ! -d "$WT/.git" ] && [ ! -f "$WT/.git" ]; then
    rm -rf "$WT" 2>/dev/null
    git -C "$ROOT" worktree add --detach "$WT" origin/main >/dev/null 2>&1 || {
      echo "worktree: تعذّر إنشاء $WT — الدورة هتشتغل في النسخة الحيّة" >&2; WT=""; }
  fi
  if [ -n "$WT" ]; then
    git -C "$WT" fetch -q origin main >/dev/null 2>&1
    git -C "$WT" reset --hard -q origin/main >/dev/null 2>&1
    CD_CYCLE_WT=1 CD_CYCLE_WT_PATH="$WT" CD_LIVE_ROOT="$ROOT" exec bash "$WT/scripts/pipeline.sh" "$@"
  fi
fi
STAMP="$(date -Iseconds)"
LOG="/tmp/pipeline-$(date +%Y%m%d).log"
REPO="https://x-access-token:${GH_TOKEN:-}@github.com/mohamedfayznada-jpg/content-dashboard.git"

mkdir -p /tmp/.secrets
if [ -n "${SUPABASE_SERVICE_KEY:-}" ]; then
  printf '{"service_role": "%s"}' "$SUPABASE_SERVICE_KEY" > /tmp/.secrets/sb_keys.json
  chmod 600 /tmp/.secrets/sb_keys.json
fi
if [ -n "${GH_TOKEN:-}" ]; then
  printf '%s' "$GH_TOKEN" > /tmp/.secrets/gh_token
  chmod 600 /tmp/.secrets/gh_token
fi

steps_ok=""
steps_fail=""
run() {
  local name="$1"; shift
  local t0 t1 code tail
  t0=$(date +%s)
  echo "=== $(date -Iseconds) $name" >> "$LOG"
  "$@" >> "$LOG" 2>&1
  code=$?
  t1=$(date +%s)
  # القطع لازم يكون على حروف UTF-8 مش بايتات — cut -c كان بيقطع الحرف العربي نصين
  # فيطلّع ملف JSON مش UTF-8 سليم (guard-data وقف الدورة بسببها).
  tail=$(tail -n 3 "$LOG" | tr '\n' ' ' | python3 -c "import sys;sys.stdout.write(sys.stdin.buffer.read().decode('utf-8','replace')[:240])")
  if [ "$code" = 0 ]; then steps_ok="$steps_ok $name"; else steps_fail="$steps_fail $name:$code"; fi
  python3 - "$name" "$code" "$((t1 - t0))" "$tail" <<'PY' >> /tmp/.pipeline_steps
import json, sys
print(json.dumps({"name": sys.argv[1], "code": int(sys.argv[2]), "secs": int(sys.argv[3]), "tail": sys.argv[4]}))
PY
}

GEN_FILES="matrix.json views.json metrics.json agents_feed.json hr_feed.json chain.json pipeline_last.json content_plan.json content_today.json"

# تعارض في ملف مولّد = مش مشكلة محتوى: بناخد نسخة origin ونكمل. الدورة الجاية بتعيد
# توليدها. قبل كده كان التعارض بيسيب rebase مفتوح وبيوقف الدورة (حصل مرتين).
rebase_or_take_origin() {
  git fetch -q origin main 2>/dev/null || return 0
  if git rebase -q origin/main 2>/dev/null; then return 0; fi
  # تعارض في ملف مولّد: بناخد نسخة origin للملفات المولّدة بس، وبعدين **بنكمّل الـrebase**
  # لحد الآخر. قبل كده كنا بنعمل abort فبنفضل متأخرين عن origin والـpush بيترفض
  # بـnon-fast-forward كل مرة (ده كان سبب push-failed المتكرر).
  for f in $GEN_FILES; do
    git checkout -q --ours -- "$f" 2>/dev/null || git checkout -q origin/main -- "$f" 2>/dev/null || true
  done
  git add $GEN_FILES 2>/dev/null || true
  if GIT_EDITOR=true git rebase --continue >/dev/null 2>&1; then
    echo "rebase: تعارض في ملفات مولّدة — أخدت نسخة origin وكمّلت"
    return 0
  fi
  git rebase --abort 2>/dev/null || true
  echo "rebase: تعارض مش مولّد — رجعت للـrebase قبلها"
  return 0
}

# السباق بين الدورة المحلية والـAction كان بيكسر الـpush كل شوية. الحل: كاتب واحد في الوقت
# الواحد. الدور المحلي هو الكاتب الأساسي، والـAction بيبقى watchdog: بيدخل يكتب بس لو مفيش
# دورة محلية عدّت على origin خلال 45 دقيقة (يعني الوكيل واقف).
if [ "${PIPELINE_ROLE:-local}" = "action" ]; then
  # بنقيس على آخر كوميت دورة تحديدًا، مش أي كوميت — عشان كوميت محتوى من وكيل تاني
  # ما يقنعش الـAction إن الدورة لسه حيّة.
  A_CT=$(git log -1 --format=%ct --grep='دورة الأبلكيشن' origin/main 2>/dev/null || echo 0)
  if [ "${A_CT:-0}" != "0" ] && [ $(( $(date +%s) - A_CT )) -lt "${WATCHDOG_MIN:-2700}" ]; then
    echo "action-watchdog: فيه دورة حديثة على origin — مفيش كتابة من الـAction"
    exit 0
  fi
fi

# Pages بيعمل بناء لكل دفعة، ولو دُفعت كوميتات ورا بعض في ثواني البناء القديم بيتلغي
# والموقع بيفضل على النسخة القديمة لحد ما يخلص اللي بعده. فبنباعد الدفعات: مسافة دقيقة
# على الأقل، وبنستنى أي بناء شغّال يخلص قبل ما ندفع.
API_REPO="https://api.github.com/repos/mohamedfayznada-jpg/content-dashboard"
PUSH_STAMP=/tmp/.pipeline_last_push

pages_idle() {
  [ -n "${GH_TOKEN:-}" ] || return 0
  curl -s -m 10 -H "Authorization: Bearer $GH_TOKEN" \
    "$API_REPO/actions/runs?per_page=6" 2>/dev/null | python3 -c '
import json,sys
try: d=json.load(sys.stdin)
except Exception: print("idle"); raise SystemExit
busy=[r for r in d.get("workflow_runs",[]) if "pages" in (r.get("name") or "") and r.get("status") in ("queued","in_progress","waiting")]
print("busy" if busy else "idle")' 2>/dev/null || echo idle
}

wait_before_push() {
  # مسافة ٦٠ ثانية على الأقل بين دفعتين
  if [ -f "$PUSH_STAMP" ]; then
    last=$(cat "$PUSH_STAMP" 2>/dev/null || echo 0)
    [ -n "$last" ] || last=0
    gap=$(( $(date +%s) - last ))
    if [ "$gap" -lt 60 ]; then sleep $((60 - gap)); fi
  fi
  # نستنى بناء Pages الشغّال يخلص (بحد أقصى ٩٦ ثانية) عشان ما نلغيهوش
  i=0
  while [ $i -lt 5 ]; do
    [ "$(pages_idle)" = "idle" ] && break
    sleep 8; i=$((i+1))
  done
  date +%s > "$PUSH_STAMP"
}

rebase_or_take_origin

rm -f /tmp/.pipeline_steps

# الـAction بيشغّل نفس الدورة على كل push وكمان كل 20 دقيقة، فلو الاتنين اشتغلوا في نفس
# اللحظة بيتعارضوا في الملفات المولّدة (views.json و matrix.json) والدورة تقف. لو فيه دورة
# عدّت على origin خلال آخر 5 دقايق، الدورة المحلية دي مش محتاجة تشتغل.
git fetch -q origin main 2>/dev/null || true

LAST_CT=$(git log -1 --format=%ct origin/main 2>/dev/null || echo 0)
LAST_MSG=$(git log -1 --format=%s origin/main 2>/dev/null || echo "")
if [ "${PIPELINE_FORCE:-0}" != "1" ] && [ "${LAST_CT:-0}" != "0" ] && [ $(( $(date +%s) - LAST_CT )) -lt 300 ] && printf '%s' "$LAST_MSG" | grep -q "دورة الأبلكيشن"; then
  echo "skip: فيه دورة حديثة على origin ($LAST_MSG)"
  exit 0
fi


run sync python3 scripts/sync.py
run metrics python3 scripts/metrics.py
run agents-feed python3 scripts/agents-feed.py
run hr-github python3 scripts/hr-github.py
run ensure-tasks python3 scripts/ensure_tasks.py
run refresh-matrix python3 scripts/refresh_matrix.py
run production python3 scripts/production.py
run chain python3 scripts/chain.py

# بصمة الداتا: الصفحات بتقراها وتعرف إن فيه تغيير
FP=$(python3 - <<'PY'
import json, hashlib
h = hashlib.sha1()
for f in ("matrix.json", "agents_feed.json", "hr_feed.json", "views.json", "metrics.json"):
    try:
        h.update(open(f, "rb").read())
    except Exception:
        pass
print(h.hexdigest()[:16])
PY
)

python3 - "$STAMP" "$FP" "$steps_ok" "$steps_fail" <<'PY' > pipeline_last.json
import json, sys, datetime
stamp, fp, ok, fail = sys.argv[1], sys.argv[2], sys.argv[3].split(), sys.argv[4].split()
steps = []
try:
    steps = [json.loads(l) for l in open("/tmp/.pipeline_steps", encoding="utf-8") if l.strip()]
except Exception:
    pass
print(json.dumps({
    "ran_at": stamp,
    "fingerprint": fp,
    "ok": ok,
    "failed": fail,
    "steps": steps,
    "state": "تمام" if not fail else "فيه خطوة فشلت",
    "source": "scripts/pipeline.sh",
}, ensure_ascii=False, indent=1))
PY

sh scripts/guard-data.sh || { echo "STOP: guard-data رفض الدورة"; exit 1; }
git add -A matrix.json metrics.json views.json agents_feed.json hr_feed.json chain.json content_plan.json content_today.json pipeline_last.json 2>/dev/null
if git diff --cached --quiet; then
  echo "no-changes"
  STATUS="مفيش تغيير في الداتا"
else
  git -c user.name="pipeline-bot" -c user.email="actions@users.noreply.github.com" \
      commit -q -m "دورة الأبلكيشن $(date +%H:%M) — ${steps_ok:-لا شيء}${steps_fail:+ | فشل:$steps_fail}" 2>/dev/null
  STATUS=""
  wait_before_push
  for i in 1 2 3; do
    rebase_or_take_origin
    if [ -n "${GH_TOKEN:-}" ]; then
      git push -q "$REPO" HEAD:main 2>>"$LOG" && { STATUS="pushed:$(git log --oneline -1)"; break; }
    else
      git push -q origin HEAD:main 2>>"$LOG" && { STATUS="pushed:$(git log --oneline -1)"; break; }
    fi
    STATUS="push-failed"
    sleep 5
  done
  # الـAction بيشغّل دورة على كل push، فممكن يسبقنا ويكون دفع قبلنا. لو الـpush فشل،
  # ما نسيبش الريبو متأخر عن origin ولا rebase مفتوح — بنرجع على origin وخلاص.
  if [ "$STATUS" = "push-failed" ]; then
    # ما نضيّعش شغل مش متكومت: بنخزنه في stash قبل الرجوع على origin.
    # (مرة كان فيه شغل سبلاش في الشغل واتمسح بـreset --hard.)
    DIRTY=$(git status --porcelain | wc -l)
    if [ "$DIRTY" != "0" ]; then
      git stash push -q -u -m "pipeline-recovery-$(date +%s)" 2>/dev/null || true
    fi
    # ما نضيّعش أي كوميت محلي مش مدفوع: بنحفظه في فرع إنقاذ قبل الرجوع على origin
    # (الـstash بيحمي غير المتكومت بس، والكوميتات المحلية كانت بتتمسح بالـreset).
    if git rev-parse -q --verify HEAD >/dev/null 2>&1 && ! git merge-base --is-ancestor HEAD origin/main 2>/dev/null; then
      RESCUE="rescue/$(date +%Y%m%d-%H%M%S)"
      if git branch -f "$RESCUE" HEAD 2>/dev/null; then
        echo "push-failed: الكوميتات المحلية محفوظة في فرع $RESCUE"
        ls -1d .git/refs/heads/rescue/* 2>/dev/null | head -n -5 | while read -r b; do
          git branch -D "$(basename "$b")" >/dev/null 2>&1 || true
        done
      fi
    fi
    git fetch -q origin main 2>/dev/null && git reset --hard -q origin/main 2>/dev/null || true
    if [ "$DIRTY" != "0" ]; then
      git stash pop -q 2>/dev/null || echo "push-failed: فيه شغل محفوظ في git stash — راجعه"
    fi
    echo "push-failed: رجعت الريبو على origin"
  fi
fi
# النسخة الحيّة تتحدّث بالـfast-forward بس — مفيش reset --hard عليها
if [ -n "${CD_LIVE_ROOT:-}" ] && [ -d "${CD_LIVE_ROOT:-}/.git" ]; then
  git -C "$CD_LIVE_ROOT" fetch -q origin main 2>/dev/null && \
    git -C "$CD_LIVE_ROOT" merge --ff-only -q origin/main 2>/dev/null || \
    echo "live: النسخة الحيّة مش fast-forward — محتاجة مراجعة يدوية"
fi
echo "$STATUS"
