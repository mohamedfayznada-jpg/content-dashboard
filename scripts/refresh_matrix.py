#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يعيد بناء accounts/tasks في matrix.json من Supabase (مصدر الحقيقة)."""
import sys

from common import cairo_today, get_service_key, load_json, save_json_if_changed, sb_request, utc_now_iso


def clear_done_at(day, key):
    """ملاحظة: لو دالة stc في Supabase تستخدم coalesce(t, done_at)، ده بيمسح القيمة غير الصالحة."""
    try:
        sb_request(
            f"task_cells?day=eq.{day}&status=neq.done&done_at=not.is.null",
            method="PATCH",
            body={"done_at": None},
            key=key,
            prefer="return=minimal",
        )
    except Exception as e:
        print("clear done_at skipped:", type(e).__name__, e, file=sys.stderr)


def main():
    key = get_service_key()
    if not key:
        print("refresh_matrix: skipped (no key)")
        return 0
    m = load_json("matrix.json", {}) or {}
    today = cairo_today()
    _, accs = sb_request("accounts?select=id,name,platform,section,url,position&order=position.asc", key=key)
    _, tasks = sb_request("tasks?select=id,account_id,title,type,active,position&order=position.asc", key=key)
    clear_done_at(today, key)
    _, cells = sb_request(f"task_cells?select=task_id,status,blocker,scheduled_label,scheduled_at,url&day=eq.{today}", key=key)
    cby = {c["task_id"]: c for c in (cells or [])}

    old_by = {a.get("id"): a for a in (m.get("accounts") or [])}
    old_tasks = {t["id"]: t for a in (m.get("accounts") or []) for t in a.get("tasks", []) if t.get("id")}

    out = []
    for a in (accs or []):
        ts = []
        for t in [x for x in (tasks or []) if x["account_id"] == a["id"] and x.get("active") is not False]:
            c = cby.get(t["id"], {})
            st = c.get("status") or "pending"
            ot = old_tasks.get(t["id"], {})
            rec_t = {
                "title": t["title"],
                "type": t.get("type"),
                "done": st == "done",
                "url": c.get("url") or ot.get("url"),
                "content_id": t["id"],
                "id": t["id"],
                "status": st,
                "scheduled_at": c.get("scheduled_label") or c.get("scheduled_at") or ot.get("scheduled_at"),
                "blocker": c.get("blocker"),
                "link": c.get("url") or ot.get("link"),
            }
            if str(t["id"]).startswith("auto-"):
                rec_t["auto"] = True
            ts.append(rec_t)
        if not ts:
            continue
        prev = old_by.get(a["id"], {})
        rec = {
            "id": a["id"],
            "name": a["name"],
            "platform": a.get("platform"),
            "section": a.get("section"),
            "url": a.get("url") or prev.get("url"),
            "tasks": ts,
        }
        if prev.get("channel_id"):
            rec["channel_id"] = prev["channel_id"]
        out.append(rec)

    m["date"] = today
    m["accounts"] = out
    m["updated_at"] = utc_now_iso()
    wrote = save_json_if_changed("matrix.json", m, ignore_keys=("updated_at",))
    print(f"accounts {len(out)} tasks {sum(len(a['tasks']) for a in out)} | wrote={wrote}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        print("refresh fail", e, file=sys.stderr)
        sys.exit(1)
