/* fx.js — حركات الواجهة (preview فقط)
   Motion v15.1.0 + bezier-easing v3.2.0 (مثبّتين في ./vendor/)
   القاعدة: حركة بس، مفيش أي تغيير في لون أو خط أو مسافة.
   كل حاجة متغلفة بـ try/catch: لو أي مكتبة فشلت الصفحة تكمل عادي. */
(function () {
  'use strict';

  var reduce = false;
  try { reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var M = window.Motion || null;
  var BE = window.BezierEasing;
  if (BE && typeof BE !== 'function' && BE.default) BE = BE.default;
  if (typeof BE !== 'function') BE = null;
  var ease = BE ? BE(0.22, 1, 0.36, 1) : function (t) { return 1 - Math.pow(1 - t, 3); };

  function arDigits(s) {
    return String(s).replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
  }

  /* ١) عدّاد رقمي — Bézier Easing على requestAnimationFrame */
  function countUp(el, dur) {
    try {
      if (!el || reduce || el.dataset.fxCount === '1') return;
      var raw = (el.textContent || '').trim();
      var m = raw.match(/^([\d٠-٩,\.]+)\s*(%?)$/);
      if (!m) return;
      var target = Number(arDigits(m[1]).replace(/,/g, ''));
      if (!isFinite(target) || target <= 0) return;
      var suffix = m[2] || '';
      el.dataset.fxCount = '1';
      var t0 = 0;
      var step = function (now) {
        if (!t0) t0 = now;
        var p = Math.min(1, (now - t0) / dur);
        el.textContent = Math.round(target * ease(p)) + suffix;
        if (p < 1) requestAnimationFrame(step); else el.textContent = target + suffix;
      };
      el.textContent = '0' + suffix;
      requestAnimationFrame(step);
    } catch (e) {}
  }

  /* ٢) كروت الأرصدة: دخول متتابع spring */
  function cards() {
    try {
      if (reduce || !M || !M.animate) return;
      var els = [].slice.call(document.querySelectorAll('.bal-card')).filter(function (el) { return el.dataset.fxIn !== '1'; });
      els.forEach(function (el, i) {
        el.dataset.fxIn = '1';
        try {
          M.animate(el, { opacity: [0, 1], transform: ['translateY(12px)', 'translateY(0px)'] },
            { duration: 0.38, delay: i * 0.04, easing: [0.22, 1, 0.36, 1] });
        } catch (e) { el.style.opacity = ''; el.style.transform = ''; }
        setTimeout(function () {
          var op = parseFloat(getComputedStyle(el).opacity);
          if (!(op > 0.9)) { el.style.opacity = ''; el.style.transform = ''; }
        }, 900);
      });
    } catch (e) {}
  }

  /* ٣) حلقة الإنجاز: تتعبأ من صفر */
  function ring() {
    try {
      var fill = document.querySelector('.ring-fill');
      if (!fill || reduce || fill.dataset.fxRing === '1') return;
      fill.dataset.fxRing = '1';
      var dash = parseFloat(fill.getAttribute('stroke-dasharray') || '0');
      var target = parseFloat(fill.getAttribute('stroke-dashoffset') || '0');
      if (!dash || !isFinite(target)) return;
      fill.style.transition = 'none';
      fill.style.strokeDashoffset = dash.toFixed(1) + 'px';
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          fill.style.transition = 'stroke-dashoffset .7s cubic-bezier(.22, 1, .36, 1)';
          fill.style.strokeDashoffset = target.toFixed(1) + 'px';
        });
      });
    } catch (e) {}
  }

  /* ٤) صفوف القوائم: انزلاق خفيف عند الظهور */
  function rows() {
    try {
      if (reduce || !M || !M.animate) return;
      var els = [].slice.call(document.querySelectorAll('.row, .item-row, .task-row, .panel-list > *'))
        .filter(function (el) { return el.dataset.fxRow !== '1'; }).slice(0, 14);
      els.forEach(function (el, i) {
        el.dataset.fxRow = '1';
        M.animate(el, { opacity: [0, 1], transform: ['translateY(6px)', 'translateY(0px)'] },
          { duration: 0.22, delay: Math.min(i * 0.024, 0.24), easing: [0.22, 1, 0.36, 1] });
      });
    } catch (e) {}
  }

  /* ٥) ضغطة الزرار: انضغاط بسيط */
  function press(el) {
    try {
      if (reduce || !M || !M.animate) return;
      M.animate(el, { transform: ['scale(0.97)', 'scale(1)'] }, { duration: 0.14, easing: [0.22, 1, 0.36, 1] });
    } catch (e) {}
  }

  function runPage() {
    countUp(document.querySelector('.balance-hero .big-num'), 700);
    countUp(document.querySelector('.ring-center b'), 700);
    ring();
    cards();
    rows();
  }

  var timer = null;
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(runPage, 60);
  }

  try {
    var page = document.getElementById('page');
    if (page) new MutationObserver(schedule).observe(page, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', schedule);
    window.addEventListener('hashchange', schedule);
    document.addEventListener('pointerdown', function (e) {
      var b = e.target && e.target.closest && e.target.closest('.btn, [data-done-task], .icon-btn');
      if (b) press(b);
    }, { passive: true });
    schedule();
  } catch (e) {}


  /* ٦) الشيت: يطلع من تحت بحركة مرنة (بدون تغيير أي شكل) */
  function sheetIn(host) {
    try {
      if (reduce || !M || !M.animate) return;
      var sh = host.querySelector('.sheet');
      if (!sh) return;
      M.animate(sh, { transform: ['translateY(48px)', 'translateY(0px)'] }, { duration: 0.32, easing: [0.22, 1, 0.36, 1] });
    } catch (e) {}
  }

  try {
    new MutationObserver(function (muts) {
      muts.forEach(function (m) {
        [].forEach.call(m.addedNodes || [], function (n) {
          if (n && n.nodeType === 1 && n.classList && n.classList.contains('sheet-host')) sheetIn(n);
        });
      });
    }).observe(document.body, { childList: true });
  } catch (e) {}

  window.FX = { countUp: countUp, cards: cards, ring: ring, rows: rows, sheetIn: sheetIn };
})();
