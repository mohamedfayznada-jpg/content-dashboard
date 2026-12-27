#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يحوّل أي خانة «خطة» عدّى وقتها في خطة اليوم لحالة نهائية واضحة.

القاعدة: بعد ما الوقت يعدّي، الخانة لازم تبقى تم / لم يتم بسبب / واقف — مينفعش تفضل «خطة».
السكربت بيبصّ على content_plan.json لليوم الحالي (توقيت القاهرة) وبيحوّل أي pending
وقته عدّى بأكتر من 30 دقيقة ومالوش لينك لـ blocked بسبب «لم يتم — الميعاد عدّى».
الخانات اللي ليها سبب خاص بيفضل زي ما هو مع إضافة بادئة «لم يتم — ».
"""
import datetime
import json
import os
import re
import sys

CAIRO = datetime.timezone(datetime.timedelta(hours=2))
AR = {'٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9'}
GRACE_MIN = 30


def ar2en(s):
    return ''.join(AR.get(ch, ch) for ch in str(s or ''))


def slot_minutes(t):
    """«٩:٣٠م» → 570. بيرجّع None لو الخانة مش وقت."""
    m = re.match(r'^\s*([0-9٠-٩]{1,2})\s*[:.]\s*([0-9٠-٩]{2})\s*([صم]?)', ar2en(t))
    if not m:
        return None
    h, mi, sfx = int(m.group(1)), int(m.group(2)), m.group(3)
    if sfx == 'م' and h < 12:
        h += 12
    if sfx == 'ص' and h == 12:
        h = 0
    return h * 60 + mi


def main():
    path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'content_plan.json')
    if not os.path.exists(path):
        print('expire: no content_plan.json')
        return 0
    plan = json.load(open(path, encoding='utf-8'))
    now = datetime.datetime.now(CAIRO)
    today = now.date().isoformat()
    now_min = now.hour * 60 + now.minute
    changed = 0
    for r in plan:
        if r.get('date') != today:
            continue
        if r.get('status') != 'pending':
            continue
        if r.get('url') or r.get('at'):
            continue
        sm = slot_minutes(r.get('time'))
        if sm is None or now_min - sm < GRACE_MIN:
            continue
        old = str(r.get('reason') or '').strip()
        base = re.sub(r'^لم يتم\s*—\s*', '', old)
        r['reason'] = 'لم يتم — الميعاد عدّى' + (' · ' + base if base and base != 'الخطة' else '')
        r['status'] = 'blocked'
        changed += 1
        print('expired:', r.get('time'), str(r.get('title'))[:45])
    if changed:
        json.dump(plan, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('expired-slots:', changed)
    return 0


if __name__ == '__main__':
    sys.exit(main())
