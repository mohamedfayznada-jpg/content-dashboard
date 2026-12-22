#!/usr/bin/env python3
"""نشر تسليمات الحلقة أوتوماتيك — مفيش نسخ بإيد.

بيشتغل لوحده كده:
  1) بيدور في Supabase Storage على الفيديو النهائي والغلاف بأسماء ثابتة:
       final-<id>.mp4   ·   cover-<id>.jpg أو cover-<id>.png
     (<id> زي yt-datum-21 = <السلسلة>-<الحلقة>)
  2) بينسخهم في الريبو جوه deliveries/<id>/ عشان التحميل المباشر من أي جهاز.
  3) بيجيب الكابشن من app_settings لو فيه مفتاح caption:<id> (نص أو {"text": "..."}).
  4) بيقصّر مجلد deliveries على آخر N حلقات (man["keep"]، الافتراضي 2) ويمسح الأقدم.
  5) بيكتب deliveries/index.json اللي صفحة التسليمات بتقراه.
  6) بيدفع على جيت هاب.

الاستخدام:
    python3 scripts/deliver.py            # ينشر الجديد بس
    python3 scripts/deliver.py --dry      # يقول هيعمل إيه من غير تنفيذ
"""
import json, os, sys, subprocess, datetime, urllib.request, urllib.error, urllib.parse

SB_URL = "https://vfxuclytapxjgxgbnprp.supabase.co"
SECRETS = "/tmp/.secrets/sb_keys.json"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DL_DIR = os.path.join(ROOT, "deliveries")
MAN = os.path.join(DL_DIR, "index.json")
KEEP_DEFAULT = 2
UA = {"User-Agent": "Mozilla/5.0 content-dashboard deliver"}


def now_iso():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")


def key():
    return json.load(open(SECRETS, encoding="utf-8"))["service_role"]


def sb_get(path):
    req = urllib.request.Request(SB_URL + path, headers={"apikey": key(), "Authorization": "Bearer " + key()})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8") or "null")


def sb_post(path, body, prefer="resolution=merge-duplicates,return=minimal"):
    req = urllib.request.Request(
        SB_URL + path, method="POST",
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers={"apikey": key(), "Authorization": "Bearer " + key(),
                 "Content-Type": "application/json", "Prefer": prefer})
    with urllib.request.urlopen(req, timeout=25) as r:
        return r.status


def download(url, dest):
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    tmp = dest + ".part"
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180) as r, open(tmp, "wb") as f:
        while True:
            chunk = r.read(262144)
            if not chunk:
                break
            f.write(chunk)
    os.replace(tmp, dest)
    return os.path.getsize(dest)


def head_ok(url):
    try:
        req = urllib.request.Request(url, method="HEAD", headers=UA)
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status == 200
    except Exception:
        return False


def probe(path):
    """مدة وأبعاد الفيديو من ffprobe لو متاح."""
    try:
        out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                              "-show_entries", "stream=width,height", "-show_entries", "format=duration",
                              "-of", "json", path], capture_output=True, text=True, timeout=60).stdout
        j = json.loads(out or "{}")
        st = (j.get("streams") or [{}])[0]
        return {"w": st.get("width"), "h": st.get("height"),
                "duration": round(float((j.get("format") or {}).get("duration") or 0), 2) or None}
    except Exception:
        return {}


def load_man():
    try:
        return json.load(open(MAN, encoding="utf-8"))
    except Exception:
        return {"keep": KEEP_DEFAULT, "episodes": []}


def save_man(man):
    man["updated_at"] = now_iso()
    man["episodes"] = sorted(man["episodes"], key=lambda e: str(e.get("added_at") or ""), reverse=True)
    json.dump(man, open(MAN, "w", encoding="utf-8"), ensure_ascii=False, indent=2)


def storage_url(name):
    return "%s/storage/v1/object/public/assets/%s" % (SB_URL, name)


def caption_for(eid):
    rows = sb_get("/rest/v1/app_settings?select=value&key=eq." + urllib.parse.quote("caption:" + eid, safe=""))
    if not rows:
        return None
    v = rows[0].get("value")
    if isinstance(v, str):
        return v
    if isinstance(v, dict):
        return v.get("text") or v.get("caption")
    return None


def parse_id(eid):
    """yt-datum-21 → (series='yt-datum', ep=21)"""
    try:
        series, ep = eid.rsplit("-", 1)
        return series, int(ep)
    except Exception:
        return eid, None


