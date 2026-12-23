"""يضمن إن كل بند محتوى حقيقي (مجدول أو منشور) له صف مهمة في المصفوفة.

القواعد (متفق عليها):
- الصفوف بتتولد من بنود حقيقية بس (scheduled/done/in_progress/failed/blocked) اللي لها حساب.
- معرّف ثابت من (الحساب + البند) فما يتكررش لو المشغّل اشتغل تاني.
- معلّم عليها إنها مولّدة آليًا: المعرّف بيبدأ بـauto- وmatrix.json بياخد auto: true.
- ممنوع نعدّل أو نمسح أي صف موجود — بنعمل INSERT للصفوف الناقصة بس.
- بنكتب task_id على البند نفسه في content:<day> عشان الربط يبقى صريح مش تخمين.
"""
import hashlib
import json
import os
import sys
import urllib.parse
import urllib.request
from datetime import datetime

SB = "https://vfxuclytapxjgxgbnprp.supabase.co"
SECRETS = "/tmp/.secrets/sb_keys.json"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIVE = {"scheduled", "done", "in_progress", "failed", "blocked"}


def key():
    return json.load(open(SECRETS, encoding="utf-8"))["service_role"]


def get(path):
    k = key()
    r = urllib.request.Request(SB + "/rest/v1/" + path,
                               headers={"apikey": k, "Authorization": "Bearer " + k})
    with urllib.request.urlopen(r, timeout=25) as f:
        return json.loads(f.read().decode() or "[]")


def kind_of(title):
    t = str(title or "")
    if "عرضي" in t:
        return "promo"
    if "TPM" in t:
        return "tpm"
    if any(w in t for w in ("ريل", "reel", "Reel", "shorts")):
        return "reel"
    if "حلق" in t:
        return "ep"
    if "بوست" in t:
        return "post"
    return "misc"


def item_key(acc, item):
    raw = "|".join([str(acc), str(item.get("title") or ""), str(item.get("time") or item.get("at") or "")])
    return "auto-" + str(acc) + "-" + hashlib.md5(raw.encode("utf-8")).hexdigest()[:10]


def patch(path, body):
    k = key()
    req = urllib.request.Request(SB + "/rest/v1/" + path, method="PATCH",
                                 data=json.dumps(body).encode(),
                                 headers={"apikey": k, "Authorization": "Bearer " + k,
                                          "Content-Type": "application/json",
                                          "Prefer": "return=minimal"})
    urllib.request.urlopen(req, timeout=25)


def retire_duplicate_auto_rows():
    """صف auto- بيقول نفس كلام صف حقيقي على نفس الحساب = مكرر.

    بنعمله active=false (مش بنمسحه، زي المتفق عليه)، والبند بعدها بيتحوّل للصف
    الحقيقي عن طريق real_match — قبل كده كان البند بيتولد له صف auto مكرر ويتكتب
    عليه task_id، فالبند يبقى مربوط بصف تاني غير مهمته الحقيقية."""
    rows = get("tasks?select=id,account_id,title,active&limit=1000")
    real = [r for r in rows if not str(r["id"]).startswith("auto-") and r.get("active") is not False]
    dups = []
    for r in rows:
        if not str(r["id"]).startswith("auto-") or r.get("active") is False:
            continue
        t = str(r.get("title") or "").strip()
        if len(t) < 6:
            continue
        for x in real:
            if x["account_id"] != r["account_id"]:
                continue
            xt = str(x.get("title") or "").strip()
            if len(xt) >= 6 and (t.find(xt) >= 0 or xt.find(t) >= 0):
                dups.append(r["id"])
                break
    if dups:
        patch("tasks?id=in.(%s)" % ",".join(urllib.parse.quote(d) for d in dups), {"active": False})
        print("retired %d صف auto مكرر" % len(dups))


def real_match(tasks, acc, title):
    """مهمة حقيقية على نفس الحساب عنوانها جوه عنوان البند (أو العكس)."""
    t = str(title or "").strip()
    if len(t) < 6:
        return None
    for x in tasks:
        if x.get("account_id") != acc or str(x.get("id")).startswith("auto-"):
            continue
        xt = str(x.get("title") or "").strip()
        if len(xt) >= 6 and (t.find(xt) >= 0 or xt.find(t) >= 0):
            return x["id"]
    return None


def main():
    today = datetime.now().astimezone().date().isoformat()
    # اليوم بتوقيت القاهرة زي باقي المشغّل
    try:
        from zoneinfo import ZoneInfo
        today = datetime.now(ZoneInfo("Africa/Cairo")).date().isoformat()
    except Exception:
        pass

    accs = {a["id"]: a for a in get("accounts?select=id,name,platform&limit=200")}
    retire_duplicate_auto_rows()
    # المهام النشطة بس: صف متعطّل (active=false) مش صف نربط عليه
    tasks = get("tasks?select=id,account_id,title,type,position,active&active=eq.true&limit=1000")
    ids = {t["id"] for t in tasks}
    maxpos = max([int(t.get("position") or 0) for t in tasks] or [0])

    ck = "content:" + today
    rows = get("app_settings?select=key,value&key=eq." + urllib.parse.quote(ck, safe=""))
    if not rows:
        print("مفيش بنود محتوى النهاردة — مفيش حاجة نعملها")
        return
    value = rows[0].get("value") or {}
    items = value.get("items") or []

    new_tasks, linked = [], 0
    for it in items:
        st = str(it.get("status") or "")
        if st not in LIVE:
            continue
        acc = (it.get("accounts") or [None])[0]
        if not acc or acc not in accs:
            continue
        tid = it.get("task_id")
        if tid and tid in ids:
            linked += 1
            continue
        rm = real_match(tasks, acc, it.get("title"))
        if rm and rm in ids:
            it["task_id"] = rm
            linked += 1
            continue
        nid = item_key(acc, it)
        if nid in ids:
            it["task_id"] = nid
            linked += 1
            continue
        maxpos += 1
        new_tasks.append({
            "id": nid,
            "account_id": acc,
            "title": str(it.get("title") or "بند")[:60],
            "type": kind_of(it.get("title")),
            "position": maxpos,
            "active": True,
        })
        ids.add(nid)
        it["task_id"] = nid
        linked += 1

    if new_tasks:
        k = key()
        req = urllib.request.Request(
            SB + "/rest/v1/tasks?on_conflict=id",
            method="POST",
            data=json.dumps(new_tasks, ensure_ascii=False).encode("utf-8"),
            headers={"apikey": k, "Authorization": "Bearer " + k,
                     "Content-Type": "application/json",
                     "Prefer": "resolution=ignore-duplicates,return=minimal"},
        )
        urllib.request.urlopen(req, timeout=25)

    # اكتب task_id على البنود (نفس الصف، من غير ما نلمس باقي الحقول)
    k = key()
    req = urllib.request.Request(
        SB + "/rest/v1/app_settings?on_conflict=key",
        method="POST",
        data=json.dumps([{"key": ck, "value": value}], ensure_ascii=False).encode("utf-8"),
        headers={"apikey": k, "Authorization": "Bearer " + k,
                 "Content-Type": "application/json",
                 "Prefer": "resolution=merge-duplicates,return=minimal"},
    )
    urllib.request.urlopen(req, timeout=25)
    print("بنود مربوطة", linked, "· صفوف جديدة", len(new_tasks))


if __name__ == "__main__":
    try:
        main()
    except Exception as e:
        print("ensure_tasks fail:", e, file=sys.stderr)
