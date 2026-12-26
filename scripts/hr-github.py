#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مكتب HR — بيلف على GitHub ويدوّر على مشاريع مفتوحة تخدم المحتوى."""
import datetime
import json
import sys
import urllib.parse
import urllib.request

from common import ROOT, cairo_now, get_gh_token, load_json, save_json_if_changed

OUT = ROOT / "hr_feed.json"
QUERIES = [
    ("blender addon", "إضافات بلندر — تحسين شكل المحتوى"),
    ("video automation", "أتمتة المونتاج والفيديو"),
    ("arabic text to speech", "صوت عربي للمحتوى"),
    ("ffmpeg tool", "أدوات معالجة فيديو"),
    ("subtitle generator", "ترجمة وتوقيت الحوار"),
    ("content generation", "توليد محتوى"),
]
KEEP_DAYS = 45
MIN_STARS = 40
MAX_KEEP = 40


def gh_get(url):
    headers = {"User-Agent": "content-dashboard-hr/2.0", "Accept": "application/vnd.github+json"}
    tok = get_gh_token()
    if tok:
        headers["Authorization"] = f"Bearer {tok}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode("utf-8"))


def repo_text():
    chunks = []
    for name in ("content_plan.json", "content_today.json", "matrix.json", "agents_feed.json", "deliveries/index.json"):
        p = ROOT / name
        if p.exists():
            chunks.append(p.read_text(encoding="utf-8", errors="ignore"))
    return "\n".join(chunks).lower()


def main():
    now = cairo_now()
    prev = load_json(OUT, {}) or {}
    # إعادة المسح مرة كل ٦ ساعات كحد أقصى لتقليل الـcommits والـAPI rate limit
    last_ts = prev.get("generated_at")
    if last_ts:
        try:
            age_h = (now - datetime.datetime.fromisoformat(last_ts)).total_seconds() / 3600
            if age_h < 6 and prev.get("candidates"):
                print(f"hr-github: skip (last scan {age_h:.1f}h ago)")
                return
        except Exception:
            pass

    scan_no = int(prev.get("scans_total") or 0) + 1
    q, why = QUERIES[(scan_no - 1) % len(QUERIES)]
    since = (now.date() - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    url = (
        "https://api.github.com/search/repositories?q="
        + urllib.parse.quote(f"{q} pushed:>{since} fork:false archived:false")
        + "&sort=stars&order=desc&per_page=20"
    )

    err, found = None, []
    try:
        data = gh_get(url)
        for r in (data.get("items") or []):
            stars = int(r.get("stargazers_count") or 0)
            desc = (r.get("description") or "").strip()
            if stars < MIN_STARS or not desc:
                continue
            lic = ((r.get("license") or {}) or {}).get("spdx_id") or "—"
            found.append({
                "full_name": r.get("full_name"),
                "url": r.get("html_url"),
                "stars": stars,
                "lang": r.get("language") or "—",
                "license": lic,
                "desc": desc[:220],
                "pushed": (r.get("pushed_at") or "")[:10],
                "found_at": now.isoformat(),
                "found_by": q,
            })
    except Exception as e:
        err = str(e)
        print("warn: github search failed:", e, file=sys.stderr)

    text = repo_text()

    def added_state(c):
        fn = str(c.get("full_name") or "").lower()
        u = str(c.get("url") or "").lower()
        hit = (fn and fn in text) or (u and u in text)
        return (True, "مذكور في داتا الأبليكيشن") if hit else (False, None)

    keep = {str(c.get("full_name")): dict(c) for c in (prev.get("candidates") or []) if c.get("full_name")}
    new_n = 0
    for c in found:
        key = str(c["full_name"])
        if key in keep:
            c["found_at"] = keep[key].get("found_at") or c["found_at"]
            c["found_by"] = keep[key].get("found_by") or c["found_by"]
        else:
            new_n += 1
        keep[key] = c

    # نعيد فحص added_state لكل المرشحين مش الجداد بس
    for c in keep.values():
        ok, where = added_state(c)
        c["added"] = ok
        c["added_where"] = where

    cands = sorted(keep.values(), key=lambda c: (not c.get("added"), -int(c.get("stars") or 0)))[:MAX_KEEP]
    added_count = sum(1 for c in cands if c.get("added"))
    feed = {
        "generated_at": now.isoformat(),
        "scan_no": scan_no,
        "scans_total": scan_no,
        "query": {"q": q, "why": why, "since": since, "url": url},
        "found_now": len(found),
        "found_new": new_n,
        "error": err,
        "candidates": cands,
        "last": cands[0] if cands else None,
        "added_count": added_count,
        "note": (f"آخر مسح جاب {len(found)} مشروع ({new_n} جديد). اللي اتضاف فعلًا: {added_count}." if not err else f"المسح فشل: {err}"),
        "source": "GitHub search API",
    }
    save_json_if_changed(OUT, feed, ignore_keys=("generated_at",), indent=1)
    print(f"wrote {OUT.name} | scan {scan_no} | q: {q} | found {len(found)} | new {new_n} | added {added_count} | err {err}")


if __name__ == "__main__":
    main()