def titles_for(eid):
    """عنوان الحلقة من media:<id> أو production:<id> لو الوكلاء كتبوها."""
    for k in ("media:" + eid, "production:" + eid):
        try:
            rows = sb_get("/rest/v1/app_settings?select=value&key=eq." + urllib.parse.quote(k, safe=""))
        except Exception:
            rows = []
        if rows and isinstance(rows[0].get("value"), dict):
            v = rows[0]["value"]
            t = v.get("title") or (v.get("cover") or {}).get("title") if isinstance(v.get("cover"), dict) else v.get("title")
            if t:
                return t
    return None


def main():
    dry = "--dry" in sys.argv
    man = load_man()
    man.setdefault("keep", KEEP_DEFAULT)
    have = {e["id"] for e in man["episodes"]}

    # كل الحلقات اللي ليها فيديو نهائي في التخزين
    ids = []
    try:
        listing = subprocess.run(
            ["curl", "-s", "-X", "POST", SB_URL + "/storage/v1/object/list/assets",
             "-H", "apikey: " + key(), "-H", "Authorization: Bearer " + key(),
             "-H", "Content-Type: application/json",
             "-d", json.dumps({"prefix": "", "limit": 200})],
            capture_output=True, text=True, timeout=40).stdout
        for row in json.loads(listing or "[]"):
            n = row.get("name") or ""
            if n.startswith("final-") and n.endswith(".mp4"):
                ids.append(n[len("final-"):-len(".mp4")])
    except Exception as e:
        print("storage list failed:", e)

    new = []
    for eid in ids:
        if eid in have:
            continue
        vname = "final-%s.mp4" % eid
        cname = None
        for cand in ("cover-%s.jpg" % eid, "cover-%s.png" % eid):
            if head_ok(storage_url(cand)):
                cname = cand
                break
        if not cname:
            print("skip %s: مفيش غلاف" % eid)
            continue
        series, ep = parse_id(eid)
        d = os.path.join(DL_DIR, eid)
        if dry:
            print("would publish", eid)
            continue
        vsize = download(storage_url(vname), os.path.join(d, "final.mp4"))
        csize = download(storage_url(cname), os.path.join(d, "cover" + os.path.splitext(cname)[1]))
        meta = probe(os.path.join(d, "final.mp4"))
        entry = {
            "id": eid, "ep": ep, "series": series, "title": titles_for(eid) or ("حلقة %s" % ep),
            "added_at": now_iso(),
            "video": {"file": "deliveries/%s/final.mp4" % eid, "size": vsize, "mime": "video/mp4",
                      "name": "%s.mp4" % eid, **{k: v for k, v in meta.items() if v}},
            "cover": {"file": "deliveries/%s/cover%s" % (eid, os.path.splitext(cname)[1]), "size": csize,
                      "name": cname},
        }
        cap = caption_for(eid)
        if cap:
            open(os.path.join(d, "caption.txt"), "w", encoding="utf-8").write(cap)
            entry["caption"] = {"file": "deliveries/%s/caption.txt" % eid, "size": len(cap.encode())}
        man["episodes"].append(entry)
        new.append(entry)
        print("published", eid, vsize, "bytes")

    if dry or not new:
        print("nothing new" if not new else "dry run")
        return

    # القص: آخر keep حلقات بس
    man["episodes"] = sorted(man["episodes"], key=lambda e: str(e.get("added_at") or ""), reverse=True)
    keep = int(man.get("keep") or KEEP_DEFAULT)
    for e in man["episodes"][keep:]:
        d = os.path.join(DL_DIR, e["id"])
        if os.path.isdir(d):
            for f in os.listdir(d):
                os.remove(os.path.join(d, f))
            os.rmdir(d)
            print("pruned", e["id"])
    man["episodes"] = man["episodes"][:keep]
    save_man(man)

    # سجل التسليم في التخزين عشان صفحة الإنتاج تعرف إن الحلقة اتسلمت
    for e in new:
        try:
            sb_post("/rest/v1/app_settings?on_conflict=key", [{
                "key": "delivery:" + e["id"],
                "value": {"id": e["id"], "ep": e["ep"], "title": e["title"],
                          "url": "https://mohamedfayznada-jpg.github.io/content-dashboard/deliveries.html#" + e["id"],
                          "added_at": e["added_at"]}}])
        except Exception as ex:
            print("delivery record failed:", ex)

    subprocess.run(["git", "add", "deliveries"], cwd=ROOT)
    subprocess.run(["git", "-c", "user.name=deliver-bot", "-c", "user.email=actions@users.noreply.github.com",
                    "commit", "-q", "-m", "تسليمات: " + "، ".join("حلقة %s" % e["ep"] for e in new)], cwd=ROOT)
    print(subprocess.run(["bash", "scripts/try_push.sh"], cwd=ROOT, capture_output=True, text=True).stdout.strip())


if __name__ == "__main__":
    main()
