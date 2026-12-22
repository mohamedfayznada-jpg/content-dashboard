/* ==========================================================================
   view-loader.js — بيفصل الشكل عن المنطق.
   أي طبقة عرض بتسجّل نفسها في window.HQ_VIEWS[اسم] وبس.
   تبديل الشكل = ?view=2d أو ?view=3d، أو HQ.setView('3d') من الكود.
   المنطق (الغرف، الموظفين، المهام، الاجتماعات) ما بيتلمسش خالص.
   ========================================================================== */
(function () {
  const HQ = window.HQ = window.HQ || {};
  const qs = new URLSearchParams(location.search);
  const wanted = qs.get('view') || window.HQ_DEFAULT_VIEW || '2d';
  let active = null;

  function views() { return window.HQ_VIEWS || {}; }

  function proxy(view) {
    HQ.activeView = view;
    HQ.viewName = view.name;
    HQ.zoomIn = function () { if (view.zoomIn) return view.zoomIn.apply(view, arguments); };
    HQ.zoomOut = function () { if (view.zoomOut) return view.zoomOut.apply(view, arguments); };
    HQ.rotate = function () { if (view.rotate) return view.rotate.apply(view, arguments); };
    HQ.fit = function () { if (view.fit) return view.fit.apply(view, arguments); };
    HQ.focusRoom = function (id) { if (view.focusRoom) return view.focusRoom(id); };
    HQ.selftest = function () { return view.selftest ? view.selftest() : 'no selftest'; };
    HQ.cam = view.cam || null;
  }

  function mount(name) {
    const list = views();
    const view = list[name];
    if (!view) return false;
    if (active && active !== view && active.dispose) { try { active.dispose(); } catch (e) { } }
    const canvas = document.getElementById('cv');
    /* الطبقة اللي بتفشل في التركيب (WebGL مقفول على موبايل مثلاً) ما تسيبش الشاشة فاضية:
       بنرجع للـ٢د وبنسجّل السبب */
    try {
      const ok = view.init(canvas);
      if (ok === false) throw new Error('init رجّع false');
    } catch (e) {
      HQ.viewError = (e && e.message) || String(e);
      console.warn('view "' + name + '" failed:', HQ.viewError);
      /* البديل الأول: بطاقات الغرف على الثيم الفاتح، وبعدها الخريطة ٢د القديمة */
      const chain = ['cards', '2d'].filter(n => n !== name && list[n]);
      for (let i = 0; i < chain.length; i++) {
        try { list[chain[i]].init(canvas); active = list[chain[i]]; proxy(list[chain[i]]); return true; } catch (e2) { }
      }
      return false;
    }
    active = view;
    proxy(view);
    return true;
  }

  HQ.mountView = function () { return mount(wanted); };
  HQ.setView = function (name) {
    if (!mount(name)) return false;
    const u = new URL(location.href);
    u.searchParams.set('view', name);
    history.replaceState(null, '', u);
    return true;
  };
  HQ.views = function () { return Object.keys(views()); };

  /* الطبقة ٣د بتتحمّل كـmodule، فلو مطلوبة بنستناها شوية قبل ما نرجع للـ٢د */
  window.HQ_mountView = function () {
    if (mount(wanted)) return;
    let n = 0;
    const tick = () => {
      if (mount(wanted)) return;
      if (n++ < 40) return setTimeout(tick, 120);
      mount('cards') || mount('2d');
    };
    tick();
  };
})();
