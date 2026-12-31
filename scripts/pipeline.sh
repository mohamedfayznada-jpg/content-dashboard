#!/usr/bin/env bash
# دورة الأبلكيشن الكاملة — سكربت واحد بيتشغّل بجدولة كل ٢٠ دقيقة.
# الترتيب: sync → metrics → agents-feed → hr-github → ensure-tasks → refresh-matrix → production → chain
set -u
cd "$(dirname "$0")/.." || exit 1
ROOT="$(pwd)"

# الدورة بتشتغل في worktree منفصل عشان محدش يعمل reset --hard على النسخة الحيّة.
if [ -z "${CD_CYCLE_WT:-}" ]; then
  WT="${CD_CYCLE_WT_PATH:-/tmp/cd-cycle-wt}"
  if [ ! -d "$WT/.git" ] && [ ! -f "$WT/.git" ]; then
    rm -rf "$WT" 2>/dev/null
    git -C "$ROOT" worktree add --detach "$WT" origin/main >/dev/null 2>&1 || {
      echo "worktree: تعذّر إنشاء $WT — الدورة هتشتغل في النسخة الحيّة" >&2
      WT=""
    }
  fi
  if [ -n "$WT" ]; then
    git -C "$WT" fetch -q origin main >/dev/null 2>&1
    git -C "$WT" reset --hard -q origin/main >/dev/null 2>&1
    CD_CYCLE_WT=1 CD_CYCLE_WT_PATH="$WT" CD_LIVE_ROOT="$ROOT" exec bash "$WT/scripts/pipeline.sh" "$@"
  fi
fi

STAMP="$(date -Iseconds)"
LOG="/tmp/pipeline-$(date +%Y%m%d).log"
touch "$LOG" && chmod 600 "$LOG" 2>/dev/null || true

# تخزين الأسرار بصلاحيات مقفولة (700/600) وبـJSON سليم بدل printf
SECRETS_DIR="${CD_SECRETS_DIR:-/tmp/.secrets}"
mkdir -p "$SECRETS_DIR"
chmod 700 "$SECRETS_DIR"
if [ -n "${SUPABASE_SERVICE_KEY:-}" ]; then
  python3 -c 'import json,os,sys; p=sys.argv[1]; json.dump({"service_role": os.environ["SUPABASE_SERVICE_KEY"]}, open(p,"w",encoding="utf-8"))' "$SECRETS_DIR/sb_keys.json"
  chmod 600 "$SECRETS_DIR/sb_keys.json"
fi
if [ -n "${GH_TOKEN:-}" ]; then
  printf '%s' "$GH_TOKEN" > "$SECRETS_DIR/gh_token"
  chmod 600 "$SECRETS_DIR/gh_token"
fi

# مصادقة git بدون وضع التوكن في رابط الريموت (تمنع تسريبه في الـlogs)
git_push_safe() {
  if [ -n "${GH_TOKEN:-}" ]; then
    local hdr
    hdr="Authorization: Basic $(printf 'x-access-token:%s' "$GH_TOKEN" | base64 -w0 2>/dev/null || printf 'x-access-token:%s' "$GH_TOKEN" | base64 | tr -d '\n')"
    git -c "http.https://github.com/.extraheader=$hdr" push -q origin HEAD:main 2>>"$LOG"
  else
    git push -q origin HEAD:main 2>>"$LOG"
  fi
}

steps_ok=""
steps_fail=""
STEPS_FILE="$(mktemp /tmp/.pipeline_steps.XXXXXX)"
trap 'rm -f "$STEPS_FILE"' EXIT

