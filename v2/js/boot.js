/* boot.js — تشغيل النسخة ٢: بناء الهيكل، أول تحميل، الراوتر، التحديث التلقائي */
(function (global) {
  'use strict';
  const CD = global.CD, u = CD.u, S = CD.S;

  function skeleton() {
    const page = document.getElementById('page');
    if (page && !page.innerHTML.trim()) page.innerHTML = '<div class="wrap">' + CD.ui.skels(3) + '</div>';
  }

  async function start() {
    CD.ui.shell();
    skeleton();
    /* التنقل بيتوصل قبل أي شبكة — لو طلب علّق، الصفحة تفضل قابلة للتنقل */
    window.addEventListener('hashchange', () => { try { CD.router.render(CD.router.parse()); } catch (e) { } });

    try { await CD.loadMatrix(); } catch (e) { }
    try { CD.ui.paintNav(CD.router.parse()); } catch (e) { }
    try { await CD.router.render(CD.router.parse()); } catch (e) { }

    /* حارس: لو الصفحة فضلت سكيليتون بعد ١٢ ثانية، بنقول للمستخدم بدل «بيحمّل» الأبدية */
    const watchdog = setTimeout(() => {
      const page = document.getElementById('page');
      if (!page || page.querySelector('.card, .hero, .empty, .errwarn, .ptitle')) return;
      page.innerHTML = '<div class="wrap"><div class="card"><div class="empty">التحميل واقف</div>' +
        '<p class="hint">مفيش رد من السيرفر. جرّب تحديث الصفحة، أو دوس على أي قسم من القايمة.</p>' +
        '<button class="btn gold wide" id="bootRetry" type="button">جرّب تاني</button></div></div>';
      const b = document.getElementById('bootRetry');
      if (b) b.addEventListener('click', () => location.reload());
    }, 12000);

    /* أول رسم بمجرد ما المصفوفة والخلايا والبنود توصل — الأرصدة والمشاهدات بيكمّلوا بعدها */
    try { await CD.loadAll({ force: true, onFast: () => { try { CD.router.render(CD.router.current); } catch (e) { } } }); } catch (e) { }
    clearTimeout(watchdog);
    try { await CD.router.render(CD.router.current); } catch (e) { }

    /* تحديث الحالات كل ٣٠ ثانية على صفحة المهام (وبنشوف لو اليوم اتغيّر) */
    setInterval(async () => {
      if (document.body.dataset.page !== 'tasks' || document.hidden) return;
      const y = window.scrollY;
      try {
        const newDay = CD.ensureDay();
        /* بعد نص الليل: اليوم بيتغيّر، فلازم نعيد البنود والمصفوفة كمان مش الخلايا بس */
        if (newDay) { await CD.loadContent(); await CD.loadMatrix(); }
        await CD.loadCells(newDay);
        await CD.router.render('tasks');
        window.scrollTo(0, y);
      } catch (e) { }
    }, 30000);

    /* أرصدة Flow كل ٣٠ دقيقة */
    setInterval(async () => {
      try {
        await CD.loadFlow();
        if (['balances', 'home'].indexOf(document.body.dataset.page) >= 0) CD.router.render(document.body.dataset.page);
      } catch (e) { }
    }, 30 * 60 * 1000);

    /* أول ما الصفحة ترجع للواجهة: لو البيانات بقالها أكتر من ٥ دقايق، حدّث */
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden) return;
      if (Date.now() - S.bootAt < 5 * 60 * 1000) return;
      try {
        const newDay = CD.ensureDay();
        if (newDay) { await CD.loadContent(); await CD.loadMatrix(); }
        await CD.loadCells(true); await CD.loadFlow(); await CD.router.render();
      } catch (e) { }
    });

    /* service worker */
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => { });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
