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


AR_MONTH = {1: 'يناير', 2: 'فبراير', 3: 'مارس', 4: 'أبريل', 5: 'مايو', 6: 'يونيو',
            7: 'يوليو', 8: 'أغسطس', 9: 'سبتمبر', 10: 'أكتوبر', 11: 'نوفمبر', 12: 'ديسمبر'}
AR_D = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')


def demote_old_done(key, day):
    """قاعدة main: خانة اليوم تبقى «تم» بس لو تاريخ النشر = تاريخ الخانة (بتوقيت القاهرة).

    أي خانة اتعلمت «تم» بتاريخ نشر قديم (أو من غير تاريخ) بترجع «لم يتم» وسببها
    «نُشر قبل كده — <اليوم>». اللينك بيفضل على الخانة، والعدّاد ما بيكدبش على محمد.
    """
    try:
        _, cells = sb_request(
            f'task_cells?select=task_id,status,done_at&day=eq.{day}&status=eq.done', key=key)
    except Exception as e:
        print('demote skip:', type(e).__name__, e, file=sys.stderr)
        return 0
    demote = []
    for c in cells or []:
        d = c.get('done_at')
        if not d:
            demote.append((c['task_id'], 'نُشر قبل كده — التاريخ مش متسجل'))
            continue
        try:
            dt = datetime.datetime.fromisoformat(str(d).replace('Z', '+00:00')).astimezone(CAIRO)
        except Exception:
            demote.append((c['task_id'], 'نُشر قبل كده — التاريخ مش متسجل'))
            continue
        if dt.date().isoformat() != day:
            reason = 'نُشر قبل كده — ' + str(dt.day).translate(AR_D) + ' ' + AR_MONTH.get(dt.month, '')
            demote.append((c['task_id'], reason.strip()))
    ok = 0
    for tid, reason in demote:
        try:
            sb_request(
                f'task_cells?day=eq.{day}&task_id=eq.{urllib.parse.quote(tid, safe="")}',
                method='PATCH', body={'status': 'blocked', 'blocker': reason, 'done_at': None},
                key=key, prefer='return=minimal')
            ok += 1
            print('demoted:', tid[:34], reason)
        except Exception as e:
            print('demote fail:', tid[:34], type(e).__name__, e, file=sys.stderr)
    print('demoted-old-done:', ok)
    return ok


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
        if it.get('status') not in ('pending', 'scheduled') or it.get('url'):
            continue
        sm = slot_minutes(it.get('time'))
        if sm is None or now_min - sm < GRACE_MIN:
            continue
        old = str(it.get('reason') or '').strip()
        base = re.sub(r'^لم يتم\s*—\s*', '', old)
        plat = str(it.get('platform') or '')
        if 'فيسبوك' in plat and 'يوتيوب' not in plat:
            # خانة فيسبوك بس: إحنا مش بنقرا فيسبوك، و«مش مقروء» مش دليل إنها ما نزلتش.
            # فبنسيبها «مستنية تأكيد» لحد ما main يجيب الوقت واللينك من اللي نشر.
            it['reason'] = 'مستنية تأكيد النشر — محتاجين الوقت واللينك من اللي نشر'
            it['status'] = 'confirm'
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
                if r.get('date') != day or r.get('status') not in ('pending', 'scheduled'):
                    continue
                hit = flip.get((r.get('time'), str(r.get('title') or '')))
                if hit and hit[0] in ('blocked', 'confirm'):
                    r['status'] = hit[0]
                    if hit[1]:
                        r['reason'] = hit[1]
                    wrote += 1
            if wrote:
                json.dump(plan, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
                print('plan-updated:', wrote)
        except Exception as e:
            print('plan write skipped:', type(e).__name__, e, file=sys.stderr)
    print('expired-slots:', changed)
    demote_old_done(key, day)
    return 0


if __name__ == '__main__':
    sys.exit(main())
