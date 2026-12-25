#!/usr/bin/env python3
"""بوابة دائمة: أي ملف JSON في جذر الريبو لازم يكون سليم قبل أي كوميت/دفع.
سببها: ٢٥ ديسمبر ٢٥ — علامات تعارض دخلت matrix.json/views.json واتدفعت."""
import json, sys, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
bad = []
for f in sorted(root.glob("*.json")):
    txt = f.read_text(encoding="utf-8", errors="replace")
    if "<<<<<<<" in txt or ">>>>>>>" in txt:
        bad.append((f.name, "علامات تعارض git"))
        continue
    try:
        json.loads(txt)
    except Exception as e:
        bad.append((f.name, str(e)[:80]))
if bad:
    for n, why in bad:
        print("JSON-BAD %s: %s" % (n, why))
    sys.exit(1)
print("json-ok")
