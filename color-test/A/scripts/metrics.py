"""جامع أرقام المحتوى كل ٣٠ دقيقة — يوتيوب بدون أي مفتاح (RSS) + محاولة عدّ التعليقات.

- لكل فيديو: المشاهدات، العنوان، تاريخ النشر، عدد التعليقات (لو اتاح)، وقت القراءة.
- لكل قناة: مجموع المشاهدات، عدد الفيديوهات، وقت القراءة.
- يكتب metrics.json (نسخة احتياطية) + يحاول يرفع على Supabase لو الجدول موجود.
"""
import json, os, re, sys, datetime, urllib.request, urllib.error

UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
}
NOW = datetime.datetime.now(datetime.timezone.utc)


def fetch(url, timeout=25):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "ignore")


def yt_id(url):
    if not url:
        return None
    m = re.search(r"(?:shorts/|youtu\.be/|watch\?v=|/embed/)([A-Za-z0-9_-]{11})", url)
    return m.group(1) if m else None


def channel_feed(cid):
    """يرجّع {video_id: {views,title,published,url}} من خلاصة القناة الرسمية."""
    xml = fetch("https://www.youtube.com/feeds/videos.xml?channel_id=%s" % cid)
    out = {}
    for entry in re.findall(r"<entry>(.*?)</entry>", xml, re.S):
        vid = re.search(r"<yt:videoId>([^<]+)</yt:videoId>", entry)
        if not vid:
            continue
        st = re.search(r'<media:statistics views="(\d+)"', entry)
        title = re.search(r"<title>([^<]*)</title>", entry)
        pub = re.search(r"<published>([^<]+)</published>", entry)
        out[vid.group(1)] = {
            "views": int(st.group(1)) if st else None,
            "title": title.group(1) if title else None,
            "published": pub.group(1) if pub else None,
            "url": "https://www.youtube.com/shorts/%s" % vid.group(1),
        }
    return out


def comment_count(vid):
    """عدد التعليقات: مش متاح من غير مفتاح API. بنحاول مرة ونرجع None لو المنصة رفضت."""
    try:
        html = fetch("https://www.youtube.com/shorts/%s" % vid, timeout=15)
    except Exception as e:
        print("comments fail", vid, e, file=sys.stderr)
        return None
    for pat in (r'"commentCount":\{"simpleText":"([\d,]+)"', r'"commentCount":"(\d+)"'):
        m = re.search(pat, html)
        if m:
            return int(m.group(1).replace(",", ""))
    return None


def sb_push(rows):
    """رفع على Supabase لو مفتاح الخدمة والجدول موجودين."""
    try:
        keys = json.load(open("/tmp/.secrets/sb_keys.json"))
    except Exception:
        return "no-keys"
    url = "https://vfxuclytapxjgxgbnprp.supabase.co/rest/v1/views"
    body = json.dumps(rows, ensure_ascii=False).encode()
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "apikey": keys["service_role"], "Authorization": "Bearer " + keys["service_role"],
        "Content-Type": "application/json", "Prefer": "return=minimal",
    })
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return "ok %s" % r.status
    except Exception as e:
        return "fail %s" % e



def watch_views(vid):
    """قراءة عدد المشاهدات من صفحة الفيديو نفسها (بديل الخلاصة لما ترجع 503)."""
    html = fetch("https://www.youtube.com/watch?v=%s&hl=en&gl=US" % vid, timeout=25)
    m = re.search(r'"viewCount":"(\d+)"', html)
    return int(m.group(1)) if m else None


def _stale_prev(ts, hours=3):
    """آخر قراءة قديمة أكتر من ساعات → القراءة متوقفة فعلًا، مش غلطة شبكة."""
    if not ts:
        return True
    try:
        d = NOW - datetime.datetime.fromisoformat(ts)
    except Exception:
        return True
    return d > datetime.timedelta(hours=hours)


def main():
    matrix = json.load(open("matrix.json", encoding="utf-8"))
    try:
        prev = json.load(open("metrics.json", encoding="utf-8"))
    except Exception:
        prev = {"items": {}, "channels": {}}
    items = prev.get("items") or {}
    channels = prev.get("channels") or {}
    now = NOW.isoformat(timespec="seconds")

    feeds = {}
    fresh = set()
    for acc in matrix.get("accounts", []):
        cid = acc.get("channel_id")
        if not cid:
            continue
        if cid not in feeds:
            try:
                feeds[cid] = channel_feed(cid)
                print("feed", acc["name"], cid, len(feeds[cid]), "فيديو")
            except Exception as e:
                print("feed fail", cid, e, file=sys.stderr)
                feeds[cid] = {}
        got = feeds[cid]
        tot = sum(v["views"] or 0 for v in got.values())
        channels[acc["id"]] = {"name": acc["name"], "channel_id": cid, "videos": len(got),
                               "views_total": tot, "fetched_at": now, "source": "youtube-rss"}
        for t in acc.get("tasks", []):
            vid = yt_id(t.get("url"))
            if not vid:
                continue
            d = got.get(vid) or {}
            key = t.get("content_id") or t["id"]
            rec = items.get(key) or {}
            views = d.get("views")
            src = "youtube-rss"
            if views is None:
                # الخلاصة بترجع ٥٠٣ من شبكات كتير — بنقرا صفحة الفيديو بدالها
                try:
                    views = watch_views(vid)
                    if views is not None:
                        src = "youtube-watch"
                except Exception as e:
                    print("watch fail", vid, e, file=sys.stderr)
            # المشاهدات مبتنقصش: أي قراءة أقل = قراءة فاشلة
            if views is not None and rec.get("views") is not None and views < rec["views"]:
                views = rec["views"]
            cm = comment_count(vid) if views is not None else None
            rec.update({
                "account": acc["id"], "video_id": vid, "url": t.get("url"),
                "title": d.get("title") or rec.get("title"), "published": d.get("published") or rec.get("published"),
                "views": views if views is not None else rec.get("views"),
                "comments": cm if cm is not None else rec.get("comments"),
                "comments_at": now if cm is not None else rec.get("comments_at"),
                "fetched_at": now if views is not None else rec.get("fetched_at"),
                "source": src,
                # القراءة وقفت: مفيش قراءة جديدة + آخر قراءة بقالها أكتر من ٣ ساعات
                "frozen": (views is None and _stale_prev(rec.get("fetched_at"))),
            })
            if views is not None:
                fresh.add(key)
            items[key] = rec
            print(" ", key, rec["views"], "مشاهدة |", rec.get("comments"), "تعليق |", (rec.get("title") or "")[:40])

    out = {"updated_at": now, "items": items, "channels": channels, "fresh": sorted(fresh),
           "notes": "المشاهدات والعنوان وتاريخ النشر من خلاصة يوتيوب الرسمية. عدد التعليقات محتاج مفتاح YouTube Data API."}
    json.dump(out, open("metrics.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    rows = [{"task_id": k, "platform": v.get("source") or "youtube", "views": v.get("views"),
             "url": v.get("url"), "fetched_at": v.get("fetched_at")}
            for k, v in items.items() if v.get("views") is not None and k in fresh]
    print("supabase:", "nothing-fresh" if not rows else sb_push(rows))
    print("done", len(items), "عنصر")


if __name__ == "__main__":
    main()
