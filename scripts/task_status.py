#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يكتب حالة المهام الحقيقية في Supabase (task_cells) من ملف JSON."""
import sys

from common import cairo_today, get_service_key, load_json, sb_request, utc_now_iso


def validate(rows):
    bad = []
    for r in rows:
        tid = r.get("task_id")
        st = r.get("status")
        if not tid or st not in ("pending", "scheduled", "done", "failed", "blocked"):
            bad.append((tid, "task_id/status غير صالح"))
        elif st == "done" and not (r.get("done_at") and r.get("url")):
            bad.append((tid, "done محتاج done_at و url"))
        elif st == "scheduled" and not (r.get("scheduled_label") or r.get("scheduled_at")):
            bad.append((tid, "scheduled محتاج وقت"))
        elif st in ("failed", "blocked") and not r.get("blocker"):
            bad.append((tid, "failed/blocked محتاج سبب"))
    return bad


def main():
    args = list(sys.argv[1:])
    day = cairo_today()
    if "--day" in args:
        i = args.index("--day")
        day = args[i + 1]
        del args[i : i + 2]
    if not args:
        print("لازم ملف JSON")
        return 2
    key = get_service_key()
    if not key:
        print("لازم مفتاح الخدمة SUPABASE_SERVICE_KEY")
        return 2
    rows = load_json(args[0], None)
    if not isinstance(rows, list):
        print("الملف مش قائمة JSON صالحة")
        return 2
    bad = validate(rows)
    if bad:
        print("صفوف مرفوضة:")
        for t, why in bad:
            print(" -", t, why)
        return 1
    now = utc_now_iso()
    body = [{
        "id": f"{r['task_id']}@{day}",
        "task_id": r["task_id"],
        "day": day,
        "status": r["status"],
        "scheduled_at": r.get("scheduled_at"),
        "scheduled_label": r.get("scheduled_label"),
        "blocker": r.get("blocker"),
        "url": r.get("url"),
        "done_at": r.get("done_at"),
        "updated_at": now,
    } for r in rows]
    status, _ = sb_request(
        "task_cells?on_conflict=id",
        method="POST",
        body=body,
        key=key,
        prefer="resolution=merge-duplicates,return=minimal",
    )
    print(f"كتبت {len(rows)} صف في {day} → {status}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
