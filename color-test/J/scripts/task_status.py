#!/usr/bin/env python3
"""يكتب حالة المهام الحقيقية في Supabase (task_cells) من ملف JSON.

الاستخدام:
    python3 scripts/task_status.py status.json [--day YYYY-MM-DD]

ملف الإدخال: قائمة من العناصر بالشكل ده (كل الحقول اختيارية غير task_id و status):
    [{"task_id": "yt-lise-1", "status": "done", "url": "https://...",
      "done_at": "2026-12-17T05:30:00Z", "scheduled_label": "٧:٣٠ص",
      "blocker": null}]

status: pending | scheduled | done | failed
- done       → لازم done_at (وقت النشر) و url (لينك المحتوى)
- scheduled  → لازم scheduled_label أو scheduled_at
- failed     → لازم blocker (سبب الوقفة بالحرف)
- pending    → من غير تفاصيل = الصفحة بتقول «لسه مفيش بيانات»

المفتاح بيتقرا من /tmp/.secrets/sb_keys.json (service_role) أو من البيئة SUPABASE_SERVICE_ROLE.
"""
import json
import os
import sys
import urllib.request
from datetime import datetime, timezone

SB_URL = 'https://vfxuclytapxjgxgbnprp.supabase.co'


def service_key():
    k = os.environ.get('SUPABASE_SERVICE_ROLE')
    if k:
        return k
    with open('/tmp/.secrets/sb_keys.json') as f:
        return json.load(f)['service_role']


def upsert(rows, day):
    now = datetime.now(timezone.utc).isoformat()
    body = []
    for r in rows:
        body.append({
            'id': '%s@%s' % (r['task_id'], day),
            'task_id': r['task_id'],
            'day': day,
            'status': r['status'],
            'scheduled_at': r.get('scheduled_at'),
            'scheduled_label': r.get('scheduled_label'),
            'blocker': r.get('blocker'),
            'url': r.get('url'),
            'done_at': r.get('done_at'),
            'updated_at': now,
        })
    key = service_key()
    req = urllib.request.Request(
        SB_URL + '/rest/v1/task_cells?on_conflict=id',
        method='POST',
        data=json.dumps(body).encode(),
        headers={
            'apikey': key,
            'Authorization': 'Bearer ' + key,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates,return=minimal',
        },
    )
    with urllib.request.urlopen(req) as resp:
        return resp.status


def validate(rows):
    bad = []
    for r in rows:
        tid = r.get('task_id')
        st = r.get('status')
        if not tid or st not in ('pending', 'scheduled', 'done', 'failed'):
            bad.append((tid, 'task_id/status غير صالح'))
        elif st == 'done' and not (r.get('done_at') and r.get('url')):
            bad.append((tid, 'done محتاج done_at و url'))
        elif st == 'scheduled' and not (r.get('scheduled_label') or r.get('scheduled_at')):
            bad.append((tid, 'scheduled محتاج وقت'))
        elif st == 'failed' and not r.get('blocker'):
            bad.append((tid, 'failed محتاج سبب'))
    return bad


def main():
    args = [a for a in sys.argv[1:]]
    day = datetime.now().strftime('%Y-%m-%d')
    if '--day' in args:
        i = args.index('--day')
        day = args[i + 1]
        del args[i:i + 2]
    if not args:
        print('لازم ملف JSON')
        return 2
    rows = json.load(open(args[0], encoding='utf-8'))
    bad = validate(rows)
    if bad:
        print('صفوف مرفوضة:')
        for t, why in bad:
            print(' -', t, why)
        return 1
    print('كتبت %d صف في %s → %s' % (len(rows), day, upsert(rows, day)))
    return 0


if __name__ == '__main__':
    sys.exit(main())
