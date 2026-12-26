#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""جامع أرقام المحتوى من يوتيوب (RSS + fallback صفحة الفيديو) بدون تكرار صفوف."""
import datetime
import re
import sys

from common import (
    fetch_text,
    fetch_watch_views,
    fetch_yt_feed,
    get_service_key,
    load_json,
    save_json_if_changed,
    sb_request,
    utc_now_iso,
    yt_id,
)


def comment_count(vid):
    try:
        html = fetch_text(f"https://www.youtube.com/watch?v={vid}&hl=en&gl=US", timeout=15)
    except Exception as e:
        print("comments fail", vid, e, file=sys.stderr)
        return None
    for pat in (r'"commentCount":\{"simpleText":"([\d,]+)"', r'"commentCount":"(\d+)"'):
        m = re.search(pat, html)
        if m:
            return int(m.group(1).replace(",", ""))
    return None


def _stale_prev(now_dt, ts, hours=3):
    if not ts:
        return True
    try:
        d = now_dt - datetime.datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
    except Exception:
        return True
    return d > datetime.timedelta(hours=hours)


def main():
    now_dt = datetime.datetime.now(datetime.timezone.utc)
    now = now_dt.isoformat(timespec="seconds")
    matrix = load_json("matrix.json", {"accounts": []}) or {}
    prev = load_json("metrics.json", {"items": {}, "channels": {}}) or {}
    items = dict(prev.get("items") or {})
    channels = dict(prev.get("channels") or {})

    feeds = {}
    fresh = set()
    changed_rows = []

    for acc in matrix.get("accounts", []):
        cid = acc.get("channel_id")
        if not cid:
            continue
        if cid not in feeds:
            try:
                rows = fetch_yt_feed(cid)
                feeds[cid] = {r["id"]: r for r in rows}
                print("feed", acc["name"], cid, len(rows), "فيديو")
            except Exception as e:
                print("feed fail", cid, e, file=sys.stderr)
                feeds[cid] = {}
        got = feeds[cid]
        tot = sum((v.get("views") or 0) for v in got.values())
        channels[acc["id"]] = {
            "name": acc["name"], "channel_id": cid, "videos": len(got),
            "views_total": tot, "fetched_at": now, "source": "youtube-rss",
        }
        for t in acc.get("tasks", []):
            vid = yt_id(t.get("url"))
            if not vid:
                continue
            d = got.get(vid) or {}
            key = t.get("content_id") or t["id"]
            rec = dict(items.get(key) or {})
            prev_views = rec.get("views")
            prev_day = str(rec.get("fetched_at") or "")[:10]
            views = d.get("views")
            src = "youtube-rss"
            if views is None:
                try:
                    views = fetch_watch_views(vid)
                    if views is not None:
                        src = "youtube-watch"
                except Exception as e:
                    print("watch fail", vid, e, file=sys.stderr)
            if views is not None and prev_views is not None and views < prev_views:
                views = prev_views
            cm = comment_count(vid) if views is not None else None
            rec.update({
                "account": acc["id"],
                "video_id": vid,
                "url": t.get("url"),
                "title": d.get("title") or rec.get("title"),
                "published": d.get("published") or rec.get("published"),
                "views": views if views is not None else prev_views,
                "comments": cm if cm is not None else rec.get("comments"),
                "comments_at": now if cm is not None else rec.get("comments_at"),
                "fetched_at": now if views is not None else rec.get("fetched_at"),
                "source": src,
                "frozen": views is None and _stale_prev(now_dt, rec.get("fetched_at")),
            })
            if views is not None:
                fresh.add(key)
                if views != prev_views or prev_day != now[:10]:
                    changed_rows.append({
                        "task_id": key, "platform": src, "views": int(views),
                        "url": t.get("url"), "fetched_at": now,
                    })
            items[key] = rec
            print(" ", key, rec["views"], "مشاهدة |", rec.get("comments"), "تعليق |", (rec.get("title") or "")[:40])

    out = {
        "updated_at": now,
        "items": items,
        "channels": channels,
        "fresh": sorted(fresh),
        "notes": "المشاهدات والعنوان وتاريخ النشر من خلاصة يوتيوب الرسمية.",
    }
    save_json_if_changed("metrics.json", out, ignore_keys=("updated_at",))

    svc = get_service_key()
    if not changed_rows:
        print("supabase: nothing-changed")
    elif not svc:
        print("supabase: no-keys")
    else:
        try:
            sb_request("views", method="POST", body=changed_rows, key=svc, prefer="return=minimal")
            print(f"supabase: ok {len(changed_rows)} rows")
        except Exception as e:
            print("supabase: fail", e, file=sys.stderr)
    print(f"done {len(items)} عنصر")


if __name__ == "__main__":
    main()
