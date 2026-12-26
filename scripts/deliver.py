#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""تسجيل تسليمات الحلقات من Supabase Storage داخل deliveries/index.json (بدون رفع ملفات mp4 في git)."""
import sys
import urllib.parse
import urllib.request

from common import ROOT, SB_URL, get_service_key, load_json, save_json_if_changed, sb_request, utc_now_iso

MAN = ROOT / "deliveries" / "index.json"
KEEP_DEFAULT = 2


def storage_url(name):
    return f"{SB_URL}/storage/v1/object/public/assets/{urllib.parse.quote(name)}"


def head_ok(url):
    try:
        req = urllib.request.Request(url, method="HEAD", headers={"User-Agent": "content-dashboard/2.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status == 200
    except Exception:
        return False


def parse_id(eid):
    try:
        series, ep = eid.rsplit("-", 1)
        return series, int(ep)
    except Exception:
        return eid, None


def caption_for(eid, key):
    _, rows = sb_request(f"app_settings?select=value&key=eq.{urllib.parse.quote('caption:' + eid, safe='')}", key=key)
    if not rows:
        return None
    v = rows[0].get("value")
    if isinstance(v, str):
        return v
    if isinstance(v, dict):
        return v.get("text") or v.get("caption")
    return None


def title_for(eid, key):
    for prefix in ("media:", "production:"):
        try:
            _, rows = sb_request(f"app_settings?select=value&key=eq.{urllib.parse.quote(prefix + eid, safe='')}", key=key)
        except Exception:
            rows = []
        if rows and isinstance(rows[0].get("value"), dict):
            v = rows[0]["value"]
            cover = v.get("cover") if isinstance(v.get("cover"), dict) else {}
            t = v.get("title") or cover.get("title")
            if t:
                return t
    return None


def main():
    dry = "--dry" in sys.argv
    key = get_service_key()
    if not key:
        print("deliver: no service key")
        return 2

    man = load_json(MAN, {"keep": KEEP_DEFAULT, "storage": "supabase:assets", "episodes": []}) or {}
    keep = int(man.get("keep") or KEEP_DEFAULT)
    have = {e["id"] for e in (man.get("episodes") or [])}

    # نستخدم urllib بدل curl لتفادي كشف المفتاح في قائمة العمليات (ps aux)
    _, listing = sb_request(
        "/storage/v1/object/list/assets",
        method="POST",
        body={"prefix": "", "limit": 200},
        key=key,
        timeout=40,
    )
    ids = [
        row["name"][len("final-") : -len(".mp4")]
        for row in (listing or [])
        if str(row.get("name") or "").startswith("final-") and str(row.get("name") or "").endswith(".mp4")
    ]

    new = []
    for eid in ids:
        if eid in have:
            continue
        cname = next((c for c in (f"cover-{eid}.jpg", f"cover-{eid}.png") if head_ok(storage_url(c))), None)
        if not cname:
            print(f"skip {eid}: مفيش غلاف")
            continue
        if dry:
            print("would index", eid)
            continue
        series, ep = parse_id(eid)
        entry = {
            "id": eid,
            "ep": ep,
            "series": series,
            "title": title_for(eid, key) or f"حلقة {ep}",
            "added_at": utc_now_iso(),
            "video": {"url": storage_url(f"final-{eid}.mp4"), "mime": "video/mp4", "name": f"{eid}.mp4"},
            "cover": {"url": storage_url(cname), "name": cname},
        }
        cap = caption_for(eid, key)
        if cap:
            entry["caption"] = cap
        man.setdefault("episodes", []).append(entry)
        new.append(entry)

    if dry or not new:
        print("nothing new" if not new else "dry run")
        return 0

    man["episodes"] = sorted(man["episodes"], key=lambda e: str(e.get("added_at") or ""), reverse=True)[:keep]
    man["updated_at"] = utc_now_iso()
    save_json_if_changed(MAN, man, ignore_keys=("updated_at",))
    print(f"indexed {len(new)} episode(s) from Supabase Storage")
    return 0


if __name__ == "__main__":
    sys.exit(main())
