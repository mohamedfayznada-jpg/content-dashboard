"""مزامنة لوحة المهام: مشاهدات يوتيوب + اكتشاف أي فيديو جديد نزل على القنوات.
يشتغل من غير أي مفاتيح (خلاصات يوتيوب الرسمية)."""
import json, re, sys, datetime, urllib.request, urllib.parse

UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
}

def cairo_tz():
    """توقيت القاهرة من المنطقة نفسها، مش فرق ثابت.
    فرق ثابت (ساعتين) بيبقى غلط بعد أي تغيير في التوقيت الصيفي، وبيخرّج فيديو
    من بنود اليوم أو بيدخّله غلط."""
    try:
        from zoneinfo import ZoneInfo
        return ZoneInfo("Africa/Cairo")
    except Exception:
        return datetime.timezone(datetime.timedelta(hours=2))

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

SECRETS = "/tmp/.secrets/sb_keys.json"
SB_URL = "https://vfxuclytapxjgxgbnprp.supabase.co"
AR_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")

# ---- شورت ولا فيديو عادي؟ -------------------------------------------------
# يوتيوب بيرجّع 303 من /shorts/<id> للفيديوهات الطويلة، و200 للشورتس.
# النتيجة بتتخزن في youtube_kinds.json عشان مانسألش كل فيديو كل دورة.
KINDS_PATH = "youtube_kinds.json"


def _load_kinds():
    try:
        return _json.load(open(KINDS_PATH, encoding="utf-8"))
    except Exception:
        return {}


def _is_short(vid, kinds):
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
        req = urllib.request.Request("https://www.youtube.com/shorts/" + vid,
                                     headers={"User-Agent": "Mozilla/5.0"})
        try:
            with op.open(req, timeout=10) as r:
                short = (r.status == 200)
        except urllib.error.HTTPError as he:
            short = he.code == 200
    except Exception:
        short = True
    kinds[vid] = short
    return short


def _yt_url(vid, kinds):
    return ("https://youtube.com/shorts/" if _is_short(vid, kinds) else "https://youtu.be/") + vid

_KINDS = _load_kinds()


