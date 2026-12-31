#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""حالة المهمة تتبع ناتجها الحقيقي.

القاعدة: أي مهمة ليها ناتج منشور حقيقي (لينك + وقت نشر) تبقى «تم» تلقائيًا
في الدورة. الحالة اليدوية «ملغي» تفضل زي ما هي. مفيش حالة بتتغيّر من غير
إثبات — الناتج المنشور هو الدليل الوحيد.

الاستخدام: python3 scripts/sync_results.py [--day YYYY-MM-DD] [--dry]
"""
import datetime
import json
import sys

from common import cairo_today, cairo_tz, get_service_key, load_json, norm_text, sb_request, utc_now_iso

NA = "مش متاح"


def real(v):
    return bool(v) and v != NA


def cairo_day(iso):
    """يوم النشر بتوقيت القاهرة — القاعدة: الخانة «تم» بس لو النشر في نفس يوم الخانة."""
    if not real(iso):
        return None
    raw = str(iso).strip()
    try:
        dt = datetime.datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except Exception:
        return raw[:10] if len(raw) >= 10 else None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=cairo_tz())
    return dt.astimezone(cairo_tz()).date().isoformat()


def main():
    args = list(sys.argv[1:])
    day = cairo_today()
    dry = "--dry" in args
    if "--day" in args:
        i = args.index("--day")
        day = args[i + 1]
    key = get_service_key()
    if not key:
        print("sync_results: مفيش مفتاح خدمة — متخطّى")
        return 0
    matrix = load_json("matrix.json", {}) or {}
    chain = load_json("chain.json", {}) or {}
    tasks = {}
    for acc in matrix.get("accounts") or []:
        for t in acc.get("tasks") or []:
            tasks[t.get("id")] = t
            if t.get("content_id"):
                tasks.setdefault(t["content_id"], t)
    by_title = {}
    for tid, t in list(tasks.items()):
        nt = norm_text(t.get("title"))
        if nt:
            by_title.setdefault(nt, t)
    by_url = {t.get("url"): t for t in tasks.values() if t.get("url")}
    # ١) الناتج المنشور الحقيقي من matrix.published (لينك + تاريخ نشر)
    evidence = {}
    for p in matrix.get("published") or []:
        url, at = p.get("url"), p.get("date")
        if not (real(url) and real(at)):
            continue
        t = tasks.get(p.get("content_id")) or by_url.get(url) or by_title.get(norm_text(p.get("title")))
        if t and t.get("id"):
            evidence.setdefault(t["id"], (url, at))
    # ٢) metrics.json: مفتاح البند = معرّف المهمة، ومعاه لينك + وقت نشر حقيقي
    metrics = load_json("metrics.json", {}) or {}
    for tid, v in (metrics.get("items") or {}).items():
        url, at = v.get("url"), v.get("published")
        if tid in tasks and real(url) and real(at):
            evidence.setdefault(tid, (url, at))
    # ٣) صفوف السلسلة اللي معاها لينك + وقت
    for r in chain.get("rows") or []:
        t = r.get("task") or {}
        res = r.get("result") or {}
        tid, url, at = t.get("id"), res.get("url"), res.get("published_at")
        if tid and real(url) and real(at):
            evidence.setdefault(tid, (url, at))
    # ٤) خطة المحتوى: البند اللي نزل فعلًا (لينك نشر + تاريخ) — دليل منشور
    plan = load_json("content_plan.json", []) or []
    for p in plan:
        if (p.get("status") or "") != "done":
            continue
        url = p.get("url") if real(p.get("url")) else (p.get("fb_url") if real(p.get("fb_url")) else None)
        at = p.get("at") or p.get("date")
        if not (real(url) and real(at)):
            continue
        t = by_url.get(url) or by_title.get(norm_text(p.get("title")))
        if t and t.get("id"):
            evidence.setdefault(t["id"], (url, at))
    _, cur = sb_request(f"task_cells?select=id,task_id,status&day=eq.{day}", key=key)
    have = {c["task_id"]: c for c in (cur or [])}
    now = utc_now_iso()
    body, kept, old_done = [], [], []
    for tid, (url, at) in evidence.items():
        t = tasks.get(tid) or {}
        old = have.get(tid) or {}
        if (old.get("status") or t.get("status")) == "canceled":
            kept.append((tid, "ملغي يدوي"))
            continue
        pub_day = cairo_day(at)
        if pub_day != day:
            # منشور قديم: ما يدخلش خانة النهاردة كـ«تم» — يتسجل «لم يتم — نُشر قبل كده»
            if old.get("status") == "done" or not old:
                old_done.append({
                    "id": f"{tid}@{day}",
                    "task_id": tid,
                    "day": day,
                    "status": "blocked",
                    "url": url,
                    "done_at": None,
                    "scheduled_at": None,
                    "scheduled_label": None,
                    "blocker": "نُشر قبل كده — " + (pub_day or "التاريخ مش متسجل"),
                    "updated_at": now,
                })
            continue
        if old.get("status") == "done":
            continue
        body.append({
            "id": f"{tid}@{day}",
            "task_id": tid,
            "day": day,
            "status": "done",
            "url": url,
            "done_at": at,
            "scheduled_at": None,
            "scheduled_label": None,
            "blocker": None,
            "updated_at": now,
        })
    if dry:
        print(json.dumps(body + old_done, ensure_ascii=False, indent=1))
        return 0
    if body:
        status, _ = sb_request(
            "task_cells?on_conflict=id",
            method="POST",
            body=body,
            key=key,
            prefer="resolution=merge-duplicates,return=minimal",
        )
        print(f"sync_results: {len(body)} مهمة بقت «تم» من ناتجها المنشور → {status}")
        for b in body[:8]:
            print(f" - {b['task_id']} · {b['done_at']}")
    else:
        print("sync_results: مفيش مهام محتاجة تزامن")
    if old_done and not dry:
        status, _ = sb_request(
            "task_cells?on_conflict=id",
            method="POST",
            body=old_done,
            key=key,
            prefer="resolution=merge-duplicates,return=minimal",
        )
        print(f"sync_results: {len(old_done)} منشور قديم ما دخلش خانة النهاردة → {status}")
    for tid, why in kept[:5]:
        print(f" - سايب {tid}: {why}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
