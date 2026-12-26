#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""اختبارات سلامة خفيفة للتحقق من الكود والداتا والروابط المحلية وmanifest PWA."""
import json
import pathlib
import re
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common  # noqa: E402

ROOT = common.ROOT
ERRORS = []


def check(cond, msg):
    if not cond:
        ERRORS.append(msg)


def main():
    # 1) فحص كل ملفات JSON
    json_files = sorted(ROOT.glob("*.json"))
    dl = ROOT / "deliveries" / "index.json"
    if dl.exists():
        json_files.append(dl)
    for f in json_files:
        txt = f.read_text(encoding="utf-8", errors="replace")
        check("<<<<<<<" not in txt and ">>>>>>>" not in txt, f"git conflict marker in {f.name}")
        try:
            json.loads(txt)
        except Exception as e:
            ERRORS.append(f"invalid JSON in {f.name}: {e}")

    # 2) فحص parse_time_minutes
    check(common.parse_time_minutes("٧:٣٠ م") == 19 * 60 + 30, "Arabic PM parsing failed")
    check(common.parse_time_minutes("12:00 ص") == 0, "12:00 AM parsing failed")
    check(common.parse_time_minutes("12:00 م") == 12 * 60, "12:00 PM parsing failed")
    check(common.parse_time_minutes("15:30") == 15 * 60 + 30, "24h time parsing failed")
    check(common.parse_time_minutes("قريبًا") is None, "invalid time must return None")
    check(common.parse_time_minutes("") is None, "empty time must return None")

    # 3) فحص agents_feed.json (صفر كائنات جوه reply_to)
    af = common.load_json("agents_feed.json", {}) or {}
    bad_rep = [m.get("id") for m in (af.get("messages") or []) if isinstance(m.get("reply_to"), dict)]
    check(not bad_rep, f"agents_feed.json has dict reply_to in messages: {bad_rep[:5]}")

    # 4) فحص chain.json (دقة عداد with_views)
    ch = common.load_json("chain.json", {}) or {}
    real_views = sum(1 for r in (ch.get("rows") or []) if isinstance((r.get("result") or {}).get("views"), (int, float)))
    reported_views = (ch.get("counts") or {}).get("with_views")
    check(reported_views == real_views, f"chain.json with_views mismatch: reported={reported_views} actual={real_views}")

    # 5) فحص manifest.webmanifest وأيقوناته
    man = common.load_json("manifest.webmanifest", {}) or {}
    for icon in (man.get("icons") or []):
        src = str(icon.get("src") or "").split("?")[0]
        check((ROOT / src).exists(), f"missing manifest icon: {src}")
    check(man.get("background_color") == "#F3EBD9", "manifest background_color mismatch")
    check(man.get("id") == "/content-dashboard/", "manifest id mismatch")

    # 6) فحص المراجع المحلية في صفحات HTML
    html_pages = ("index.html", "agents.html", "chain.html", "company.html")
    ref_re = re.compile(r'(?:src|href)="(\./[^"#?]+)')
    for page in html_pages:
        p = ROOT / page
        check(p.exists(), f"missing HTML page: {page}")
        if not p.exists():
            continue
        html = p.read_text(encoding="utf-8")
        for rel in ref_re.findall(html):
            check((ROOT / rel).exists(), f"broken local ref in {page}: {rel}")

    if ERRORS:
        print("SMOKE TEST FAILED:")
        for e in ERRORS:
            print(" -", e)
        return 1
    print(f"SMOKE TEST PASSED ({len(json_files)} JSON, {len(html_pages)} HTML pages)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
