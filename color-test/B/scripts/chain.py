#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""chain.json — سلسلة واحدة مربوطة: قرار المجلس → الخطة → الهدف → المهمة → النتيجة.

كل صف في السلسلة بيبدأ من مهمة حقيقية في matrix.json، وبيتطلّع منها لفوق للخطة والقرار،
ولتحت للنتيجة (لينك النشر + المشاهدات). كل رابط ليه معرّف (id) — مش خمس حاجات منفصلة.

القواعد:
  - مفيش رقم أو عنوان مكتوب بالإيد. أي حقل مش موجود في الداتا بيتكتب "مش متاح".
  - القرارات بتتقرا من agents_feed.json (رسايل المدير من نوع decision/executed + دورة المجلس).
  - الخطة من content_plan.json (نفس اليوم).
  - الهدف من matrix.json targets حسب نوع المهمة.
  - النتيجة من matrix.published + metrics.json (المشاهدات).
"""
import json, sys, datetime, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
CAIRO = datetime.timezone(datetime.timedelta(hours=2))
NA = 'مش متاح'


def load(name, default):
    try:
        return json.loads((ROOT / name).read_text(encoding='utf-8'))
    except Exception:
        return default


def norm(t):
    return ''.join(str(t or '').split())


def main():
    matrix = load('matrix.json', {})
    plan = load('content_plan.json', [])
    feed = load('agents_feed.json', {})
    metrics = load('metrics.json', {})
    if isinstance(plan, dict):
        plan = plan.get('items') or []

    published = matrix.get('published') or []
    targets = matrix.get('targets') or {}
    m_items = (metrics.get('items') or {})

    # قرارات المجلس والمدير: من الفيد، مربوطة باليوم
    decisions = []
    for m in (feed.get('messages') or []):
        if m.get('type') in ('decision', 'executed') or m.get('cycle') == 'plan_review':
            decisions.append(m)
    council = feed.get('council') or {}
    last_council = None
    if council.get('message_ids'):
        ids = council['message_ids']
        last_council = {'id': ids[-1], 'text': next((x.get('text') for x in (feed.get('messages') or [])
                                                      if x.get('id') == ids[-1]), NA),
                        'at': next((x.get('ts') for x in (feed.get('messages') or [])
                                    if x.get('id') == ids[-1]), NA),
                        'label': council.get('label')}

    pub_by_title = {norm(p.get('title')): p for p in published}
    plan_by_title = {norm(i.get('title')): i for i in plan}

    def find_plan(title):
        k = norm(title)
        if not k:
            return None
        if k in plan_by_title:
            return plan_by_title[k]
        for pk, pv in plan_by_title.items():
            if k and (k in pk or pk in k):
                return pv
        return None

    rows = []
    for acc in (matrix.get('accounts') or []):
        for t in (acc.get('tasks') or []):
            tid = t.get('id') or t.get('content_id')
            key = norm(t.get('title'))
            p = pub_by_title.get(key)
            pl = find_plan(t.get('title'))
            mid = (t.get('content_id') or tid or '')
            met = m_items.get(mid) or {}
            day = (p or {}).get('date') or (pl or {}).get('date') or matrix.get('date')
            same_day = [d for d in decisions
                        if str(d.get('ts') or '')[:10] == str(day) and d.get('type') == 'decision']
            dec = same_day[-1] if same_day else None
            ttype = t.get('type') or ''
            rows.append({
                'id': 'ch-' + str(tid),
                'decision': ({'id': dec['id'], 'text': (dec.get('text') or '')[:180], 'at': dec.get('at') or dec.get('ts'),
                              'label': dec.get('label') or 'قرار الدورة'} if dec else {'id': NA, 'text': NA, 'at': NA}),
                'plan': ({'id': 'plan-' + str(pl.get('date')) + '-' + key[:12], 'day': pl.get('date'),
                          'title': pl.get('title'), 'time': pl.get('time'), 'platform': pl.get('platform')} if pl
                         else {'id': NA, 'day': day, 'title': NA}),
                'goal': ({'metric': 'مشاهدات', 'target': targets.get(ttype), 'type': ttype} if targets.get(ttype)
                         else {'metric': NA, 'target': NA, 'type': ttype}),
                'task': {'id': tid, 'title': t.get('title'), 'status': t.get('status') or ('done' if t.get('done') else 'pending'),
                         'type': ttype, 'account': acc.get('id'), 'account_name': acc.get('name'),
                         'platform': acc.get('platform'), 'url': t.get('url') or t.get('link')},
                'result': ({'url': (p or {}).get('url') or t.get('url'), 'published_at': (p or {}).get('date'),
                            'views': met.get('views'), 'title': (p or {}).get('title') or t.get('title')}
                           if ((p or {}).get('url') or t.get('url') or met.get('views') is not None)
                           else {'url': NA, 'published_at': NA, 'views': NA}),
            })

    now = datetime.datetime.now(CAIRO).replace(microsecond=0).isoformat()
    out = {
        'generated_at': now,
        'how_to_read': ('كل صف = مهمة حقيقية من matrix.json، مربوطة بمعرّفات: '
                        'decision (القرار اللي جابها) → plan (بند الخطة) → goal (الهدف الرقمي) → '
                        'task (المهمة) → result (النتيجة ولينكها ومشاهداتها). '
                        'أي حقل مش موجود في الداتا مكتوب فيه "مش متاح" — مفيش رقم مخترع.'),
        'counts': {
            'rows': len(rows),
            'with_plan': len([r for r in rows if r['plan']['id'] != NA]),
            'with_result': len([r for r in rows if r['result']['url'] != NA]),
            'with_views': len([r for r in rows if r['result'].get('views') is not None]),
        },
        'council': ({'id': last_council['id'], 'label': last_council.get('label'), 'at': last_council.get('at'),
                     'not_consulted': len(council.get('not_consulted') or [])} if last_council else None),
        'sources': ['matrix.json', 'content_plan.json', 'agents_feed.json', 'metrics.json'],
        'rows': rows,
    }
    (ROOT / 'chain.json').write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding='utf-8')
    print('chain.json:', out['counts'], '| council:', bool(last_council))


if __name__ == '__main__':
    main()
