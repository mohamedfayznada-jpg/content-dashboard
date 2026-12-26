#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يبني agents_feed.json — شات الوكلاء — من الشغل الحقيقي بس (بدون تأليف أو أخطاء reply_to)."""
import datetime
import hashlib
import json
import re
import sys
import urllib.parse

from common import (
    ROOT,
    cairo_now,
    get_anon_key,
    get_service_key,
    load_json,
    save_json_if_changed,
    sb_request,
)

AGENTS = [
    dict(id="antigravity", name="Antigravity", color="#7FB2C9", url="https://antigravity.google",
         role="البناء التقني", can="بناء ومراجعة كود الأبلكيشن والشركة", scope="all",
         scope_label="كل بنود النهاردة على كل الصفحات"),
    dict(id="gemini", name="Gemini", color="#6E9BD6", url="https://gemini.google.com",
         role="الخطط والبحث", can="خطط يومية لكل صفحة وبحث قبل التنفيذ", scope="timed",
         scope_label="البنود اللي ليها ميعاد"),
    dict(id="claude", name="Claude", color="#D08A5A", url="https://claude.ai",
         role="المراجعة والكتابة", can="مراجعة النص وتصحيحه قبل النشر", scope="stopped",
         scope_label="البنود الواقفة اللي محتاجة قرار"),
    dict(id="chatgpt", name="ChatGPT", color="#35D0A5", url="https://chatgpt.com",
         role="البحث", can="بحث ومصادر لصفحات فيسبوك", scope="accs",
         scope_label="صفحات فيسبوك: الرواية الأخيرة + Datum", ids=["fb-story", "fb-datum"]),
    dict(id="qwen", name="Qwen", color="#8FBF6E", url="https://chat.qwen.ai",
         role="البحث", can="بحث ومصادر لصفحات يوتيوب وتيك توك", scope="accs",
         scope_label="صفحات يوتيوب وتيك توك",
         ids=["yt-lise", "yt-horror", "yt-datum", "yt-athar", "tt-pixelbrain12"]),
    dict(id="manus", name="Manus", color="#C9A23F", url="https://manus.im",
         role="تنفيذ مهمة كاملة", can="تنفيذ مهمة كاملة لحد الفيديو", scope="manus",
         scope_label="مهام الفيديو اللي اسمها (مانوس)"),
    dict(id="genspark", name="Genspark", color="#B48FD6", url="https://genspark.ai",
         role="المستندات والسلايدات", can="مستندات وعروض للحلقات", scope="episodes",
         scope_label="مهام الحلقات (episode)"),
]
MANAGER = dict(id="manager", name="المدير", sub="بقلاوة", color="#E9B24C",
               role="مدير الشركة · بيفتح الدورة ويوزّع ويقفل")
DELEGATE = dict(id="delegate", name="مندوب بلندر", color="#E9B24C", url="https://www.blender.org",
                role="مندوب بلندر", can="بيعرض عيّنات بلندر على المجلس وياخد الشغل اللي يتوافق عليه",
                scope="blender", scope_label="شغل بلندر")


def cut(t, n=46):
    t = str(t or "")
    return t if len(t) <= n else t[:n].rstrip() + "…"


def pl(n, one, few):
    return few if 2 <= n <= 10 else one


def hhmm_offset(base_hour, base_min, add_min):
    total = base_hour * 60 + base_min + add_min
    return f"{(total // 60) % 24:02d}:{total % 60:02d}"


def sb_get(path):
    _, data = sb_request(path, key=get_anon_key(), timeout=20)
    return data


def live_day(day):
    try:
        rows = sb_get("app_settings?select=key,value&key=eq." + urllib.parse.quote("content:" + day, safe=""))
        if rows:
            return (rows[0].get("value") or {}).get("items") or []
    except Exception as e:
        print("warn: live fetch failed for", day, e, file=sys.stderr)
    return []


