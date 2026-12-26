#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""chain.json — سلسلة واحدة مربوطة: قرار المجلس → الخطة → الهدف → المهمة → النتيجة."""
from common import cairo_now, load_json, norm_text, save_json_if_changed

NA = "مش متاح"


def main():
    matrix = load_json("matrix.json", {}) or {}
    plan = load_json("content_plan.json", []) or []
    feed = load_json("agents_feed.json", {}) or {}
    metrics = load_json("metrics.json", {}) or {}
    if isinstance(plan, dict):
        plan = plan.get("items") or []

    published = matrix.get("published") or []
    targets = matrix.get("targets") or {}
    m_items = metrics.get("items") or {}

    decisions = [
        m for m in (feed.get("messages") or [])
        if m.get("type") in ("decision", "executed") or m.get("cycle") == "plan_review"
    ]
    council = feed.get("council") or {}
    last_council = None
    if council.get("message_ids"):
        ids = council["message_ids"]
        last_msg = next((x for x in (feed.get("messages") or []) if x.get("id") == ids[-1]), {})
        last_council = {
            "id": ids[-1],
            "text": last_msg.get("text", NA),
            "at": last_msg.get("ts", NA),
            "label": council.get("label"),
        }

    pub_by_title = {norm_text(p.get("title")): p for p in published if norm_text(p.get("title"))}
    plan_by_title = {norm_text(i.get("title")): i for i in plan if norm_text(i.get("title"))}

    def find_plan(title):
        k = norm_text(title)
        if not k:
            return None
        if k in plan_by_title:
            return plan_by_title[k]
        # منع المطابقة الجزئية العشوائية للعناوين القصيرة جدًا
        if len(k) >= 8:
            matches = [pv for pk, pv in plan_by_title.items() if len(pk) >= 8 and (k in pk or pk in k)]
            if len(matches) == 1:
                return matches[0]
        return None

    rows = []
    for acc in (matrix.get("accounts") or []):
        for t in (acc.get("tasks") or []):
            tid = t.get("id") or t.get("content_id")
            key = norm_text(t.get("title"))
            p = pub_by_title.get(key)
            pl = find_plan(t.get("title"))
            mid = t.get("content_id") or tid or ""
            met = m_items.get(mid) or {}
            day = (p or {}).get("date") or (pl or {}).get("date") or matrix.get("date")
            same_day = [d for d in decisions if str(d.get("ts") or "")[:10] == str(day) and d.get("type") == "decision"]
            dec = same_day[-1] if same_day else None
            ttype = t.get("type") or ""
            result_url = (p or {}).get("url") or t.get("url") or t.get("link")
            views_val = met.get("views")
            has_views = isinstance(views_val, (int, float))

            rows.append({
                "id": f"ch-{tid}",
                "decision": (
                    {"id": dec["id"], "text": (dec.get("text") or "")[:180], "at": dec.get("at") or dec.get("ts"), "label": dec.get("label") or "قرار الدورة"}
                    if dec else {"id": NA, "text": NA, "at": NA}
                ),
                "plan": (
                    {"id": f"plan-{pl.get('date')}-{key[:12]}", "day": pl.get("date"), "title": pl.get("title"), "time": pl.get("time"), "platform": pl.get("platform")}
                    if pl else {"id": NA, "day": day, "title": NA}
                ),
                "goal": (
                    {"metric": "مشاهدات", "target": targets.get(ttype), "type": ttype}
                    if targets.get(ttype) else {"metric": NA, "target": NA, "type": ttype}
                ),
                "task": {
                    "id": tid,
                    "title": t.get("title"),
                    "status": t.get("status") or ("done" if t.get("done") else "pending"),
                    "type": ttype,
                    "account": acc.get("id"),
                    "account_name": acc.get("name"),
                    "platform": acc.get("platform"),
                    "url": t.get("url") or t.get("link"),
                },
                "result": (
                    {"url": result_url or NA, "published_at": (p or {}).get("date") or NA, "views": views_val if has_views else NA, "title": (p or {}).get("title") or t.get("title")}
                    if (result_url or has_views) else {"url": NA, "published_at": NA, "views": NA}
                ),
            })

    out = {
        "generated_at": cairo_now().isoformat(),
        "how_to_read": (
            "كل صف = مهمة حقيقية من matrix.json، مربوطة بمعرّفات: "
            "decision → plan → goal → task → result. "
            'أي حقل مش موجود في الداتا مكتوب فيه "مش متاح" — مفيش رقم مخترع.'
        ),
        "counts": {
            "rows": len(rows),
            "with_plan": sum(1 for r in rows if r["plan"]["id"] != NA),
            "with_result": sum(1 for r in rows if r["result"]["url"] != NA),
            # نحسب المشاهدات الرقمية الفعلية بس مش النص «مش متاح»
            "with_views": sum(1 for r in rows if isinstance(r["result"].get("views"), (int, float))),
        },
        "council": (
            {"id": last_council["id"], "label": last_council.get("label"), "at": last_council.get("at"), "not_consulted": len(council.get("not_consulted") or [])}
            if last_council else None
        ),
        "sources": ["matrix.json", "content_plan.json", "agents_feed.json", "metrics.json"],
        "rows": rows,
    }
    wrote = save_json_if_changed("chain.json", out, ignore_keys=("generated_at",), indent=1)
    print("chain.json:", out["counts"], "| wrote:", wrote, "| council:", bool(last_council))


if __name__ == "__main__":
    main()
