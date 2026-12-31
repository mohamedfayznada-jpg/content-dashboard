#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يقفل أي خانة «خطة» عدّى وقتها في لوحة اليوم على Supabase.

القاعدة اللي طلبها main: بعد ما الوقت يعدّي، الخانة لازم تبقى تم / لم يتم بسبب / واقف.
مينفعش تفضل «خطة».

بيشتغل على اللوحة نفسها (app_settings[key=content:<today>]) بعد sync، مش على
content_plan.json، عشان ما يلمسش خانة اتسجلت «تم» من لينك منشور.
"""
import datetime
import json
import os
import re
import sys
import urllib.parse

from common import cairo_today, get_service_key, sb_request

CAIRO = datetime.timezone(datetime.timedelta(hours=2))
AR = {'٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9'}
GRACE_MIN = 30


def ar2en(s):
    return ''.join(AR.get(ch, ch) for ch in str(s or ''))


def slot_minutes(t):
    m = re.match(r'^\s*([0-9٠-٩]{1,2})\s*[:.]\s*([0-9٠-٩]{2})\s*([صم]?)', ar2en(t))
    if not m:
        return None
    h, mi, sfx = int(m.group(1)), int(m.group(2)), m.group(3)
    if sfx == 'م' and h < 12:
        h += 12
    if sfx == 'ص' and h == 12:
        h = 0
    return h * 60 + mi


CAUSES = (
    ('القصة لسه ما اتحددتش', 'مفيش قصة جديدة من المصدر'),
    ('المحتوى لسه ما اتحددش', 'مفيش محتوى متجدول من المصدر'),
    ('الحلقة مش متحددة', 'مفيش حلقة جديدة من المصدر'),
)


def cause_of(base):
    """السبب الحقيقي واضح: مفيش محتوى من المصدر، مش «مشكلة»."""
    for needle, text in CAUSES:
        if needle in base:
            return text
    return 'مفيش محتوى من المصدر'


def main():
    key = get_service_key()
    if not key:
        print('expire: skipped (no key)')
        return 0
    day = cairo_today()
    now = datetime.datetime.now(CAIRO)
    now_min = now.hour * 60 + now.minute
    q = 'app_settings?select=value&key=eq.' + urllib.parse.quote('content:' + day, safe='')
    rows = sb_request(q, key=key)[1] or []
    if not rows:
        print('expire: no board for', day)
        return 0
    val = rows[0].get('value') or {}
    items = val.get('items') or []
    changed = 0
    for it in items:
        if (it.get('group') or 'plan') == 'backfill':
            continue
        if it.get('status') != 'pending' or it.get('url'):
            continue
        sm = slot_minutes(it.get('time'))
        if sm is None or now_min - sm < GRACE_MIN:
            continue
        old = str(it.get('reason') or '').strip()
        base = re.sub(r'^لم يتم\s*—\s*', '', old)
        plat = str(it.get('platform') or '')
        if 'فيسبوك' in plat and 'يوتيوب' not in plat:
            # خانة فيسبوك بس — إحنا مش بنقرا فيسبوك، فمش صح نقول «مفيش محتوى»
            it['reason'] = 'لم يتم — مستنية تأكيد النشر (فيسبوك مش مقروء)'
        else:
            it['reason'] = 'لم يتم — ' + cause_of(base)
        it['status'] = 'blocked'
        changed += 1
        print('expired:', it.get('time'), str(it.get('title'))[:45])
    if changed:
        val['items'] = items
        val['updated_at'] = now.isoformat()
        sb_request('app_settings', method='POST', key=key,
                   body=[{'key': 'content:' + day, 'value': val}],
                   prefer='resolution=merge-duplicates,return=minimal')
        # نكتب الحالة راجعة للخطة كمان، عشان sync ما يرجّعهاش «خطة» في الدورة الجاية
        try:
            path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'content_plan.json')
            plan = json.load(open(path, encoding='utf-8'))
            flip = {(i.get('time'), str(i.get('title') or '')): (i.get('status'), i.get('reason')) for i in items}
            wrote = 0
            for r in plan:
                if r.get('date') != day or r.get('status') != 'pending':
                    continue
                hit = flip.get((r.get('time'), str(r.get('title') or '')))
                if hit and hit[0] == 'blocked':
                    r['status'] = 'blocked'
                    if hit[1]:
                        r['reason'] = hit[1]
                    wrote += 1
            if wrote:
                json.dump(plan, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                print('plan-updated:', wrote)
        except Exception as e:
            print('plan write skipped:', type(e).__name__, e, file=sys.stderr)
    print('expired-slots:', changed)
    return 0


if __name__ == '__main__':
    sys.exit(main())
