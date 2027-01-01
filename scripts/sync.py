#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مزامنة لوحة المهام: مشاهدات يوتيوب + اكتشاف الفيديوهات الجديدة + بناء محتوى اليوم."""
import datetime
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

from common import (
    cairo_day,
    AR_DIGITS,
    ROOT,
    cairo_now,
    cairo_today,
    cairo_tz,
    channel_id_from_url,
    fetch_yt_feed,
    get_service_key,
    load_json,
    parse_time_minutes,
    save_json_if_changed,
    sb_request,
    utc_now_iso,
    yt_id,
)

KINDS_PATH = ROOT / "youtube_kinds.json"
_KINDS = load_json(KINDS_PATH, {}) or {}
if not isinstance(_KINDS, dict):
    _KINDS = {}


def _is_short(vid, kinds):
    """يوتيوب بيرجّع 200 للشورتس و303 للفيديوهات الطويلة؛ النتيجة بتتكاش في youtube_kinds.json."""
    if not vid:
        return True
    if vid in kinds:
        return bool(kinds[vid])
    short = True
    try:
        class _NoRedir(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *a, **k):
                return None

        op = urllib.request.build_opener(_NoRedir)
        req = urllib.request.Request(
            "https://www.youtube.com/shorts/" + vid,
            headers={"User-Agent": "Mozilla/5.0"},
        )
        try:
            with op.open(req, timeout=10) as r:
                short = r.status == 200
        except urllib.error.HTTPError as he:
            short = he.code == 200
    except Exception:
        return True
    kinds[vid] = short
    return short


def _yt_url(vid, kinds):
    return ("https://youtube.com/shorts/" if _is_short(vid, kinds) else "https://youtu.be/") + vid


def _save_kinds():
    save_json_if_changed(KINDS_PATH, _KINDS, ignore_keys=(), indent=1)


def _vid(u):
    m = re.search(r"([A-Za-z0-9_-]{11})(?:[?#].*)?$", str(u or ""))
    return m.group(1) if m else ""


def _tmin_sort(t):
    val = parse_time_minutes(t)
    return val if val is not None else 9999


def push_db(matrix, views, prev_views_items):
    """يرفع الخانات الجديدة + المشاهدات اللي اتغيرت بس + ملخص اليوم لـSupabase."""
    key = get_service_key()
    if not key:
        print("db: skipped (no key)")
        return
    day = cairo_today()
    now_iso = utc_now_iso()
    try:
        cells = []
        for acc in matrix.get("accounts", []):
            for t in acc.get("tasks", []):
                tid = t.get("id") or t.get("content_id")
                if not tid:
                    continue
                sa = t.get("scheduled_at")
                iso = bool(sa and re.match(r"^\d{4}-\d{2}-\d{2}", str(sa)))
                row = {"id": f"{tid}@{day}", "task_id": tid, "day": day, "updated_at": now_iso}
                if iso:
                    row["scheduled_at"] = sa
                elif sa:
                    row["scheduled_label"] = sa
                if t.get("blocker"):
                    row["blocker"] = t.get("blocker")
                if t.get("link") or t.get("url"):
                    row["url"] = t.get("link") or t.get("url")
                cells.append(row)
        if cells:
            _, have = sb_request(f"task_cells?select=id&day=eq.{day}", key=key)
            have_ids = {r.get("id") for r in (have or [])}
            new_cells = [c for c in cells if c["id"] not in have_ids]
            if new_cells:
                sb_request(
                    "task_cells?on_conflict=id",
                    method="POST",
                    body=new_cells,
                    key=key,
                    prefer="resolution=ignore-duplicates,return=minimal",
                )
            print(f"db: {len(new_cells)} خانة جديدة من {len(cells)}")

        # نكتب صف مشاهدات جديد فقط لو الرقم اتغيّر أو أول مرة النهاردة (بدل التكرار كل ٢٠ دقيقة)
        vrows = []
        for k, rec in (views.get("items") or {}).items():
            cur_v = rec.get("views")
            if cur_v is None:
                continue
            prev_rec = prev_views_items.get(k) or {}
            prev_day = str(prev_rec.get("fetched_at") or "")[:10]
            if prev_rec.get("views") == cur_v and prev_day == now_iso[:10]:
                continue
            vrows.append({
                "task_id": k,
                "platform": rec.get("source") or "youtube",
                "views": int(cur_v),
                "url": rec.get("url"),
                "fetched_at": rec.get("fetched_at") or views.get("checked_at"),
            })
        if vrows:
            sb_request("views", method="POST", body=vrows, key=key, prefer="return=minimal")

        _, st_rows = sb_request(f"task_cells?select=status&day=eq.{day}", key=key)
        counts = {"done": 0, "scheduled": 0, "blocked": 0, "pending": 0}
        for c in (st_rows or []):
            k2 = c.get("status") or "pending"
            counts[k2] = counts.get(k2, 0) + 1
        sb_request(
            "daily_reports?on_conflict=day",
            method="POST",
            body=[{
                "day": day,
                "total": len(st_rows or []),
                "done": counts["done"],
                "scheduled": counts["scheduled"],
                "blocked": counts["blocked"],
                "pending": counts["pending"],
                "payload": {"targets": matrix.get("targets"), "published": len(matrix.get("published") or [])},
            }],
            key=key,
            prefer="resolution=merge-duplicates,return=minimal",
        )
        print(f"db: ok {len(cells)} cells, {len(vrows)} new view rows")
    except Exception as e:
        print("db: failed", type(e).__name__, str(e)[:200], file=sys.stderr)


