"""الورد اليومي: حساب + ٣ مهام يومية في Supabase، وخانات النهاردة، ومزامنة الحالة لمصفوفة اللوحة.

- يتأكد إن الحساب والمهام موجودين (idempotent).
- يعمل خانات اليوم الحالي لو مش موجودة (من غير ما يلمس حالة موجودة).
- يقرأ حالات النهاردة من Supabase ويكتبها في matrix.json عشان صفحتي الرئيسية والمهام يعرضوها.
- الـ push لمصفوفة → Supabase في sync.py؛ بنشغّل wird.py قبله عشان الحالة اللي محمد علّمها تفضل.
"""
import json, os, sys, datetime, urllib.request, urllib.error

SB_URL = "https://vfxuclytapxjgxgbnprp.supabase.co"
SECRETS = "/tmp/.secrets/sb_keys.json"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MATRIX = os.path.join(ROOT, "matrix.json")

ACC_ID = "wird-daily"
TASKS = [
    {"id": "wird-daily-1", "title": "صفحة القرآن — ربع الحزب", "label": "٩:٠٠ ص", "position": 0},
    {"id": "wird-daily-2", "title": "تذكير الورد", "label": "٩:١٥ ص", "position": 1},
    {"id": "wird-daily-3", "title": "سؤال الاختيارات", "label": "٩:٣٠ ص", "position": 2},
]


def key():
    try:
        return json.load(open(SECRETS, encoding="utf-8"))["service_role"]
    except Exception:
        return None


def call(path, method="GET", body=None, prefer=None):
    k = key()
    if not k:
        raise RuntimeError("no key")
    h = {"apikey": k, "Authorization": "Bearer " + k, "Content-Type": "application/json"}
    if prefer:
        h["Prefer"] = prefer
    data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
    req = urllib.request.Request(SB_URL + "/rest/v1/" + path, method=method, data=data, headers=h)
    with urllib.request.urlopen(req, timeout=25) as r:
        raw = r.read().decode("utf-8", "ignore")
        return r.status, (json.loads(raw) if raw.strip() else None)


def main():
    today = datetime.date.today().isoformat()
    # 1) الحساب
    call("accounts?on_conflict=id", "POST", [{
        "id": ACC_ID, "name": "الورد اليومي", "platform": "داخلي", "section": "الورد",
        "url": None, "position": 10,
    }], prefer="resolution=merge-duplicates,return=minimal")
    # 2) المهام
    rows = [{"id": t["id"], "account_id": ACC_ID, "title": t["title"], "type": "daily",
             "position": t["position"], "active": True} for t in TASKS]
    call("tasks?on_conflict=id", "POST", rows, prefer="resolution=merge-duplicates,return=minimal")
    # 3) خانات النهاردة (لو مش موجودة بس)
    have = call("task_cells?select=id,task_id,status&day=eq." + today + "&task_id=in.(" + ",".join(t["id"] for t in TASKS) + ")")[1] or []
    have_ids = {c["id"] for c in have}
    new_cells = [{
        "id": "%s@%s" % (t["id"], today), "task_id": t["id"], "day": today, "status": "pending",
        "scheduled_at": None, "scheduled_label": t["label"], "blocker": None, "url": None,
        "updated_at": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
    } for t in TASKS if "%s@%s" % (t["id"], today) not in have_ids]
    if new_cells:
        call("task_cells?on_conflict=id", "POST", new_cells, prefer="resolution=merge-duplicates,return=minimal")
    # 4) اقرأ الحالة النهائية
    cells = call("task_cells?select=id,task_id,status,blocker,url&day=eq." + today + "&task_id=in.(" + ",".join(t["id"] for t in TASKS) + ")")[1] or []
    by_id = {c["task_id"]: c for c in cells}

    # 5) اكتبها في matrix.json
    m = json.load(open(MATRIX, encoding="utf-8"))
    accs = m.setdefault("accounts", [])
    acc = next((a for a in accs if a.get("id") == ACC_ID), None)
    if acc is None:
        acc = {"id": ACC_ID, "name": "الورد اليومي", "platform": "داخلي", "section": "الورد", "url": None, "tasks": []}
        accs.append(acc)
    acc["tasks"] = [{
        "title": t["title"], "type": "daily", "done": (by_id.get(t["id"], {}).get("status") == "done"),
        "url": None, "content_id": t["id"], "id": t["id"],
        "status": by_id.get(t["id"], {}).get("status") or "pending",
        "scheduled_at": t["label"], "blocker": by_id.get(t["id"], {}).get("blocker"),
        "link": by_id.get(t["id"], {}).get("url"),
    } for t in TASKS]
    m["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    json.dump(m, open(MATRIX, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    done = sum(1 for t in TASKS if by_id.get(t["id"], {}).get("status") == "done")
    print("wird %s: %d/%d خلصوا (%s)" % (today, done, len(TASKS),
          ", ".join("%s=%s" % (t["id"][-1], by_id.get(t["id"], {}).get("status", "?")) for t in TASKS)))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("wird: fail", e, file=sys.stderr)
        sys.exit(1)
