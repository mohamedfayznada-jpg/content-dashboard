#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""قسم «الإنتاج اليومي» في matrix.json — ٣–٥ مخرجات أصلية في اليوم."""
import datetime

from common import cairo_now, cairo_today, load_json, norm_text, save_json_if_changed

MAX_PER_DAY = 5
MIN_PER_DAY = 3

KINDS = [
    ("kids", "ريل أطفال", ["yt-lise", "tt-pixelbrain12"]),
    ("horror", "فيديو رعب", ["fb-story", "yt-horror"]),
    ("datum", "حلقة Datum", ["fb-datum", "yt-datum"]),
    ("athar", "أثر باقي", ["yt-athar"]),
]
KIND_OF_ACC = {acc: k for k, _lbl, accs in KINDS for acc in accs}
KIND_LABEL = {k: lbl for k, lbl, _ in KINDS}
ORDER = [k for k, _l, _a in KINDS]
STATUS_LABEL = {"done": "تم", "scheduled": "مجدول", "pending": "لسه", "failed": "فشل"}


def main():
    m = load_json("matrix.json", {}) or {}
    plan = load_json("content_plan.json", []) or []
    if isinstance(plan, dict):
        plan = plan.get("items") or []
    published = m.get("published") or []
    accs = m.get("accounts") or []
    acc_by_id = {a["id"]: a for a in accs}
    today = datetime.date.fromisoformat(m.get("date") or cairo_today())
    pub_by_title = {norm_text(p.get("title")): p for p in published if norm_text(p.get("title"))}

    def platforms_for(acc_ids):
        return [f"{acc_by_id[i].get('platform') or ''} · {acc_by_id[i].get('name') or i}" for i in acc_ids if i in acc_by_id]

    def make_item(idx, title, kind, acc_ids, status, url, source, day):
        return {
            "n": idx,
            "id": f"prod-{day}-{idx}",
            "title": title,
            "kind": kind,
            "kind_label": KIND_LABEL[kind],
            "platforms": platforms_for(acc_ids),
            "accounts": acc_ids,
            "status": status,
            "status_label": STATUS_LABEL.get(status, status),
            "url": url,
            "source": source,
            "note": None,
        }

    def build(day):
        rows = [i for i in plan if str(i.get("date") or "") == day]
        used = set()
        buckets = {k: [] for k in ORDER}

        def kind_of_plan(it):
            acc_ids = [x for x in (it.get("accounts") or []) if x in acc_by_id]
            k = next((KIND_OF_ACC[a] for a in acc_ids if a in KIND_OF_ACC), None)
            if k:
                return k, acc_ids
            plat = str(it.get("platform") or "")
            k = "kids" if "Lise" in plat else "horror" if "رعب" in plat else "datum" if "Datum" in plat else "athar" if "أثر" in plat else "datum"
            return k, [a for a in KIND_OF_ACC if KIND_OF_ACC[a] == k]

        source = "plan" if rows else "queue"
        if rows:
            for it in rows:
                k, acc_ids = kind_of_plan(it)
                key = norm_text(it.get("title"))
                if key in used:
                    continue
                used.add(key)
                url = it.get("url") or (pub_by_title.get(key) or {}).get("url")
                st = "done" if url else (it.get("status") if it.get("status") in STATUS_LABEL else "pending")
                buckets[k].append((it.get("title"), acc_ids, st, url))
        else:
            for k in ORDER:
                for a_id in [x for x in KIND_OF_ACC if KIND_OF_ACC[x] == k]:
                    for t in ((acc_by_id.get(a_id) or {}).get("tasks") or []):
                        key = norm_text(t.get("title"))
                        url = t.get("url") or t.get("link")
                        if t.get("done") or t.get("status") == "done" or url or key in used:
                            continue
                        used.add(key)
                        st = "scheduled" if t.get("status") == "scheduled" else "pending"
                        buckets[k].append((t.get("title"), [a_id], st, None))

        items, i = [], 0
        while len(items) < MAX_PER_DAY and any(buckets[k] for k in ORDER):
            k = ORDER[i % len(ORDER)]
            i += 1
            if buckets[k]:
                title, acc_ids, st, url = buckets[k].pop(0)
                items.append(make_item(len(items) + 1, title, k, acc_ids, st, url, source, day=day))
        return items

    days = [today.isoformat(), (today + datetime.timedelta(days=1)).isoformat()]
    out_days = []
    for d in days:
        items = build(d)
        out_days.append({
            "date": d,
            "count": len(items),
            "enough": len(items) >= MIN_PER_DAY,
            "note": None if items else "مفيش بنود متسجّلة للتاريخ ده — لا في الخطة ولا في طابور الشغل.",
            "items": items,
        })

    prev_prod = m.get("production") or {}
    out = {
        "rule": "٣–٥ مخرجات أصلية في اليوم · كل مخرج ينزل على كل منصاته · الترتيب: الأطفال ← الرعب ← Datum ← أثر باقي",
        "order": ORDER,
        "kind_labels": KIND_LABEL,
        "how_to_read": (
            "كل بند فيه: العنوان، النوع، المنصات، والحالة واللينك لو نزل. "
            "source=plan من الخطة، source=queue من طابور الشغل المستني."
        ),
        "generated_at": cairo_now().isoformat(),
        "days": out_days,
    }
    if prev_prod.get("days") == out_days:
        print("production: nochange")
        return
    m["production"] = out
    save_json_if_changed("matrix.json", m, ignore_keys=("updated_at",))
    for dd in out_days:
        print("production", dd["date"], dd["count"], "بنود")


if __name__ == "__main__":
    main()