run() {
  local name="$1"; shift
  local t0 t1 code tail_txt
  t0=$(date +%s)
  echo "=== $(date -Iseconds) $name" >> "$LOG"
  "$@" >> "$LOG" 2>&1
  code=$?
  t1=$(date +%s)
  tail_txt=$(tail -n 3 "$LOG" | tr '\n' ' ' | python3 -c "import sys; sys.stdout.write(sys.stdin.buffer.read().decode('utf-8','replace')[:240])")
  if [ "$code" = 0 ]; then
    steps_ok="$steps_ok $name"
  else
    steps_fail="$steps_fail $name:$code"
  fi
  python3 - "$name" "$code" "$((t1 - t0))" "$tail_txt" <<'PY' >> "$STEPS_FILE"
import json, sys
print(json.dumps({"name": sys.argv[1], "code": int(sys.argv[2]), "secs": int(sys.argv[3]), "tail": sys.argv[4]}, ensure_ascii=False))
PY
}

# دمج نظيف بدون رمي نتائج الدورة الجديدة عند التعارض
sync_with_origin() {
  git fetch -q origin main 2>/dev/null || return 0
  if git merge-base --is-ancestor origin/main HEAD 2>/dev/null; then
    return 0
  fi
  if git -c user.name="pipeline-bot" -c user.email="actions@users.noreply.github.com" \
       merge -q --no-edit origin/main >/dev/null 2>&1; then
    echo "merge: دمجت origin بدون تعارض"
    return 0
  fi
  # تعارض: ملفات الداتا بتتولد من جديد كل دورة، فخد نسخة origin بدل أي دمج يدوي
  local conflicted p
  conflicted=$(git diff --name-only --diff-filter=U 2>/dev/null)
  if [ -n "$conflicted" ]; then
    while IFS= read -r p; do
      [ -n "$p" ] || continue
      if git cat-file -e "origin/main:$p" 2>/dev/null; then
        git checkout origin/main -- "$p" 2>/dev/null || true
      else
        git rm -q -f -- "$p" 2>/dev/null || true
      fi
      git add -A -- "$p" 2>/dev/null || true
    done <<EOF
$conflicted
EOF
    if [ -z "$(git diff --name-only --diff-filter=U 2>/dev/null)" ] && \
       git -c user.name="pipeline-bot" -c user.email="actions@users.noreply.github.com" commit -q --no-edit >/dev/null 2>&1; then
      echo "merge: حليت التعارض بنسخة origin ($(echo "$conflicted" | tr '\n' ' '))"
      return 0
    fi
  fi
  git merge --abort 2>/dev/null || true
  echo "merge: فيه تعارض — هوقّف الدفع بدل ما نمسح شغل جديد" >&2
  return 1
}

if [ "${PIPELINE_ROLE:-local}" = "action" ]; then
  A_CT=$(git log -1 --format=%ct --grep='دورة الأبلكيشن' origin/main 2>/dev/null || echo 0)
  if [ "${A_CT:-0}" != "0" ] && [ $(( $(date +%s) - A_CT )) -lt "${WATCHDOG_MIN:-2700}" ]; then
    echo "action-watchdog: فيه دورة حديثة على origin — مفيش كتابة من الـAction"
    exit 0
  fi
fi

API_REPO="https://api.github.com/repos/mohamedfayznada-jpg/content-dashboard"
PUSH_STAMP="/tmp/.pipeline_last_push"

pages_idle() {
  [ -n "${GH_TOKEN:-}" ] || { echo idle; return 0; }
  curl -s -m 10 -H "Authorization: Bearer $GH_TOKEN" \
    "$API_REPO/actions/runs?per_page=20" 2>/dev/null | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except Exception:
    print("idle"); raise SystemExit
busy = [r for r in d.get("workflow_runs", []) if "pages" in (r.get("name") or "").lower() and r.get("status") in ("queued", "in_progress", "waiting")]
print("busy" if busy else "idle")' 2>/dev/null || echo idle
}

