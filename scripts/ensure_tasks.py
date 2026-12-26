#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يضمن إن كل بند محتوى حقيقي (مجدول أو منشور) له صف مهمة في المصفوفة."""
import hashlib
import sys
import urllib.parse

from common import cairo_today, get_service_key, norm_text, sb_request

LIVE = {"scheduled", "done", "in_progress", "failed", "blocked"}


def kind_of(title):
    t = str(title or "")
    if "عرضي" in t:
        return "promo"
    if "TPM" in t:
        return "tpm"
    if any(w in t for w in ("ريل", "reel", "Reel", "shorts")):
        return "reel"
    if "حلق" in t:
        return "ep"
    if "بوست" in t:
        return "post"
    return "misc"


def item_key(acc, item):
    raw = "|".join([str(acc), str(item.get("title") or ""), str(item.get("time") or item.get("at") or "")])
    return f"auto-{acc}-{hashlib.sha1(raw.encode('utf-8')).hexdigest()[:10]}"


def real_match(tasks, acc, title):
    nt = norm_text(title)
    if len(nt) < 6:
        return None
    hits = []
    for x in tasks:
        if x.get("account_id") != acc or str(x.get("id")).startswith("auto-"):
            continue
        nx = norm_text(x.get("title"))
        if len(nx) >= 6 and (nt == nx or (len(nt) >= 8 and len(nx) >= 8 and (nt in nx or nx in nt))):
            hits.append(x["id"])
    return hits[0] if len(hits) == 1 else None


def retire_duplicate_auto_rows(key):
    _, rows = sb_request("tasks?select=id,account_id,title,active&limit=1000", key=key)
    rows = rows or []
    real = [r for r in rows if not str(r["id"]).startswith("auto-") and r.get("active") is not False]
    dups = []
    for r in rows:
        if not str(r["id"]).startswith("auto-") or r.get("active") is False:
            continue
        nt = norm_text(r.get("title"))
        if len(nt) < 8:
            continue
        for x in real:
            if x["account_id"] != r["account_id"]:
                continue
            nx = norm_text(x.get("title"))
            if len(nx) >= 8 and (nt in nx or nx in nt):
                dups.append(r["id"])
                break
    if dups:
        in_list = ",".join(urllib.parse.quote(d, safe="") for d in dups)
        sb_request(f"tasks?id=in.({in_list})", method="PATCH", body={"active": False}, key=key, prefer="return=minimal")
        print(f"retired {len(dups)} صف auto مكرر")


def main():
    key = get_service_key()
    if not key:
        print("ensure_tasks: skipped (no key)")
        return 0

    today = cairo_today()
    _, acc_rows = sb_request("accounts?select=id,name,platform&limit=200", key=key)
    accs = {a["id"]: a for a in (acc_rows or [])}
    retire_duplicate_auto_rows(key)

    _, tasks = sb_request("tasks?select=id,account_id,title,type,position,active&active=eq.true&limit=1000", key=key)
    tasks = tasks or []
    ids = {t["id"] for t in tasks}
    maxpos = max([int(t.get("position") or 0) for t in tasks] or [0])

    ck = f"content:{today}"
    _, rows = sb_request(f"app_settings?select=key,value&key=eq.{urllib.parse.quote(ck, safe='')}", key=key)
    if not rows:
        print("مفيش بنود محتوى النهاردة — مفيش حاجة نعملها")
        return 0
    value = rows[0].get("value") or {}
    items = value.get("items") or []

    new_tasks, linked, dirty = [], 0, False
    for it in items:
        if str(it.get("status") or "") not in LIVE:
            continue
        acc = (it.get("accounts") or [None])[0]
        if not acc or acc not in accs:
            continue
        tid = it.get("task_id")
        if tid and tid in ids:
            linked += 1
            continue
        rm = real_match(tasks, acc, it.get("title"))
        if rm and rm in ids:
            if it.get("task_id") != rm:
                it["task_id"] = rm
                dirty = True
            linked += 1
            continue
        nid = item_key(acc, it)
        if nid in ids:
            if it.get("task_id") != nid:
                it["task_id"] = nid
                dirty = True
            linked += 1
            continue
        maxpos += 1
        new_tasks.append({
            "id": nid,
            "account_id": acc,
            "title": str(it.get("title") or "بند")[:60],
            "type": kind_of(it.get("title")),
            "position": maxpos,
            "active": True,
        })
        ids.add(nid)
        it["task_id"] = nid
        dirty = True
        linked += 1

    if new_tasks:
        sb_request(
            "tasks?on_conflict=id",
            method="POST",
            body=new_tasks,
            key=key,
            prefer="resolution=ignore-duplicates,return=minimal",
        )
    # نكتب content:<today> فقط لو فعلًا عدّلنا روابط task_id لتفادي الكتابة فوق تعديل متزامن
    if dirty:
        sb_request(
            "app_settings?on_conflict=key",
            method="POST",
            body=[{"key": ck, "value": value}],
            key=key,
            prefer="resolution=merge-duplicates,return=minimal",
        )
    print(f"بنود مربوطة {linked} · صفوف جديدة {len(new_tasks)} · updated={dirty}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        print("ensure_tasks fail:", e, file=sys.stderr)
        sys.exit(1)
