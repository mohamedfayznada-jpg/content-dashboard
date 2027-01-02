#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يكتب قراءات أرصدة Flow الجاهزة في Supabase (flow_balances) بمفتاح الخدمة."""
import json
import os
import sys
import urllib.parse
from datetime import datetime

from common import get_service_key, load_json, sb_request


def _renew_entry(next_renewal, at):
    """يبني مدخل التجديد بنفس شكل app_settings.flow_renewals اللي الواجهة بتقراه."""
    if not next_renewal:
        return None
    clock = None
    try:
        dt = datetime.fromisoformat(str(next_renewal).replace("Z", "+00:00"))
        clock = dt.strftime("%H:%M")
    except Exception:
        clock = None
    return {"note": None, "clock": clock, "read_at": at, "renews_at": next_renewal}


def main():
    key = get_service_key()
    if not key:
        print("no-service-key")
        return 2

    raw = os.environ.get("READINGS_JSON", "").strip()
    if raw and raw not in ("null", "{}", "[]"):
        doc = json.loads(raw)
    else:
        doc = load_json("flow_readings.json", None)
        if not doc:
            print("no-readings")
            return 0

    at = doc.get("read_at")
    if not at:
        print("missing-read_at")
        return 1

    notes, notes_changed, wrote = {}, False, 0
    renewals = {}
    cleared = []
    upsert_rows = []
    for r in (doc.get("readings") or []):
        email = str(r.get("email") or "").strip().lower()
        if not email:
            continue
        if r.get("unavailable"):
            rn = _renew_entry(r.get("next_renewal"), at)
            if rn:
                renewals[email.split("@")[0]] = rn
            # لا نكتب 0 فوق آخر رصيد معروف عند تعذّر القراءة!
            patch = {"reading_at": None, "read_at": at, "next_renewal": r.get("next_renewal")}
            if r.get("balance") is not None:
                patch["balance"] = int(r["balance"])
            sb_request(
                f"flow_balances?email=eq.{urllib.parse.quote(email, safe='')}",
                method="PATCH",
                body=patch,
                key=key,
                prefer="return=minimal",
            )
            wrote += 1
            notes[email.split("@")[0]] = {
                "reason": "مش متاح — " + str(r["unavailable"]),
                "at": at,
                "last_read": r.get("last_read"),
            }
            notes_changed = True
        else:
            if r.get("balance") is None:
                continue
            rn = _renew_entry(r.get("next_renewal"), at)
            if rn:
                renewals[email.split("@")[0]] = rn
            # الحساب اتقرأ فعلًا: نشيل أي ملاحظة "مش متاح" قديمة عليه
            nm = email.split("@")[0]
            if nm in notes:
                del notes[nm]
            cleared.append(nm)
            # كل قراءة ممكن يكون ليها وقتها؛ لو مفيش، نستخدم وقت الدفعة
            row_at = r.get("at") or at
            upsert_rows.append({
                "email": email,
                "balance": int(r["balance"]),
                "reading_at": row_at,
                "read_at": row_at,
                "next_renewal": r.get("next_renewal"),
            })

    if upsert_rows:
        sb_request(
            "flow_balances?on_conflict=email",
            method="POST",
            body=upsert_rows,
            key=key,
            prefer="resolution=merge-duplicates,return=minimal",
        )
        wrote += len(upsert_rows)

    print(f"wrote {wrote} rows at {at}")
    if cleared:
        _, cur = sb_request("app_settings?select=value&key=eq.flow_notes", key=key, prefer="return=representation")
        items = ((cur[0].get("value") or {}).get("items") or {}) if (isinstance(cur, list) and cur) else {}
        removed = [nm for nm in cleared if nm in items]
        for nm in removed:
            items.pop(nm, None)
        if removed:
            sb_request(
                "app_settings?on_conflict=key",
                method="POST",
                body=[{"key": "flow_notes", "value": {"items": items}}],
                key=key,
                prefer="resolution=merge-duplicates,return=minimal",
            )
            print("notes cleared:", ", ".join(sorted(removed)))
    if renewals:
        _, cur = sb_request("app_settings?select=value&key=eq.flow_renewals", key=key, prefer="return=representation")
        items = ((cur[0].get("value") or {}).get("items") or {}) if (isinstance(cur, list) and cur) else {}
        items.update(renewals)
        sb_request(
            "app_settings?on_conflict=key",
            method="POST",
            body=[{"key": "flow_renewals", "value": {"items": items, "updated_at": at, "source": "قراءة أرصدة " + str(at)}}],
            key=key,
            prefer="resolution=merge-duplicates,return=minimal",
        )
        print("renewals updated:", ", ".join(sorted(renewals)))
    if notes_changed:
        _, cur = sb_request("app_settings?select=value&key=eq.flow_notes", key=key, prefer="return=representation")
        items = ((cur[0].get("value") or {}).get("items") or {}) if (isinstance(cur, list) and cur) else {}
        items.update(notes)
        sb_request(
            "app_settings?on_conflict=key",
            method="POST",
            body=[{"key": "flow_notes", "value": {"items": items}}],
            key=key,
            prefer="resolution=merge-duplicates,return=minimal",
        )
        print("notes updated:", ", ".join(sorted(notes)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
