#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يربط بنود النهاردة (content:<today>) بحالة المهام في المصفوفة (task_cells).

المصدر الوحيد هو app_settings[content:<today>] — نفس المصدر اللي البايبلاين
بيكتب منه وensure_tasks بيربط منه. ممنوع اختراع إنجاز: البند يتحوّل done
لازم يكون معاه لينك نشر ووقت نشر حقيقيين. أي بند ناقص الإثبات بيتخطّى
وبيتطبع في التقرير بسببه.

الاستخدام: python3 scripts/sync_cells.py [--day YYYY-MM-DD] [--dry]
"""
import json
import sys
import urllib.parse

from common import cairo_day, cairo_today, get_service_key, sb_request, utc_now_iso

DONE = "done"


def load_items(key, day):
    ck = urllib.parse.quote("content:" + day, safe="")
    _, rows = sb_request(f"app_settings?select=key,value&key=eq.{ck}", key=key)
    if not rows:
        return []
    return (rows[0].get("value") or {}).get("items") or []


def cell_for(item, day, known_ids):
    """يبني صف task_cell من بند حقيقي، أو يرجع (None, سبب التخطّي)."""
    tid = item.get("task_id")
    if not tid:
        return None, "من غير task_id"
    if tid not in known_ids:
        return None, "task_id مش موجود في tasks"
    st = str(item.get("status") or "")
    url = item.get("url")
    at = item.get("at")
    if st == DONE:
        if not url or not at:
            return None, "done من غير لينك/وقت نشر"
        pub_day = cairo_day(at)
        if pub_day != day:
            # قاعدة واحدة: الخانة «تم» بس لو النشر في نفس يوم الخانة
            return {
                "task_id": tid,
                "status": "blocked",
                "url": url,
                "done_at": None,
                "scheduled_at": None,
                "scheduled_label": None,
                "blocker": "نُشر قبل كده — " + (pub_day or "التاريخ مش متسجل"),
            }, None
        return {
            "task_id": tid,
            "status": "done",
            "url": url,
            "done_at": at,
            "scheduled_at": None,
            "scheduled_label": None,
            "blocker": None,
        }, None
    if st in ("failed", "blocked"):
        why = item.get("blocker") or item.get("reason") or item.get("note")
        if not why:
            return None, f"{st} من غير سبب مكتوب"
        return {
            "task_id": tid,
            "status": "blocked" if st == "blocked" else "failed",
            "url": url,
            "done_at": None,
            "scheduled_at": item.get("scheduled_at"),
            "scheduled_label": item.get("time"),
            "blocker": str(why)[:200],
        }, None
    if st == "scheduled":
        label = item.get("time") or item.get("scheduled_label")
        if not label and not item.get("scheduled_at"):
            return None, "scheduled من غير وقت"
        return {
            "task_id": tid,
            "status": "scheduled",
            "url": url,
            "done_at": None,
            "scheduled_at": item.get("scheduled_at"),
            "scheduled_label": label,
            "blocker": None,
        }, None
    return None, f"حالة مش مربوطة ({st or 'فاضية'})"


def main():
    args = list(sys.argv[1:])
    dry = "--dry" in args
    day = cairo_today()
    if "--day" in args:
        i = args.index("--day")
        day = args[i + 1]
    key = get_service_key()
    if not key:
        print("sync_cells: skipped (no key)")
        return 0
    items = load_items(key, day)
    if not items:
        print(f"sync_cells: مفيش بنود لـ {day}")
        return 0
    _, tasks = sb_request("tasks?select=id&limit=2000", key=key)
    known = {t["id"] for t in (tasks or [])}
    now = utc_now_iso()
    body, skipped = [], []
    for it in items:
        row, why = cell_for(it, day, known)
        if row:
            row["id"] = f"{row['task_id']}@{day}"
            row["day"] = day
            row["updated_at"] = now
            body.append(row)
        else:
            skipped.append((it.get("title"), it.get("status"), why))
    if dry:
        print(json.dumps(body, ensure_ascii=False, indent=1))
    elif body:
        status, _ = sb_request(
            "task_cells?on_conflict=id",
            method="POST",
            body=body,
            key=key,
            prefer="resolution=merge-duplicates,return=minimal",
        )
        print(f"sync_cells: كتبت {len(body)} صف في {day} → {status}")
    else:
        print("sync_cells: مفيش صفوف صالحة")
    if skipped:
        print(f"متخطّى {len(skipped)} بند (من غير إثبات كافي):")
        for t, s, why in skipped:
            print(f" - {s}: {str(t)[:50]} — {why}")
    done = [b for b in body if b["status"] == "done"]
    print(f"ملخص {day}: بنود {len(items)} · خلايا مكتوبة {len(body)} · منها done {len(done)}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        print("sync_cells fail:", e, file=sys.stderr)
        sys.exit(1)
