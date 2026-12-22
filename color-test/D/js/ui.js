/* ==========================================================================
   ui.js — مكوّنات الواجهة (هيدر، تنقل، كروت، شيت، توست)
   ========================================================================== */
(function (global) {
  'use strict';
  const { u, ROUTES } = global.CD;

  const ui = {};

  /* ---------- الهيكل ---------- */
  ui.shell = function () {
    const app = document.getElementById('app');
    if (!app || app.dataset.built) return;
    app.dataset.built = '1';
    app.innerHTML =
      '<header class="hdr" id="hdr">' +
      '<span class="ava"><img src="../portrait.jpg" alt="محمد فايز"></span>' +
      '<div class="who"><b>محمد فايز</b><span id="hdrSub">مدير إنتاج وصانع محتوى</span></div>' +
      '<button class="ibtn" id="btnRefresh" type="button" aria-label="تحديث البيانات" title="تحديث">⟳</button>' +
      '<button class="ibtn" id="btnMenu" type="button" aria-label="القائمة" title="القائمة">☰</button>' +
      '</header>' +
      '<nav class="nav" aria-label="أقسام اللوحة"><div class="inner" id="navInner"></div></nav>' +
      '<main id="page"></main>' +
      '<div class="drawer" id="drawer" role="dialog" aria-modal="true" aria-label="كل الصفحات">' +
      '<div class="ovl" data-close></div><div class="panel">' +
      '<div class="dh"><b>محمد فايز</b><small>لوحة المهام · نسخة ٢</small></div>' +
      '<div id="drawerLinks"></div>' +
      '<p class="hint">الحالة بتتحدّث من Supabase ومن ملفات الموقع. لو رقم مش معروف بنكتب «غير معروفة» بدل ما نخمّن.</p>' +
      '</div></div>';

    document.getElementById('navInner').innerHTML = ROUTES.map(r =>
      '<a href="#/' + r.key + '" data-nav="' + r.key + '"><i aria-hidden="true">' + r.icon + '</i><span>' + r.label + '</span></a>'
    ).join('');
    document.getElementById('drawerLinks').innerHTML = ROUTES.map(r =>
      '<a href="#/' + r.key + '" data-nav2="' + r.key + '"><i aria-hidden="true">' + r.icon + '</i><span>' + r.label + '</span></a>'
    ).join('');

    document.getElementById('btnMenu').addEventListener('click', () => ui.drawer(true));
    document.getElementById('drawer').addEventListener('click', e => {
      if (e.target.closest('[data-close]') || e.target.closest('a')) ui.drawer(false);
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') ui.drawer(false); });
    document.getElementById('btnRefresh').addEventListener('click', async e => {
      const b = e.currentTarget;
      b.classList.add('spin');
      try { await global.CD.loadAll({ force: true }); ui.toast('البيانات اتحدّثت'); global.CD.router.render(); }
      catch (err) { ui.toast('مش قادر أجيب البيانات — جرّب تاني'); }
      finally { b.classList.remove('spin'); }
    });
  };

  ui.drawer = function (on) {
    const d = document.getElementById('drawer');
    if (!d) return;
    d.classList.toggle('on', !!on);
    document.body.style.overflow = on ? 'hidden' : '';
  };

  ui.paintNav = function (key) {
    document.querySelectorAll('[data-nav],[data-nav2]').forEach(a => {
      const k = a.getAttribute('data-nav') || a.getAttribute('data-nav2');
      a.classList.toggle('on', k === key);
      if (k === key) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    const live = document.getElementById('hdrSub');
    if (live) {
      const st = global.CD.S;
      const up = (st.contentMeta && st.contentMeta.updated_at) || (st.matrix && st.matrix.updated_at);
      live.innerHTML = up ? 'آخر تحديث ' + u.hm(up) + ' · ' + u.age(up) : 'مدير إنتاج وصانع محتوى';
    }
  };

  /* ---------- عناصر ---------- */
  ui.section = function (title, sub, link) {
    return '<div class="sec"><h3>' + u.esc(title) + '</h3>' +
      (link ? '<a href="' + link.href + '">' + u.esc(link.text) + ' ›</a>' : '<span class="sub">' + u.esc(sub || '') + '</span>') + '</div>';
  };

  ui.hero = function (o) {
    /* لسه بنجيب حالة المهام: ما نعرضش «٠٪ · ٠ من ٤١» — رقم غلط بيقرا كأن مفيش شغل */
    if (o.loading) {
      return '<section class="hero"><div class="top"><span>' + u.esc(o.label || 'شغل النهاردة') + '</span><b>بيحسب…</b></div>' +
        '<div class="big"><b>—</b><span>بنقرا حالة المهام دلوقتي</span></div>' +
        '<div class="bar" role="progressbar" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100"><i style="width:0%"></i></div>' +
        '<div class="errwarn">الأرقام بتظهر أول ما حالة المهام توصل.</div></section>';
    }
    /* الرقم الكبير والنسبة والعدّادات كلهم من نفس المصدر: done ÷ total المعروضين */
    const total = Number(o.total || 0);
    const done = Number(o.done || 0);
    const unknown = o.pct === null;
    const pct = unknown ? null : (total > 0 ? Math.round(done / total * 100) : 0);
    const prev = o.prev ? '<div class="prevline">أمس: ' + u.ar(o.prev.done) + ' من ' + u.ar(o.prev.total) + '</div>' : '';
    return '<section class="hero">' +
      '<div class="top"><span>' + u.esc(o.label || 'شغل النهاردة') + '</span><b>' +
        (pct === null ? 'غير معروفة' : 'نسبة الإنجاز <bdi dir="ltr">' + u.ar(pct) + '%</bdi>') + '</b></div>' +
      prev +
      '<div class="big"><b>' + u.ar(done) + '</b><span>من ' + u.ar(total) + ' ' + u.esc(o.unit || 'خانة') + '</span></div>' +
      '<div class="bar" role="progressbar" aria-valuenow="' + (pct || 0) + '" aria-valuemin="0" aria-valuemax="100"><i style="width:' + (pct || 0) + '%"></i></div>' +
      (pct === null ? '<div class="errwarn">بيانات النهاردة مش محمّلة — الرقم ده مش معروف دلوقتي.</div>' : '') +
      (o.counts ? '<div class="grid4">' +
        '<div class="d"><b>' + u.ar(o.counts.done) + '</b><span>تم</span></div>' +
        '<div class="s"><b>' + u.ar(o.counts.scheduled) + '</b><span>مجدول</span></div>' +
        '<div class="b"><b>' + u.ar(o.counts.bad) + '</b><span>واقف</span></div>' +
        '<div class="p"><b>' + u.ar(o.counts.pending) + '</b><span>مستني</span></div>' +
        '</div>' : '') +
      (o.foot ? '<div class="prevline">' + u.esc(o.foot) + '</div>' : '') +
      '</section>';
  };

  ui.ring = function (pct, label) {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    return '<span class="ring" style="--p:' + p + '"><b><bdi dir="ltr">' + u.esc(label != null ? label : p + '%') + '</bdi></b></span>';
  };

  ui.row = function (o) {
    const meta = global.CD.statusMeta(o.status || 'pending');
    return '<button class="row" type="button"' + (o.attrs || '') + '>' +
      '<span class="dot" style="background:' + (o.color || meta.color) + '"></span>' +
      '<span class="tx"><b>' + u.esc(o.title) + '</b>' + (o.sub ? '<small>' + u.esc(o.sub) + '</small>' : '') + '</span>' +
      (o.status ? '<span class="st ' + meta.cls + '">' + meta.label + '</span>' : '') +
      '<span class="go" aria-hidden="true">›</span></button>';
  };

  ui.empty = function (text) { return '<div class="card"><div class="empty">' + u.esc(text) + '</div></div>'; };
  ui.skels = function (n) { return new Array(n || 3).fill('<div class="skel"></div>').join(''); };

  ui.postCard = function (o) {
    const plat = String(o.platform || '');
    const cls = plat.indexOf('تيك') >= 0 ? 'tt' : plat.indexOf('فيسبوك') >= 0 ? 'fb' : 'yt';
    const icon = plat.indexOf('يوتيوب') >= 0 ? '▶' : plat.indexOf('تيك') >= 0 ? '♪' : 'f';
    const thumb = o.thumb ? '<img src="' + u.esc(o.thumb) + '" alt="" loading="lazy">' : '';
    return '<article class="card post">' +
      '<div class="head"><span class="pav">' + icon + '</span><div class="n"><b>' + u.esc(o.account || '') + '</b><span>' + u.esc(plat) + '</span></div>' +
      (plat ? '<span class="badge ' + cls + '">' + u.esc(plat.split('·')[0].trim()) + '</span>' : '') + '</div>' +
      '<div class="thumb">' + thumb + (o.viewsTxt ? '<span class="views">' + u.esc(o.viewsTxt) + '</span>' : '') + '</div>' +
      '<div class="ttl">' + u.esc(o.title || '') + '</div>' +
      (o.meta ? '<div class="meta"><span class="dot" style="width:6px;height:6px;border-radius:50%;background:' + (o.metaOk ? '#2E7A63' : '#D9574A') + '"></span>' + u.esc(o.meta) + '</div>' : '') +
      '<div class="acts">' + (o.url ? '<a class="pri" href="' + u.esc(u.safeUrl(o.url)) + '" target="_blank" rel="noopener">افتح المحتوى ↗</a>' : '') +
      '<a href="' + (o.taskHref || '#/tasks') + '">التفاصيل</a></div></article>';
  };

  /* ---------- شيت ---------- */
  ui.sheet = function (o) {
    ui.closeSheet();
    const host = document.createElement('div');
    host.className = 'sheet-host';
    host.id = 'sheetHost';
    host.innerHTML = '<div class="sheet-ovl" data-close></div><div class="sheet" role="dialog" aria-modal="true" aria-label="' + u.esc(o.title || '') + '">' +
      '<div class="grab"></div>' +
      '<div class="sh"><b>' + u.esc(o.title || '') + '</b><button type="button" data-close aria-label="إغلاق">×</button></div>' +
      '<div id="sheetBody">' + (o.body || '') + '</div></div>';
    document.body.appendChild(host);
    /* نرجّع الفوكس لمكانه بعد الإغلاق */
    ui._lastFocus = document.activeElement;
    requestAnimationFrame(() => {
      host.classList.add('on');
      const first = host.querySelector('.sheet button, .sheet [href], .sheet input, .sheet select, .sheet textarea');
      if (first) { try { first.focus({ preventScroll: true }); } catch (e) { } }
    });
    host.addEventListener('click', e => { if (e.target.closest('[data-close]')) ui.closeSheet(); });
    if (!ui._esc) {
      ui._esc = e => {
        if (e.key === 'Escape') { ui.closeSheet(); return; }
        /* حبس الفوكس جوّه الشيت: Tab ما يخرجش للصفحة اللي تحته */
        if (e.key !== 'Tab') return;
        const h2 = document.getElementById('sheetHost');
        if (!h2) return;
        const f = h2.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      };
    }
    document.removeEventListener('keydown', ui._esc);
    document.addEventListener('keydown', ui._esc);
    if (o.onMount) o.onMount(document.getElementById('sheetBody'), () => ui.closeSheet());
    return host;
  };

  ui.closeSheet = function () {
    const h = document.getElementById('sheetHost');
    if (!h) return;
    h.classList.remove('on');
    if (ui._esc) document.removeEventListener('keydown', ui._esc);
    setTimeout(() => h.remove(), 240);
    const back = ui._lastFocus;
    ui._lastFocus = null;
    if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) { } }
  };

  ui.toast = function (msg, ms) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(ui._tt);
    ui._tt = setTimeout(() => t.classList.remove('on'), ms || 2600);
  };

  ui.confirmSheet = function (title, text, onYes, yesLabel) {
    ui.sheet({
      title: title,
      body: '<p class="hint">' + u.esc(text) + '</p><div style="display:flex;gap:8px;margin-top:12px">' +
        '<button class="btn ink wide" id="cfYes">' + u.esc(yesLabel || 'تأكيد') + '</button>' +
        '<button class="btn ghost wide" data-close>إلغاء</button></div>',
      onMount(body, close) {
        body.querySelector('#cfYes').addEventListener('click', () => { close(); onYes(); });
      }
    });
  };

  global.CD.ui = ui;
})(window);
