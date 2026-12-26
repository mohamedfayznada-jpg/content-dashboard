#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يقرأ المشاهدات من خلاصات يوتيوب الرسمية (بدون أي مفتاح) ويكتبها في views.json."""
import sys

from common import channel_id_from_url, fetch_watch_views, fetch_yt_feed, load_json, save_json_if_changed, utc_now_iso, yt_id


def main():
    matrix = load_json("matrix.json", {"accounts": []}) or {}
    views = load_json("views.json", {"updated_at": None, "items": {}}) or {}
    items = dict(views.get("items") or {})
    now = utc_now_iso()

    channels = {}
    for acc in matrix.get("accounts", []):
        cid = acc.get("channel_id") or channel_id_from_url(acc.get("url"))
        if cid:
            channels[acc["id"]] = cid

    feeds, ok, tried = {}, 0, 0
    for acc in matrix.get("accounts", []):
        cid = channels.get(acc["id"])
        if cid and cid not in feeds:
            try:
                rows = fetch_yt_feed(cid)
                feeds[cid] = {r["id"]: r["views"] for r in rows if r.get("views") is not None}
                print("feed", acc["id"], cid, len(feeds[cid]), "videos")
            except Exception as e:
                print("feed fail", cid, e, file=sys.stderr)
                feeds[cid] = {}
        for t in acc.get("tasks", []):
            vid = yt_id(t.get("url"))
            if not vid:
                continue
            tried += 1
            v = (feeds.get(cid) or {}).get(vid) if cid else None
            if v is None:
                try:
                    v = fetch_watch_views(vid)
                except Exception as e:
                    print("watch fail", vid, e, file=sys.stderr)
            if v is None:
                continue
            key = t.get("content_id") or t["id"]
            rec = dict(items.get(key) or {})
            prev = rec.get("views")
            if prev is not None and v < prev:
                v = prev
            rec.update({"views": v, "source": "youtube", "url": t.get("url"), "fetched_at": now})
            items[key] = rec
            ok += 1
            print(key, vid, v)

    views["items"] = items
    views["checked_at"] = now
    views["ok_count"] = ok
    if ok:
        views["updated_at"] = now
    save_json_if_changed("views.json", views, ignore_keys=("checked_at", "updated_at"))
    print(f"updated {ok} of {tried}")


if __name__ == "__main__":
    main()