wait_before_push() {
  if [ -f "$PUSH_STAMP" ]; then
    local last gap
    last=$(cat "$PUSH_STAMP" 2>/dev/null || echo 0)
    [ -n "$last" ] || last=0
    gap=$(( $(date +%s) - last ))
    if [ "$gap" -lt 60 ]; then sleep $((60 - gap)); fi
  fi
  local i=0
  while [ $i -lt 5 ]; do
    [ "$(pages_idle)" = "idle" ] && break
    sleep 8
    i=$((i + 1))
  done
  date +%s > "$PUSH_STAMP"
}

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
run sync-cells python3 scripts/sync_cells.py
run refresh-matrix python3 scripts/refresh_matrix.py
run production python3 scripts/production.py
run chain python3 scripts/chain.py
run sync-results python3 scripts/sync_results.py

# بصمة تشمل كل ملفات الداتا المولّدة
FP=$(python3 - <<'PY'
import hashlib, pathlib
h = hashlib.sha1()
for f in ("matrix.json", "agents_feed.json", "hr_feed.json", "views.json", "metrics.json", "chain.json", "content_plan.json", "content_today.json"):
    p = pathlib.Path(f)
    if p.exists():
        h.update(p.read_bytes())
print(h.hexdigest()[:16])
PY
)

python3 - "$STAMP" "$FP" "$steps_ok" "$steps_fail" "$STEPS_FILE" <<'PY' > pipeline_last.json
import json, sys
stamp, fp, ok, fail, sfile = sys.argv[1], sys.argv[2], sys.argv[3].split(), sys.argv[4].split(), sys.argv[5]
steps = []
try:
    with open(sfile, encoding="utf-8") as f:
        steps = [json.loads(l) for l in f if l.strip()]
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

bash scripts/guard-data.sh || { echo "STOP: guard-data رفض الدورة"; exit 1; }
git add -A matrix.json metrics.json views.json agents_feed.json hr_feed.json chain.json content_plan.json content_today.json youtube_kinds.json pipeline_last.json 2>/dev/null || true

if git diff --cached --quiet; then
  echo "no-changes"
  STATUS="مفيش تغيير في الداتا"
else
  git -c user.name="pipeline-bot" -c user.email="actions@users.noreply.github.com" \
      commit -q -m "دورة الأبلكيشن $(date +%H:%M) — ${steps_ok:-لا شيء}${steps_fail:+ | فشل:$steps_fail}" 2>/dev/null
  STATUS=""
  wait_before_push
  for i in 1 2 3; do
    if sync_with_origin && git_push_safe; then
      STATUS="pushed:$(git log --oneline -1)"
      break
    fi
    STATUS="push-failed"
    sleep 5
  done
  if [ "$STATUS" = "push-failed" ]; then
    DIRTY=$(git status --porcelain | wc -l)
    if [ "$DIRTY" != "0" ]; then
      git stash push -q -u -m "pipeline-recovery-$(date +%s)" 2>/dev/null || true
    fi
    if git rev-parse -q --verify HEAD >/dev/null 2>&1 && ! git merge-base --is-ancestor HEAD origin/main 2>/dev/null; then
      RESCUE="rescue/$(date +%Y%m%d-%H%M%S)"
      if git branch -f "$RESCUE" HEAD 2>/dev/null; then
        echo "push-failed: الكوميتات المحلية محفوظة في فرع $RESCUE"
        # إصلاح حذف فروع الإنقاذ القديمة (إبقاء آخر 5 فقط)
        git for-each-ref --sort=creatordate --format='%(refname:short)' refs/heads/rescue/ | head -n -5 | while read -r rb; do
          [ -n "$rb" ] && git branch -D "$rb" >/dev/null 2>&1 || true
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

if [ -n "${CD_LIVE_ROOT:-}" ] && [ -d "${CD_LIVE_ROOT:-}/.git" ]; then
  git -C "$CD_LIVE_ROOT" fetch -q origin main 2>/dev/null && \
    git -C "$CD_LIVE_ROOT" merge --ff-only -q origin/main 2>/dev/null || \
    echo "live: النسخة الحيّة مش fast-forward — محتاجة مراجعة يدوية"
fi
echo "$STATUS"
