"""مزامنة لوحة المهام: مشاهدات يوتيوب + اكتشاف أي فيديو جديد نزل على القنوات.
يشتغل من غير أي مفاتيح (خلاصات يوتيوب الرسمية)."""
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

def channel_id_from(url):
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

def feed(channel_id):
    xml = fetch("https://www.youtube.com/feeds/videos.xml?channel_id=%s" % channel_id)
    out = []
    for entry in re.findall(r"<entry>(.*?)</entry>", xml, re.S):
        vid = re.search(r"<yt:videoId>([^<]+)</yt:videoId>", entry)
        st = re.search(r'<media:statistics views="(\d+)"', entry)
        ti = re.search(r"<title>([^<]*)</title>", entry)
        pub = re.search(r"<published>([^<]+)</published>", entry)
        if vid:
            out.append({
                "id": vid.group(1),
                "views": int(st.group(1)) if st else None,
                "title": (ti.group(1) if ti else "").strip(),
                "published": pub.group(1) if pub else None,
            })
    return out

def main():
    matrix = json.load(open("matrix.json", encoding="utf-8"))
    try:
        views = json.load(open("views.json", encoding="utf-8"))
    except Exception:
        views = {"items": {}}
    items = views.get("items") or {}
    pub_list = matrix.get("published") or []
    known = {p.get("url") for p in pub_list}
    now = datetime.datetime.now(datetime.timezone.utc)
    nowiso = now.isoformat(timespec="seconds")
    changed = False

    channels = {}
    for acc in matrix.get("accounts", []):
        if acc.get("platform") != "يوتيوب":
            continue
        cid = acc.get("channel_id") or channel_id_from(acc.get("url"))
        if cid:
            channels[acc["id"]] = cid

    feeds = {}
    for acc_id, cid in channels.items():
        try:
            feeds[acc_id] = feed(cid)
            print("feed", acc_id, len(feeds[acc_id]))
        except Exception as e:
            print("feed fail", acc_id, e, file=sys.stderr)
            feeds[acc_id] = []

    # 1) المشاهدات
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
            if prev is not None and v < prev:   # المشاهدات مبتنقصش
                v = prev
            if rec.get("views") != v:
                changed = True
            rec.update({"views": v, "source": "youtube", "url": t.get("url"), "fetched_at": nowiso})
            items[key] = rec

    # 2) اكتشاف فيديو جديد نزل خلال آخر ٤٨ ساعة
    for acc in matrix.get("accounts", []):
        for e in feeds.get(acc["id"], []):
            if not e.get("published"):
                continue
            try:
                p = datetime.datetime.fromisoformat(e["published"].replace("Z", "+00:00"))
            except Exception:
                continue
            cairo = datetime.timezone(datetime.timedelta(hours=2))
            if p.astimezone(cairo).date() != now.astimezone(cairo).date():
                continue
            url = "https://youtube.com/shorts/%s" % e["id"]
            if url in known:
                continue
            pub_list.insert(0, {
                "title": e["title"] or e["id"],
                "platform": "يوتيوب · " + acc["name"],
                "url": url,
                "content_id": None,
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

    json.dump(views, open("views.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    json.dump(matrix, open("matrix.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    print("changed" if changed else "nochange")

if __name__ == "__main__":
    main()
