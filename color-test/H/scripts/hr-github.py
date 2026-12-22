#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""مكتب HR — بيلف على GitHub ويدوّر على مشاريع مفتوحة تخدم المحتوى.

بيقرا GitHub search API الحقيقي (مفيش بيانات مكتوبة بالإيد):
  - كل دورة بيسأل سؤال مختلف (بيلف على أكتر من موضوع) ويرتّب بالنجوم.
  - بيسيب المشاريع المفتوحة اللي لسه بتتحرك (اتحدّثت آخر ٤٥ يوم) واللي ليها وصف.
  - بيدوّر اسم المشروع في داتا الأبلكيشن (خطة المحتوى/المصفوفة/شات الوكلاء) عشان
    يقول بصراحة: اتضاف ولا لأ. لو مش موجود في الداتا يبقى «لسه ما اتضافش».
  - بيكتب hr_feed.json (آخر مسح + المرشّحين + سجل المسحات).
مفيش مشروع بيتقال عنه «اتضاف» غير لما يكون فعلًا مذكور في داتا الأبليكيشن.
"""
import json, os, sys, datetime, pathlib, urllib.request, urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAIRO = datetime.timezone(datetime.timedelta(hours=2))
OUT = ROOT / 'hr_feed.json'
UA = {'User-Agent': 'content-dashboard-hr/1.0', 'Accept': 'application/vnd.github+json'}

# المواضيع اللي بيلف عليها — كل دورة بتاخد واحد
QUERIES = [
    ('blender addon', 'إضافات بلندر — تحسين شكل المحتوى'),
    ('video automation', 'أتمتة المونتاج والفيديو'),
    ('arabic text to speech', 'صوت عربي للمحتوى'),
    ('ffmpeg tool', 'أدوات معالجة فيديو'),
    ('subtitle generator', 'ترجمة وتوقيت الحوار'),
    ('content generation', 'توليد محتوى'),
]

KEEP_DAYS = 45          # المشروع لازم يكون اتحرّك خلال المدة دي
MIN_STARS = 40          # أقل من كده مش بنعرضه
MAX_KEEP = 40           # أقصى عدد مرشّحين محفوظين


def gh(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.loads(r.read().decode('utf-8'))


def repo_text():
    """كل نص داتا الأبليكيشن — عشان نعرف المشروع اتضاف ولا لأ."""
    chunks = []
    for name in ('content_plan.json', 'content_today.json', 'matrix.json',
                 'agents_feed.json', 'deliveries/index.json'):
        p = ROOT / name
        if p.exists():
            chunks.append(p.read_text(encoding='utf-8', errors='ignore'))
    return '\n'.join(chunks)


def main():
    now = datetime.datetime.now(CAIRO).replace(microsecond=0)
    prev = {}
    if OUT.exists():
        try:
            prev = json.loads(OUT.read_text(encoding='utf-8'))
        except Exception:
            prev = {}

    scan_no = int(prev.get('scans_total') or 0) + 1
    q, why = QUERIES[(scan_no - 1) % len(QUERIES)]
    since = (now.date() - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    url = ('https://api.github.com/search/repositories?q=' +
           urllib.parse.quote(q + ' pushed:>' + since + ' fork:false archived:false') +
           '&sort=stars&order=desc&per_page=20')

    err = None
    found = []
    try:
        data = gh(url)
        for r in (data.get('items') or []):
            stars = int(r.get('stargazers_count') or 0)
            if stars < MIN_STARS:
                continue
            desc = (r.get('description') or '').strip()
            if not desc:
                continue
            lic = ((r.get('license') or {}) or {}).get('spdx_id') or '—'
            found.append({
                'full_name': r.get('full_name'),
                'url': r.get('html_url'),
                'stars': stars,
                'lang': r.get('language') or '—',
                'license': lic,
                'desc': desc[:220],
                'pushed': (r.get('pushed_at') or '')[:10],
                'found_at': now.isoformat(),
                'found_by': q,
            })
    except Exception as e:
        err = str(e)
        print('warn: github search failed:', e, file=sys.stderr)

    text = repo_text().lower()

    def added_state(c):
        fn = str(c.get('full_name') or '').lower()
        u = str(c.get('url') or '').lower()
        hit = (fn and fn in text) or (u and u in text)
        return (True, 'مذكور في داتا الأبليكيشن') if hit else (False, None)

    # دمج مع اللي قبله من غير تكرار
    keep = {}
    for c in (prev.get('candidates') or []):
        keep[str(c.get('full_name'))] = c
    new_n = 0
    for c in found:
        key = str(c['full_name'])
        if key in keep:
            old = keep[key]
            c['found_at'] = old.get('found_at') or c['found_at']
            c['found_by'] = old.get('found_by') or c['found_by']
        else:
            new_n += 1
        ok, where = added_state(c)
        c['added'] = ok
        c['added_where'] = where
        keep[key] = c

    cands = sorted(keep.values(), key=lambda c: (not c.get('added'), -int(c.get('stars') or 0)))
    cands = cands[:MAX_KEEP]

    feed = {
        'generated_at': now.isoformat(),
        'scan_no': scan_no,
        'scans_total': scan_no,
        'query': {'q': q, 'why': why, 'since': since, 'url': url},
        'found_now': len(found),
        'found_new': new_n,
        'error': err,
        'candidates': cands,
        'last': cands[0] if cands else None,
        'added_count': len([c for c in cands if c.get('added')]),
        'note': ('آخر مسح جاب %d مشروع (%d جديد). اللي اتضاف فعلًا: %d.'
                 % (len(found), new_n, len([c for c in cands if c.get('added')])) if not err
                 else 'المسح فشل: ' + err),
        'source': 'GitHub search API',
    }
    OUT.write_text(json.dumps(feed, ensure_ascii=False, indent=1), encoding='utf-8')
    print('wrote', OUT, '| scan', scan_no, '| q:', q, '| found', len(found), '| new', new_n,
          '| added', feed['added_count'], '| err', err)


if __name__ == '__main__':
    main()
