"""يعيد بناء accounts/tasks في matrix.json من Supabase (مصدر الحقيقة) مع الحفاظ على published/targets/notes.
الاستخدام: python3 scripts/refresh_matrix.py
"""
import json, os, sys, datetime, urllib.request

SB = "https://vfxuclytapxjgxgbnprp.supabase.co"
SECRETS = "/tmp/.secrets/sb_keys.json"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MATRIX = os.path.join(ROOT, "matrix.json")


def get(path):
    k = json.load(open(SECRETS, encoding="utf-8"))["service_role"]
    r = urllib.request.Request(SB + "/rest/v1/" + path,
                               headers={"apikey": k, "Authorization": "Bearer " + k})
    return json.load(urllib.request.urlopen(r, timeout=25))


def patch(path, body):
    k = json.load(open(SECRETS, encoding="utf-8"))["service_role"]
    req = urllib.request.Request(SB + "/rest/v1/" + path, method="PATCH",
                                 data=json.dumps(body).encode(),
                                 headers={"apikey": k, "Authorization": "Bearer " + k,
                                          "Content-Type": "application/json",
                                          "Prefer": "return=minimal"})
    urllib.request.urlopen(req, timeout=25)


def clear_done_at(day):
    """done_at ليها معنى بس والحالة «تم».

    دالة stc في قاعدة البيانات بتعمل done_at = coalesce(t, done_at)، يعني لما الواجهة
    تبعت null بتحتفظ بالقيمة القديمة — فالضغطة اللي بترجّع الحالة «لسه» مش قادرة تمسحها.
    بنمسحها هنا كل دورة لحد ما الدالة نفسها تتعدّل."""
    try:
        patch("task_cells?day=eq.%s&status=neq.done&done_at=not.is.null" % day, {"done_at": None})
    except Exception as e:
        print("clear done_at skipped:", type(e).__name__, e)


def main():
    m = json.load(open(MATRIX, encoding="utf-8"))
    today = m.get("date") or datetime.date.today().isoformat()
    accs = get("accounts?select=id,name,platform,section,url,position&order=position.asc")
    tasks = get("tasks?select=id,account_id,title,type,active,position&order=position.asc")
    clear_done_at(today)
    cells = get("task_cells?select=task_id,status,blocker,scheduled_label,scheduled_at,url&day=eq." + today)
    cby = {c["task_id"]: c for c in cells}

    old_by = {a.get("id"): a for a in (m.get("accounts") or [])}
    # رابط الفيديو مش مخزّن في Supabase (جدول tasks مفيهوش url)، فبنحافظ عليه من النسخة القديمة
    old_tasks = {}
    for a in (m.get("accounts") or []):
        for t in a.get("tasks", []):
            if t.get("id"):
                old_tasks[t["id"]] = t
    out = []
    for a in accs:
        ts = []
        for t in [x for x in tasks if x["account_id"] == a["id"] and x.get("active") is not False]:
            c = cby.get(t["id"], {})
            st = c.get("status") or "pending"
            ot = old_tasks.get(t["id"], {})
            ts.append({
                "title": t["title"], "type": t.get("type"),
                "done": st == "done",
                "url": c.get("url") or ot.get("url"),
                "content_id": t["id"], "id": t["id"],
                "status": st,
                "scheduled_at": c.get("scheduled_label") or c.get("scheduled_at") or ot.get("scheduled_at"),
                "blocker": c.get("blocker"),
                "link": c.get("url") or ot.get("link"),
                **({"auto": True} if str(t["id"]).startswith("auto-") else {}),
            })
        if not ts:
            continue
        prev = old_by.get(a["id"], {})
        rec = {"id": a["id"], "name": a["name"], "platform": a.get("platform"),
               "section": a.get("section"), "url": a.get("url") or prev.get("url"), "tasks": ts}
        if prev.get("channel_id"):
            rec["channel_id"] = prev["channel_id"]
        out.append(rec)
    m["accounts"] = out
    m["updated_at"] = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    json.dump(m, open(MATRIX, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    n = sum(len(a["tasks"]) for a in out)
    print("accounts", len(out), "tasks", n)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("refresh fail", e, file=sys.stderr)
        sys.exit(1)