def _save_kinds():
    try:
        _json.dump(_KINDS, open(KINDS_PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    except Exception:
        pass


def tmin(t):
    """«٣:٢٢م» أو «3:22PM» → دقايق من أول اليوم، عشان الترتيب يبقى زمني مش نصي."""
    s = "".join(str(int(c)) if c in "٠١٢٣٤٥٦٧٨٩" else c for c in str(t or ""))
    m = re.search(r"(\d{1,2}):(\d{2})\s*(ص|م|AM|PM)?", s, re.I)
    if not m:
        return 9999
    h, mm = int(m.group(1)) % 12, int(m.group(2))
    if (m.group(3) or "").lower() in ("م", "pm"):
        h += 12
    return h * 60 + mm


def push_db(matrix, views):
    """يرفع الحالة والمشاهدات على Supabase. لو المفاتيح مش موجودة أو الشبكة وقعت، المزامنة تكمل عادي."""
    try:
        keys = json.load(open(SECRETS, encoding="utf-8"))
        key = keys["service_role"]
    except Exception:
        print("db: skipped (no key)")
        return
    import urllib.request, urllib.error

    def call(path, method="GET", body=None, prefer=None):
        h = {"apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json"}
        if prefer:
            h["Prefer"] = prefer
        data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
        req = urllib.request.Request(SB_URL + path, method=method, data=data, headers=h)
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, r.read().decode("utf-8", "ignore")

    # اليوم بتوقيت القاهرة، مش تاريخ matrix.json: لو الملف قديم كنا بنكتب خلايا يوم قديم.
    day = datetime.datetime.now(cairo_tz()).date().isoformat()
    try:
        # 1) خانات النهاردة
        cells = []
        for acc in matrix.get("accounts", []):
            for t in acc.get("tasks", []):
                tid = t.get("id") or t.get("content_id")
                sa = t.get("scheduled_at")
                iso = bool(sa and re.match(r"^\d{4}-\d{2}-\d{2}", str(sa)))
                # الحالة ملك task_cells مش matrix.json: الدورة ما بترفعش status خالص،
                # وكانت بترجّع حالة قديمة فوق ضغطة محمد (وكان الصف بيفضل شايل pending
                # وdone_at مع بعض). بنرفع بس الحقول اللي عندها قيمة فعلاً، عشان ما نمسحش
                # لينك أو ملاحظة موجودة في الصف.
                row = {
                    "id": "%s@%s" % (tid, day),
                    "task_id": tid,
                    "day": day,
                    "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
                }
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
            # صفوف جديدة بس. أي صف موجود حالتُه ملك الداتا (وضغطة محمد) — الدورة ما بتمسحهاش
            # ولا بتحدّث updated_at بتاعه كل 20 دقيقة.
            try:
                have = json.loads(call("/rest/v1/task_cells?select=id&day=eq." + day)[1] or "[]")
                have_ids = {r.get("id") for r in (have or [])}
            except Exception:
                have_ids = set()
            new_cells = [c for c in cells if c.get("id") not in have_ids]
            if new_cells:
                call("/rest/v1/task_cells?on_conflict=id", "POST", new_cells,
                     prefer="resolution=ignore-duplicates,return=minimal")
            print("db: %d خانة جديدة من %d" % (len(new_cells), len(cells)))
        # 2) المشاهدات
        vrows = []
        for k, rec in (views.get("items") or {}).items():
            if rec.get("views") is None:
                continue
            vrows.append({"task_id": k, "platform": rec.get("source"), "views": int(rec["views"]),
                          "url": rec.get("url"), "fetched_at": rec.get("fetched_at") or views.get("checked_at")})
        if vrows:
            call("/rest/v1/views", "POST", vrows, prefer="return=minimal")
        # 3) ملخص اليوم
        counts = {"done": 0, "scheduled": 0, "blocked": 0, "pending": 0}
        try:
            st_rows = json.loads(call("/rest/v1/task_cells?select=status&day=eq." + day)[1] or "[]")
        except Exception:
            st_rows = []
        for c in st_rows:
            k2 = c.get("status") or "pending"
            counts[k2] = counts.get(k2, 0) + 1
        call("/rest/v1/daily_reports?on_conflict=day", "POST", [{
            "day": day, "total": len(st_rows), "done": counts["done"], "scheduled": counts["scheduled"],
            "blocked": counts["blocked"], "pending": counts["pending"],
            "payload": {"targets": matrix.get("targets"), "published": len(matrix.get("published") or [])},
        }], prefer="resolution=merge-duplicates,return=minimal")
        print("db: ok %d cells, %d view rows" % (len(cells), len(vrows)))
    except Exception as e:
        print("db: failed", type(e).__name__, str(e)[:200], file=sys.stderr)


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
            cairo = cairo_tz()
            if p.astimezone(cairo).date() != now.astimezone(cairo).date():
                continue
            url = _yt_url(e["id"], _KINDS)
            if url in known or ("https://youtube.com/shorts/" + e["id"]) in known or ("https://youtu.be/" + e["id"]) in known:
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

    json.dump(views, open("views.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    json.dump(matrix, open("matrix.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    push_db(matrix, views)
    try:
        write_content(matrix, views, feeds)
    except Exception as e:
        print("content write failed:", e)
    print("changed" if changed else "nochange")



# ---------- محتوى النهاردة: من اللي اتنشر فعلًا + الخطة ----------
def derive_cells_from_content(matrix, day, items):
    """الخلايا مش مصدر — بتتشتق من المحتوى/اللينكات. بس لما اللينك يطابق مهمة معروفة."""
    url2task = {}
    for acc in matrix.get("accounts", []):
        for t in acc.get("tasks", []):
            u = t.get("link") or t.get("url")
            if u:
                url2task[u] = t.get("id")
    if not url2task:
        return 0
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    rows = []
    for it in items:
        u = it.get("url")
        tid = url2task.get(u)
        if not tid:
            continue
        st = it.get("status") if it.get("status") in ("done", "scheduled", "failed") else "pending"
        rows.append({"id": "%s@%s" % (tid, day), "task_id": tid, "day": day, "status": st,
                     "url": u, "done_at": it.get("at") if st == "done" else None, "updated_at": now})
    if rows:
        call("/rest/v1/task_cells?on_conflict=id", "POST", rows,
             prefer="resolution=merge-duplicates,return=minimal")
    return len(rows)


def write_content(matrix, views, feeds=None):
    """يبني app_settings[content:<today>] من الفيديوهات المنشورة النهاردة + ملف الخطة،
    ويكتب task_cells بس لما اللينك يطابق خانة موجودة بالحرف."""
    import json as _json
    from datetime import datetime
    cairo = cairo_tz()
    today = datetime.now(cairo).date().isoformat()
    items = []

    # 1) المنشور فعلًا على يوتيوب (من views.json اللي لسه اتكتب)
    seen = set()
    for it in (views.get("items") or {}).values():
        if not it.get("published") or not it.get("url"):
            continue
        try:
            pub = datetime.fromisoformat(it["published"].replace("Z", "+00:00"))
        except Exception:
            continue
        local = pub.astimezone(cairo) if cairo else pub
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

    # 2) الخطة اليدوية (مجدول/واقف/منصات تانية) — ملف content_plan.json لو موجود
    try:
        plan = _json.load(open("content_plan.json", encoding="utf-8"))
    except Exception:
        plan = []
    # فيديوهات متستثناة صريح (مجدولة/Private عند صاحبها) — ماتتطابقش ولا تظهر «تمت»
    try:
        holds = set((_json.load(open("plan_holds.json", encoding="utf-8")).get("ids") or []))
    except Exception:
        holds = set()

    def _vid(u):
        m = re.search(r"([A-Za-z0-9_-]{11})$", str(u or ""))
        return m.group(1) if m else ""

    published = {}
    for it in (views.get("items") or {}).values():
        if it.get("url") and it.get("published"):
            published[it["url"]] = it["published"]
    for pub in (matrix.get("published") or []):
        if pub.get("url") and pub.get("date") == today:
            published.setdefault(pub["url"], None)
    # 2ب) فيديوهات النهاردة من الفيد — للمطابقة التلقائية مع سلوتات الخطة
    pub_today = []
    for _acc_obj in matrix.get("accounts", []):
        _aid = _acc_obj.get("id")
        for _e in ((feeds or {}).get(_aid) or []):
            if not (_e.get("id") and _e.get("published")):
                continue
            if _e["id"] in holds:
                continue
            try:
                _pdt = datetime.fromisoformat(_e["published"].replace("Z", "+00:00"))
            except Exception:
                continue
            _loc = _pdt.astimezone(cairo) if cairo else _pdt
            if _loc.date().isoformat() != today:
                continue
            pub_today.append({"url": _yt_url(_e["id"], _KINDS), "title": _e.get("title") or "",
                              "account": _aid, "platform": _acc_obj.get("name") or "",
                              "minutes": _loc.hour * 60 + _loc.minute, "at": _e["published"],
                              "time": _loc.strftime("%-I:%M%p").replace("AM", "ص").replace("PM", "م").translate(AR_DIGITS)})
    used_urls = set()

    def _words(t):
        return {w for w in re.split(r"[\s،,|\-–—:()«»\"']+", str(t or "")) if len(w) >= 3}

    def _match_slot(item):
        """سلوت ↔ فيديو: نفس القناة + وقت النشر ± ساعتين، أو كلمتين مشتركتين في العنوان."""
        plat = item.get("platform") or ""
        mine = _words(item.get("title"))
        best, best_score = None, 0
        for pv in pub_today:
            if pv["url"] in used_urls:
                continue
            if pv["platform"] and pv["platform"] not in plat:
                continue
            delta = abs(tmin(item.get("time")) - pv["minutes"])
            score = len(mine & _words(pv["title"]))
            # القرب الزمني هو الحاكم: فيديو نفس السلسلة على بعد ٤ ساعات ماياخدش سلوت مش بتاعه
            if delta <= 120:
                score += 4
            if score > best_score or (score == best_score and best is not None
                                      and delta < abs(tmin(item.get("time")) - best["minutes"])):
                best, best_score = pv, score
        return best if best_score >= 2 else None

    for p in plan:
        if p.get("date") and p["date"] != today:
            continue
        u = p.get("url")
        if u and u in seen:
            used_urls.add(u)
            continue
        item = {k: p.get(k) for k in ("time", "title", "platform", "status", "url", "at", "reason", "accounts", "note", "group", "fb_url", "fb_post", "task_id") if p.get(k) is not None}
        # الواقع بيغلب الخطة: لو الفيديو نزل فعلًا النهاردة يبقى «تمت» بوقت نشره
        if u and u in published:
            item["status"] = "done"
            item["at"] = published[u]
            item.pop("reason", None)
            used_urls.add(u)   # فيديو واحد مايتحسبش لأكتر من سلوت
        if item.get("status") not in ("done", "canceled") and u not in used_urls:
            pv = _match_slot(item)
            if pv:
                item["status"] = "done"
                item["url"] = pv["url"]
                item["at"] = pv["at"]
                used_urls.add(pv["url"])
                item.pop("reason", None)
                if not item.get("accounts") and pv.get("account"):
                    item["accounts"] = [pv["account"]]
        items.append(item)

    # 2ج) أي فيديو نزل النهاردة ومش مغطّى بسلوت → سطر «نزل برّه الخطة»
    _urls_in_items = {i.get("url") for i in items if i.get("url")}
    _vids_in_items = {_vid(u) for u in _urls_in_items if u}
    _vids_used = {_vid(u) for u in used_urls if u}
    for pv in pub_today:
        _pv_id = _vid(pv["url"])
        if pv["url"] in used_urls or pv["url"] in _urls_in_items or _pv_id in _vids_used or _pv_id in _vids_in_items:
            continue
        if _vid(pv["url"]) in holds:
            continue
        _pfx = "نزل برّه الخطة — "
        _t = (pv["title"] or pv["url"])
        _room = max(10, 60 - len(_pfx))
        if len(_t) > _room:
            _t = _t[:_room - 1].rstrip() + "…"
        if not _is_short(_vid(pv["url"]), _KINDS):
            _pfx = "نزل برّه الخطة — فيديو: "
        items.append({"time": pv["time"], "title": _pfx + _t, "group": "backfill",
                      "platform": "يوتيوب · " + pv["platform"], "status": "done",
                      "url": pv["url"], "at": pv["at"],
                      "accounts": [pv["account"]] if pv.get("account") else []})
        _urls_in_items.add(pv["url"])
        _vids_in_items.add(_pv_id)
    # بنود الخطوة ١ اللي الخطة غطّتها بنفس اللينك تتشال (مافيش تكرار)
    items = [i for i in items if not (i.get("_auto") and i.get("url") in used_urls)]

    # 3) صفحة التسليمات اتشالت من اللايف بطلب محمد (٢٢ ديسمبر) — مفيش بنود تسليم على اللوحة

    # أي بند بيشاور على صفحة اتشالت (تسليمات/إنتاج) يتشال من اللوحة
    _dead = ("deliveries.html", "production.html")
    items = [i for i in items if not any(d in str(i.get(k) or "") for k in ("url", "link") for d in _dead)]

    for _i in items:
        _i.pop("_auto", None)

    # 4) بنود الوكلاء (زي مشروع Flow اللي بيتفتح من صفحة الإنتاج) — منمسحهاش
    try:
        prev = urllib.request.Request(
            SB_URL + "/rest/v1/app_settings?select=value&key=eq." + urllib.parse.quote("content:" + today, safe=""),
            headers={"apikey": _json.load(open(SECRETS))["service_role"],
                     "Authorization": "Bearer " + _json.load(open(SECRETS))["service_role"]})
        with urllib.request.urlopen(prev, timeout=20) as r:
            old = (_json.loads(r.read().decode() or "[]") or [{}])[0].get("value") or {}
        # قنوات الفيد رجع فاضي المرة دي = قراءة فاشلة، مش إن الفيديو اتشال.
        # في الحالة دي منمسحش بنود يوتيوب اللي كانت في اللوحة (وإلا «تم» بيرجع «مجدول»)
        failed_feeds = [c for c in {a.get("channel_id") for a in matrix.get("accounts", []) if a.get("channel_id")}
                        if not (feeds or {}).get(c)]
        kept = 0
        kept_yt = 0
        for it in (old.get("items") or []):
            dup = any((x.get("title") == it.get("title")) or (it.get("url") and x.get("url") == it.get("url")) for x in items)
            if dup:
                continue
            # نفس الفيديو بلينك مختلف (shorts مقابل youtu.be) = مكرر، مش بندين
            _vid_it = _vid(it.get("url"))
            if _vid_it and any(_vid(x.get("url")) == _vid_it for x in items):
                continue
            # بند بيشاور على صفحة اتشالت من اللايف (تسليمات/إنتاج) ميتنقلش
            if any(d in str(it.get(k) or "") for k in ("url", "link") for d in ("deliveries.html", "production.html")):
                continue
            if str(it.get("title") or "").startswith("نزل برّه الخطة") and it.get("group") != "backfill":
                it = dict(it, group="backfill")
            if it.get("key"):
                items.append(it)
                kept += 1
                continue
            if failed_feeds and str(it.get("url") or "").startswith("https://youtube.com/"):
                # فيديو مستثنى (hold) ميتنقلش حتى لو الفيد واقع
                if _vid(it.get("url")) in holds:
                    continue
                items.append(it)
                kept_yt += 1
        if kept:
            print("content: kept %d agent items" % kept)
        if kept_yt:
            print("content: kept %d youtube items (feed down)" % kept_yt)
    except Exception as e:
        print("content: keep agent items skipped", type(e).__name__)

    items.sort(key=lambda x: tmin(x.get("time")))
    payload = {"items": items, "updated_at": datetime.now(cairo).isoformat() if cairo else datetime.now().isoformat()}
    key = _json.load(open(SECRETS))["service_role"]
    req = urllib.request.Request(
        SB_URL + "/rest/v1/app_settings?on_conflict=key",
        method="POST",
        data=_json.dumps([{"key": "content:" + today, "value": payload}], ensure_ascii=False).encode(),
        headers={"apikey": key, "Authorization": "Bearer " + key,
                 "Content-Type": "application/json",
                 "Prefer": "resolution=merge-duplicates,return=minimal"},
    )
    urllib.request.urlopen(req)

    # 3) task_cells: مطابقة اللينك بالحرف بس
    slots = {t.get("url"): t["id"] for a in matrix.get("accounts", []) for t in a.get("tasks", []) if t.get("url")}
    rows = []
    now = datetime.now(cairo).isoformat() if cairo else datetime.now().isoformat()
    try:
        _have = json.loads((urllib.request.urlopen(urllib.request.Request(
            SB_URL + "/rest/v1/task_cells?select=id&day=eq." + today,
            headers={"apikey": key, "Authorization": "Bearer " + key}), timeout=20)).read().decode() or "[]")
        have_ids = {r.get("id") for r in (_have or [])}
    except Exception:
        have_ids = set()
    for it in items:
        tid = slots.get(it.get("url"))
        if not tid:
            continue
        cid = "%s@%s" % (tid, today)
        row = {"id": cid, "task_id": tid, "day": today, "url": it.get("url"), "updated_at": now}
        if it["status"] == "done":
            # الفيديو اتنشر فعلًا: دي الحالة الوحيدة اللي الدورة بتحقها على صف موجود
            row["status"] = "done"
            if it.get("at"):
                row["done_at"] = it["at"]
        elif cid not in have_ids:
            # صف جديد: بنكتب حالته من الخطة
            row["status"] = it["status"]
            if it["status"] == "scheduled":
                row["scheduled_label"] = it.get("time")
        else:
            # صف موجود ومش منشور: مانلمسش حالته — محمد ممكن يكون حفظها بنفسه
            continue
        rows.append(row)
    if rows:
        req = urllib.request.Request(
            SB_URL + "/rest/v1/task_cells?on_conflict=id", method="POST",
            data=_json.dumps(rows, ensure_ascii=False).encode(),
            headers={"apikey": key, "Authorization": "Bearer " + key,
                     "Content-Type": "application/json",
                     "Prefer": "resolution=merge-duplicates,return=minimal"})
        urllib.request.urlopen(req)
    print("content:", len(items), "items ·", len(rows), "slot matches")
    _save_kinds()


if __name__ == "__main__":
    main()
