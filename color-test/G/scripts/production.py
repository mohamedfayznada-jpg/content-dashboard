#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""قسم «الإنتاج اليومي» في matrix.json — ٣–٥ مخرجات أصلية في اليوم.

القاعدة اللي محمد حددها: ٣–٥ مخرجات أصلية في اليوم، وكل مخرج ينزل على كل منصاته،
والترتيب: الأطفال ← الرعب ← Datum ← أثر باقي.

مصدر البنود (بالأولوية، ومفيش أي عنوان مكتوب بالإيد):
  1) خطة اليوم نفسها (content_plan.json) — لو فيه بنود متسجّلة للتاريخ ده.
  2) لو مفيش، من قائمة الشغل المستنية في matrix.json (مهام pending/scheduled)
     بنفس ترتيب الأولوية — وبيتكتب صريح إنها من الطابور مش من خطة متعتمدة.

الحالة بتتحسب من الداتا: لينك منشور = تم · scheduled = مجدول · غير كده = لسه.
"""
import json, sys, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
MATRIX = ROOT / 'matrix.json'
PLAN = ROOT / 'content_plan.json'
CAIRO = datetime.timezone(datetime.timedelta(hours=2))

MAX_PER_DAY = 5
MIN_PER_DAY = 3

# الترتيب: الأطفال ← الرعب ← Datum ← أثر باقي
KINDS = [
    ('kids', 'ريل أطفال', ['yt-lise', 'tt-pixelbrain12']),
    ('horror', 'فيديو رعب', ['fb-story', 'yt-horror']),
    ('datum', 'حلقة Datum', ['fb-datum', 'yt-datum']),
    ('athar', 'أثر باقي', ['yt-athar']),
]
KIND_OF_ACC = {acc: k for k, _lbl, accs in KINDS for acc in accs}
KIND_LABEL = {k: lbl for k, lbl, _ in KINDS}
ORDER = [k for k, _l, _a in KINDS]

STATUS_LABEL = {'done': 'تم', 'scheduled': 'مجدول', 'pending': 'لسه', 'failed': 'فشل'}


def norm(t):
    return ''.join(str(t or '').split())


def main():
    m = json.loads(MATRIX.read_text(encoding='utf-8'))
    try:
        plan = json.loads(PLAN.read_text(encoding='utf-8'))
    except Exception:
        plan = []
    if isinstance(plan, dict):
        plan = plan.get('items') or []
    published = m.get('published') or []
    accs = m.get('accounts') or []
    acc_by_id = {a['id']: a for a in accs}
    today = datetime.date.fromisoformat(m.get('date') or datetime.date.today().isoformat())

    pub_by_title = {}
    for p in published:
        pub_by_title[norm(p.get('title'))] = p

    def platforms_for(acc_ids):
        out = []
        for i in acc_ids:
            a = acc_by_id.get(i)
            if a:
                out.append('%s · %s' % (a.get('platform') or '', a.get('name') or i))
        return out

    def make_item(idx, title, kind, acc_ids, status, url, source, note=None, day=''):
        return {
            'n': idx,
            'id': 'prod-%s-%d' % (day, idx),
            'title': title,
            'kind': kind,
            'kind_label': KIND_LABEL[kind],
            'platforms': platforms_for(acc_ids),
            'accounts': acc_ids,
            'status': status,
            'status_label': STATUS_LABEL.get(status, status),
            'url': url,
            'source': source,
            'note': note,
        }

    def build(day):
        """بنجهّز مرشّحين لكل نوع بالترتيب، وبعدين بناخد بالتناوب لحد ٥ — عشان اليوم يبقى متنوّع."""
        rows = [i for i in plan if str(i.get('date') or '') == day]
        used = set()
        buckets = {k: [] for k in ORDER}

        def kind_of_plan(it):
            acc_ids = [x for x in (it.get('accounts') or []) if x in acc_by_id]
            k = next((KIND_OF_ACC[a] for a in acc_ids if a in KIND_OF_ACC), None)
            if k:
                return k, acc_ids
            plat = str(it.get('platform') or '')
            k = ('kids' if 'Lise' in plat else 'horror' if 'رعب' in plat
                 else 'datum' if 'Datum' in plat else 'athar' if 'أثر' in plat else 'datum')
            return k, [a for a in KIND_OF_ACC if KIND_OF_ACC[a] == k]

        source = 'plan' if rows else 'queue'
        if rows:
            for it in rows:
                k, acc_ids = kind_of_plan(it)
                key = norm(it.get('title'))
                if key in used:
                    continue
                used.add(key)
                url = it.get('url') or (pub_by_title.get(key) or {}).get('url')
                st = 'done' if url else (it.get('status') if it.get('status') in STATUS_LABEL else 'pending')
                buckets[k].append((it.get('title'), acc_ids, st, url))
        else:
            for k in ORDER:
                for a_id in [x for x in KIND_OF_ACC if KIND_OF_ACC[x] == k]:
                    a = acc_by_id.get(a_id) or {}
                    for t in (a.get('tasks') or []):
                        key = norm(t.get('title'))
                        url = t.get('url') or t.get('link')
                        if t.get('done') or t.get('status') == 'done' or url or key in used:
                            continue  # اللي نزل خلاص مش إنتاج جاي
                        used.add(key)
                        st = 'scheduled' if t.get('status') == 'scheduled' else 'pending'
                        buckets[k].append((t.get('title'), [a_id], st, None))

        items, i = [], 0
        while len(items) < MAX_PER_DAY and any(buckets[k] for k in ORDER):
            k = ORDER[i % len(ORDER)]
            i += 1
            if buckets[k]:
                title, acc_ids, st, url = buckets[k].pop(0)
                items.append(make_item(len(items) + 1, title, k, acc_ids, st, url, source, day=day))
        return items

    days = [today.isoformat(), (today + datetime.timedelta(days=1)).isoformat()]
    out = {
        'rule': '٣–٥ مخرجات أصلية في اليوم · كل مخرج ينزل على كل منصاته · الترتيب: الأطفال ← الرعب ← Datum ← أثر باقي',
        'order': ORDER,
        'kind_labels': KIND_LABEL,
        'how_to_read': ('كل بند فيه: العنوان، النوع (kind + kind_label)، المنصات اللي بينزل عليها (platforms)، '
                        'والحالة (status + status_label) و لينكه لو نزل. '
                        'source=plan يعني البند جاي من خطة اليوم نفسها، source=queue يعني من طابور الشغل المستني. '
                        'الحالة بتتحسب من الداتا: لينك = تم، scheduled = مجدول، غير كده = لسه. مفيش عنوان مكتوب بالإيد.'),
        'generated_at': datetime.datetime.now(CAIRO).replace(microsecond=0).isoformat(),
        'days': [],
    }
    for d in days:
        items = build(d)
        out['days'].append({
            'date': d,
            'count': len(items),
            'enough': len(items) >= MIN_PER_DAY,
            'note': None if items else 'مفيش بنود متسجّلة للتاريخ ده — لا في الخطة ولا في طابور الشغل.',
            'items': items,
        })
    m['production'] = out
    MATRIX.write_text(json.dumps(m, ensure_ascii=False, indent=2), encoding='utf-8')
    for dd in out['days']:
        print('production', dd['date'], dd['count'], 'بنود', '·', dd['note'] or '')
        for it in dd['items']:
            print('  %d) %s [%s] %s · %s' % (it['n'], it['title'], it['kind_label'],
                                             ' / '.join(it['platforms']), it['status_label']))


if __name__ == '__main__':
    main()
