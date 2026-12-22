"""يقرأ المشاهدات من خلاصات يوتيوب الرسمية (بدون أي مفتاح) ويكتبها في views.json."""
import json, re, sys, datetime, urllib.request

UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
}

def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "ignore")

def yt_id(url):
    if not url:
        return None
    m = re.search(r"(?:shorts/|youtu\.be/|watch\?v=|/embed/)([A-Za-z0-9_-]{11})", url)
    return m.group(1) if m else None

def channel_id_from_handle(url):
    if not url:
        return None
    m = re.search(r"channel/(UC[\w-]{22})", url)
    if m:
        return m.group(1)
    h = re.search(r"youtube\.com/(@[\w.\-]+)", url)
    if not h:
        return None
    try:
        html = fetch("https://www.youtube.com/" + h.group(1))
        m = re.search(r'"channelId":"(UC[\w-]{22})"', html) or re.search(r"channel/(UC[\w-]{22})", html)
        return m.group(1) if m else None
    except Exception as e:
        print("handle fail", url, e, file=sys.stderr)
        return None

def feed_views(channel_id):
    """يرجّع dict: video_id -> views لأحدث فيديوهات القناة."""
    out = {}
    xml = fetch("https://www.youtube.com/feeds/videos.xml?channel_id=%s" % channel_id)
    for entry in re.findall(r"<entry>(.*?)</entry>", xml, re.S):
        vid = re.search(r"<yt:videoId>([^<]+)</yt:videoId>", entry)
        st = re.search(r'<media:statistics views="(\d+)"', entry)
        if vid and st:
            out[vid.group(1)] = int(st.group(1))
    return out

def watch_views(vid):
    html = fetch("https://www.youtube.com/watch?v=%s&hl=en&gl=US" % vid)
    m = re.search(r'"viewCount":"(\d+)"', html)
    return int(m.group(1)) if m else None

def main():
    matrix = json.load(open("matrix.json", encoding="utf-8"))
    try:
        views = json.load(open("views.json", encoding="utf-8"))
    except Exception:
        views = {"updated_at": None, "items": {}}
    items = views.get("items") or {}
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")

    channels = {}
    for acc in matrix.get("accounts", []):
        cid = acc.get("channel_id") or channel_id_from_handle(acc.get("url"))
        if cid:
            channels[acc["id"]] = cid

    feeds, ok, tried = {}, 0, 0
    for acc in matrix.get("accounts", []):
        cid = channels.get(acc["id"])
        if cid and cid not in feeds:
            try:
                feeds[cid] = feed_views(cid)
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
                    v = watch_views(vid)
                except Exception as e:
                    print("watch fail", vid, e, file=sys.stderr)
            if v is None:
                continue
            key = t.get("content_id") or t["id"]
            rec = items.get(key) or {}
            prev = rec.get("views")
            # المشاهدات مبتنقصش أبدًا: أي قراءة أقل من المسجّل تبقى قراءة فاشلة، فنسيب القديم
            if prev is not None and v < prev:
                print("keep", key, prev, ">", v, file=sys.stderr)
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
    json.dump(views, open("views.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print("updated", ok, "of", tried)

if __name__ == "__main__":
    main()