def main():
    now = cairo_now()
    today = now.date()
    tz_off = now.strftime("%z")
    tz_iso = f"{tz_off[:3]}:{tz_off[3:]}" if len(tz_off) == 5 else "+02:00"

    matrix = load_json("matrix.json", {}) or {}
    plan = load_json("content_plan.json", []) or []
    if isinstance(plan, dict):
        plan = plan.get("items") or []
    accounts = matrix.get("accounts") or []
    acc_name = {a["id"]: a.get("name") or a["id"] for a in accounts}
    tasks = [dict(t, account=a["id"]) for a in accounts for t in (a.get("tasks") or [])]
    published = matrix.get("published") or []

    days = [(today - datetime.timedelta(days=i)).isoformat() for i in range(4, -1, -1)]
    by_day = {}

    point_requests = []
    try:
        # استعلام ضيّق بدل سحب جدول app_settings كله
        pr = sb_get("app_settings?select=key,value&key=like.point_request:*") or []
    except Exception as e:
        print("warn: point requests", e, file=sys.stderr)
        pr = []
    try:
        flow_rows = sb_get("flow_public?select=alias,balance,read_at") or []
    except Exception:
        flow_rows = []
    bal_now = {str(r.get("alias")): r.get("balance") for r in flow_rows}

    def patch_req(key, value):
        svc = get_service_key()
        if not svc:
            return False
        try:
            sb_request(
                "app_settings?on_conflict=key",
                method="POST",
                body=[{"key": key, "value": value}],
                key=svc,
                prefer="resolution=merge-duplicates,return=minimal",
                timeout=20,
            )
            return True
        except Exception as e:
            print("warn: patch point request failed", e, file=sys.stderr)
            return False

    for row in pr:
        key = str(row.get("key") or "")
        v = row.get("value") or {}
        acc = v.get("account") or key.replace("point_request:", "")
        pts = v.get("points")
        st = v.get("status") or "requested"
        before = v.get("balance_before")
        now_bal = bal_now.get(acc)
        if st in ("requested", "working") and before is not None and now_bal is not None and now_bal < before:
            v.update({
                "status": "done",
                "done_at": now.isoformat(),
                "balance_after": now_bal,
                "result_note": f"الرصيد نقص من {before} لـ {now_bal} — الناتج نفسه مش متسجّل بلينك",
            })
            patch_req(key, v)
            st = "done"
        elif st == "requested":
            v.update({"status": "working", "taken_at": now.isoformat()})
            patch_req(key, v)
            st = "working"
        point_requests.append({
            "key": key,
            "account": acc,
            "points": pts,
            "status": st,
            "at": v.get("at"),
            "balance_before": before,
            "balance_after": v.get("balance_after"),
        })

    for d in days:
        items = live_day(d)
        if not items:
            items = [x for x in plan if str(x.get("date") or "") == d]
        by_day[d] = items

    msgs = []
    n = [0]

    def add(day, agent, typ, hhmm, text, reply=None, src=None, reactions=None):
        n[0] += 1
        # ضمان إن reply_to دايمًا معرّف نصي مش كائن رسالة كامل
        reply_id = reply.get("id") if isinstance(reply, dict) else reply
        msgs.append({
            "id": f"m{n[0]:03d}",
            "agent": agent,
            "type": typ,
            "ts": f"{day}T{hhmm}:00{tz_iso}",
            "text": text,
            "reply_to": reply_id,
            "src": src or [],
            "reactions": reactions or [],
        })
        return msgs[-1]

    def in_scope(a, it):
        k = a["scope"]
        if k == "timed":
            return bool(it.get("time"))
        if k == "stopped":
            return bool(it.get("reason")) and it.get("status") != "done"
        if k == "accs":
            accs = it.get("accounts") or []
            if accs:
                return any(x in a["ids"] for x in accs)
            plat = str(it.get("platform") or "")
            return any((acc_name.get(i) or "").replace("«", "").replace("»", "") in plat for i in a["ids"])
        if k == "manus":
            return "مانوس" in str(it.get("title") or "")
        return True

    def scope_tasks(a):
        if a["scope"] == "manus":
            return [t for t in tasks if "مانوس" in str(t.get("title") or "")]
        if a["scope"] == "episodes":
            return [t for t in tasks if str(t.get("type") or "") == "episode"]
        return []

    bl = lambda s: bool(re.search(r"بلندر|blender", str(s or ""), re.I))
    bl_samples = [p for p in published if bl(p.get("title")) and p.get("url")]
    bl_tasks = [t for t in tasks if bl(t.get("title"))]
    bl_open = [t for t in bl_tasks if not (t.get("done") or t.get("status") == "done")]
    bl_loop = {
        "samples": len(bl_samples),
        "videos": len(bl_samples),
        "open_work": len(bl_open),
        "work_total": len(bl_tasks),
        "stage": "مراجعة المجلس" if bl_samples else "مستني أول عيّنة",
    }

    for d in days:
        items = by_day[d]
        if not items:
            add(d, "manager", "status", "08:00", "مفيش بنود مسجّلة في الأبلكيشن على اليوم ده — مفيش دورة ومفيش رسايل.")
            continue
        pset = set()
        for i in items:
            for x in (i.get("accounts") or []):
                pset.add(str(x))
            if not i.get("accounts"):
                pset.add(str(i.get("platform") or "—"))
        pages = sorted(pset)
        sched = [i for i in items if i.get("status") == "scheduled"]
        stopped = [i for i in items if i.get("reason") and i.get("status") != "done"]
        done = [i for i in items if i.get("status") == "done"]
        pubs = [p for p in published if str(p.get("date") or "") == d]
        out_n = max(len(done), len(pubs))
        op = add(
            d, "manager", "opening", "08:00",
            f"دورة {d} بدأت. {len(items)} بند على {len(pages)} صفحة · {len(sched)} مجدول، {len(stopped)} واقف، {out_n} نزل. هوزّع على المستشارين على قد إمكانيات كل واحد.",
        )

        assigned = []
        for a in AGENTS:
            its = [i for i in items if in_scope(a, i)]
            tk = scope_tasks(a)
            if a["scope"] in ("manus", "episodes"):
                need = len([t for t in tk if not (t.get("done") or t.get("status") == "done")])
                unit = pl(need, "مهمة", "مهام")
            else:
                need = len([i for i in its if i.get("status") != "done"])
                unit = pl(need, "بند", "بنود")
            if not need:
                continue
            a_msg = add(
                d, "manager", "assign", hhmm_offset(8, 1, len(assigned)),
                f"{a['name']}، عندك {need} {unit} في نطاقك ({a['scope_label']}). ابدأ وسيبلي الناتج.",
                reply=op["id"],
            )
            assigned.append(a_msg)
            first = its[0] if its else None
            rep_time = hhmm_offset(8, 10, len(assigned))
            if a["scope"] == "stopped":
                why = {}
                for i in stopped:
                    why[str(i.get("reason"))] = why.get(str(i.get("reason")), 0) + 1
                txt = f"عندي {len(stopped)} {pl(len(stopped), 'بند', 'بنود')} واقف: " + " · ".join(f"{k} ({v})" for k, v in why.items())
                add(
                    d, a["id"], "objection", rep_time, txt, reply=a_msg["id"],
                    src=[{"label": str(i.get("title") or ""), "url": i.get("url") or ""} for i in stopped[:6]],
                    reactions=[{"e": "⚠️", "n": len(stopped)}],
                )
            elif a["scope"] in ("manus", "episodes"):
                opent = [t for t in tk if not (t.get("done") or t.get("status") == "done")]
                add(
                    d, a["id"], "report", rep_time,
                    f"عندي {need} {unit} ({a['scope_label']}): {cut(opent[0].get('title')) if opent else '—'} · لسه من غير ناتج متسجّل على الأبلكيشن.",
                    reply=a_msg["id"],
                    src=[{"label": str(t.get("title") or ""), "url": t.get("url") or ""} for t in opent[:6]],
                )
            elif first:
                tt = str(first.get("title") or "")
                tm = f" الساعة {first.get('time')}" if first.get("time") else ""
                add(
                    d, a["id"], "report", rep_time,
                    f"شفت {need} {unit}. أولهم: {cut(tt)}{tm} · {cut(str(first.get('platform') or ''), 30)}.",
                    reply=a_msg["id"],
                    src=[{"label": tt, "url": first.get("url") or ""}],
                )
            else:
                add(d, a["id"], "report", rep_time, f"عندي {need} {unit}، لسه من غير ناتج متسجّل.", reply=a_msg["id"])

        ask = add(d, "manager", "assign", "08:22", "المندوب، عملت إيه في بلندر؟ اعرض العيّنات اللي عندك على المجلس عشان نراجعها.", reply=op["id"])
        if bl_samples:
            s0 = bl_samples[0]
            add(
                d, "delegate", "report", "08:23",
                f"عندي {len(bl_samples)} عيّنة بلندر معروضة. أحدثها: {cut(s0.get('title'))}.",
                reply=ask["id"],
                src=[{"label": str(p.get("title") or ""), "url": p.get("url")} for p in bl_samples[:6]],
                reactions=[{"e": "👀", "n": len(bl_samples)}],
            )
            add(d, "manager", "status", "08:24", f"المجلس راجع العيّنات. شغل بلندر المطلوب حاليًا: {len(bl_open)} مهمة.", reply=ask["id"])
        else:
            add(d, "delegate", "report", "08:23", "لسه مفيش عيّنة بلندر واحدة في الأبلكيشن — مش هعرض حاجة مش موجودة. محتاج أول مشهد/فيديو يتعمل على جهاز، وأجيب لينكه هنا.", reply=ask["id"])
            add(d, "manager", "status", "08:24", "تمام. أول عيّنة بلندر تتعمل على جهاز تتحط هنا بلينكها، والمجلس يراجعها ويحدد الشغل اللي بعدها.", reply=ask["id"])

        for i, rq in enumerate(point_requests[:3]):
            hh = hhmm_offset(9, 30, i * 2)
            if rq["status"] == "requested":
                add(d, "manager", "assign", hh, f"طلب صرف {rq['points']} نقطة من حساب {rq['account']}. المكتب، خدوا أنسب شغل ممكن بالـ{rq['points']} نقطة دي وارجعوا بالنتيجة.", reactions=[{"e": "💳", "n": 1}])
            elif rq["status"] == "working":
                add(d, "manager", "status", hh, f"صرف {rq['points']} نقطة من {rq['account']} شغال عليه في المكتب — لسه من غير نتيجة مسجّلة.")
            else:
                add(d, "manager", "executed", hh, f"صرف {rq['points']} نقطة من {rq['account']} خلص. الرصيد بقى {rq.get('balance_after')}.", reactions=[{"e": "✅", "n": 1}])

        if stopped:
            add(
                d, "manager", "answer", "08:30",
                f"الوقوف ده مش شغل ناقص — {len(stopped)} {pl(len(stopped), 'بند', 'بنود')} مستني قرار محمد نفسه: {stopped[0].get('reason') or ''}. مش هعدّي حاجة من غير قراره.",
                reply=assigned[0]["id"] if assigned else op["id"],
                src=[{"label": str(i.get("title") or ""), "url": i.get("url") or ""} for i in stopped[:6]],
            )

        if d < today.isoformat():
            dec = add(
                d, "manager", "decision", "21:00",
                f"القرار: نمشي على الـ{len(sched)} المجدول، والـ{len(stopped)} الواقف يتأجل لحد قرار محمد. اللي نزل النهاردة {out_n}.",
                reply=op["id"],
                reactions=[{"e": "✅", "n": out_n}] if out_n else [],
            )
            if pubs or done:
                p = (pubs or done)[0]
                add(
                    d, "manager", "executed", "21:05",
                    f"اللي اتنفّذ: {p.get('title') or ''} · {p.get('platform') or ''}.",
                    reply=dec["id"],
                    src=[{"label": str(p.get("title") or ""), "url": p.get("url") or ""}],
                    reactions=[{"e": "✅", "n": max(len(pubs), len(done))}],
                )
            else:
                add(d, "manager", "executed", "21:05", "اللي اتنفّذ النهاردة: صفر — مفيش حاجة اتنشرت فعلاً على أي صفحة.", reply=dec["id"])
        else:
            tail_txt = f"{len(stopped)} واقف على قرارك" if stopped else "مفيش حاجة واقفة"
            add(d, "manager", "status", "08:35", f"الدورة شغالة. {len(sched)} بند مجدول لحد آخر اليوم و{tail_txt}. هرجع أقفلها بالقرار واللي اتنفّذ بعد ما الشغل يبان في الأبلكيشن.", reply=op["id"])

    council = None
    cj = load_json("council_transcript.json", None)
    if cj:
        spk = {
            "محمد فايز": ("owner", "محمد فايز", "صاحب الشغل", "#C9A23F"),
            "المساعد": ("assistant", "المساعد", "منسّق المجلس", "#9FB3BD"),
            "Gemini": ("gemini", "Gemini", "الخطط والبحث", "#6E9BD6"),
            "ChatGPT": ("chatgpt", "ChatGPT", "بحث فيسبوك", "#35D0A5"),
            "Qwen": ("qwen", "Qwen", "بحث يوتيوب وتيك توك", "#8FBF6E"),
        }
        idmap, cm = {}, []
        for m in (cj.get("messages") or []):
            aid, nm, role, col = spk.get(m.get("speaker"), ("assistant", m.get("speaker") or "—", "", "#9FB3BD"))
            mid = "c-" + str(m.get("id") or len(cm) + 1)
            idmap[str(m.get("id"))] = mid
            cm.append({
                "id": mid, "agent": aid, "speaker": nm, "role": role, "color": col,
                "type": "plan_review", "ts": m.get("at"), "text": m.get("text") or "",
                "reply_to": idmap.get(str(m.get("reply_to"))) if m.get("reply_to") else None,
                "src": [], "reactions": [], "cycle": "plan_review",
            })
        msgs.extend(cm)
        council = {
            "label": "دورة مراجعة خطة — مش دورة نشر",
            "session": cj.get("session"), "date": cj.get("date"), "timezone": cj.get("timezone"),
            "note": cj.get("note"),
            "not_consulted": cj.get("not_consulted") or [],
            "message_ids": [x["id"] for x in cm],
            "speakers": sorted({x["speaker"] for x in cm}),
            "source": "council_transcript.json",
        }

    prev = load_json("agents_feed.json", None)
    fp_src = json.dumps({
        "d": {d: by_day[d] for d in days},
        "p": [(p.get("date"), p.get("title"), p.get("url")) for p in published],
        "bl": bl_loop,
        "pr": [(p["account"], p["status"], p["points"]) for p in point_requests],
        "c": [(m.get("id"), m.get("at"), m.get("text")) for m in ((cj or {}).get("messages") or [])],
    }, ensure_ascii=False, sort_keys=True)
    fingerprint = hashlib.sha1(fp_src.encode("utf-8")).hexdigest()[:16]
    changed = not (prev and prev.get("cycle", {}).get("fingerprint") == fingerprint)

    # نحدّث الملف فقط لو فيه تغيير فعلي في البصمة أو لسه فيه أخطاء reply_to قديمة
    has_bad_reply = bool(prev and any(isinstance(m.get("reply_to"), dict) for m in (prev.get("messages") or [])))
    if prev and not changed and not has_bad_reply:
        print("agents_feed: nochange")
        return

    msgs.sort(key=lambda m: (str(m.get("ts") or ""), str(m.get("id") or "")))
    feed = {
        "generated_at": now.isoformat(),
        "day": today.isoformat(),
        "cycle": {
            "state": "idle",
            "interval_minutes": 20,
            "last_at": now.isoformat(),
            "next_due": (now + datetime.timedelta(minutes=20)).isoformat(),
            "fingerprint": fingerprint,
            "changed": changed,
            "note": "فيه شغل جديد اتقرا في الدورة دي" if changed else "تم إصلاح تنسيق الشات",
        },
        "manager": MANAGER,
        "agents": (
            [{k: a[k] for k in ("id", "name", "role", "can", "color", "url")} for a in AGENTS]
            + [{k: DELEGATE[k] for k in ("id", "name", "role", "can", "color", "url")}]
            + [
                {"id": "owner", "name": "محمد فايز", "role": "صاحب الشغل", "can": "بيطلب ويوافق", "color": "#C9A23F", "url": ""},
                {"id": "assistant", "name": "المساعد", "role": "منسّق المجلس", "can": "بيوزّع الأسئلة ويجمع الردود", "color": "#9FB3BD", "url": ""},
            ]
        ),
        "blender": bl_loop,
        "council": council,
        "point_requests": point_requests,
        "messages": msgs,
        "source": f"content:{today.isoformat()} + matrix.json (published)",
    }
    save_json_if_changed("agents_feed.json", feed, ignore_keys=("generated_at",), indent=1)
    print(f"wrote agents_feed.json {len(msgs)} messages")


if __name__ == "__main__":
    main()
