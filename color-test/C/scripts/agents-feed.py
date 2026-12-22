#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يبني agents_feed.json — شات الوكلاء — من الشغل الحقيقي بس.
كل رسالة مربوطة بحدث في بيانات الأبلكيشن (content + matrix).
مفيش رسالة بتتكتب بالإيد ومفيش حوار متألّف: لو مفيش شغل، الشات بيقول كده.
"""
import json, os, re, sys, urllib.request, datetime, pathlib, hashlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SB = 'https://vfxuclytapxjgxgbnprp.supabase.co'
KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeHVjbHl0YXB4amd4Z2JucHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTc2MTksImV4cCI6MjExMjkzMzYxOX0.-SsH_4FMtJLxJyNelH_sb-aXKhT53pbk8PrWH3Ood5c'
CAIRO = datetime.timezone(datetime.timedelta(hours=2))

AGENTS = [
    dict(id='antigravity', name='Antigravity', color='#7FB2C9', url='https://antigravity.google',
         role='البناء التقني', can='بناء ومراجعة كود الأبلكيشن والشركة', scope='all',
         scope_label='كل بنود النهاردة على كل الصفحات'),
    dict(id='gemini', name='Gemini', color='#6E9BD6', url='https://gemini.google.com',
         role='الخطط والبحث', can='خطط يومية لكل صفحة وبحث قبل التنفيذ', scope='timed',
         scope_label='البنود اللي ليها ميعاد'),
    dict(id='claude', name='Claude', color='#D08A5A', url='https://claude.ai',
         role='المراجعة والكتابة', can='مراجعة النص وتصحيحه قبل النشر', scope='stopped',
         scope_label='البنود الواقفة اللي محتاجة قرار'),
    dict(id='chatgpt', name='ChatGPT', color='#35D0A5', url='https://chatgpt.com',
         role='البحث', can='بحث ومصادر لصفحات فيسبوك', scope='accs',
         scope_label='صفحات فيسبوك: الرواية الأخيرة + Datum', ids=['fb-story', 'fb-datum']),
    dict(id='qwen', name='Qwen', color='#8FBF6E', url='https://chat.qwen.ai',
         role='البحث', can='بحث ومصادر لصفحات يوتيوب وتيك توك', scope='accs',
         scope_label='صفحات يوتيوب وتيك توك',
         ids=['yt-lise', 'yt-horror', 'yt-datum', 'yt-athar', 'tt-pixelbrain12']),
    dict(id='manus', name='Manus', color='#C9A23F', url='https://manus.im',
         role='تنفيذ مهمة كاملة', can='تنفيذ مهمة كاملة لحد الفيديو', scope='manus',
         scope_label='مهام الفيديو اللي اسمها (مانوس)'),
    dict(id='genspark', name='Genspark', color='#B48FD6', url='https://genspark.ai',
         role='المستندات والسلايدات', can='مستندات وعروض للحلقات', scope='episodes',
         scope_label='مهام الحلقات (episode)'),
]
MANAGER = dict(id='manager', name='المدير', sub='بقلاوة', color='#E9B24C',
               role='مدير الشركة · بيفتح الدورة ويوزّع ويقفل')

# مندوب بلندر — عضو دايم في المجلس بيمثّل شغل بلندر
DELEGATE = dict(id='delegate', name='مندوب بلندر', color='#E9B24C', url='https://www.blender.org',
                role='مندوب بلندر', can='بيعرض عيّنات بلندر على المجلس وياخد الشغل اللي يتوافق عليه',
                scope='blender', scope_label='شغل بلندر')

def cut(t, n=46):
    t = str(t or '')
    return t if len(t) <= n else t[:n].rstrip() + '…'

def pl(n, one, few):
    if n == 1: return one
    if 2 <= n <= 10: return few
    return one

def sb_get(path):
    req = urllib.request.Request(SB + '/rest/v1/' + path, headers={'apikey': KEY, 'Authorization': 'Bearer ' + KEY})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.loads(r.read().decode('utf-8'))

def live_day(day):
    try:
        rows = sb_get('app_settings?select=key,value&key=eq.' + urllib.parse.quote('content:' + day))
        if rows:
            return (rows[0].get('value') or {}).get('items') or []
    except Exception as e:
        print('warn: live fetch failed for', day, e, file=sys.stderr)
    return []

def main():
    today = datetime.datetime.now(CAIRO).date()
    matrix = json.loads((ROOT / 'matrix.json').read_text(encoding='utf-8'))
    plan = json.loads((ROOT / 'content_plan.json').read_text(encoding='utf-8'))
    accounts = matrix.get('accounts') or []
    acc_name = {a['id']: a.get('name') or a['id'] for a in accounts}
    tasks = [dict(t, account=a['id']) for a in accounts for t in (a.get('tasks') or [])]
    published = matrix.get('published') or []

    days = [(today - datetime.timedelta(days=i)).isoformat() for i in range(4, -1, -1)]
    by_day = {}
    # ---- طلبات صرف النقاط (زرار «استغل النقاط») → دورة شغل في المكتب ----
    point_requests = []
    try:
        pr = [r for r in (sb_get('app_settings?select=key,value') or [])
              if str(r.get('key') or '').startswith('point_request:')]
    except Exception as e:
        print('warn: point requests', e, file=sys.stderr)
        pr = []
    try:
        flow_rows = sb_get('flow_public?select=alias,balance,read_at') or []
    except Exception:
        flow_rows = []
    bal_now = {str(r.get('alias')): r.get('balance') for r in flow_rows}

    def patch_req(key, value):
        """تحديث حالة الطلب — محتاج مفتاح الخدمة، ولو مش موجود بنسيبها زي ما هي."""
        k = os.environ.get('SUPABASE_SERVICE_KEY')
        if not k:
            return False
        try:
            body = json.dumps([{'key': key, 'value': value}]).encode()
            req = urllib.request.Request(SB + '/rest/v1/app_settings?on_conflict=key', data=body, method='POST',
                                         headers={'apikey': k, 'Authorization': 'Bearer ' + k,
                                                  'Content-Type': 'application/json',
                                                  'Prefer': 'resolution=merge-duplicates,return=minimal'})
            urllib.request.urlopen(req, timeout=20).read()
            return True
        except Exception as e:
            print('warn: patch point request failed', e, file=sys.stderr)
            return False

    for row in pr:
        key = str(row.get('key') or '')
        v = row.get('value') or {}
        acc = v.get('account') or key.replace('point_request:', '')
        pts = v.get('points')
        st = v.get('status') or 'requested'
        before = v.get('balance_before')
        now_bal = bal_now.get(acc)
        if st in ('requested', 'working') and before is not None and now_bal is not None and now_bal < before:
            v.update({'status': 'done', 'done_at': datetime.datetime.now(CAIRO).replace(microsecond=0).isoformat(),
                      'balance_after': now_bal,
                      'result_note': 'الرصيد نقص من %s لـ %s — الناتج نفسه مش متسجّل بلينك' % (before, now_bal)})
            patch_req(key, v)
            st = 'done'
        elif st == 'requested':
            v.update({'status': 'working', 'taken_at': datetime.datetime.now(CAIRO).replace(microsecond=0).isoformat()})
            patch_req(key, v)
            st = 'working'
        point_requests.append({'key': key, 'account': acc, 'points': pts, 'status': st,
                               'at': v.get('at'), 'balance_before': before,
                               'balance_after': v.get('balance_after')})

    for d in days:
        items = live_day(d)
        if not items:
            items = [x for x in plan if str(x.get('date') or '') == d]
        by_day[d] = items

    msgs = []
    n = [0]
    def add(day, agent, typ, hhmm, text, reply=None, src=None, reactions=None):
        n[0] += 1
        msgs.append({'id': 'm%03d' % n[0], 'agent': agent, 'type': typ,
                     'ts': day + 'T' + hhmm + ':00+02:00', 'text': text,
                     'reply_to': reply, 'src': src or [], 'reactions': reactions or []})
        return msgs[-1]

    def in_scope(a, it):
        k = a['scope']
        if k == 'timed': return bool(it.get('time'))
        if k == 'stopped': return bool(it.get('reason')) and it.get('status') != 'done'
        if k == 'accs':
            accs = it.get('accounts') or []
            if accs: return any(x in a['ids'] for x in accs)
            plat = str(it.get('platform') or '')
            return any((acc_name.get(i) or '').replace('«', '').replace('»', '') in plat for i in a['ids'])
        if k == 'manus': return 'مانوس' in str(it.get('title') or '')
        return True

    def scope_tasks(a):
        if a['scope'] == 'manus': return [t for t in tasks if 'مانوس' in str(t.get('title') or '')]
        if a['scope'] == 'episodes': return [t for t in tasks if str(t.get('type') or '') == 'episode']
        return []

    # ---- حلقة مندوب بلندر: عيّنة → مراجعة المجلس → شغل جديد → فيديو ----
    bl = lambda s: bool(re.search(r'بلندر|blender', str(s or ''), re.I))
    bl_samples = [p for p in published if bl(p.get('title')) and p.get('url')]
    bl_tasks = [t for t in tasks if bl(t.get('title'))]
    bl_open = [t for t in bl_tasks if not (t.get('done') or t.get('status') == 'done')]
    bl_loop = {'samples': len(bl_samples), 'videos': len(bl_samples),
               'open_work': len(bl_open), 'work_total': len(bl_tasks),
               'stage': ('مراجعة المجلس' if bl_samples else 'مستني أول عيّنة')}

    for d in days:
        items = by_day[d]
        if not items:
            add(d, 'manager', 'status', '08:00', 'مفيش بنود مسجّلة في الأبلكيشن على اليوم ده — مفيش دورة ومفيش رسايل.')
            continue
        pset = set()
        for i in items:
            for x in (i.get('accounts') or []): pset.add(str(x))
            if not i.get('accounts'): pset.add(str(i.get('platform') or '—'))
        pages = sorted(pset)
        sched = [i for i in items if i.get('status') == 'scheduled']
        stopped = [i for i in items if i.get('reason') and i.get('status') != 'done']
        done = [i for i in items if i.get('status') == 'done']
        pubs = [p for p in published if str(p.get('date') or '') == d]
        out_n = max(len(done), len(pubs))
        op = add(d, 'manager', 'opening', '08:00',
                 'دورة %s بدأت. %d بند على %d صفحة · %d مجدول، %d واقف، %d نزل. هوزّع على المستشارين على قد إمكانيات كل واحد.'
                 % (d, len(items), len(pages), len(sched), len(stopped), out_n))
        last_id = op

        assigned = []
        for a in AGENTS:
            its = [i for i in items if in_scope(a, i)]
            tk = scope_tasks(a)
            if a['scope'] in ('manus', 'episodes'):
                need = len([t for t in tk if not (t.get('done') or t.get('status') == 'done')])
                unit = pl(need, 'مهمة', 'مهام')
            else:
                need = len([i for i in its if i.get('status') != 'done'])
                unit = pl(need, 'بند', 'بنود')
            if not need:
                continue
            a_id = add(d, 'manager', 'assign', '08:0%d' % (1 + len(assigned)),
                       '%s، عندك %d %s في نطاقك (%s). ابدأ وسيبلي الناتج.' % (a['name'], need, unit, a['scope_label']),
                       reply=op['id'])
            assigned.append(a_id)
            first = its[0] if its else None
            if a['scope'] == 'stopped':
                why = {}
                for i in stopped: why[str(i.get('reason'))] = why.get(str(i.get('reason')), 0) + 1
                txt = 'عندي %d %s واقف: ' % (len(stopped), pl(len(stopped), 'بند', 'بنود')) + ' · '.join('%s (%d)' % (k, v) for k, v in why.items())
                add(d, a['id'], 'objection', '08:1%d' % (len(assigned)), txt, reply=a_id['id'],
                    src=[{'label': str(i.get('title') or ''), 'url': i.get('url') or ''} for i in stopped[:6]],
                    reactions=[{'e': '⚠️', 'n': len(stopped)}])
            elif a['scope'] in ('manus', 'episodes'):
                opent = [t for t in tk if not (t.get('done') or t.get('status') == 'done')]
                add(d, a['id'], 'report', '08:1%d' % (len(assigned)),
                    'عندي %d %s (%s): %s · لسه من غير ناتج متسجّل على الأبلكيشن.'
                    % (need, unit, a['scope_label'], cut(opent[0].get('title')) if opent else '—'),
                    reply=a_id['id'], src=[{'label': str(t.get('title') or ''), 'url': t.get('url') or ''} for t in opent[:6]])
            elif first:
                tt = str(first.get('title') or '')
                tm = (' الساعة ' + str(first.get('time'))) if first.get('time') else ''
                add(d, a['id'], 'report', '08:1%d' % (len(assigned)),
                    'شفت %d %s. أولهم: %s%s · %s.' % (need, unit, cut(tt), tm, cut(str(first.get('platform') or ''), 30)),
                    reply=a_id['id'], src=[{'label': tt, 'url': first.get('url') or ''}])
            else:
                add(d, a['id'], 'report', '08:1%d' % (len(assigned)),
                    'عندي %d %s، لسه من غير ناتج متسجّل.' % (need, unit),
                    reply=a_id['id'])

        # ---- مندوب بلندر: المدير بيسأله عمل إيه، والمندوب بيرد بالحقيقة من الداتا ----
        ask = add(d, 'manager', 'assign', '08:22',
                  'المندوب، عملت إيه في بلندر؟ اعرض العيّنات اللي عندك على المجلس عشان نراجعها.',
                  reply=op['id'])
        if bl_samples:
            s0 = bl_samples[0]
            add(d, 'delegate', 'report', '08:23',
                'عندي %d عيّنة بلندر معروضة. أحدثها: %s.' % (len(bl_samples), cut(s0.get('title'))),
                reply=ask['id'],
                src=[{'label': str(p.get('title') or ''), 'url': p.get('url')} for p in bl_samples[:6]],
                reactions=[{'e': '👀', 'n': len(bl_samples)}])
            add(d, 'manager', 'status', '08:24',
                'المجلس راجع العيّنات. شغل بلندر المطلوب حاليًا: %d مهمة.' % len(bl_open),
                reply=ask['id'])
        else:
            add(d, 'delegate', 'report', '08:23',
                'لسه مفيش عيّنة بلندر واحدة في الأبلكيشن — مش هعرض حاجة مش موجودة. محتاج أول مشهد/فيديو يتعمل على جهاز، وأجيب لينكه هنا.',
                reply=ask['id'])
            add(d, 'manager', 'status', '08:24',
                'تمام. أول عيّنة بلندر تتعمل على جهاز تتحط هنا بلينكها، والمجلس يراجعها ويحدد الشغل اللي بعدها.',
                reply=ask['id'])

        # طلبات صرف النقاط: المدير بيوزّعها على المكتب
        for i, rq in enumerate(point_requests[:3]):
            hh = '09:%02d' % (30 + i * 2)
            if rq['status'] == 'requested':
                add(d, 'manager', 'assign', hh,
                    'طلب صرف %s نقطة من حساب %s. المكتب، خدوا أنسب شغل ممكن بالـ%s نقطة دي وارجعوا بالنتيجة.' %
                    (rq['points'], rq['account'], rq['points']),
                    src=[], reactions=[{'e': '💳', 'n': 1}])
            elif rq['status'] == 'working':
                add(d, 'manager', 'status', hh,
                    'صرف %s نقطة من %s شغال عليه في المكتب — لسه من غير نتيجة مسجّلة.' %
                    (rq['points'], rq['account']))
            else:
                add(d, 'manager', 'executed', hh,
                    'صرف %s نقطة من %s خلص. الرصيد بقى %s.' % (rq['points'], rq['account'], rq.get('balance_after')),
                    reactions=[{'e': '✅', 'n': 1}])

        if stopped:
            add(d, 'manager', 'answer', '08:30',                'الوقوف ده مش شغل ناقص — %d %s مستني قرار محمد نفسه: %s. مش هعدّي حاجة من غير قراره.'
                % (len(stopped), pl(len(stopped), 'بند', 'بنود'), str(stopped[0].get('reason') or '')),
                reply=assigned[0]['id'] if assigned else op['id'],
                src=[{'label': str(i.get('title') or ''), 'url': i.get('url') or ''} for i in stopped[:6]])

        is_past = d < today.isoformat()
        if is_past:
            dec = add(d, 'manager', 'decision', '21:00',
                      'القرار: نمشي على الـ%d المجدول، والـ%d الواقف يتأجل لحد قرار محمد. اللي نزل النهاردة %d.'
                      % (len(sched), len(stopped), out_n), reply=last_id,
                      reactions=[{'e': '✅', 'n': out_n}] if out_n else [])
            if pubs or done:
                p = (pubs or done)[0]
                add(d, 'manager', 'executed', '21:05',
                    'اللي اتنفّذ: %s · %s.' % (str(p.get('title') or ''), str(p.get('platform') or '')),
                    reply=dec['id'], src=[{'label': str(p.get('title') or ''), 'url': p.get('url') or ''}],
                    reactions=[{'e': '✅', 'n': max(len(pubs), len(done))}])
            else:
                add(d, 'manager', 'executed', '21:05',
                    'اللي اتنفّذ النهاردة: صفر — مفيش حاجة اتنشرت فعلاً على أي صفحة.', reply=dec['id'])
        else:
            add(d, 'manager', 'status', '08:35',
                'الدورة شغالة. %d بند مجدول لحد آخر اليوم و%s. هرجع أقفلها بالقرار واللي اتنفّذ بعد ما الشغل يبان في الأبلكيشن.'
                % (len(sched), ('%d واقف على قرارك' % len(stopped)) if stopped else 'مفيش حاجة واقفة'),
                reply=last_id)

    # ---- دورة «مراجعة خطة» — من نص المجلس المسجّل زي ما هو، مفيش رسالة مضافة ----
    council = None
    try:
        cj = json.loads((ROOT / 'council_transcript.json').read_text(encoding='utf-8'))
    except Exception as e:
        print('warn: no council transcript', e, file=sys.stderr)
        cj = None
    if cj:
        spk = {
            'محمد فايز': ('owner', 'محمد فايز', 'صاحب الشغل', '#C9A23F'),
            'المساعد': ('assistant', 'المساعد', 'منسّق المجلس', '#9FB3BD'),
            'Gemini': ('gemini', 'Gemini', 'الخطط والبحث', '#6E9BD6'),
            'ChatGPT': ('chatgpt', 'ChatGPT', 'بحث فيسبوك', '#35D0A5'),
            'Qwen': ('qwen', 'Qwen', 'بحث يوتيوب وتيك توك', '#8FBF6E'),
        }
        idmap = {}
        cm = []
        for m in (cj.get('messages') or []):
            aid, nm, role, col = spk.get(m.get('speaker'), ('assistant', m.get('speaker') or '—', '', '#9FB3BD'))
            mid = 'c-' + str(m.get('id') or len(cm) + 1)
            idmap[str(m.get('id'))] = mid
            cm.append({'id': mid, 'agent': aid, 'speaker': nm, 'role': role, 'color': col,
                       'type': 'plan_review', 'ts': m.get('at'), 'text': m.get('text') or '',
                       'reply_to': idmap.get(str(m.get('reply_to'))) if m.get('reply_to') else None,
                       'src': [], 'reactions': [], 'cycle': 'plan_review'})
        msgs = msgs + cm
        council = {
            'label': 'دورة مراجعة خطة — مش دورة نشر',
            'session': cj.get('session'), 'date': cj.get('date'), 'timezone': cj.get('timezone'),
            'note': cj.get('note'),
            'not_consulted': cj.get('not_consulted') or [],
            'message_ids': [x['id'] for x in cm],
            'speakers': sorted({x['speaker'] for x in cm}),
            'source': 'council_transcript.json',
        }

    # بصمة الشغل الحقيقي: لو مفيش تغيير، الفيد بيفضل زي ما هو وبيقول كده بصراحة
    try:
        prev = json.loads((ROOT / 'agents_feed.json').read_text(encoding='utf-8'))
    except Exception:
        prev = None
    fp_src = json.dumps({'d': {d: by_day[d] for d in days},
                         'p': [(p.get('date'), p.get('title'), p.get('url')) for p in published],
                         'bl': bl_loop, 'pr': [(p['account'], p['status'], p['points']) for p in point_requests],
                         'c': [(m.get('id'), m.get('at'), m.get('text')) for m in ((cj or {}).get('messages') or [])]},
                        ensure_ascii=False, sort_keys=True)
    fingerprint = hashlib.sha1(fp_src.encode('utf-8')).hexdigest()[:16]
    changed = not (prev and prev.get('cycle', {}).get('fingerprint') == fingerprint)
    if prev and not changed:
        msgs = prev.get('messages') or []

    now = datetime.datetime.now(CAIRO).replace(microsecond=0)
    feed = {
        'generated_at': now.isoformat(),
        'day': today.isoformat(),
        'cycle': {'state': 'idle', 'interval_minutes': 20,
                  'last_at': now.isoformat(),
                  'next_due': (now + datetime.timedelta(minutes=20)).isoformat(),
                  'fingerprint': fingerprint, 'changed': changed,
                  'note': ('فيه شغل جديد اتقرا في الدورة دي' if changed else 'مفيش شغل جديد في الدورة دي')},
        'manager': MANAGER,
        'agents': [{k: a[k] for k in ('id', 'name', 'role', 'can', 'color', 'url')} for a in AGENTS] +
                  [{k: DELEGATE[k] for k in ('id', 'name', 'role', 'can', 'color', 'url')}] +
                  [{'id': 'owner', 'name': 'محمد فايز', 'role': 'صاحب الشغل', 'can': 'بيطلب ويوافق',
                    'color': '#C9A23F', 'url': ''},
                   {'id': 'assistant', 'name': 'المساعد', 'role': 'منسّق المجلس', 'can': 'بيوزّع الأسئلة ويجمع الردود',
                    'color': '#9FB3BD', 'url': ''}],
        'blender': bl_loop,
        'council': council,
        'point_requests': point_requests,
        'messages': msgs,
        'source': 'content:' + today.isoformat() + ' + matrix.json (published)',
    }
    msgs.sort(key=lambda m: (m['ts'], m['id']))
    out = ROOT / 'agents_feed.json'
    out.write_text(json.dumps(feed, ensure_ascii=False, indent=1), encoding='utf-8')
    print('wrote', out, len(msgs), 'messages')

if __name__ == '__main__':
    import urllib.parse
    main()
