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
    /* رسم فوري من الملفات المحلية، وبعدين الشبكة */
    await CD.loadMatrix();
    CD.ui.paintNav(CD.router.parse());
    await CD.router.render(CD.router.parse());
    try { await CD.loadAll({ force: true }); } catch (e) { }
    await CD.router.render(CD.router.current);

    window.addEventListener('hashchange', () => CD.router.render(CD.router.parse()));

    /* تحديث الحالات كل ٣٠ ثانية على صفحة المهام */
    setInterval(async () => {
      if (document.body.dataset.page !== 'tasks' || document.hidden) return;
      const y = window.scrollY;
      try { await CD.loadCells(); await CD.router.render('tasks'); window.scrollTo(0, y); } catch (e) { }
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
      try { await CD.loadCells(true); await CD.loadFlow(); await CD.router.render(); } catch (e) { }
    });

    /* service worker */
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(() => { });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(window);
