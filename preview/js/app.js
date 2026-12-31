/* ==========================================================================
   app.js — شاشات Obsidian Studio الـ5 (حلقة إنجاز SVG + صور يوتيوب حقيقية + تصفية سريعة)
   ========================================================================== */
(function (global) {
  'use strict';
  const CD = global.CD;
  const u = CD.u;
  const S = CD.S;
  const ui = CD.ui;
  const esc = u.esc;

  const STAGES = [
    { k: 'make', t: 'الإنتاج' },
    { k: 'queue', t: 'الجدولة' },
    { k: 'publish', t: 'النشر' },
    { k: 'confirm', t: 'التأكيد' },
    { k: 'stop', t: 'واقف' }
  ];

  function stageOf(it) {
    const st = it.status || 'pending';
    const held = st !== 'done' && /موقوف|محتاج|مستني|قرار|واقف/.test(String(it.reason || it.blocker || ''));
    if (st === 'failed' || st === 'blocked' || held) return 'stop';
    if (st === 'done') return 'confirm';
    if (st === 'scheduled' || st === 'in_progress') {
      const m = u.tmin(it.time);
      return (m != null && m < u.nowMin()) ? 'publish' : 'queue';
    }
    return 'make';
  }

  function bucketize(items) {
    const b = { make: [], queue: [], publish: [], confirm: [], stop: [] };
    (items || []).filter(it => it.status !== 'canceled').forEach(it => b[stageOf(it)].push(it));
    return b;
  }

  function renderStageBar(buckets, sel, total) {
    const denom = Math.max(1, total || 1);
    return '<div class="stage-track">' + STAGES.map(st => {
      const arr = buckets[st.k] || [];
      const pct = Math.min(100, Math.round(arr.length / denom * 100));
      return '<button type="button" class="stage-card' + (sel === st.k ? ' active' : '') + (st.k === 'stop' ? ' is-stop' : '') + '" data-stage="' + st.k + '">' +
        '<span class="stage-top"><span class="stage-name">' + st.t + '</span><span class="stage-dot" aria-hidden="true"></span></span>' +
        '<span class="stage-num">' + arr.length + '</span>' +
        '<span class="stage-bar"><i style="width:' + pct + '%"></i></span>' +
      '</button>';
    }).join('') + '</div>';
  }

  function renderItemRow(it) {
    const t = CD.taskForItem(it);
    const key = t ? t.id : CD.itemKey(it);
    if (!t) CD.registerItem(key, it);
    const k = stageOf(it);
    const dotCls = k === 'stop' ? ' st' : k === 'confirm' ? ' ok' : k === 'queue' ? ' q' : '';
    const rawTime = CD.itemTime(it);
    const when = rawTime ? (u.t12(rawTime) || rawTime) : (it.reason || CD.statusMeta(it.status).label);
    const sub = [when, it.platform, rawTime ? it.reason : ''].filter(Boolean).join(' · ');
    const links = [];
    if (it.url && u.safeUrl(it.url) !== '#') links.push([u.safeUrl(it.url), 'فتح الرابط ↗']);
    if (it.fb_url && u.safeUrl(it.fb_url) !== '#') links.push([u.safeUrl(it.fb_url), 'فيسبوك ↗']);
    const linksHtml = links.length
      ? '<div class="item-links">' + links.map(([href, label]) =>
          '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(label) + '</a>'
        ).join('') + '</div>'
      : '';
    return '<div class="item-row">' +
      '<span class="status-dot' + dotCls + '" aria-hidden="true"></span>' +
      '<div class="item-body"><b>' + esc(it.title || '') + '</b><small>' + esc(sub) + '</small>' + linksHtml + '</div>' +
      '<div class="item-actions">' +
        (!t && !(CD.accountsOfItem ? CD.accountsOfItem(it).length : CD.accountOfItem(it)) ? '<span class="pill-out" title="مش مربوط بأي حساب في المصفوفة">خارج المصفوفة</span>' : '') +
        (k !== 'confirm' ? '<button type="button" class="btn primary" data-done-task="' + esc(key) + '">تم</button>' : '') +
        '<button type="button" class="btn" data-task="' + esc(key) + '">التفاصيل</button>' +
      '</div>' +
    '</div>';
  }

  /* ======================= الرئيسية (اليوم) ======================= */
  CD.views.home = function (page) {
    const st = CD.dayStats();
    const items = st.items || [];
    const bf = st.backfill || [];
    const buckets = bucketize(items);
    let sel = ['stop', 'publish', 'queue', 'make', 'confirm'].find(k => buckets[k].length) || 'make';
    const pctNum = st.pct == null ? 0 : Math.max(0, Math.min(100, st.pct));
    const pctLabel = st.pct == null ? '—' : pctNum + '%';
    const r = 45;
    const circ = 2 * Math.PI * r;
    const offset = circ - (pctNum / 100) * circ;

    function drawPanel() {
      const arr = buckets[sel] || [];
      const meta = STAGES.find(x => x.k === sel);
      return '<div class="sec-head"><h3>' + (sel === 'stop' ? 'واقف على الخط' : meta.t) + ' <span class="count-pill">' + arr.length + '</span></h3><small>اضغط على أي بند لتعديل حالته</small></div>' +
        (arr.length ? '<div class="panel-list">' + arr.map(renderItemRow).join('') + '</div>' : '<div class="empty-box">مفيش بنود في المحطة دي دلوقتي.</div>');
    }

    const errBanner = (S.contentErr || S.cellsErr)
      ? '<div class="notice">فيه مصدر بيانات مش مستجيب دلوقتي — الأرقام المعروضة من النسخة المحلية المتاحة.</div>'
      : '';

    page.innerHTML =
      errBanner +
      '<section class="hero-card" aria-label="ملخص اليوم">' +
        '<div class="ring-wrap">' +
          '<svg viewBox="0 0 108 108" aria-hidden="true">' +
            '<circle class="ring-track" cx="54" cy="54" r="' + r + '"/>' +
            '<circle class="ring-fill" cx="54" cy="54" r="' + r + '" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"/>' +
          '</svg>' +
          '<div class="ring-center"><b>' + pctLabel + '</b><span>إنجاز اليوم</span></div>' +
        '</div>' +
        '<div class="hero-body">' +
          '<div class="hero-title-row"><h2>ملخص شغل النهاردة</h2><small>' + esc(S.day) + (S.prevContent ? ' · أمس: ' + S.prevContent.done + ' من ' + S.prevContent.total : '') + '</small></div>' +
          '<div class="hero-metrics">' +
            '<div class="kpi-box ok"><span>تم النشر</span><b>' + (items.length ? buckets.confirm.length : st.done) + '/' + st.activeN + '</b></div>' +
            '<div class="kpi-box gold"><span>مجدول</span><b>' + (items.length ? (buckets.queue.length + buckets.publish.length) : st.sch) + '</b></div>' +
            '<div class="kpi-box bad"><span>واقف</span><b>' + (items.length ? buckets.stop.length : st.bad) + '</b></div>' +
            '<div class="kpi-box"><span>قيد الإنتاج</span><b>' + (items.length ? buckets.make.length : st.pending) + '</b></div>' +
          '</div>' +
        '</div>' +
      '</section>' +
      '<section id="homeLine">' + renderStageBar(buckets, sel, st.activeN) + '</section>' +
      '<section id="homePanel">' + drawPanel() + '</section>' +
      (bf.length
        ? '<section><div class="sec-head"><h3>نزل برّه الخطة <span class="count-pill">' + bf.length + '</span></h3><small>مش محسوب في نسبة الإنجاز</small></div>' +
          '<div class="panel-list">' + bf.map(x => renderItemRow(Object.assign({}, x, { title: String(x.title || '').replace(/^نزل برّه الخطة — /, '') }))).join('') + '</div></section>'
        : '') +
      '<section class="doors-grid" aria-label="أقسام المقر">' +
        '<a class="door-card" href="./agents.html"><span class="door-icon">' + ui.icon('agents') + '</span><span class="door-text"><b>شات الوكلاء</b><small>متابعة قرارات المدير والمستشارين</small></span><span class="door-arrow">‹</span></a>' +
        '<a class="door-card" href="./chain.html"><span class="door-icon">' + ui.icon('chain') + '</span><span class="door-text"><b>السلسلة الكاملة</b><small>قرار ← خطة ← هدف ← مهمة ← نتيجة</small></span><span class="door-arrow">‹</span></a>' +
        '<a class="door-card" href="./company.html"><span class="door-icon">' + ui.icon('company') + '</span><span class="door-text"><b>مقر الشركة 3D</b><small>مجسم الأدوار الأربعة لايف</small></span><span class="door-arrow">‹</span></a>' +
      '</section>' +
      '<footer class="foot-note">' +
        '<div class="legend-inline">' +
          '<span><i class="status-dot"></i>إنتاج</span>' +
          '<span><i class="status-dot q"></i>مجدول</span>' +
          '<span><i class="status-dot st"></i>واقف</span>' +
          '<span><i class="status-dot ok"></i>اتنشر</span>' +
        '</div>' +
        '<span>المصدر: Supabase + matrix.json</span>' +
      '</footer>';

    ui.paintNav('home', buckets.stop.length);
    page.onclick = e => {
      const btn = e.target.closest && e.target.closest('[data-stage]');
      if (!btn) return;
      sel = btn.getAttribute('data-stage');
      page.querySelector('#homeLine').innerHTML = renderStageBar(buckets, sel, st.activeN);
      page.querySelector('#homePanel').innerHTML = drawPanel();
    };
  };

  /* ======================= المهام ======================= */
  CD.views.tasks = function (page) {
    const st = CD.dayStats();
    const items = st.items || [];
    const buckets = bucketize(items);
    const accNames = [...new Set(items.map(x => String(x.platform || '').split('·').slice(1).join('·').trim()).filter(Boolean))];
    let acc = 'الكل';
    let q = '';
    let openK = ['stop', 'publish', 'queue', 'make', 'confirm'].find(k => buckets[k].length) || 'stop';

    function stopLine() {
      const b = CD.stopBreakdown ? CD.stopBreakdown() : null;
      if (!b || !b.total) return '';
      return '<p class="hint" style="margin-top:12px">واقف ' + b.total + ' بند: ' +
        '<b style="color:var(--warn)">' + b.nocontent + '</b> بسبب مفيش محتوى جديد من المصدر · ' +
        '<b>' + b.issue + '</b> بسبب مشكلة محتاجة تصرّف.</p>';
    }

    function drawList() {
      const order = ['stop', 'publish', 'queue', 'make', 'confirm'];
      const needle = u.norm(q);
      return order.map(k => {
        const arr = (buckets[k] || []).filter(it => {
          if (acc !== 'الكل' && String(it.platform || '').indexOf(acc) < 0) return false;
          if (needle && u.norm((it.title || '') + ' ' + (it.platform || '') + ' ' + (it.reason || '')).indexOf(needle) < 0) return false;
          return true;
        });
        const label = STAGES.find(x => x.k === k).t;
        const isOpen = openK === k || !!needle;
        return '<section class="grp' + (k === 'stop' ? ' bad' : '') + '">' +
          '<button type="button" class="grp-head" data-gk="' + k + '"><span>' + label + '</span><span class="count-pill">' + arr.length + '</span><i>' + (isOpen ? '−' : '+') + '</i></button>' +
          (isOpen ? '<div class="grp-body">' + (arr.length ? arr.map(renderItemRow).join('') : '<div class="empty-box" style="margin:12px;border:0">مفيش بنود هنا.</div>') + '</div>' : '') +
        '</section>';
      }).join('');
    }

    page.innerHTML =
      '<section id="taskLine">' + renderStageBar(buckets, openK, st.activeN) + '</section>' +
      '<div class="toolbar">' +
        '<label class="search-box"><span aria-hidden="true">⌕</span><input id="taskSearch" type="search" placeholder="ابحث في المهام أو المنصة أو السبب..." aria-label="بحث في المهام"></label>' +
      '</div>' +
      '<div class="filter-strip" id="taskAccs" style="margin-bottom:14px">' +
        ['الكل'].concat(accNames).map(a =>
          '<button type="button" class="filter-btn' + (a === acc ? ' on' : '') + '" data-acc="' + esc(a) + '">' + esc(a) + '</button>'
        ).join('') +
      '</div>' +
      '<div id="taskGroups">' + drawList() + '</div>' + stopLine();

    ui.paintNav('tasks', buckets.stop.length);
    page.querySelector('#taskSearch').addEventListener('input', e => {
      q = e.target.value;
      page.querySelector('#taskGroups').innerHTML = drawList();
    });
    page.onclick = e => {
      const a = e.target.closest && e.target.closest('[data-acc]');
      if (a) {
        acc = a.getAttribute('data-acc');
        page.querySelectorAll('[data-acc]').forEach(x => x.classList.toggle('on', x === a));
        page.querySelector('#taskGroups').innerHTML = drawList();
        return;
      }
      const g = e.target.closest && (e.target.closest('[data-gk]') || e.target.closest('[data-stage]'));
      if (g) {
        openK = g.getAttribute('data-gk') || g.getAttribute('data-stage');
        page.querySelector('#taskLine').innerHTML = renderStageBar(buckets, openK, st.activeN);
        page.querySelector('#taskGroups').innerHTML = drawList();
      }
    };
  };

  /* ======================= المحتوى (مع صور YouTube المصغّرة) ======================= */
  CD.views.content = function (page) {
    const all = CD.allTasks();
    const rows = [];
    all.forEach(t => {
      const vv = CD.viewsFor(t);
      if (vv || t.url) rows.push({ t, vv, acc: t.account || {} });
    });
    rows.sort((a, b) => ((b.vv && b.vv.views) || -1) - ((a.vv && a.vv.views) || -1));
    const plats = ['الكل'].concat([...new Set(rows.map(x => String(x.acc.platform || '').split('·')[0].trim()).filter(Boolean))]);
    const pubs = CD.publishedToday();
    let plat = 'الكل';
    let q = '';

    function drawList() {
      const needle = u.norm(q);
      const list = rows.filter(x => {
        const p = String(x.acc.platform || '').split('·')[0].trim();
        if (plat !== 'الكل' && p !== plat) return false;
        if (needle && u.norm((x.t.title || '') + ' ' + (x.acc.name || '')).indexOf(needle) < 0) return false;
        return true;
      });
      if (!list.length) return '<div class="empty-box">مفيش محتوى مطابق للبحث أو الفلتر.</div>';
      return '<div class="content-grid">' + list.map(({ t, vv, acc }) => {
        const views = vv && vv.views != null ? u.num(vv.views) + ' مشاهدة' : '—';
        const thumb = u.ytThumb((vv && vv.url) || t.url, t.video_id);
        const when = vv && vv.fetched_at ? u.age(vv.fetched_at) : '';
        return '<button type="button" class="media-card" data-task="' + esc(t.id) + '">' +
          '<div class="media-thumb">' +
            (thumb ? '<img src="' + esc(thumb) + '" alt="" loading="lazy">' : '<div class="media-thumb-fallback" aria-hidden="true">▶</div>') +
            '<span class="media-plat-badge">' + esc(acc.platform || '') + '</span>' +
            '<span class="media-views-badge">' + esc(views) + '</span>' +
          '</div>' +
          '<div class="media-body"><b>' + esc(t.title || '') + '</b><small>' + esc(acc.name || '') + (when ? ' · ' + when : '') + '</small></div>' +
        '</button>';
      }).join('') + '</div>';
    }

    page.innerHTML =
      '<div class="toolbar">' +
        '<label class="search-box"><span aria-hidden="true">⌕</span><input id="contentSearch" type="search" placeholder="ابحث في المحتوى..." aria-label="بحث في المحتوى"></label>' +
      '</div>' +
      '<div class="filter-strip" style="margin-bottom:8px">' +
        plats.map(p => '<button type="button" class="filter-btn' + (p === plat ? ' on' : '') + '" data-plat="' + esc(p) + '">' + esc(p) + '</button>').join('') +
      '</div>' +
      '<div class="sec-head"><h3>أعلى المحتوى أداءً <span class="count-pill">' + rows.length + '</span></h3><small>مرتّب بالمشاهدات</small></div>' +
      '<div id="contentList">' + drawList() + '</div>' +
      '<div class="sec-head" style="margin-top:26px"><h3>نزل النهاردة <span class="count-pill">' + pubs.length + '</span></h3></div>' +
      (pubs.length
        ? '<div class="panel-list">' + pubs.map(p => {
            const when = p.at ? u.hm(p.at) : '';
            const meta = [p.platform, when].filter(Boolean).join(' · ');
            const inner = '<span class="status-dot ok" aria-hidden="true"></span>' +
              '<span class="item-body"><b>' + esc(p.title || '') + '</b><small>' + esc(meta) + '</small></span>' +
              '<span class="mono" style="color:var(--gold)">' + (p.url ? '↗' : '') + '</span>';
            return p.url
              ? '<a class="item-row" href="' + esc(u.safeUrl(p.url)) + '" target="_blank" rel="noopener">' + inner + '</a>'
              : '<div class="item-row">' + inner + '</div>';
          }).join('') + '</div>'
        : '<div class="empty-box">مفيش نشر النهاردة — اللينكات بتظهر أول ما تتنشر.</div>');

    ui.paintNav('content');
    page.querySelector('#contentSearch').addEventListener('input', e => {
      q = e.target.value;
      page.querySelector('#contentList').innerHTML = drawList();
    });
    page.onclick = e => {
      const b = e.target.closest && e.target.closest('[data-plat]');
      if (!b) return;
      plat = b.getAttribute('data-plat');
      page.querySelectorAll('[data-plat]').forEach(x => x.classList.toggle('on', x === b));
      page.querySelector('#contentList').innerHTML = drawList();
    };
  };

  /* ======================= الحسابات ======================= */
  CD.views.accounts = function (page) {
    const accounts = (S.matrix && S.matrix.accounts) || [];
    const st = CD.dayStats();
    const items = (st.items || []).filter(x => x.status !== 'canceled');
    const byAcc = new Map();
    const bfAcc = new Map();
    ((st.backfill) || []).forEach(it => {
      const accs = CD.accountsOfItem ? CD.accountsOfItem(it, accounts) : [CD.accountOfItem(it, accounts)].filter(Boolean);
      accs.forEach(acc => {
        if (!bfAcc.has(acc.id)) bfAcc.set(acc.id, []);
        bfAcc.get(acc.id).push(it);
      });
    });
    const loose = [];
    items.forEach(it => {
      const accs = CD.accountsOfItem ? CD.accountsOfItem(it, accounts) : [CD.accountOfItem(it, accounts)].filter(Boolean);
      if (!accs.length) { loose.push(it); return; }
      accs.forEach(acc => {
        if (!byAcc.has(acc.id)) byAcc.set(acc.id, []);
        byAcc.get(acc.id).push(it);
      });
    });

    const cards = accounts.map(a => {
      const list = byAcc.get(a.id) || [];
      const done = list.filter(x => x.status === 'done').length;
      const bad = list.filter(x => stageOf(x) === 'stop').length;
      const bf = (bfAcc.get(a.id) || []).length;
      const pct = list.length ? Math.round(done / list.length * 100) : 0;
      const vs = (a.tasks || []).map(t => CD.viewsFor(t)).filter(v => v && v.views != null);
      const tv = vs.reduce((sum, v) => sum + Number(v.views || 0), 0);
      const accName = String(a.name || '');
      const nameHtml = /^@/.test(accName) ? '<bdi dir="ltr">' + esc(accName) + '</bdi>' : esc(accName);
      const plat = String(a.platform || '');
      const glyph = plat.indexOf('يوتيوب') >= 0 ? '▶' : plat.indexOf('تيك') >= 0 ? '♪' : 'f';
      return '<article class="acc-card">' +
        '<span class="acc-avatar" aria-hidden="true">' + glyph + '</span>' +
        '<div class="acc-info"><b>' + nameHtml + '</b>' +
        '<small>' + esc(plat) + ' · ' + (
          list.length
            ? list.length + ' بند · ' + done + ' تم' + (bad ? ' · ' + bad + ' واقف' : '') + (bf ? ' · ' + bf + ' برّه الخطة' : '')
            : (bf ? bf + ' نزلوا برّه الخطة' : 'مفيش بنود النهاردة')
        ) + '</small>' +
        (list.length ? '<div class="acc-bar"><i style="width:' + pct + '%"></i></div>' : '') + '</div>' +
        '<div class="acc-views">' + (tv ? u.num(tv) : '—') + '<small>مشاهدة</small></div>' +
      '</article>';
    }).join('');

    const looseCard = loose.length
      ? '<article class="acc-card" style="border-color:var(--warn-line)">' +
          '<span class="acc-avatar" style="color:var(--warn)">!</span>' +
          '<div class="acc-info"><b>بنود من غير حساب</b><small>' + loose.length + ' بند مش مربوط بحساب في المصفوفة</small></div>' +
          '<div class="acc-views">—<small>مشاهدة</small></div>' +
        '</article>'
      : '';

    page.innerHTML =
      '<div class="sec-head" style="margin-top:0"><h3>الحسابات <span class="count-pill">' + accounts.length + '</span></h3><small>' + items.length + ' بند النهاردة</small></div>' +
      (accounts.length ? '<div class="acc-grid">' + cards + looseCard + '</div>' : '<div class="empty-box">مفيش حسابات في المصفوفة.</div>') +
      '<p class="hint">المشاهدات من آخر قراءة مسجّلة لكل حساب، وبنود اليوم مربوطة عبر معرّف الحساب الرسمي.</p>';

    ui.paintNav('accounts');
  };

  /* ======================= الأرصدة (Flow) ======================= */
  CD.views.balances = function (page) {
    const f = S.flow || { accounts: [] };
    const FN = S.flowNotes || {};
    const RN = S.renewals || {};
    const REQ = S.pointReqs || {};
    const noteOf = a => { const n = FN[u.alias(a.email)]; return n && n.reason ? n.reason : null; };
    const renewMs = nm => {
      const r = RN[nm];
      const t = r && r.renews_at ? new Date(u.iso(r.renews_at)).getTime() : NaN;
      return isNaN(t) ? null : t;
    };
    const isStale = a => { const m = a.reading_at ? u.mins(a.reading_at) : null; return m == null || m > 120; };

    const accs = (f.accounts || []).slice().sort((a, b) => {
      const rank = x => {
        const bal = Number(x.balance || 0);
        const bad = !!noteOf(x) || !x.reading_at || x.balance == null;
        const r = renewMs(u.alias(x.email));
        const soon = r != null ? r - Date.now() : null;
        if (bad || bal <= 0) return [2, soon == null ? 1e15 : soon, -bal];
        return [soon != null && soon > 0 ? 0 : 1, soon == null ? 1e15 : soon, -bal];
      };
      const ra = rank(a), rb = rank(b);
      return ra[0] - rb[0] || ra[1] - rb[1] || ra[2] - rb[2];
    });

    const newestMs = f.updated_at ? new Date(u.iso(f.updated_at)).getTime() : null;
    const inCurrent = a => {
      const t = a.reading_at ? new Date(u.iso(a.reading_at)).getTime() : NaN;
      return newestMs != null && !isNaN(t) && Math.abs(newestMs - t) < 30 * 60000;
    };
    const readable = accs.filter(a => !noteOf(a) && a.balance != null && inCurrent(a));
    const total = readable.reduce((sum, a) => sum + Number(a.balance || 0), 0);
    const staleCount = readable.filter(isStale).length;
    const lastMs = f.updated_at ? new Date(u.iso(f.updated_at)).getTime() : null;
    const lastH = lastMs == null ? null : (Date.now() - lastMs) / 3600000;
    const allStale = lastH == null || lastH > 12;

    function renewText(nm) {
      const t = renewMs(nm);
      if (t == null) return 'التجديد: غير معروف';
      const h = Math.floor((t - Date.now()) / 3600000);
      const left = h <= 0 ? 'عدّى الميعاد' : h < 1 ? 'فاضل أقل من ساعة' : h < 24 ? 'فاضل ' + h + ' ساعة' : h < 48 ? 'فاضل يوم' : 'فاضل ' + Math.round(h / 24) + ' يوم';
      return 'التجديد ' + u.hm(RN[nm].renews_at) + ' · ' + left;
    }

    function spendBlock(nm, a) {
      const r = REQ[nm];
      const bal = Number(a.balance || 0);
      if (r && r.status === 'done') {
        const link = r.result_url && u.safeUrl(r.result_url) !== '#'
          ? ' <a href="' + esc(u.safeUrl(r.result_url)) + '" target="_blank" rel="noopener">افتح الناتج ↗</a>'
          : '';
        return '<div class="spend-row"><span style="color:var(--ok)">خلص · ' + u.num(r.points || 0) + ' نقطة</span>' + link + '</div>';
      }
      if (r && r.status === 'working') return '<div class="spend-row"><span style="color:var(--warn)">شغال عليه في المكتب · ' + u.num(r.points || 0) + ' نقطة</span></div>';
      if (r && r.status === 'requested') return '<div class="spend-row"><span style="color:var(--gold)">مطلوب · مستني المكتب يستلم</span></div>';
      if (!a.reading_at || noteOf(a) || bal <= 0) return '';
      return '<div class="spend-row">' +
        '<button type="button" class="btn gold" data-spend="' + esc(nm) + '" data-pts="' + bal + '">استغل ' + u.num(bal) + ' نقطة</button>' +
        '<span style="color:var(--ink-3);font-size:11px">طلب للمكتب — مش صرف تلقائي</span>' +
      '</div>';
    }

    const cards = accs.map(a => {
      const nm = u.alias(a.email);
      const why = noteOf(a);
      const noBal = !a.reading_at || a.balance == null;
      const cur = inCurrent(a);
      const missing = !!why || noBal;
      const stale = !missing && (isStale(a) || !cur);
      const cls = missing ? 'bad' : stale ? 'warn' : 'ok';
      const stateText = why ? why : noBal ? 'مفيش قراءة' : !cur ? ('مش مقروء في آخر قراءة · ' + u.age(a.reading_at)) : isStale(a) ? ('قديمة · ' + u.age(a.reading_at)) : 'مقروء';
      return '<article class="bal-card ' + cls + '">' +
        '<div class="bal-top"><span class="bal-name ltr">' + esc(nm) + '</span><span class="bal-pill ' + cls + '">' + esc(stateText) + '</span></div>' +
        '<div class="bal-val">' + (missing ? '<b class="na">مش متاح</b>' : '<b>' + u.num(a.balance) + '</b><span>كريدت</span>') + '</div>' +
        '<div class="bal-foot"><span>' + esc(renewText(nm)) + '</span><span>' + (a.reading_at ? 'آخر قراءة ' + u.hm(a.reading_at) : '—') + '</span></div>' +
        spendBlock(nm, a) +
      '</article>';
    }).join('');

    page.innerHTML =
      '<div class="balance-hero">' +
        '<div class="big-num">' + u.num(total) + '</div>' +
        '<div class="meta"><b>إجمالي الكريدت المقروء</b>' + readable.length + ' من ' + accs.length + ' حساب مقروء' + (f.updated_at ? ' · آخر قراءة ' + u.dhm(f.updated_at) : '') + '</div>' +
        '<button type="button" class="btn gold" id="bReadNow">اطلب قراءة جديدة</button>' +
      '</div>' +
      (S.flowErr || allStale || staleCount ? '<div class="notice stale">' +
        (S.flowErr ? 'مش قادر أقرا الأرصدة دلوقتي. ' : '') +
        '<b>البيانات قديمة</b> — ' +
        (f.updated_at ? 'آخر قراءة ' + u.dhm(f.updated_at) + ' · ' + u.age(f.updated_at) + '. ' : 'مفيش قراءة مسجّلة. ') +
        (staleCount ? staleCount + ' حساب قراءته أقدم من ساعتين. ' : '') +
        'الأرقام دي آخر حاجة معروفة، مش لحظة بلحظة.' +
      '</div>' : '') +
      '<div id="bReadMsg" class="hint" style="margin:0 0 10px"></div>' +
      (accs.length ? '<div class="bal-grid">' + cards + '</div>' : '<div class="empty-box">مفيش حسابات أرصدة مسجّلة.</div>');

    ui.paintNav('balances');

    const rnBtn = page.querySelector('#bReadNow');
    if (rnBtn) rnBtn.addEventListener('click', async () => {
      const msg = page.querySelector('#bReadMsg');
      rnBtn.disabled = true; msg.textContent = 'بيسجّل الطلب…';
      const at = new Date().toISOString();
      try {
        await CD.sb('app_settings?on_conflict=key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([{ key: 'flow_read_request', value: { at, by: 'محمد', source: 'زر اطلب قراءة جديدة' } }])
        });
        msg.innerHTML = 'اتسجل طلب قراءة الساعة ' + u.hm(at) + '. القراءة بتوصل في دورة العشرين دقيقة.';
        ui.toast('تم تسجيل طلب القراءة');
      } catch (e) {
        msg.innerHTML = '<span style="color:var(--bad)">الطلب مش بيتسجل حاليًا (الكتابة على الداتا مقفولة للزائر).</span> ' +
          '<button type="button" class="btn" id="bReadAlt" style="margin-inline-start:6px">ابعتها من شات بقلاوة</button>';
        const alt = page.querySelector('#bReadAlt');
        if (alt) alt.addEventListener('click', () => ui.askInstinct('محتاج قراءة جديدة لأرصدة Flow — الزر جوه التطبيق مش بيسجّل الطلب.'));
        ui.toast('الطلب مش بيتسجل حاليًا');
      }
      rnBtn.disabled = false;
    });

    page.querySelectorAll('[data-spend]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nm = btn.getAttribute('data-spend');
        const pts = Number(btn.getAttribute('data-pts') || 0);
        if (!confirm('هيتسجّل طلب صرف ' + pts + ' نقطة من حساب ' + nm + '. متأكد؟')) return;
        btn.disabled = true; btn.textContent = 'بيسجّل…';
        try {
          await CD.sb('rpc/request_points', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ a: nm, n: pts })
          });
          S.pointReqs[nm] = { account: nm, points: pts, at: new Date().toISOString(), status: 'requested', balance_before: pts };
          ui.toast('تم تسجيل طلب الصرف');
          CD.router.render('balances');
        } catch (e) {
          btn.disabled = false; btn.textContent = 'جرّب تاني';
          ui.toast('تعذّر تسجيل الطلب');
        }
      });
    });
  };

  /* ---------- أحداث عامة ---------- */
  document.addEventListener('click', e => {
    const quick = e.target.closest && e.target.closest('[data-done-task]');
    if (quick) { e.preventDefault(); ui.taskSheet(quick.getAttribute('data-done-task'), 'done'); return; }
    const open = e.target.closest && e.target.closest('[data-task]');
    if (open) { e.preventDefault(); ui.taskSheet(open.getAttribute('data-task')); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target.closest && e.target.closest('[data-task]');
    if (t && t.tagName !== 'BUTTON' && t.tagName !== 'A') { e.preventDefault(); ui.taskSheet(t.getAttribute('data-task')); }
  });

  function startClock() {
    setInterval(() => {
      if (document.hidden) return;
      const clk = document.getElementById('topClock');
      if (clk) clk.textContent = u.cairoClock();
    }, 20000);
  }

  async function boot() {
    ui.shell();
    window.addEventListener('hashchange', () => CD.router.render(CD.router.parse()));
    startClock();

    const watchdog = setTimeout(() => {
      const page = document.getElementById('page');
      if (!page || !page.querySelector('.skel')) return;
      page.innerHTML = '<div class="empty-box">التحميل اتأخر عن الطبيعي.<br><button type="button" class="btn gold" id="bootRetry" style="margin-top:10px">جرّب تاني</button></div>';
      const retry = document.getElementById('bootRetry');
      if (retry) retry.addEventListener('click', () => location.reload());
    }, 10000);

    try {
      await CD.loadAll({
        force: true,
        onFast: () => { clearTimeout(watchdog); CD.router.render(CD.router.parse()); }
      });
    } finally {
      clearTimeout(watchdog);
      CD.router.render(CD.router.parse());
    }

    setInterval(async () => {
      if (document.hidden || document.body.dataset.page !== 'tasks') return;
      const y = window.scrollY;
      const newDay = CD.ensureDay();
      if (newDay) { await CD.loadContent(); await CD.loadMatrix(); }
      await CD.loadCells(newDay);
      await CD.router.render('tasks');
      window.scrollTo(0, y);
    }, 45000);

    setInterval(async () => {
      if (document.hidden) return;
      await CD.loadFlow();
      if (document.body.dataset.page === 'balances') CD.router.render('balances');
    }, 30 * 60 * 1000);

    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return;
      if (Date.now() - (S.lastRefreshAt || S.bootAt) < 5 * 60 * 1000) return;
      const newDay = CD.ensureDay();
      if (newDay) { await CD.loadContent(); await CD.loadMatrix(); }
      await CD.loadCells(true);
      await CD.loadFlow();
      S.lastRefreshAt = Date.now();
      await CD.router.render();
    });

    if ('serviceWorker' in navigator) {
      const hadController = !!navigator.serviceWorker.controller;
      let swReloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || swReloaded) return;
        swReloaded = true;
        location.reload();
      });
      navigator.serviceWorker.register('./sw.js?v=20261227f', { updateViaCache: 'none' })
        .then(reg => { try { reg.update(); } catch (e) {} })
        .catch(() => {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
