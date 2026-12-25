#!/usr/bin/env python3
"""يكتب قراءات أرصدة Flow الجاهزة في Supabase (flow_balances) بمفتاح الخدمة.

الفكرة: قارئ الأرصدة مايحتاجش أي مفتاح — بيسيب قراءته في ملف
`flow_readings.json` (أو في payload الـdispatch) والدورة تكتبها.

المدخل (flow_readings.json في جذر الريبو):
{
  "read_at": "2026-12-25T10:22:00+00:00",       # وقت القراءة (UTC)
  "readings": [
     {"email": "x@gmail.com", "balance": 50, "next_renewal": "..."},
     {"email": "y@gmail.com", "unavailable": "محتاج تحقق هاتف", "last_read": "..."}
  ]
}
- unavailable => الرصيد مايتحسبش، ويتكتب السبب في app_settings.flow_notes
- أي حساب مش مذكور في الملف مايتلمسش.
"""
import json, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "https://vfxuclytapxjgxgbnprp.supabase.co"
KEY = os.environ.get("SUPABASE_SERVICE_KEY", "").strip()
if not KEY:
    print("no-service-key"); sys.exit(2)

def call(path, method, body=None, prefer="resolution=merge-duplicates,return=minimal"):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + "/rest/v1/" + path, data=data, method=method,
        headers={"apikey": KEY, "Authorization": "Bearer " + KEY,
                 "Content-Type": "application/json", "Prefer": prefer})
    with urllib.request.urlopen(req, timeout=25) as r:
        txt = r.read().decode() or "[]"
        try: return json.loads(txt)
        except Exception: return txt

def main():
    # المصدر الرسمي: payload الـrepository_dispatch (البيانات مش بتتخزن في الريبو)
    raw = os.environ.get("READINGS_JSON", "").strip()
    if raw and raw not in ("null", "{}", "[]"):
        doc = json.loads(raw)
    else:
        path = os.path.join(ROOT, "flow_readings.json")
        if not os.path.exists(path):
            print("no-readings"); return 0
        doc = json.load(open(path, encoding="utf-8"))
    at = doc.get("read_at")
    rows, notes, notes_changed = [], {}, False
    for r in doc.get("readings") or []:
        email = str(r.get("email") or "").strip().lower()
        if not email or not at:
            continue
        if r.get("unavailable"):
            rows.append({"email": email, "balance": int(r.get("balance") or 0),
                         "reading_at": None, "read_at": at,
                         "next_renewal": r.get("next_renewal")})
            notes[email.split("@")[0]] = {"reason": "مش متاح — " + str(r["unavailable"]),
                                          "at": at, "last_read": r.get("last_read")}
            notes_changed = True
        else:
            rows.append({"email": email, "balance": int(r.get("balance") or 0),
                         "reading_at": at, "read_at": at,
                         "next_renewal": r.get("next_renewal")})
    if not rows:
        print("no-rows"); return 0
    call("flow_balances?on_conflict=email", "POST", rows)
    print("wrote %d rows at %s" % (len(rows), at))
    if notes_changed:
        cur = call("app_settings?select=value&key=eq.flow_notes", "GET", prefer="return=representation")
        items = {}
        if isinstance(cur, list) and cur:
            items = ((cur[0].get("value") or {}).get("items") or {})
        items.update(notes)
        call("app_settings?on_conflict=key", "POST", [{"key": "flow_notes", "value": {"items": items}}])
        print("notes updated: %s" % ", ".join(sorted(notes)))
    return 0

if __name__ == "__main__":
    sys.exit(main())
