/* ==========================================================================
   app.js — شاشات اللوحة الـ5 + التشغيل التلقائي + مستمع أحداث موحّد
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
  const DAY_START = 6 * 60;
  const DAY_END = 24 * 60;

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
    (items || []).forEach(it => b[stageOf(it)].push(it));
    return b;
  }

  function nowPercent() {
    return Math.max(3, Math.min(97, (u.nowMin() - DAY_START) / (DAY_END - DAY_START) * 100));
  }

  function renderStageBar(buckets, sel, maxTok) {
    const limit = maxTok || 5;
    return '<div class="line-wrap">' +
      '<div class="stage-track">' +
      STAGES.map(st => {
        const arr = buckets[st.k] || [];
        const shown = arr.slice(0, limit);
        const toks = shown.map(it => {
          const t = CD.taskForItem(it);
          const key = t ? t.id : CD.itemKey(it);
          if (!t) CD.registerItem(key, it);
          const cls = st.k === 'stop' ? ' st' : st.k === 'confirm' ? ' ok' : st.k === 'queue' ? ' q' : '';
          return '<span class="tok' + cls + '" role="button" tabindex="0" data-task="' + esc(key) + '" aria-label="' + esc(it.title || '') + '" title="' + esc(it.title || '') + '"></span>';
        }).join('');
        const extra = arr.length > limit ? '<span class="tok-more">+' + (arr.length - limit) + '</span>' : '';
        return '<button type="button" class="stage-card' + (sel === st.k ? ' active' : '') + (st.k === 'stop' ? ' is-stop' : '') + '" data-stage="' + st.k + '">' +
          '<span class="stage-head">' + st.t + '<b>' + arr.length + '</b></span>' +
          '<span class="stage-bin">' + toks + extra + '</span>' +
        '</button>';
      }).join('') +
      '</div>' +
      '<div class="belt"><span class="belt-now" id="beltNow" data-t="' + u.cairoClock() + '" style="right:' + nowPercent() + '%"></span></div>' +
    '</div>';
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
    if (it.url && u.safeUrl(it.url) !== '#') links.push([u.safeUrl(it.url), 'لينك ↗']);
    if (it.fb_url && u.safeUrl(it.fb_url) !== '#') links.push([u.safeUrl(it.fb_url), 'فيسبوك ↗']);
    const linksHtml = links.length
      ? '<div class="item-links">' + links.map(([href, label]) =>
          '<a href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(label) + '</a>'
        ).join('') + '</div>'
      : '';
    return '<div class="item-row">' +
      '<span class="status-sq' + dotCls + '" aria-hidden="true"></span>' +
      '<div class="item-body"><b>' + esc(it.title || '') + '</b><small>' + esc(sub) + '</small>' + linksHtml + '</div>' +
      '<div class="item-actions">' +
        (!t ? '<span class="pill-out" title="مش مربوط بمهمة في المصفوفة">خارج المصفوفة</span>' : '') +
        (k !== 'confirm' ? '<button type="button" class="btn primary" data-done-task="' + esc(key) + '">تم</button>' : '') +
        '<button type="button" class="btn" data-task="' + esc(key) + '">فتح</button>' +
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
    const pct = st.pct == null ? '—' : st.pct + '%';

    function drawPanel() {
      const arr = buckets[sel] || [];
      const meta = STAGES.find(x => x.k === sel);
      return '<div class="sec-head"><h3>' + (sel === 'stop' ? 'واقف على اللاين' : meta.t) + '</h3><small>' + arr.length + ' بند</small></div>' +
        (arr.length ? arr.map(renderItemRow).join('') : '<div class="empty-box">مفيش بنود في المحطة دي.</div>');
    }

    const errBanner = (S.contentErr || S.cellsErr)
      ? '<div class="notice">فيه مصدر بيانات مش مستجيب دلوقتي — الأرقام ممكن تكون ناقصة.</div>'
      : '';

    page.innerHTML =
      errBanner +
      '<section id="homeLine">' + renderStageBar(buckets, sel, 5) + '</section>' +
      '<section class="summary-strip" aria-label="ملخص اليوم">' +
        '<div class="stat-tile gold"><span>نسبة الإنجاز</span><b class="mono">' + pct + '</b></div>' +
        '<div class="stat-tile ok"><span>تم النشر</span><b class="mono">' + st.done + ' / ' + st.activeN + '</b></div>' +
        '<div class="stat-tile"><span>مجدول</span><b class="mono">' + st.sch + '</b></div>' +
        '<div class="stat-tile bad"><span>واقف</span><b class="mono">' + st.bad + '</b></div>' +
      '</section>' +
      '<section id="homePanel">' + drawPanel() + '</section>' +
      (bf.length
        ? '<section><div class="sec-head"><h3>باكفيل</h3><small>' + bf.length + ' بند نزل برّه الخطة (مش محسوب في النسبة)</small></div>' +
          bf.map(x => renderItemRow(Object.assign({}, x, { title: String(x.title || '').replace(/^نزل برّه الخطة — /, '') }))).join('') +
          '</section>'
        : '') +
      '<div class="quick-links">' +
        '<a class="btn" href="./agents.html">◉ شات الوكلاء</a>' +
        '<a class="btn" href="./chain.html">⇄ السلسلة الكاملة</a>' +
        '<a class="btn" href="./company.html">▤ مقر الشركة 3D</a>' +
      '</div>' +
      '<div class="legend">' +
        '<span><i class="status-sq"></i>في الإنتاج</span>' +
        '<span><i class="status-sq q"></i>مجدول</span>' +
        '<span><i class="status-sq st"></i>واقف</span>' +
        '<span><i class="status-sq ok"></i>اتنشر</span>' +
        '<span class="src-note">المصدر: بنود اليوم + حالات المهام في Supabase' +
          (S.prevContent ? ' · أمس: ' + S.prevContent.done + ' من ' + S.prevContent.total : '') +
        '</span>' +
      '</div>';

    ui.paintNav('home', buckets.stop.length);
    page.onclick = e => {
      const btn = e.target.closest && e.target.closest('[data-stage]');
      if (!btn) return;
      sel = btn.getAttribute('data-stage');
      page.querySelector('#homeLine').innerHTML = renderStageBar(buckets, sel, 5);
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
          '<button type="button" class="grp-head" data-gk="' + k + '"><span>' + label + '</span><b>' + arr.length + '</b><i>' + (isOpen ? '−' : '+') + '</i></button>' +
          (isOpen ? '<div class="grp-body">' + (arr.length ? arr.map(renderItemRow).join('') : '<div class="empty-box" style="margin:8px 0">مفيش بنود هنا.</div>') + '</div>' : '') +
        '</section>';
      }).join('');
    }

    page.innerHTML =
      '<section id="taskLine">' + renderStageBar(buckets, openK, 4) + '</section>' +
      '<div class="toolbar">' +
        '<label class="search-box"><span aria-hidden="true">⌕</span><input id="taskSearch" type="search" placeholder="ابحث في المهام..." aria-label="بحث في المهام"></label>' +
      '</div>' +
      '<div class="filter-strip" id="taskAccs">' +
        ['الكل'].concat(accNames).map(a =>
          '<button type="button" class="filter-btn' + (a === acc ? ' on' : '') + '" data-acc="' + esc(a) + '">' + esc(a) + '</button>'
        ).join('') +
      '</div>' +
      '<div id="taskGroups" style="margin-top:10px">' + drawList() + '</div>';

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
        page.querySelector('#taskLine').innerHTML = renderStageBar(buckets, openK, 4);
        page.querySelector('#taskGroups').innerHTML = drawList();
      }
    };
  };

  /* ======================= المحتوى ======================= */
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
        const views = vv && vv.views != null ? u.num(vv.views) : '—';
        const when = vv && vv.fetched_at ? u.age(vv.fetched_at) : '';
        return '<button type="button" class="content-row" data-task="' + esc(t.id) + '">' +
          '<span class="content-views">' + views + '<small>مشاهدة</small></span>' +
          '<span class="item-body"><b>' + esc(t.title || '') + '</b><small>' + esc(acc.name || '') + ' · ' + esc(acc.platform || '') + (when ? ' · ' + when : '') + '</small></span>' +
        '</button>';
      }).join('') + '</div>';
    }

    page.innerHTML =
      '<div class="toolbar">' +
        '<label class="search-box"><span aria-hidden="true">⌕</span><input id="contentSearch" type="search" placeholder="ابحث في المحتوى..." aria-label="بحث في المحتوى"></label>' +
      '</div>' +
      '<div class="filter-strip">' +
        plats.map(p => '<button type="button" class="filter-btn' + (p === plat ? ' on' : '') + '" data-plat="' + esc(p) + '">' + esc(p) + '</button>').join('') +
      '</div>' +
      '<div class="sec-head"><h3>بنود المحتوى</h3><small>' + rows.length + ' بند مرتّب بالمشاهدات</small></div>' +
      '<div id="contentList">' + drawList() + '</div>' +
      '<div class="sec-head" style="margin-top:24px"><h3>نزل النهاردة</h3><small>' + pubs.length + ' لينك</small></div>' +
      (pubs.length
        ? pubs.map(p =>
            '<a class="content-row" href="' + esc(u.safeUrl(p.url)) + '" target="_blank" rel="noopener" style="margin-bottom:8px;border-inline-start-color:var(--ok)">' +
              '<span class="status-sq ok" aria-hidden="true"></span>' +
              '<span class="item-body"><b>' + esc(p.title || '') + '</b><small>' + esc(p.platform || '') + '</small></span>' +
              '<span class="mono">↗</span>' +
            '</a>'
          ).join('')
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
    const loose = [];
    items.forEach(it => {
      const acc = CD.accountOfItem(it, accounts);
      if (!acc) { loose.push(it); return; }
      if (!byAcc.has(acc.id)) byAcc.set(acc.id, []);
      byAcc.get(acc.id).push(it);
    });

    const cards = accounts.map(a => {
      const list = byAcc.get(a.id) || [];
      const done = list.filter(x => x.status === 'done').length;
      const bad = list.filter(x => stageOf(x) === 'stop').length;
      const vs = (a.tasks || []).map(t => CD.viewsFor(t)).filter(v => v && v.views != null);
      const tv = vs.reduce((sum, v) => sum + Number(v.views || 0), 0);
      const accName = String(a.name || '');
      const nameHtml = /^@/.test(accName) ? '<bdi dir="ltr">' + esc(accName) + '</bdi>' : esc(accName);
      return '<article class="acc-card">' +
        '<span class="acc-plat">' + esc(a.platform || '') + '</span>' +
        '<div class="acc-info"><b>' + nameHtml + '</b>' +
        '<small>' + (list.length ? list.length + ' بند النهاردة · ' + done + ' تم' + (bad ? ' · ' + bad + ' واقف' : '') : 'مفيش بنود النهاردة') + '</small></div>' +
        '<div class="acc-views">' + (tv ? u.num(tv) : '—') + '<small>مشاهدة</small></div>' +
      '</article>';
    }).join('');

    const looseCard = loose.length
      ? '<article class="acc-card" style="border-top-color:var(--warn)">' +
          '<span class="acc-plat">—</span>' +
          '<div class="acc-info"><b>بنود من غير حساب</b><small>' + loose.length + ' بند مش مربوط بحساب في المصفوفة</small></div>' +
          '<div class="acc-views">—<small>مشاهدة</small></div>' +
        '</article>'
      : '';

    page.innerHTML =
      '<div class="sec-head" style="margin-top:0"><h3>الحسابات</h3><small>' + accounts.length + ' حساب · ' + items.length + ' بند النهاردة</small></div>' +
      (accounts.length ? '<div class="acc-grid">' + cards + looseCard + '</div>' : '<div class="empty-box">مفيش حسابات في المصفوفة.</div>') +
      '<p class="hint">المشاهدات من آخر قراءة مسجّلة لكل حساب، وبنود اليوم مربوطة بالحساب عبر معرّفه الرسمي.</p>';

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

    const readable = accs.filter(a => !noteOf(a) && a.reading_at && a.balance != null);
    const total = readable.reduce((sum, a) => sum + Number(a.balance || 0), 0);
    const staleCount = readable.filter(isStale).length;

    function renewText(nm) {
      const t = renewMs(nm);
      if (t == null) return 'التجديد: غير معروف';
      const h = Math.floor((t - Date.now()) / 3600000);
      const left = h <= 0 ? 'فات' : h < 1 ? 'أقل من ساعة' : h < 24 ? h + ' ساعة' : h < 48 ? 'بكرة' : Math.round(h / 24) + ' يوم';
      return 'التجديد ' + u.hm(RN[nm].renews_at) + ' · فاضل ' + left;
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
        '<span class="hint" style="margin:0">بيسجّل طلب للمكتب — مش صرف تلقائي</span>' +
      '</div>';
    }

    const cards = accs.map(a => {
      const nm = u.alias(a.email);
      const why = noteOf(a);
      const missing = why || !a.reading_at || a.balance == null;
      const stale = !missing && isStale(a);
      const cls = missing ? 'bad' : stale ? 'warn' : 'ok';
      const stateText = why ? why
        : !a.reading_at ? 'مفيش قراءة'
        : a.balance == null ? 'قراءة فاضية'
        : stale ? ('قديمة · ' + u.age(a.reading_at))
        : 'مقروء';
      return '<article class="bal-card ' + cls + '">' +
        '<div class="bal-top"><span class="bal-name ltr">' + esc(nm) + '</span><span class="bal-state ' + cls + '">' + esc(stateText) + '</span></div>' +
        '<div class="bal-val">' + (missing ? '<b class="na">مش متاح</b>' : '<b>' + u.num(a.balance) + '</b><span>كريدت</span>') + '</div>' +
        '<div class="bal-foot"><span>' + esc(renewText(nm)) + '</span><span>' + (a.reading_at ? 'آخر قراءة ' + u.hm(a.reading_at) : '—') + '</span></div>' +
        spendBlock(nm, a) +
      '</article>';
    }).join('');

    page.innerHTML =
      '<div class="balance-hero">' +
        '<div class="big-num">' + u.num(total) + '</div>' +
        '<div class="meta"><b>إجمالي الكريدت المقروء</b><br>' +
          readable.length + ' من ' + accs.length + ' حساب مقروء' +
          (f.updated_at ? ' · آخر قراءة ' + u.dhm(f.updated_at) : '') +
        '</div>' +
        '<button type="button" class="btn gold" id="bReadNow">اطلب قراءة جديدة</button>' +
      '</div>' +
      (S.flowErr || f.stale || staleCount
        ? '<div class="notice">الأرقام مش لايف — ' + (staleCount ? staleCount + ' حساب قراءته أقدم من ساعتين. ' : '') + 'آخر تحديث ' + (f.updated_at ? u.dhm(f.updated_at) : 'غير متاح') + '.</div>'
        : '') +
      '<div id="bReadMsg" class="hint" style="margin:0 0 10px"></div>' +
      (accs.length ? '<div class="bal-grid">' + cards + '</div>' : '<div class="empty-box">مفيش حسابات أرصدة مسجّلة.</div>');

    ui.paintNav('balances');

    const rnBtn = page.querySelector('#bReadNow');
    if (rnBtn) rnBtn.addEventListener('click', async () => {
      const msg = page.querySelector('#bReadMsg');
      rnBtn.disabled = true;
      msg.textContent = 'بيسجّل الطلب…';
      const at = new Date().toISOString();
      try {
        await CD.sb('app_settings?on_conflict=key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([{ key: 'flow_read_request', value: { at, by: 'محمد', source: 'زر اطلب قراءة جديدة' } }])
        });
        msg.textContent = 'اتسجل طلب قراءة الساعة ' + u.hm(at) + '.';
        ui.toast('تم تسجيل طلب القراءة');
      } catch (e) {
        msg.textContent = 'مش قادر أسجّل طلب القراءة دلوقتي.';
      }
      rnBtn.disabled = false;
    });

    page.querySelectorAll('[data-spend]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const nm = btn.getAttribute('data-spend');
        const pts = Number(btn.getAttribute('data-pts') || 0);
        if (!confirm('هيتسجّل طلب صرف ' + pts + ' نقطة من حساب ' + nm + '. متأكد؟')) return;
        btn.disabled = true;
        btn.textContent = 'بيسجّل…';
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
          btn.disabled = false;
          btn.textContent = 'جرّب تاني';
          ui.toast('تعذّر تسجيل الطلب');
        }
      });
    });
  };

  /* ---------- أحداث عامة موحّدة (بدون تكرار) ---------- */
  document.addEventListener('click', e => {
    const quick = e.target.closest && e.target.closest('[data-done-task]');
    if (quick) { e.preventDefault(); ui.taskSheet(quick.getAttribute('data-done-task'), 'done'); return; }
    const open = e.target.closest && e.target.closest('[data-task]');
    if (open) { e.preventDefault(); ui.taskSheet(open.getAttribute('data-task')); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const t = e.target.closest && e.target.closest('[data-task]');
    if (t && t.tagName !== 'BUTTON' && t.tagName !== 'A') {
      e.preventDefault();
      ui.taskSheet(t.getAttribute('data-task'));
    }
  });

  /* ---------- التشغيل ---------- */
  function startClock() {
    setInterval(() => {
      if (document.hidden) return;
      const clk = document.getElementById('topClock');
      if (clk) clk.textContent = u.cairoClock();
      const belt = document.getElementById('beltNow');
      if (belt) {
        belt.style.right = nowPercent() + '%';
        belt.setAttribute('data-t', u.cairoClock());
      }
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
        onFast: () => {
          clearTimeout(watchdog);
          CD.router.render(CD.router.parse());
        }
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
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
