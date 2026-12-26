#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""بوابة دائمة: فحص سلامة كل ملفات JSON في جذر الريبو وdeliveries/index.json."""
import json
import sys

from common import ROOT


def main():
    files = sorted(ROOT.glob("*.json"))
    dl = ROOT / "deliveries" / "index.json"
    if dl.exists():
        files.append(dl)

    bad = []
    for f in files:
        txt = f.read_text(encoding="utf-8", errors="replace")
        if "<<<<<<<" in txt or ">>>>>>>" in txt:
            bad.append((f.relative_to(ROOT).as_posix(), "علامات تعارض git"))
            continue
        try:
            json.loads(txt)
        except Exception as e:
            bad.append((f.relative_to(ROOT).as_posix(), str(e)[:80]))
    if bad:
        for n, why in bad:
            print(f"JSON-BAD {n}: {why}")
        return 1
    print(f"json-ok ({len(files)} files)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