def write_content(matrix, views, feeds=None, failed_acc_ids=None):
    """يبني app_settings[content:<today>] من الفيديوهات المنشورة النهاردة + content_plan.json."""
    key = get_service_key()
    if not key:
        print("content: skipped (no key)")
        return
    cairo = cairo_tz()
    now_local = cairo_now()
    today = now_local.date().isoformat()
    items = []
    seen = set()

    for it in (views.get("items") or {}).values():
        if not it.get("published") or not it.get("url"):
            continue
        try:
            pub = datetime.datetime.fromisoformat(it["published"].replace("Z", "+00:00"))
        except Exception:
            continue
        local = pub.astimezone(cairo)
        if local.date().isoformat() != today:
            continue
        acc = it.get("account") or ""
        name = next((a["name"] for a in matrix.get("accounts", []) if a.get("id") == acc), acc)
        items.append({
            "_auto": True,
            "time": local.strftime("%-I:%M%p").replace("AM", "ص").replace("PM", "م"),
            "title": it.get("title") or it.get("video_id"),
            "platform": "يوتيوب · " + name,
            "status": "done",
            "url": it["url"],
            "at": it["published"],
        })
        seen.add(it["url"])

    plan = load_json("content_plan.json", [])
    if isinstance(plan, dict):
        plan = plan.get("items") or []
    holds = set((load_json("plan_holds.json", {}) or {}).get("ids") or [])
    labels = load_json("video_labels.json", {}) or {}

    published = {}
    for it in (views.get("items") or {}).values():
        if it.get("url") and it.get("published"):
            published[it["url"]] = it["published"]
    for pub in (matrix.get("published") or []):
        if pub.get("url") and pub.get("date") == today:
            published.setdefault(pub["url"], None)

    pub_today = []
    for acc_obj in matrix.get("accounts", []):
        aid = acc_obj.get("id")
        for e in ((feeds or {}).get(aid) or []):
            if not (e.get("id") and e.get("published")) or e["id"] in holds:
                continue
            try:
                pdt = datetime.datetime.fromisoformat(e["published"].replace("Z", "+00:00"))
            except Exception:
                continue
            loc = pdt.astimezone(cairo)
            if loc.date().isoformat() != today:
                continue
            pub_today.append({
                "url": _yt_url(e["id"], _KINDS),
                "title": e.get("title") or "",
                "account": aid,
                "platform": acc_obj.get("name") or "",
                "minutes": loc.hour * 60 + loc.minute,
                "at": e["published"],
                "time": loc.strftime("%-I:%M%p").replace("AM", "ص").replace("PM", "م").translate(AR_DIGITS),
            })

    used_urls = set()

    # فيسبوك مش مقروء عندنا: الوكيل هو اللي بيأكد النشر، وبنسجله في fb_publishes.json
    fb = [f for f in (load_json("fb_publishes.json", []) or []) if isinstance(f, dict)]
    fb_used = set()

    def _fb_at(f):
        if f.get("at"):
            return f["at"]
        fm = parse_time_minutes(f.get("time"))
        if fm is None:
            return None
        local = datetime.datetime.combine(
            datetime.date.fromisoformat(f.get("date") or today),
            datetime.time(fm // 60, fm % 60), tzinfo=cairo)
        return local.astimezone(datetime.timezone.utc).isoformat()

    # أي بوست مسجل عليه لينك في الخطة خلاص يتحسب مستعمل
    for i, f in enumerate(fb):
        if f.get("url") and any(str(p.get("url") or "") == f["url"] for p in plan):
            fb_used.add(i)

    def _fb_match(item):
        plat = str(item.get("platform") or "")
        if "فيسبوك" not in plat:
            return None
        slot_min = parse_time_minutes(item.get("time"))
        if slot_min is None:
            return None
        best, best_delta = None, 9999
        for i, f in enumerate(fb):
            if i in fb_used or f.get("date") != today:
                continue
            fm = parse_time_minutes(f.get("time"))
            if fm is None:
                continue
            d = abs(slot_min - fm)
            if d > 90 or d >= best_delta:
                continue
            an = str(f.get("account_name") or "")
            if an and an not in plat:
                continue
            best, best_delta = (i, f), d
        return best

    def _words(t):
        return {w for w in re.split(r"[\s،,|\-–—:()«»\"']+", str(t or "")) if len(w) >= 3}

    def _match_slot(item):
        plat = item.get("platform") or ""
        # قاعدة main: يوتيوب مايوفيش خانة فيسبوك (الخانة اللي على فيسبوك بس)، والعكس
        if "فيسبوك" in plat and "يوتيوب" not in plat:
            return None
        mine = _words(item.get("title"))
        slot_min = parse_time_minutes(item.get("time"))
        best, best_score, best_delta = None, 0, 9999
        for pv in pub_today:
            if pv["url"] in used_urls:
                continue
            if pv["platform"] and pv["platform"] not in plat:
                continue
            delta = abs(slot_min - pv["minutes"]) if slot_min is not None else 9999
            score = len(mine & _words(pv["title"]))
            if delta <= 120:
                score += 4
            if score > best_score or (score == best_score and best is not None and delta < best_delta):
                best, best_score, best_delta = pv, score, delta
        return best if best_score >= 2 else None

    keep_fields = ("time", "title", "platform", "status", "url", "at", "reason", "accounts", "note", "group", "fb_url", "fb_post", "task_id")
    plan_pairs = []
    for p in plan:
        if p.get("date") and p["date"] != today:
            continue
        u = p.get("url")
        if u and u in seen:
            used_urls.add(u)
            continue
        item = {k: p.get(k) for k in keep_fields if p.get(k) is not None}
        if u and u in published:
            item["status"] = "done"
            if published[u]:
                item["at"] = published[u]
            item.pop("reason", None)
            used_urls.add(u)
        if item.get("status") not in ("done", "canceled") and (not u or u not in used_urls):
            pv = _match_slot(item)
            if pv:
                item["status"] = "done"
                item["url"] = pv["url"]
                item["at"] = pv["at"]
                used_urls.add(pv["url"])
                item.pop("reason", None)
                if not item.get("accounts") and pv.get("account"):
                    item["accounts"] = [pv["account"]]
        if item.get("status") not in ("done", "canceled"):
            hit = _fb_match(item)
            if hit:
                idx, f = hit
                fb_used.add(idx)
                item["status"] = "done"
                at = _fb_at(f)
                if at:
                    item["at"] = at
                if f.get("url"):
                    item["url"] = f["url"]
                if f.get("title"):
                    an = str(f.get("account_name") or "")
                    item["title"] = (an + " — " + f["title"]) if an else f["title"]
                if f.get("note"):
                    item["note"] = f["note"]
                item.pop("reason", None)
        plan_pairs.append((p, item))
        items.append(item)

    # بوستات فيسبوك اللي مالهاش خانة في الخطة = برّه الخطة
    for i, f in enumerate(fb):
        if i in fb_used or f.get("date") != today:
            continue
        fm = parse_time_minutes(f.get("time"))
        ftime = "—"
        if fm is not None:
            h24 = fm // 60
            h12 = h24 % 12 or 12
            ftime = ("%d:%02d" % (h12, fm % 60)) + ("ص" if h24 < 12 else "م")
            ftime = ftime.translate(AR_DIGITS)
        items.append({
            "time": ftime,
            "title": "نزل برّه الخطة — " + str(f.get("title") or ""),
            "group": "backfill",
            "platform": "فيسبوك · " + str(f.get("account_name") or ""),
            "status": "done",
            "url": f.get("url"),
            "at": _fb_at(f),
            "note": f.get("note"),
            "accounts": [f["account"]] if f.get("account") else [],
        })

    urls_in_items = {i.get("url") for i in items if i.get("url")}
    vids_in_items = {_vid(u) for u in urls_in_items if u}
    vids_used = {_vid(u) for u in used_urls if u}
    for pv in pub_today:
        pv_id = _vid(pv["url"])
        if pv["url"] in used_urls or pv["url"] in urls_in_items or pv_id in vids_used or pv_id in vids_in_items or pv_id in holds:
            continue
        lab = labels.get(pv_id) or {}
        pfx = lab.get("prefix") or ("نزل برّه الخطة — " if _is_short(pv_id, _KINDS) else "نزل برّه الخطة — فيديو: ")
        title = pv["title"] or pv["url"]
        room = max(10, 60 - len(pfx))
        if len(title) > room:
            title = title[: room - 1].rstrip() + "…"
        items.append({
            "time": pv["time"],
            "title": pfx + title,
            "group": "backfill",
            "platform": "يوتيوب · " + pv["platform"],
            "status": "done",
            "url": pv["url"],
            "at": pv["at"],
            "accounts": [pv["account"]] if pv.get("account") else [],
        })
        if lab.get("note"):
            items[-1]["note"] = lab["note"]
        urls_in_items.add(pv["url"])
        vids_in_items.add(pv_id)

    # قاعدة واحدة: «تم» في خانات النهاردة بس لو النشر النهاردة (بتوقيت القاهرة).
    # المنشور القديم يتسجل «نُشر قبل كده» — عشان العدّاد ما يكدبش على محمد.
    for it in items:
        if it.get("status") != "done":
            continue
        pub_day = cairo_day(it.get("at"))
        if pub_day != today:
            it["status"] = "blocked"
            it["reason"] = "نُشر قبل كده — " + (pub_day or "التاريخ مش متسجل")
            it.pop("at", None)
    # نكتب «تم» راجعة للخطة، عشان الملف مايفضلش يقول خطة/لم يتم على بند اتنشر فعلًا
    touched = 0
    for p, item in plan_pairs:
        if item.get("status") == "done" and p.get("status") != "done":
            p["status"] = "done"
            if item.get("url"):
                p["url"] = item["url"]
            if item.get("at"):
                p["at"] = item["at"]
            if item.get("note"):
                p["note"] = item["note"]
            p.pop("reason", None)
            touched += 1
    if touched:
        try:
            save_json_if_changed("content_plan.json", plan)
            print("plan-writeback:", touched)
        except Exception as e:
            print("plan writeback skipped:", type(e).__name__, e, file=sys.stderr)

    dead = ("deliveries.html", "production.html")
    items = [
        i for i in items
        if not (i.get("_auto") and i.get("url") in used_urls)
        and not any(d in str(i.get(k) or "") for k in ("url", "link") for d in dead)
    ]
    for i in items:
        i.pop("_auto", None)

    # الحفاظ على بنود الوكلاء (+ بنود يوتيوب لو الفيد الخاص بحسابها وقع فعلًا)
    failed_acc_ids = set(failed_acc_ids or ())
    try:
        _, rows_old = sb_request(
            f"app_settings?select=value&key=eq.{urllib.parse.quote('content:' + today, safe='')}",
            key=key,
        )
        old = (rows_old[0].get("value") or {}) if rows_old else {}
        kept = kept_yt = 0
        for it in (old.get("items") or []):
            dup = any((x.get("title") == it.get("title")) or (it.get("url") and x.get("url") == it.get("url")) for x in items)
            if dup:
                continue
            vid_it = _vid(it.get("url"))
            if vid_it and any(_vid(x.get("url")) == vid_it for x in items):
                continue
            if any(d in str(it.get(k) or "") for k in ("url", "link") for d in dead):
                continue
            if str(it.get("title") or "").startswith("نزل برّه الخطة") and it.get("group") != "backfill":
                it = dict(it, group="backfill")
            if it.get("key"):
                items.append(it)
                kept += 1
                continue
            it_accs = set(it.get("accounts") or [])
            if (failed_acc_ids & it_accs) and str(it.get("url") or "").startswith("https://youtube.com/"):
                if vid_it in holds:
                    continue
                items.append(it)
                kept_yt += 1
        if kept:
            print(f"content: kept {kept} agent items")
        if kept_yt:
            print(f"content: kept {kept_yt} youtube items (feed down)")
    except Exception as e:
        print("content: keep agent items skipped", type(e).__name__, file=sys.stderr)

    # نحافظ على ربط المهمة (task_id) اللي ensure_tasks حطّه — من غيره المصفوفة بتفقد مواعيد اليوم
    try:
        ck = urllib.parse.quote('content:' + today, safe='')
        _, prev_rows = sb_request(f'app_settings?select=value&key=eq.{ck}', key=key)
        prev_items = ((prev_rows or [{}])[0].get('value') or {}).get('items') or []
        prev_map = {}
        for p in prev_items:
            if p.get('task_id'):
                prev_map[(str(p.get('time') or ''), str(p.get('title') or ''))] = p['task_id']
        for it in items:
            if not it.get('task_id'):
                tid = prev_map.get((str(it.get('time') or ''), str(it.get('title') or '')))
                if tid:
                    it['task_id'] = tid
    except Exception as e:
        print('content: task_id carry skipped', type(e).__name__, e, file=sys.stderr)

    items.sort(key=lambda x: _tmin_sort(x.get("time")))
    payload = {"items": items, "updated_at": now_local.isoformat()}
    sb_request(
        "app_settings?on_conflict=key",
        method="POST",
        body=[{"key": f"content:{today}", "value": payload}],
        key=key,
        prefer="resolution=merge-duplicates,return=minimal",
    )

    slots = {t.get("url"): t["id"] for a in matrix.get("accounts", []) for t in a.get("tasks", []) if t.get("url")}
    _, have = sb_request(f"task_cells?select=id&day=eq.{today}", key=key)
    have_ids = {r.get("id") for r in (have or [])}
    rows = []
    now_iso = now_local.isoformat()
    for it in items:
        # المهمة بتيجي من اللينك (بعد النشر) أو من task_id اللي ensure_tasks بيربطه بالبند
        tid = slots.get(it.get("url")) or it.get("task_id")
        if not tid:
            continue
        cid = f"{tid}@{today}"
        row = {"id": cid, "task_id": tid, "day": today, "url": it.get("url"), "updated_at": now_iso}
        if it["status"] == "done":
            row["status"] = "done"
            if it.get("at"):
                row["done_at"] = it["at"]
            if it.get("time"):
                row["scheduled_label"] = it.get("time")
        elif it["status"] == "scheduled":
            # الموعد لازم يتحط في الخانة حتى لو الخانة موجودة من الـroll —
            # من غيره المصفوفة بتعرض المهمة من غير وقت.
            row["status"] = "scheduled"
            if it.get("time"):
                row["scheduled_label"] = it.get("time")
        elif cid not in have_ids:
            row["status"] = it["status"]
        else:
            continue
        # PostgREST بيرفض bulk upsert لو مفاتيح الصفوف مش متطابقة — فنوحّد المفاتيح
        for k in ("status", "done_at", "scheduled_label"):
            row.setdefault(k, None)
        rows.append(row)
    if rows:
        sb_request(
            "task_cells?on_conflict=id",
            method="POST",
            body=rows,
            key=key,
            prefer="resolution=merge-duplicates,return=minimal",
        )
    print(f"content: {len(items)} items · {len(rows)} slot matches")
    _save_kinds()


def mirror_matrix():
    """نسخة واحدة من matrix.json: أي تطبيق بيقرا نسخة محلية (preview2/preview) بياخد نفس الملف.

    الملف الأصلي matrix.json هو المصدر الوحيد (بيتبني من Supabase في refresh_matrix.py)،
    والنسخ المحلية دي بتتكتب منه بدل ما كل build يعمل snapshot خاص بيه.
    """
    src = ROOT / "matrix.json"
    if not src.exists():
        return
    raw = src.read_bytes()
    for rel in ("preview2/matrix.json", "preview/matrix.json"):
        dst = ROOT / rel
        try:
            if dst.exists() and dst.read_bytes() == raw:
                continue
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(raw)
            print("mirror:", rel)
        except Exception as e:
            print("mirror failed:", rel, type(e).__name__, e, file=sys.stderr)


def main():
    matrix = load_json("matrix.json", {"accounts": [], "published": []})
    views = load_json("views.json", {"items": {}})
    prev_views_items = json.loads(json.dumps(views.get("items") or {}))
    items = views.get("items") or {}
    pub_list = list(matrix.get("published") or [])
    known = {p.get("url") for p in pub_list}
    now = datetime.datetime.now(datetime.timezone.utc)
    nowiso = now.isoformat(timespec="seconds")
    cairo = cairo_tz()
    changed = False

    channels = {}
    for acc in matrix.get("accounts", []):
        if acc.get("platform") != "يوتيوب":
            continue
        cid = acc.get("channel_id") or channel_id_from_url(acc.get("url"))
        if cid:
            channels[acc["id"]] = cid

    feeds = {}
    failed_acc_ids = set()
    for acc_id, cid in channels.items():
        try:
            feeds[acc_id] = fetch_yt_feed(cid)
            print("feed", acc_id, len(feeds[acc_id]))
        except Exception as e:
            print("feed fail", acc_id, e, file=sys.stderr)
            feeds[acc_id] = []
            failed_acc_ids.add(acc_id)

    for acc in matrix.get("accounts", []):
        entries = {e["id"]: e for e in feeds.get(acc["id"], [])}
        for t in acc.get("tasks", []):
            vid = yt_id(t.get("url"))
            if not vid:
                continue
            e = entries.get(vid)
            v = e["views"] if e and e.get("views") is not None else None
            if v is None:
                continue
            key = t.get("content_id") or t["id"]
            rec = items.get(key) or {}
            prev = rec.get("views")
            if prev is not None and v < prev:
                v = prev
            if rec.get("views") != v:
                changed = True
            rec.update({"views": v, "source": "youtube", "url": t.get("url"), "fetched_at": nowiso})
            items[key] = rec

    for acc in matrix.get("accounts", []):
        for e in feeds.get(acc["id"], []):
            if not e.get("published"):
                continue
            try:
                p = datetime.datetime.fromisoformat(e["published"].replace("Z", "+00:00"))
            except Exception:
                continue
            if p.astimezone(cairo).date() != now.astimezone(cairo).date():
                continue
            url = _yt_url(e["id"], _KINDS)
            if url in known or (f"https://youtube.com/shorts/{e['id']}") in known or (f"https://youtu.be/{e['id']}") in known:
                continue
            pub_list.insert(0, {
                "title": e["title"] or e["id"],
                "platform": "يوتيوب · " + acc["name"],
                "url": url,
                "content_id": None,
                "date": p.astimezone(cairo).date().isoformat(),
            })
            known.add(url)
            changed = True
            print("new video", e["id"], e["title"][:50])

    views["items"] = items
    views["checked_at"] = nowiso
    if any(items):
        views["updated_at"] = nowiso
    if pub_list != (matrix.get("published") or []):
        matrix["published"] = pub_list[:40]
        changed = True
    matrix["updated_at"] = nowiso

    save_json_if_changed("views.json", views, ignore_keys=("checked_at", "updated_at"))
    save_json_if_changed("matrix.json", matrix, ignore_keys=("updated_at",))
    mirror_matrix()
    _save_kinds()

    push_db(matrix, views, prev_views_items)
    try:
        write_content(matrix, views, feeds, failed_acc_ids=failed_acc_ids)
    except Exception as e:
        print("content write failed:", e, file=sys.stderr)
    print("changed" if changed else "nochange")


if __name__ == "__main__":
    main()
