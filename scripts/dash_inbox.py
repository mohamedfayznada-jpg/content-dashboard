#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""صندوق شات اللوحة: رسايل محمد من «كلّم بقلاوة» (dash_messages) وردود الوكلاء (dash_replies).

الاستخدام:
  python3 scripts/dash_inbox.py --emit                 # يقرا اللي لسه ما اتعالجش ويكتب ملف لكل رسالة
  python3 scripts/dash_inbox.py --mark ID [ID ...]      # يعلّم handled_at
  python3 scripts/dash_inbox.py --reply ID --body-file /tmp/reply.txt
"""
import argparse
import json
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import common  # noqa: E402

OUT_DIR = pathlib.Path("/tmp/dash_inbox")


def fetch_unhandled(limit=20):
    _, rows = common.sb_request(
        "dash_messages?select=id,at,body,page,context&handled_at=is.null&order=at.asc&limit=%d" % limit
    )
    return rows or []


def cairo_hm(iso):
    if not iso:
        return "مش معروف"
    try:
        import datetime

        t = datetime.datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
        return t.astimezone(common.cairo_tz()).strftime("%Y-%m-%d %H:%M")
    except Exception:
        return str(iso)


def render(msg):
    ctx = msg.get("context") or {}
    ctx_txt = json.dumps(ctx, ensure_ascii=False, indent=2) if isinstance(ctx, (dict, list)) else str(ctx)
    return (
        "رسالة من اللوحة\n"
        "الوقت (القاهرة): %s\n"
        "الصفحة: %s\n"
        "message_id: %s\n"
        "السياق:\n%s\n"
        "----\n%s\n"
        % (cairo_hm(msg.get("at")), msg.get("page") or "مش معروف", msg.get("id"), ctx_txt, (msg.get("body") or "").strip())
    )


def emit():
    rows = fetch_unhandled()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out = []
    for m in rows:
        path = OUT_DIR / ("%s.txt" % m["id"])
        path.write_text(render(m), encoding="utf-8")
        out.append({"id": m["id"], "at": m.get("at"), "page": m.get("page"), "path": str(path)})
    print(json.dumps({"count": len(out), "messages": out}, ensure_ascii=False))
    return 0


def mark(ids):
    for mid in ids:
        common.sb_request(
            "dash_messages?id=eq.%s" % mid,
            method="PATCH",
            body={"handled_at": common.utc_now_iso()},
            prefer="return=minimal",
        )
    print(json.dumps({"marked": ids}, ensure_ascii=False))
    return 0


def reply(mid, body):
    body = (body or "").strip()
    if not body:
        print("رد فاضي — مفيش حاجة اتكتبت", file=sys.stderr)
        return 2
    status, data = common.sb_request(
        "dash_replies",
        method="POST",
        body={"message_id": mid, "body": body},
        prefer="return=representation",
    )
    print(json.dumps({"status": status, "reply": data}, ensure_ascii=False))
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--emit", action="store_true")
    ap.add_argument("--mark", nargs="*")
    ap.add_argument("--reply")
    ap.add_argument("--body")
    ap.add_argument("--body-file")
    a = ap.parse_args()

    if a.emit:
        return emit()
    if a.mark is not None:
        return mark(a.mark)
    if a.reply:
        body = a.body
        if a.body_file:
            body = pathlib.Path(a.body_file).read_text(encoding="utf-8")
        return reply(a.reply, body)
    ap.print_help()
    return 1


if __name__ == "__main__":
    sys.exit(main())
