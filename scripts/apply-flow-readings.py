#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يكتب قراءات أرصدة Flow الجاهزة في Supabase (flow_balances) بمفتاح الخدمة."""
import json
import os
import sys
import urllib.parse

from common import get_service_key, load_json, sb_request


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
    upsert_rows = []
    for r in (doc.get("readings") or []):
        email = str(r.get("email") or "").strip().lower()
        if not email:
            continue
        if r.get("unavailable"):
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
            upsert_rows.append({
                "email": email,
                "balance": int(r["balance"]),
                "reading_at": at,
                "read_at": at,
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
