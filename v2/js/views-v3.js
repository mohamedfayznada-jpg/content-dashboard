/* ==========================================================================
   views-v3.js — عيّنة تصميم «إيه اللي محتاج قرارك دلوقتي؟»
   صفحتين بس: الرئيسية والمهام. بتشتغل بس لما اللينك يكون فيه ?v3
   (index.html?v3#/home) فالتصميم الحالي بيفضل زي ما هو للمقارنة.
   نفس الداتا ونفس شيتات التفاصيل — مفيش أي مصدر أرقام جديد.
   ========================================================================== */
(function (global) {
  'use strict';
  const CD = global.CD, u = CD.u, S = CD.S;
  const ui = CD.ui;
  const V3 = {};

  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const mins = t => { try { const v = u.tmin(t); return isFinite(v) ? v : null; } catch (e) { return null; } };
  /* الوقت بننسّقه بنفسنا: النص الجاهز من الداتا بيتقلب في السياق العربي */
  function fmtTime(t) {
    const m = mins(t);
    if (m == null) return '';
    const h = Math.floor(m / 60) % 24, mm = m % 60;
    const h12 = h % 12 || 12;
    return '<bdi dir="ltr">' + h12 + ':' + String(mm).padStart(2, '0') + '</bdi> ' + (h < 12 ? 'ص' : 'م');
  }

  /* البند اللي لسه مش مربوط بمهمة في المصفوفة بيفتح شيت معلومات بسيط
     (قراية بس، مفيش أي كتابة) بدل ما الزرار يبقى ميت */
  function openAttr(it) {
    const t = CD.taskForItem(it);
    const key = t ? t.id : CD.itemKey(it);
    if (!t) CD.registerItem(key, it);
    return ' data-task="' + u.esc(key) + '"';
  }

  function itemSheet(it) {
    const st = CD.statusMeta(it.status || 'pending');
    const row = (k, v) => '<div class="kv"><span>' + u.esc(k) + '</span><b>' + v + '</b></div>';
    ui.sheet({
      title: it.title || '',
      body:
        (it.platform ? row('المنصة', u.esc(it.platform)) : '') +
        row('الوقت', fmtTime(CD.itemTime(it)) || u.esc(CD.timeOrState(it) || '—')) +
        row('الحالة', u.esc(st.label)) +
        (it.reason ? row('السبب', u.esc(it.reason)) : '') +
        '<p class="hint" style="margin-top:12px">البند ده لسه مش مربوط بمهمة في المصفوفة، فمفيش شيت مهمة يفتح. أول ما يتربط، «افتح» و«تم» بيشتغلوا عليه.</p>'
    });
  }

  /* «قرار» = بند متعطّل أو موقوف ومحتاج حد يقرر — مش أي بند مجدول */
  function needsDecision(it) {
    const st = it.status || 'pending';
    const why = String(it.reason || it.blocker || '');
    return st === 'failed' || st === 'blocked' || /قرار|موقوف|محتاج|مستني/.test(why);
  }

  function decCard(it) {
    const why = String(it.reason || it.blocker || '').trim() || 'مستني قرارك';
    const meta = [CD.timeOrState(it), it.platform].filter(Boolean).join(' · ');
    const t = CD.taskForItem(it);
    const oa = openAttr(it);
    /* «تم» بيفتح نفس الشيت والحالة «تم» مختارة — والكتابة في الداتا لسه محتاجة
       دوسة «حفظ الحالة» جوه الشيت، مفيش كتابة من الزرار نفسه */
    const quick = t ? '<button type="button" class="ghost" data-done-task="' + u.esc(t.id) + '">تم</button>' : '';
    return '<article class="d3">' +
      '<b>' + u.esc(it.title || '') + '</b>' +
      (t ? '' : '<span class="Dno" title="شغل جديد مش له صف في المصفوفة">خارج المصفوفة</span>') +
      '<span class="why">' + u.esc(why) + '</span>' +
      (meta ? '<span class="meta">' + u.esc(meta) + '</span>' : '') +
      '<span class="acts"><button type="button" class="pri"' + oa + '>افتح</button>' + quick + '</span>' +
      '</article>';
  }

  function runRow(it) {
    const m = mins(it.time);
    const when = m == null ? (it.time || '—') : (m < nowMin() ? 'فات ميعاده ' + it.time : it.time);
    return '<button class="r3" type="button"' + openAttr(it) + '>' +
      '<span class="tm">' + (fmtTime(CD.itemTime(it)) || u.esc(CD.timeOrState(it) || '—')) + '</span>' +
      '<span class="tx"><b>' + u.esc(it.title || '') + '</b><small>' + u.esc(it.platform || '') +
      (m != null && m < nowMin() ? ' · لسه ما اتسجلش تنفيذ' : '') + '</small></span>' +
      '</button>';
  }

  function doneRow(it) {
    return '<button class="r3 done" type="button"' + openAttr(it) + '>' +
      '<span class="tm">' + (fmtTime(CD.itemTime(it)) || u.esc(CD.timeOrState(it) || '—')) + '</span>' +
      '<span class="tx"><b>' + u.esc(it.title || '') + '</b><small>' + u.esc(it.platform || '') + '</small></span>' +
      '<span class="tick">✓</span></button>';
  }

  function renderPage(page, title, sub) {
    const st = CD.dayStats();
    const items = st.items || [];
    const dec = items.filter(needsDecision).slice(0, 3);
    const running = items.filter(x => x.status === 'scheduled' || x.status === 'in_progress')
      .sort((a, b) => (mins(a.time) || 9999) - (mins(b.time) || 9999));
    const done = items.filter(x => x.status === 'done');
    const idle = items.filter(x => x.status !== 'done' && x.status !== 'scheduled' && x.status !== 'in_progress' && !needsDecision(x));

    page.innerHTML = '<div class="wrap v3">' +
      '<div class="v3h"><h2>' + u.esc(title) + '</h2><span class="sub">' + u.esc(sub) + '</span></div>' +

      '<section class="sec3"><h3>محتاج قرارك' + (dec.length ? ' <i class="n">' + u.ar(dec.length) + '</i>' : '') + '</h3>' +
      (dec.length ? dec.map(decCard).join('')
        : '<div class="empty3">مفيش حاجة مستنية قرارك دلوقتي — كل حاجة ماشية.</div>') +
      '</section>' +

      '<section class="sec3"><h3>بيتنفّذ دلوقتي <i class="n">' + u.ar(running.length) + '</i></h3>' +
      (running.length ? running.map(runRow).join('') : '<div class="empty3">مفيش حاجة مجدولة بعد كده النهاردة.</div>') +
      '</section>' +

      (idle.length ? '<section class="sec3"><h3>مستني دوره <i class="n">' + u.ar(idle.length) + '</i></h3>' +
        idle.map(runRow).join('') + '</section>' : '') +

      '<details class="sec3 fold"><summary>اتعمل النهاردة <i class="n">' + u.ar(done.length) + '</i></summary>' +
      (done.length ? done.map(doneRow).join('') : '<div class="empty3">لسه مفيش حاجة خلصت النهاردة.</div>') +
      '</details>' +

      '<p class="v3f">كل سطر بيفتح نفس شيت التفاصيل بتاع اللوحة — نفس الداتا، نفس الحفظ.</p>' +
      '</div>';
  }

  V3.home = function (page) {
    const st = CD.dayStats();
    const all = (st.items || []).filter(needsDecision).length;
    const shown = Math.min(3, all);
    return renderPage(page, 'النهاردة',
      shown ? u.ar(shown) + ' حاجة محتاجة قرارك' + (all > shown ? ' من ' + u.ar(all) : '') : 'مفيش حاجة محتاجة قرارك');
  };

  V3.tasks = function (page) {
    return renderPage(page, 'المهام', 'قرارك الأول، وبعدين اللي ماشي');
  };

  /* بند مش مربوط: شيت معلومات قراية بس */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-v3item]');
    if (!b) return;
    const i = Number(b.getAttribute('data-v3item'));
    const it = (CD.dayStats().items || [])[i];
    if (!it) return;
    e.preventDefault(); e.stopPropagation();
    itemSheet(it);
  }, true);

  /* زرار «تم» السريع: بيفتح شيت المهمة والحالة «تم» مختارة مقدمًا */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-done-task]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (CD.taskSheet) CD.taskSheet(b.getAttribute('data-done-task'), 'done');
  }, true);

  /* بنستخدم العيّنة بس لما ?v3 يبقى في اللينك */
  if (/[?&]v3\b/.test(location.search)) {
    CD.views.home = V3.home;
    CD.views.tasks = V3.tasks;
    CD.v3 = V3;
  }
})(window);
