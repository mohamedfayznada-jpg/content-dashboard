/* ==========================================================================
   views.js — صفحات النسخة ٢
   ========================================================================== */
(function (global) {
  'use strict';
  const CD = global.CD, u = CD.u, S = CD.S;
  const ui = CD.ui;
  const V = {};

  const STATUS_LBL = { done: 'تم', scheduled: 'مجدول', failed: 'واقف', blocked: 'واقف', pending: 'مستني', canceled: 'ملغي', in_progress: 'قيد الإنتاج' };
  const STATUS_COL = { done: '#2E7D5B', scheduled: '#6B4E0C', failed: '#A32A1C', blocked: '#A32A1C', pending: '#4A3F2C', canceled: '#4A3F2C', in_progress: '#6B4E0C' };

  function srcWarn() {
    const bad = [];
    if (S.sources.cells === 'err') bad.push('حالة المهام مش محمّلة — الحالات المعروضة من آخر نسخة محفوظة');
    if (S.sources.flow === 'err') bad.push('أرصدة Flow مش محمّلة دلوقتي');
    if (S.sources.content === 'err') bad.push('بنود محتوى النهاردة مش محمّلة');
    if (S.sources.matrix === 'err') bad.push('ملف المصفوفة مش محمّل');
    if (!bad.length) return '';
    return '<div class="errwarn">' + bad.map(u.esc).join(' · ') + '</div>';
  }

  function viewsLine(vv) {
    if (!vv || vv.views == null) return { txt: '', meta: 'مفيش قراءة — الرقم مش متاح', ok: false };
    return { txt: u.ar(vv.views) + ' مشاهدة', meta: (vv.frozen ? 'قراءة متوقفة · آخر قراءة ' : 'آخر قراءة ') + u.hm(vv.fetched_at) + ' · ' + u.age(vv.fetched_at), ok: true };
  }

  function flowRows(n) {
    const f = S.flow || { accounts: [] };
    const accs = f.accounts || [];
    if (!accs.length) return '<div class="card"><div class="empty">مفيش أرصدة مقروءة لسه</div></div>';
    const rows = accs.slice(0, n || accs.length).map(a => {
      const nm = u.alias(a.email);
      const mins = u.mins(a.reading_at);
      let note = '', cls = '';
      if (a.balance == null) { note = 'مش متاح — محتاج قراءة'; cls = 'zero'; }
      else if (a.stale) { note = 'قراءة قديمة · ' + u.age(a.reading_at); cls = 'zero'; }
      else if (!Number(a.balance)) { note = 'مستني تجديد'; cls = 'zero'; }
      else if (mins != null && mins > CD.CFG.flowStaleMin) { note = 'اتقرأت ' + u.age(a.reading_at); }
      const rn = (S.renewals || {})[nm];
      let renew = 'مش معروف';
      if (rn && rn.renews_at) {
        const ms = new Date(u.iso(rn.renews_at)).getTime() - Date.now();
        if (!isNaN(ms)) {
          const h = Math.floor(ms / 3600000);
          renew = (h < 1 ? 'بعد أقل من ساعة' : h < 24 ? 'بعد ' + u.ar(h) + ' ساعة' : h < 48 ? 'بكرة' : 'بعد ' + u.ar(Math.round(h / 24)) + ' يوم') + ' · ' + u.hm(rn.renews_at);
        }
      } else if (rn && rn.note) renew = rn.note;
      return '<div class="frow"><span class="e"><b>' + u.esc(nm) + '</b>' +
        (note ? '<em class="' + cls + '">' + u.esc(note) + '</em>' : '') +
        '<small>التجديد: ' + u.esc(renew) + '</small></span>' +
        '<span class="b">' + (a.balance == null ? '<span class="muted">—</span>' : u.ar(a.balance)) + '</span></div>';
    }).join('');
    const more = accs.length > (n || accs.length) ? '<div class="frow"><span class="e"><b>و' + u.ar(accs.length - n) + ' حسابات تانية</b></span><span class="b">…</span></div>' : '';
    return '<div class="card"><div class="flow">' + rows + more + '</div>' +
      '<div class="total"><span>آخر رصيد معروف' + (f.last_read_at ? ' · قراءة ' + u.dhm(f.last_read_at) + ' · ' + u.age(f.last_read_at) : '') + '</span><b>' + u.ar(f.total) + '</b></div></div>';
  }

  /* ======================= الرئيسية ======================= */
  V.home = function (page) {
    const st = CD.dayStats();
    const pubs = CD.publishedToday();
    const items = [];
    CD.allTasks().forEach(t => { const vv = CD.viewsFor(t); if (vv && vv.views != null) items.push({ t, vv }); });
    items.sort((a, b) => b.vv.views - a.vv.views);

    const waiting = st.items.length
      ? st.items.filter(x => x.status !== 'done' && x.status !== 'canceled').sort((a, b) => u.tmin(a.time) - u.tmin(b.time)).slice(0, 4)
        .map(x => {
          const bad = x.status === 'failed' || x.status === 'blocked';
          const t = CD.taskForItem(x);
          return ui.row({
            title: x.title || '',
            sub: (x.time || '') + ' · ' + (x.platform || '') + (x.reason ? ' · ' + x.reason : ''),
            status: bad ? 'failed' : (x.status || 'pending'),
            color: bad ? '#A32A1C' : STATUS_COL[x.status] || '#4A3F2C',
            attrs: t ? ' data-task="' + u.esc(t.id) + '"' : ' data-content="' + u.esc(x.url || '') + '"'
          });
        }).join('')
      : CD.allTasks().filter(t => CD.realState(t).k !== 'done').slice(0, 4)
        .map(t => ui.row({ title: t.title, sub: CD.realState(t).sub, status: CD.realState(t).k, attrs: ' data-task="' + u.esc(t.id) + '"' })).join('');

    page.innerHTML = '<div class="wrap">' +
      ui.hero({
        loading: !S.cellsReady && !S.cellsErr,
        pct: st.pct, done: st.done, total: st.activeN, unit: st.items.length ? 'مهمة' : 'خانة',
        prev: S.prevContent || (S.matrix && S.matrix.prev) || null,
        counts: { done: st.done, scheduled: st.sch, bad: st.bad, pending: st.pending },
        foot: ((st.bfN ? '+' + u.ar(st.bfN) + ' باكفيل · ' : '') +
               (st.src === 'content' && S.contentMeta && S.contentMeta.updated_at ? 'آخر قراءة للمحتوى ' + u.hm(S.contentMeta.updated_at) : '')).replace(/ · $/, '')
      }) +
      srcWarn() +
      ui.section('أعلى مشاهدات', items.length + ' عنصر', { href: '#/content', text: 'كل المحتوى' }) +
      '<div class="feed">' + (items.slice(0, 2).map(({ t, vv }) => ui.postCard({
        account: t.account.name, platform: t.account.platform, title: t.title,
        thumb: u.ytThumb(t.url, vv && vv.video_id), viewsTxt: u.ar(vv.views) + ' مشاهدة',
        meta: viewsLine(vv).meta, metaOk: true, url: t.url || (vv && vv.url), taskHref: '#/tasks'
      })).join('') || '<div class="card"><div class="empty">مفيش مشاهدات مسجلة لسه</div></div>') + '</div>' +
      '<a class="card door" href="./company.html"><span class="dic">▤</span><span class="dtx"><b>مقر الشركة</b><small>الأقسام · الموظفين · المستشارين — شاشة لايف</small></span><span class="dgo">›</span></a>' +
      ui.section('مهام مستنية', '', { href: '#/tasks', text: 'كل المهام' }) +
      '<div class="card tight">' + (waiting || '<div class="empty">كل حاجة النهاردة خلصت</div>') + '</div>' +
      ui.section('أرصدة Flow', '', { href: '#/balances', text: 'التفاصيل' }) +
      flowRows(3) +
      ui.section('نزل النهاردة', pubs.length + ' لينك') +
      '<div class="card tight">' + (pubs.length ? pubs.slice(0, 6).map(p =>
        '<a class="row" href="' + u.esc(u.safeUrl(p.url)) + '" target="_blank" rel="noopener"><span class="dot" style="background:#2E7D5B"></span>' +
        '<span class="tx"><b>' + u.esc(p.title) + '</b><small>' + u.esc(p.platform || '') + '</small></span><span class="go">↗</span></a>').join('')
        : '<div class="empty">مفيش نشر النهاردة</div>') + '</div>' +
      '</div>';
  };

  /* ======================= المحتوى ======================= */
  V.content = function (page) {
    const items = [];
    CD.allTasks().forEach(t => {
      const vv = CD.viewsFor(t);
      if (vv || t.url) items.push({ t, vv, account: t.account });
    });
    items.sort((a, b) => ((b.vv && b.vv.views) || -1) - ((a.vv && a.vv.views) || -1));
    const plats = ['الكل'].concat([...new Set(items.map(x => String(x.account.platform || '').split('·')[0].trim()).filter(Boolean))]);
    const pubs = CD.publishedToday();

    page.innerHTML = '<div class="wrap">' +
      '<div class="ptitle"><h2>المحتوى</h2><span class="sub">' + u.ar(items.length) + ' بند محتوى · ' + u.ar(pubs.length) + ' نازل النهاردة</span></div>' +
      '<div class="search"><span aria-hidden="true">⌕</span><input id="cSearch" type="search" placeholder="دوّر بعنوان أو حساب" aria-label="بحث في المحتوى"></div>' +
      '<div class="chips" id="cChips">' + plats.map((p, i) => '<button class="chip" type="button" data-plat="' + u.esc(p) + '" aria-pressed="' + (i === 0) + '">' + u.esc(p) + '</button>').join('') + '</div>' +
      '<div class="feed" id="cFeed"></div>' +
      ui.section('نزل النهاردة', u.ar(pubs.length) + ' لينك') +
      '<div class="card tight">' + (pubs.length ? pubs.map(p =>
        '<a class="row" href="' + u.esc(u.safeUrl(p.url)) + '" target="_blank" rel="noopener"><span class="dot" style="background:#2E7D5B"></span>' +
        '<span class="tx"><b>' + u.esc(p.title) + '</b><small>' + u.esc(p.platform || '') + '</small></span><span class="go">↗</span></a>').join('')
        : '<div class="empty">مفيش نشر النهاردة — اللينكات بتظهر هنا أول ما تتنشر</div>') + '</div>' +
      '</div>';

    const feed = page.querySelector('#cFeed');
    let plat = 'الكل', q = '';
    function draw() {
      const list = items.filter(({ t, account }) => {
        const p = String(account.platform || '').split('·')[0].trim();
        if (plat !== 'الكل' && p !== plat) return false;
        if (q && (String(t.title) + ' ' + String(account.name)).toLowerCase().indexOf(q) < 0) return false;
        return true;
      });
      feed.innerHTML = list.length ? list.map(({ t, vv, account }) => {
        const v = viewsLine(vv);
        return ui.postCard({
          account: account.name, platform: account.platform, title: t.title,
          thumb: u.ytThumb(t.url, vv && vv.video_id), viewsTxt: v.txt,
          meta: v.meta, metaOk: v.ok, url: t.url || (vv && vv.url), taskHref: '#/tasks'
        });
      }).join('') : '<div class="card"><div class="empty">مفيش عناصر بالفلتر ده</div></div>';
    }
    draw();
    page.querySelectorAll('[data-plat]').forEach(b => b.addEventListener('click', () => {
      plat = b.getAttribute('data-plat');
      page.querySelectorAll('[data-plat]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
      draw();
    }));
    page.querySelector('#cSearch').addEventListener('input', e => { q = e.target.value.trim().toLowerCase(); draw(); });
  };

  /* ======================= المهام ======================= */
  V.tasks = function (page) {
    const st = CD.dayStats();
    const items = st.items.slice().sort((a, b) => u.tmin(a.time) - u.tmin(b.time));
    let body = '';

    if (items.length) {
      const groups = {};
      items.forEach(it => {
        const g = String(it.platform || '—').split('·')[0].trim();
        (groups[g] = groups[g] || []).push(it);
      });
      body = Object.keys(groups).map(g =>
        ui.section(g, u.ar(groups[g].length) + ' مهمة') +
        '<div class="card tight">' + groups[g].map(it => {
          const s = it.status || 'pending';
          const t = CD.taskForItem(it);
          return ui.row({
            title: it.title || '',
            sub: (it.time || '') + ' · ' + (STATUS_LBL[s] || '') + (it.method ? ' · ' + it.method : '') + (it.reason ? ' · ' + it.reason : ''),
            status: s,
            attrs: (t ? ' data-task="' + u.esc(t.id) + '"' : ' data-content="' + u.esc(it.url || '') + '"')
          });
        }).join('') + '</div>').join('');
    } else if (!S.cellsReady && !S.cellsErr) {
      body = ui.skels(3);
    } else {
      body = (S.matrix.accounts || []).map(a => {
        const tasks = a.tasks || [];
        const d = tasks.filter(t => CD.realState(t).k === 'done').length;
        const p = tasks.length ? Math.round(d / tasks.length * 100) : 0;
        return '<div class="card acc"><div class="ah">' + ui.ring(p, p + '%') +
          '<div class="t"><b>' + u.esc(a.name) + '</b><span>' + u.esc(a.platform) + ' · نسبة التحقيق</span></div>' +
          '<span class="cnt" dir="ltr">' + u.ar(d) + '/' + u.ar(tasks.length) + '</span></div>' +
          tasks.map(t => ui.row({ title: t.title, sub: CD.realState(t).sub, status: CD.realState(t).k, attrs: ' data-task="' + u.esc(t.id) + '"' })).join('') +
          '</div>';
      }).join('');
    }

    page.innerHTML = '<div class="wrap">' +
      ui.hero({
        label: items.length ? 'شغل النهاردة' : 'خانات المهام',
        pct: st.pct, done: st.done, total: st.activeN, unit: items.length ? 'مهمة' : 'خانة',
        counts: { done: st.done, scheduled: st.sch, bad: st.bad, pending: st.pending },
        foot: (st.canceled ? u.ar(st.canceled) + ' بند ملغي مش داخل في النسبة' : '')
      }) +
      srcWarn() +
      body +
      (st.backfill && st.backfill.length ? ui.section('باكفيل', u.ar(st.backfill.length) + ' بند نزل زيادة — مش داخل في رقم خطة اليوم') +
        '<div class="card tight">' + st.backfill.map(x => ui.row({
          title: (x.title || '').replace(/^نزل برّه الخطة — /, ''),
          sub: (x.time || '') + ' · ' + (x.platform || '') + (x.url ? ' · تم' : ''),
          status: 'done', color: '#2E7D5B',
          attrs: ' data-content="' + u.esc(x.url || '') + '"'
        })).join('') + '</div>' : '') +
      '<p class="hint">دوس على أي بند عشان تشوف تفاصيله وتعدّل حالته. أي حاجة ملهاش دليل مش بتتحسب «تم».</p></div>';
  };

  /* ======================= الحسابات ======================= */
  V.accounts = function (page) {
    const accounts = (S.matrix && S.matrix.accounts) || [];
    const st = CD.dayStats();
    /* بنكارت نفس البنود اللي الهيرو بيحسبها (بنود النهاردة) — كل بند بنربطه بمهمته وحسابها،
       فأي بند ليه حساب، ومجموع الكروت لازم يساوي رقم الهيرو بالظبط. */
    const items = (st.items || []).filter(x => x.status !== 'canceled');
    /* مطابقة البند بحسابه: منصة البند بتيجي «الموقع · اسم الحساب»، فبنقارن الجزئين
       بعد تنظيف الاسم (حروف عربية موحّدة، «» و@، مسافات) — مش indexOf خام. */
    const norm = s2 => String(s2 || '')
      .replace(/[\u0640\u064B-\u0652]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/[«»@]/g, '')
      .replace(/\s+/g, ' ').trim().toLowerCase();
    /* ربط البند بحسابه بدالة واحدة بس: نفس taskForItem اللي بيستخدمها الهيرو وشيت الحالة.
       قبل كده كان فيه ربط تاني (تشابه أسماء) فالبند كان ممكن يتحسب في حسابين،
       أو يتعدّل في حساب ويتحسب في حساب تاني — وعدّاد الهيرو يتضخم. */
    const byAcc = new Map();
    const loose = [];
    items.forEach(it => {
      const acc = CD.accountOfItem(it, accounts);
      if (!acc) { loose.push(it); return; }
      if (!byAcc.has(acc.id)) byAcc.set(acc.id, []);
      byAcc.get(acc.id).push(it);
    });
    const card = (name, platform, list, tasks) => {
      const n = list.length;
      const done = list.filter(x => x.status === 'done').length;
      const p = n ? Math.round(done / n * 100) : 0;
      const vs = (tasks || []).map(t => CD.viewsFor(t)).filter(v => v && v.views != null);
      const totalViews = vs.reduce((s2, v) => s2 + Number(v.views || 0), 0);
      const lastTs = vs.reduce((m, v) => {
        const t = new Date(u.iso(v.fetched_at)).getTime();
        return isFinite(t) && t > m ? t : m;
      }, 0);
      const last = lastTs ? new Date(lastTs).toISOString() : null;
      return '<div class="card acc"><div class="ah">' + ui.ring(p, p + '%') +
        '<div class="t"><b>' + u.esc(name) + '</b><span>' + u.esc(platform) + ' · ' + u.ar(n) + ' مهمة النهاردة</span></div>' +
        '<span class="cnt" dir="ltr">' + u.ar(done) + '/' + u.ar(n) + '</span></div>' +
        '<div class="kv"><span>مشاهدات الحساب</span><b>' + (totalViews ? u.ar(totalViews) + ' · ' + u.age(last) : 'مش متاح') + '</b></div>' +
        '<div class="kv"><span>حالة البنود</span><b>' + u.ar(done) + ' تم · ' + u.ar(Math.max(0, n - done)) + ' لسه</b></div>' +
        '</div>';
    };
    const cards = accounts.map(a => card(a.name, a.platform, byAcc.get(a.id) || [], a.tasks || []));
    if (loose.length) cards.push(card('بنود من غير حساب', 'مش مربوطة بحساب في المصفوفة', loose, []));
    const sum = cards.length ? items.length : 0;

    page.innerHTML = '<div class="wrap">' +
      '<div class="ptitle"><h2>الحسابات</h2><span class="sub">' + u.ar(accounts.length) + ' حساب · ' + u.ar(sum) + ' مهمة النهاردة</span></div>' +
      ui.hero({ loading: !S.cellsReady && !S.cellsErr, label: 'شغل النهاردة', pct: st.pct, done: st.done, total: st.activeN, unit: items.length ? 'مهمة' : 'خانة', counts: { done: st.done, scheduled: st.sch, bad: st.bad, pending: st.pending } }) +
      srcWarn() +
      cards.join('') + '</div>';
  };

  /* ======================= الأرصدة ======================= */
  V.balances = function (page) {
    const f = S.flow || { accounts: [], total: 0 };
    const mins = u.mins(f.updated_at);
    const stale = mins == null || mins > CD.CFG.flowStaleMin;
    const names = (f.accounts || []).map(a => u.alias(a.email));
    const twin = names.indexOf('mohamedfayeznada') >= 0 && names.indexOf('mohamedfayznada') >= 0;
    const lastKnown = (f.accounts || []).reduce((s, a) => s + Number(a.balance || 0), 0);
    const lastAt = (f.accounts || []).map(a => a.reading_at).filter(Boolean).sort().pop();

    page.innerHTML = '<div class="wrap">' +
      '<div class="ptitle"><h2>الأرصدة</h2><button class="btn sm ghost" id="bRefresh" type="button">اقرأ آخر قراءة مسجّلة</button></div>' +
      '<p class="hint" id="bNote">الزرار ده بيعيد قراءة <b>آخر قراءة مسجّلة</b> من الداتا. قراءة Flow نفسها مش بتشتغل من المتصفح — بتتحصل أوتوماتيك كل ٣ ساعات من وكيل الأرصدة، وآخر قراءة بتظهر تحت.</p>' +
      '<section class="hero"><div class="top"><span>آخر رصيد معروف</span><b>' + (lastAt ? u.age(lastAt) : 'مفيش قراءة') + '</b></div>' +
      '<div class="big"><b>' + u.ar(f.total) + '</b><span>' + (lastAt ? 'كريدت · قراءة ' + u.dhm(lastAt) : 'كريدت') + '</span></div>' +
      '<div class="prevline">' + (f.read_today ? u.ar(f.read_today) + ' من ' + u.ar(f.rows_total || 0) + ' حساب اتقرأ النهاردة' : 'مفيش قراءة النهاردة — الرقم فوق آخر رصيد معروف، مش صفر') + '</div>' +
      (stale ? '<div class="flowwarn">الرقم ده مش لايف — آخر قراءة مسجلة ' + u.dhm(lastAt || f.updated_at) + ' (' + u.age(lastAt || f.updated_at) + '). القراءة الجديدة بتحصل أوتوماتيك كل ٣ ساعات؛ الزرار بيقرا آخر قراءة مسجّلة بس.</div>' : '') +
      (S.flowErr ? '<div class="errwarn">مش قادر أقرأ الأرصدة دلوقتي</div>' : '') +
      '</section>' +
      flowRows() +
      '<p class="hint">' + u.esc((f.accounts || []).length
        ? 'إجمالي ' + u.ar((f.accounts || []).reduce((s2, a) => s2 + Number(a.balance || 0), 0)) + ' كريدت · ' +
          u.ar((f.accounts || []).filter(a => !a.stale && a.reading_at).length) + ' من ' + u.ar((f.accounts || []).length) + ' حساب مقروء النهاردة'
        : 'مفيش حسابات مسجّلة لسه') + '</p>' +
      (twin ? '<p class="hint">فيه حسابين أسماءهم قريبة: <bdi class="ltr">mohamedfayeznada</bdi> (بحرف e) و<bdi class="ltr">mohamedfayznada</bdi> (من غير e) — دول حسابين مختلفين مش تكرار.</p>' : '') +
      '</div>';

    const b = page.querySelector('#bRefresh');
    b.addEventListener('click', async () => {
      if (b.disabled) return;
      b.disabled = true; b.textContent = 'جاري القراءة…';
      const note = page.querySelector('#bNote');
      if (note) note.innerHTML = '<span class="spin" aria-hidden="true"></span> بقرا آخر قراءة مسجّلة من الداتا…';
      try {
        await CD.loadFlow();
        const accs = (S.flow && S.flow.accounts) || [];
        const readAt = (S.flow && S.flow.updated_at) || null;
        const nToday = (S.flow && S.flow.read_today) || 0;
        if (S.flowErr || !accs.length) {
          if (note) note.innerHTML = '<b style="color:#A32A1C">الحساب مش مقروء</b> — مفيش صف أرصدة متسجّل دلوقتي. القراءة الجديدة بتحصل أوتوماتيك كل ٣ ساعات.';
        } else if (!nToday) {
          if (note) note.innerHTML = '<b style="color:#7E5E10">محتاج قراءة جديدة</b> — آخر قراءة مسجّلة ' +
            (readAt ? u.dhm(readAt) + ' (' + u.age(readAt) + ')' : 'غير معروفة') +
            '، ومفيش قراءة النهاردة. اللي فوق آخر رصيد معروف، مش رصيد لايف.';
        } else {
          if (note) note.innerHTML = '<b style="color:#1F5C46">اتقرأ</b> — آخر قراءة مسجّلة ' +
            (readAt ? u.dhm(readAt) + ' (' + u.age(readAt) + ')' : '—') + ' · ' + u.ar(nToday) + ' من ' + u.ar(accs.length) + ' حساب.';
        }
        await CD.router.render('balances');
      } catch (e) {
        if (note) note.innerHTML = '<b style="color:#A32A1C">مش قادر أقرا</b> — جرّب تاني بعد شوية.';
        b.disabled = false; b.textContent = 'اقرأ آخر قراءة مسجّلة';
      }
    });
  };

  /* ======================= شيت المهمة ======================= */
  function taskSheet(id, preset) {
    const t = CD.allTasks().find(x => x.id === id) || CD.itemOfId(id);
    if (!t) return;
    const c = CD.cellOf(t) || {};
    const r = CD.realState(t);
    const shot = (S.shots || {})[id];
    const kv = [
      ['الحالة', u.esc(r.label)],
      ['التفاصيل', u.esc(r.sub)],
      c.scheduled_at || c.scheduled_label ? ['ميعاد النشر', u.esc((c.scheduled_label || '') + ' ' + (c.scheduled_at ? u.hm(c.scheduled_at) : ''))] : null,
      c.done_at ? ['اتنشرت', u.esc(u.hm(c.done_at) + ' · ' + u.age(c.done_at))] : null,
      c.blocker ? ['سبب الوقفة', u.esc(c.blocker)] : null,
      c.updated_at ? ['آخر تحديث للحالة', u.esc(u.hm(c.updated_at) + ' · ' + u.age(c.updated_at))] : null
    ].filter(Boolean).map(([k, v]) => '<div class="kv"><span>' + u.esc(k) + '</span><b>' + v + '</b></div>').join('');

    ui.sheet({
      title: t.title,
      body: '<div class="sub" style="font-size:10.5px;color:var(--ink-2);margin-bottom:6px">' + u.esc(t.account ? t.account.name + ' · ' + t.account.platform : '') +
        (t.auto ? ' · <span style="color:#7E5E10">صف مولّد آليًا من بند محتوى</span>' : '') + '</div>' +
        kv +
        (c.url || t.url ? '<a class="btn ghost wide" style="margin-top:10px" href="' + u.esc(u.safeUrl(c.url || t.url)) + '" target="_blank" rel="noopener">افتح المحتوى ↗</a>' : '') +
        (shot ? '<img src="' + u.esc(shot) + '" alt="صورة من الأكونت" style="width:100%;border-radius:14px;margin-top:10px;border:1px solid var(--line)">' : '') +
        '<div class="sec" style="margin-top:16px"><h3>تعديل الحالة</h3></div>' +
        '<div class="seg" id="stSeg">' +
        ['pending', 'scheduled', 'done', 'blocked'].map(k => '<button type="button" data-st="' + k + '" aria-pressed="' + ((preset || c.status || 'pending') === k) + '">' + STATUS_LBL[k] + '</button>').join('') +
        '</div>' +
        '<label class="field"><span>ميعاد النشر (زي ٧:٣٠ م)</span><input id="stTime" value="' + u.esc(c.scheduled_label || '') + '" placeholder="٧:٣٠ م"></label>' +
        '<label class="field"><span>لينك المحتوى</span><input id="stUrl" dir="ltr" value="' + u.esc(c.url || t.url || '') + '" placeholder="https://..."></label>' +
        '<label class="field"><span>سبب الوقفة (لو واقفة)</span><input id="stBlock" value="' + u.esc(c.blocker || '') + '" placeholder="مثال: محتاج كريدت"></label>' +
        '<button class="btn gold wide" id="stSave" style="margin-top:12px">حفظ الحالة</button>' +
        '<p class="hint">الحفظ بيتكتب في قاعدة البيانات فورًا وبيبان في كل الصفحات.</p>',
      onMount(body, close) {
        let st = preset || c.status || 'pending';
        body.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', () => {
          st = b.getAttribute('data-st');
          body.querySelectorAll('[data-st]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        }));
        body.querySelector('#stSave').addEventListener('click', async ev => {
          const btn = ev.currentTarget;
          btn.disabled = true; btn.textContent = 'بيحفظ…';
          const time = body.querySelector('#stTime').value.trim();
          const url = body.querySelector('#stUrl').value.trim();
          const block = body.querySelector('#stBlock').value.trim();
          const now = new Date().toISOString();
          /* ما نكتبش null على حقول الداتا وهي لسه ما اتحمّلتش — بنكتب بس اللي المستخدم
             عبّاه، وبنمسح حقل لما الخلايا تكون متحمّلة وهو سابه فاضي بنفسه.
             و done_at بيتكتب وقت النشر لما الحالة «تمت» وما يتمسحش أبدًا. */
          const ready = !!S.cellsReady && !S.cellsErr;
          const patch = { status: st };
          if (ready || time) patch.scheduled_label = time || null;
          if (ready || url) patch.url = url || null;
          if (ready || block) patch.blocker = block || null;
          if (st === 'done' && !(c && c.done_at)) patch.done_at = now;
          try {
            await CD.saveCell(t.id, patch);
            ui.toast('الحالة اتحفظت');
            close();
            CD.router.render();
          } catch (e) {
            btn.disabled = false; btn.textContent = 'حفظ الحالة';
            ui.toast('مش قادر أحفظ — ' + e.message);
          }
        });
      }
    });
  }

  /* ---------- أحداث عامة ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-task]');
    if (t) { taskSheet(t.getAttribute('data-task')); return; }
    const c = e.target.closest('[data-content]');
    if (c) {
      const url = c.getAttribute('data-content');
      if (url) window.open(u.safeUrl(url), '_blank', 'noopener');
      else ui.toast('البند ده مش مربوط بمهمة في المصفوفة — مفيش تفاصيل أكتر');
    }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target.closest && e.target.closest('[data-task]');
    if (t) { e.preventDefault(); taskSheet(t.getAttribute('data-task')); }
  });

  CD.taskSheet = taskSheet;
  CD.views = V;
  CD.taskSheet = taskSheet;
})(window);
