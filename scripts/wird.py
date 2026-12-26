#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ترحيل اللوحة اليومية: خانات النهاردة لكل المهام النشطة + حمل التعطيل + daily_snapshot."""
import datetime
import sys
import urllib.parse

from common import cairo_today, get_service_key, load_json, save_json_if_changed, sb_request, utc_now_iso


def main():
    key = get_service_key()
    if not key:
        raise RuntimeError("no service key")

    today = cairo_today()
    now_iso = utc_now_iso()

    _, all_tasks = sb_request("tasks?select=id&active=eq.true", key=key)
    _, have_all = sb_request(f"task_cells?select=id&day=eq.{today}", key=key)
    have_ids = {c["id"] for c in (have_all or [])}
    missing = [t["id"] for t in (all_tasks or []) if f"{t['id']}@{today}" not in have_ids]
    if missing:
        rows = [{"id": f"{tid}@{today}", "task_id": tid, "day": today, "status": "pending", "updated_at": now_iso} for tid in missing]
        for i in range(0, len(rows), 50):
            sb_request("task_cells?on_conflict=id", method="POST", body=rows[i : i + 50], key=key, prefer="resolution=merge-duplicates,return=minimal")
        print(f"roll: +{len(rows)} خانات ليوم {today}")

    _, prev = sb_request(f"task_cells?select=task_id,status,blocker,scheduled_label&day=lt.{today}&order=day.desc&limit=200", key=key)
    prev_by = {}
    for c in (prev or []):
        prev_by.setdefault(c["task_id"], c)
    _, today_rows = sb_request(f"task_cells?select=id,task_id,status&day=eq.{today}", key=key)
    fixes = []
    for c in (today_rows or []):
        pc = prev_by.get(c["task_id"])
        if pc and pc.get("status") == "blocked" and c.get("status") == "pending":
            fixes.append({"id": c["id"], "task_id": c["task_id"], "day": today, "status": "blocked", "blocker": pc.get("blocker"), "updated_at": now_iso})
    if fixes:
        for i in range(0, len(fixes), 50):
            sb_request("task_cells?on_conflict=id", method="POST", body=fixes[i : i + 50], key=key, prefer="resolution=merge-duplicates,return=minimal")
        print(f"roll: رجّعت {len(fixes)} مهمة متعطّلة بحالتها")

    _, today_cells_all = sb_request(f"task_cells?select=status&day=eq.{today}", key=key)
    cnt = {"total": len(today_cells_all or []), "done": 0, "blocked": 0, "scheduled": 0, "pending": 0}
    for c in (today_cells_all or []):
        k = c.get("status") or "pending"
        if k in cnt:
            cnt[k] += 1
    sb_request("daily_snapshot?on_conflict=date", method="POST", body=[dict(date=today, **cnt, updated_at=now_iso)], key=key, prefer="resolution=merge-duplicates,return=minimal")

    _, prev_rows = sb_request(f"daily_snapshot?select=date,total,done,blocked,scheduled,pending&date=lt.{today}&order=date.desc&limit=1", key=key)
    prev_snap = prev_rows[0] if prev_rows else None

    m = load_json("matrix.json", {"accounts": []}) or {}
    _, today_cells = sb_request(f"task_cells?select=task_id,status,blocker,url&day=eq.{today}", key=key)
    st_by = {c["task_id"]: c for c in (today_cells or [])}
    for a in m.setdefault("accounts", []):
        for t in a.get("tasks", []):
            c = st_by.get(t.get("id"))
            if c:
                t["status"] = c.get("status") or "pending"
                t["done"] = t["status"] == "done"
    m["date"] = today

    prev_obj = None
    try:
        y = (datetime.date.fromisoformat(today) - datetime.timedelta(days=1)).isoformat()
        _, r = sb_request(f"app_settings?select=value&key=eq.{urllib.parse.quote('content:' + y, safe='')}", key=key)
        items = ((r[0].get("value") or {}).get("items") or []) if r else []
        if items:
            prev_obj = {"date": y, "total": len(items), "done": sum(1 for x in items if x.get("status") == "done")}
    except Exception:
        prev_obj = None
    if not prev_obj and prev_snap:
        prev_obj = {"date": prev_snap["date"], "total": prev_snap["total"], "done": prev_snap["done"]}
    m["prev"] = prev_obj
    m["updated_at"] = now_iso
    wrote = save_json_if_changed("matrix.json", m, ignore_keys=("updated_at",))
    print(f"roll {today}: {len(today_cells or [])} خانات · wrote={wrote}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("wird: fail", e, file=sys.stderr)
        sys.exit(1)
