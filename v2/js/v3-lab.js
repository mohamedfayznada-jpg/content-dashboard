/* ==========================================================================
   v3-lab.js — تلات اتجاهات تصميم للرئيسية (٣٩٠px) عشان محمد يختار
   A) كونسول ليلي      → index.html?v3a#/home
   B) مجلد تنفيذي      → index.html?v3b#/home
   C) لوحة عمليات      → index.html?v3c#/home
   نفس الداتا (CD.dayStats)، نفس شيتات التفاصيل، مفيش أي كتابة في الداتا.
   ========================================================================== */
(function (global) {
  'use strict';
  const CD = global.CD, u = CD.u, S = CD.S, ui = CD.ui;
  const L = {};

  /* ---------- أدوات مشتركة ---------- */
  const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  function dayParts() {
    const d = S.day ? new Date(S.day + 'T12:00:00') : new Date();
    return { dow: DAYS[d.getDay()], day: d.getDate(), mon: MONTHS[d.getMonth()], year: d.getFullYear() };
  }
  function nowMin() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
  function mins(t) { try { const v = u.tmin(t); return isFinite(v) ? v : null; } catch (e) { return null; } }
  /* الأرقام لاتينية جوه bdi عشان ما تتقلبش في السياق العربي */
  const ARD = '٠١٢٣٤٥٦٧٨٩';
  const hind = n => String(n).replace(/\d/g, d => ARD[+d]);
  function t12(t) {
    const m = mins(t);
    if (m == null) return '';
    const h = Math.floor(m / 60) % 24, mm = m % 60, h12 = h % 12 || 12;
    return '<bdi dir="ltr">' + h12 + ':' + String(mm).padStart(2, '0') + '</bdi> ' + (h < 12 ? 'ص' : 'م');
  }
  function t24(t) {
    const m = mins(t);
    if (m == null) return '';
    const h = Math.floor(m / 60) % 24, mm = m % 60;
    return '<bdi dir="ltr">' + String(h).padStart(2, '0') + ':' + String(mm).padStart(2, '0') + '</bdi>';
  }

  function needsDecision(it) {
    const st = it.status || 'pending';
    const why = String(it.reason || it.blocker || '');
    return st === 'failed' || st === 'blocked' || /قرار|موقوف|محتاج|مستني/.test(why);
  }

  function prep() {
    const st = CD.dayStats();
    const items = (st.items || []).slice();
    const dec = items.filter(needsDecision).slice(0, 3);
    const running = items.filter(x => x.status === 'scheduled' || x.status === 'in_progress')
      .sort((a, b) => (mins(a.time) || 9999) - (mins(b.time) || 9999));
    const done = items.filter(x => x.status === 'done')
      .sort((a, b) => (mins(a.time) || 0) - (mins(b.time) || 0));
    const idle = items.filter(x => x.status !== 'done' && x.status !== 'scheduled' && x.status !== 'in_progress' && !needsDecision(x));
    return { st, items, dec, running, done, idle, allDec: items.filter(needsDecision).length };
  }

  /* نفس اللي بيتعمل في views-v3: مربوط بمهمة → شيت المهمة، مش مربوط → شيت معلومات */
  function attrs(it, doneBtn) {
    const t = CD.taskForItem(it);
    const open = t ? ' data-task="' + u.esc(t.id) + '"' : ' data-v3item="' + (CD.dayStats().items || []).indexOf(it) + '"';
    const quick = doneBtn && t ? ' data-done-task="' + u.esc(t.id) + '"' : '';
    return { open: open, quick: quick, task: t };
  }
  function itemSheet(it) {
    const st = CD.statusMeta(it.status || 'pending');
    const row = (k, v) => '<div class="kv"><span>' + u.esc(k) + '</span><b>' + v + '</b></div>';
    ui.sheet({
      title: it.title || '',
      body:
        (it.platform ? row('المنصة', u.esc(it.platform)) : '') +
        (it.time ? row('الوقت', t12(it.time)) : '') +
        row('الحالة', u.esc(st.label)) +
        (it.reason ? row('السبب', u.esc(it.reason)) : '') +
        '<p class="hint" style="margin-top:12px">البند ده لسه مش مربوط بمهمة في المصفوفة، فمفيش شيت مهمة يفتح.</p>'
    });
  }

  /* ---------- CSS المشترك + الخاص بكل اتجاه ---------- */
  const BASE = `
  body.lab{--lab:1}
  body.lab .hdr,body.lab .nav{display:none!important}
  body.lab #page{padding:0!important;max-width:none!important}
  body.lab .wrap{padding:0!important;max-width:none!important}
  body.lab #app{max-width:none!important}
  .lab-root{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;font-family:'Noto Kufi',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
  .lab-root *{box-sizing:border-box}
  .lab-nav{display:flex;gap:0;justify-content:space-around;align-items:center;font-size:10px;letter-spacing:.02em}
  .lab-nav a{text-decoration:none;padding:8px 4px}
  `;

  const CSS_A = `
  .A{background:#0A0A0A;color:#F2EFE6;background-image:radial-gradient(120% 70% at 50% 8%,#16130E 0%,#0A0A0A 62%)}
  .A .Ah{display:flex;justify-content:space-between;align-items:center;padding:18px 20px 14px;border-bottom:1px solid #1A1712}
  .A .Amf{font-family:'Lemonada';font-weight:700;font-size:15px;color:#F5C542;letter-spacing:.02em}
  .A .Adate{font-size:10.5px;color:#7A7568}
  .A .Abody{flex:1;display:flex;flex-direction:column;justify-content:center;padding:0 22px 6px;position:relative}
  .A .Aeyebrow{font-size:10.5px;color:#F5C542;letter-spacing:.14em;margin-bottom:14px}
  .A .Atitle{font-family:'Lemonada';font-weight:700;font-size:28px;line-height:1.45;margin:0 0 16px;color:#FFFDF6;letter-spacing:-.01em}
  .A .Awhy{font-size:13px;line-height:1.9;color:#C9B98A;margin:0 0 10px}
  .A .Ameta{font-size:11px;color:#6E695D;margin-bottom:26px}
  .A .Aacts{display:flex;gap:10px}
  .A .Aacts button{font:inherit;font-size:13px;font-weight:700;padding:14px 0;border-radius:2px;cursor:pointer;flex:1;border:1px solid #F5C542}
  .A .Ago{background:#F5C542;color:#0A0A0A}
  .A .Aout{background:transparent;color:#F5C542}
  .A .Adots{display:flex;gap:7px;margin-top:26px;align-items:center}
  .A .Adots button{width:26px;height:3px;border:0;background:#2A2822;padding:0;cursor:pointer}
  .A .Adots button[aria-current="true"]{background:#F5C542}
  .A .Aempty{font-size:13px;color:#8A8474;line-height:2}
  .A .Afoot{border-top:1px solid #1D1B17;padding:0}
  .A .Anext{display:flex;justify-content:space-between;align-items:center;padding:14px 22px;font-size:11.5px;color:#BDB6A4}
  .A .Anext b{font-family:'IBM Plex Mono';font-weight:600;color:#F5C542;font-size:12px}
  .A .lab-nav{border-top:1px solid #1D1B17;padding:6px 0 10px}
  .A .lab-nav a{color:#6E695D}
  .A .lab-nav a[aria-current="page"]{color:#F5C542}
  `;

  const CSS_B = `
  .B{background:#F6F1E6;color:#17140E}
  .B .Btop{display:flex;justify-content:space-between;align-items:baseline;padding:20px 22px 6px;font-size:9.5px;letter-spacing:.06em;color:#6E6455;border-bottom:2px solid #17140E;margin:0 22px}
  .B .Bmast{padding:14px 22px 0}
  .B .Bmast h1{font-family:'Amiri';font-weight:700;font-size:34px;margin:0;line-height:1.2}
  .B .Bmast p{font-family:'Amiri';font-size:13px;color:#6E6455;margin:4px 0 0}
  .B .Bbody{flex:1;padding:6px 22px 10px}
  .B h2{font-family:'Amiri';font-weight:700;font-size:15px;margin:22px 0 10px;display:flex;gap:8px;align-items:baseline;border-bottom:1px solid #CFC5AF;padding-bottom:5px}
  .B h2 span{font-size:10px;letter-spacing:.1em;color:#9A6B2F;font-family:'Noto Kufi'}
  .B .Bdec{list-style:none;margin:0;padding:0}
  .B .Bdec li{display:flex;gap:12px;padding:12px 0;border-bottom:1px dotted #CFC5AF}
  .B .Bdec li:last-child{border-bottom:0}
  .B .Bn{font-family:'Amiri';font-size:20px;color:#9A6B2F;line-height:1;padding-top:2px;min-width:16px}
  .B .Bt{font-family:'Amiri';font-weight:700;font-size:16px;line-height:1.55;margin:0}
  .B .Bwhy{font-family:'Amiri';font-size:13px;font-style:italic;color:#5C5245;margin:3px 0 0;line-height:1.7}
  .B .Bmeta{font-size:10px;color:#857A69;margin:4px 0 0;letter-spacing:.02em}
  .B .Bacts{display:flex;gap:14px;margin-top:8px}
  .B .Bacts button{font:inherit;font-size:11.5px;background:none;border:0;padding:2px 0;cursor:pointer;color:#17140E;border-bottom:1px solid #17140E}
  .B .Bacts button.Bgo{color:#9A6B2F;border-color:#9A6B2F}
  .B .Btl{list-style:none;margin:0;padding:0;position:relative}
  .B .Btl:before{content:'';position:absolute;right:44px;top:6px;bottom:6px;width:1px;background:#D7CDB8}
  .B .Btl li{display:flex;gap:14px;padding:9px 0;align-items:flex-start;position:relative}
  .B .Btl time{font-family:'IBM Plex Mono';font-weight:500;font-size:10.5px;color:#6E6455;min-width:38px;padding-top:2px}
  .B .Btl .Bdot{position:absolute;right:40px;top:15px;width:7px;height:7px;border-radius:50%;background:#F6F1E6;border:1px solid #9A6B2F}
  .B .Btl .Bx{flex:1;padding-right:14px}
  .B .Btl b{font-size:12.5px;font-weight:400;font-family:'Noto Kufi'}
  .B .Btl small{display:block;font-size:10px;color:#857A69;margin-top:2px}
  .B .Bdone{opacity:.62}
  .B .Bdone .Bdot{border-color:#1F7A54;background:#1F7A54}
  .B .Bempty{font-family:'Amiri';font-size:13px;color:#6E6455;line-height:1.9}
  .B .Bfoot{border-top:2px solid #17140E;margin:14px 22px 0;padding:8px 0 0;font-size:9px;color:#857A69;letter-spacing:.04em}
  .B .lab-nav{border-top:1px solid #CFC5AF;margin-top:12px;padding:6px 0 10px;color:#6E6455}
  .B .lab-nav a{color:#6E6455}
  .B .lab-nav a[aria-current="page"]{color:#17140E;font-weight:700}
  `;

  const CSS_C = `
  .C{background:#0F1518;color:#D7E2E6;background-image:linear-gradient(#131B1F 1px,transparent 1px),linear-gradient(90deg,#131B1F 1px,transparent 1px);background-size:34px 34px;background-position:-1px -1px}
  .C .Cbar{display:flex;align-items:center;gap:8px;padding:12px 16px;background:#131B1F;border-bottom:1px solid #223037;font-family:'IBM Plex Mono';font-weight:500;font-size:10px;letter-spacing:.12em;color:#7F949B}
  .C .Clive{width:6px;height:6px;background:#35D0A5;border-radius:50%;box-shadow:0 0 6px #35D0A5}
  .C .Cbar .Csp{flex:1}
  .C .Cgrid{flex:1;padding:14px 14px 6px;display:flex;flex-direction:column;gap:12px}
  .C .Cp{background:#131B1F;border:1px solid #223037;border-radius:2px;padding:0 0 4px}
  .C .Cp h4{margin:0;padding:9px 12px;font-size:10px;letter-spacing:.1em;color:#7F949B;display:flex;align-items:center;gap:8px;border-bottom:1px solid #1C282D;font-weight:400}
  .C .Cp h4 i{font-style:normal;font-family:'IBM Plex Mono';font-weight:600;color:#E8B84B;margin-right:auto}
  .C .Crow{display:flex;gap:9px;align-items:flex-start;padding:9px 12px;border-bottom:1px solid #1A2429}
  .C .Crow:last-child{border-bottom:0}
  .C .Csq{width:7px;height:7px;flex:0 0 auto;margin-top:6px;background:#E8B84B}
  .C .Csq.bad{background:#E2603F}
  .C .Csq.ok{background:#35D0A5}
  .C .Crow .Ct{flex:1;min-width:0}
  .C .Crow b{display:block;font-size:12px;font-weight:400;line-height:1.6}
  .C .Crow small{display:block;font-size:10px;color:#8FA3AA;margin-top:3px;line-height:1.6}
  .C .Cbtns{display:flex;gap:6px;margin-top:6px}
  .C .Cbtns button{font:inherit;font-size:10.5px;padding:6px 12px;border-radius:2px;cursor:pointer;border:1px solid #2C3B42;background:transparent;color:#B9C9CF}
  .C .Cbtns button.Cgo{background:#E8B84B;border-color:#E8B84B;color:#0F1518;font-weight:700}
  .C .Crun{display:flex;gap:10px;align-items:center;padding:8px 12px}
  .C .Crun .Ctm{font-family:'IBM Plex Mono';font-weight:500;font-size:10px;color:#8FA3AA;min-width:34px}
  .C .Crun .Cx{flex:1;min-width:0}
  .C .Crun b{font-size:11.5px;font-weight:400;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .C .Cbar2{height:4px;background:#172228;margin-top:6px;position:relative;overflow:visible}
  .C .Cbar2 i{position:absolute;top:0;bottom:0;right:0;background:linear-gradient(90deg,#2A5566,#4E9BB0)}
  .C .Cbar2 u{position:absolute;top:-3px;width:2px;height:9px;background:#E8B84B}
  .C .Cdone{display:flex;flex-wrap:wrap;gap:5px;padding:10px 12px}
  .C .Cdone span{width:22px;height:22px;border:1px solid #2C3B42;display:flex;align-items:center;justify-content:center;font-size:10px;color:#35D0A5;font-family:'IBM Plex Mono'}
  .C .Csys{font-family:'IBM Plex Mono';font-weight:500;font-size:9px;letter-spacing:.08em;color:#5F757D;display:flex;gap:14px;padding:2px 4px 6px}
  .C .Csys em{font-style:normal;color:#35D0A5}
  .C .Csys em.no{color:#E2603F}
  .C .Cempty{font-size:11.5px;color:#8FA3AA;padding:12px;line-height:1.9}
  .C .lab-nav{border-top:1px solid #223037;background:#131B1F;padding:6px 0 10px}
  .C .lab-nav a{color:#5F757D}
  .C .lab-nav a[aria-current="page"]{color:#E8B84B}
  `;

  const NAV = (active) => '<nav class="lab-nav">' +
    [['#/home', 'اليوم'], ['#/tasks', 'المهام'], ['#/company', 'الشركة'], ['#/balances', 'الأرصدة']]
      .map(([h, t]) => '<a href="' + h + '"' + (h === active ? ' aria-current="page"' : '') + '>' + t + '</a>').join('') +
    '</nav>';

  /* ======================= A) كونسول ليلي ======================= */
  L.A = function (page) {
    const d = prep(), dp = dayParts();
    let idx = 0;

    function card() {
      if (!d.dec.length) return '<div class="Aempty">مفيش حاجة مستنية قرارك دلوقتي.</div>';
      const it = d.dec[idx], a = attrs(it, true);
      return '<div class="Aeyebrow">قرار ' + u.ar(idx + 1) + ' من ' + u.ar(d.dec.length) + '</div>' +
        '<h1 class="Atitle">' + u.esc(it.title || '') + '</h1>' +
        '<p class="Awhy">' + u.esc(String(it.reason || it.blocker || 'مستني قرارك').trim()) + '</p>' +
        '<div class="Ameta">' + u.esc([it.platform, it.time].filter(Boolean).join(' · ')) + '</div>' +
        '<div class="Aacts"><button type="button" class="Ago"' + a.quick + '>تم</button>' +
        '<button type="button" class="Aout"' + a.open + '>افتح الشيت</button></div>' +
        '<div class="Adots">' + d.dec.map((_, i) => '<button type="button" data-agoto="' + i + '" aria-current="' + (i === idx) + '" aria-label="قرار ' + (i + 1) + '"></button>').join('') + '</div>';
    }

    function paint() {
      const box = page.querySelector('.Abody');
      if (box) box.innerHTML = card();
    }

    page.innerHTML = '<div class="lab-root A">' +
      '<header class="Ah"><span class="Amf">mf</span><span class="Adate">' + dp.dow + ' · ' + u.ar(dp.day) + ' ' + dp.mon + '</span></header>' +
      '<main class="Abody">' + card() + '</main>' +
      '<footer class="Afoot">' +
      '<div class="Anext"><span>' + (d.running.length ? 'بيتنفّذ دلوقتي' : 'مفيش حاجة مجدولة') + '</span>' +
      (d.running.length ? '<b>' + u.ar(d.running.length) + '</b>' : '<b>—</b>') + '</div>' +
      NAV('#/home') + '</footer></div>';

    page.onclick = e => {
      const b = e.target.closest && e.target.closest('[data-agoto]');
      if (b) { idx = Number(b.getAttribute('data-agoto')); paint(); }
    };
    return '';
  };

  /* ======================= B) مجلد تنفيذي ======================= */
  L.B = function (page) {
    const d = prep(), dp = dayParts();
    const decHtml = d.dec.length ? '<ol class="Bdec">' + d.dec.map((it, i) => {
      const a = attrs(it, true);
      return '<li><span class="Bn">' + hind(i + 1) + '</span><div>' +
        '<h3 class="Bt">' + u.esc(it.title || '') + '</h3>' +
        '<p class="Bwhy">' + u.esc(String(it.reason || it.blocker || 'مستني قرارك').trim()) + '</p>' +
        '<p class="Bmeta">' + u.esc([it.platform, it.time].filter(Boolean).join(' · ')) + '</p>' +
        '<div class="Bacts"><button type="button" class="Bgo"' + a.quick + '>تم</button>' +
        '<button type="button"' + a.open + '>افتح الشيت</button></div></div></li>';
    }).join('') + '</ol>' : '<p class="Bempty">لا شيء يحتاج قرارًا الآن.</p>';

    const tl = arr => arr.length ? '<ul class="Btl">' + arr.map(it => {
      const a = attrs(it, false);
      return '<li><time>' + t12(it.time) + '</time><span class="Bdot"></span>' +
        '<span class="Bx" role="button" tabindex="0"' + a.open + '><b>' + u.esc(it.title || '') + '</b>' +
        '<small>' + u.esc(it.platform || '') + '</small></span></li>';
    }).join('') + '</ul>' : '<p class="Bempty">لا شيء.</p>';

    page.innerHTML = '<div class="lab-root B">' +
      '<div class="Btop"><span>مذكرة تنفيذية</span><span>' + dp.dow + ' · ' + hind(dp.day) + ' ' + dp.mon + ' ' + hind(dp.year) + '</span></div>' +
      '<div class="Bmast"><h1>النهاردة</h1><p>' +
      (d.allDec ? hind(Math.min(3, d.allDec)) + ' قرارات · ' + hind(d.running.length) + ' بند جاري · ' + hind(d.done.length) + ' تم'
        : 'مفيش قرارات · ' + hind(d.running.length) + ' بند جاري · ' + hind(d.done.length) + ' تم') + '</p></div>' +
      '<div class="Bbody">' +
      '<h2><span>أولًا</span> ما يحتاج قرارًا</h2>' + decHtml +
      '<h2><span>ثانيًا</span> الجاري تنفيذه</h2>' + tl(d.running) +
      (d.idle.length ? '<h2><span>ثالثًا</span> مستني دوره</h2>' + tl(d.idle) : '') +
      '<h2><span>' + (d.idle.length ? 'رابعًا' : 'ثالثًا') + '</span> ما تم</h2>' +
      '<div class="Bdone">' + tl(d.done) + '</div>' +
      '</div>' +
      '<div class="Bfoot">أُعدّت آليًا من بيانات اللوحة · ' + (S.matrix && S.matrix.updated_at ? 'آخر تحديث ' + t12(u.hm(S.matrix.updated_at)) : 'مصدر البيانات: المحتوى') + '</div>' +
      NAV('#/home') + '</div>';
    return '';
  };

  /* ======================= C) لوحة عمليات ======================= */
  L.C = function (page) {
    const d = prep();
    const now = nowMin();
    const DAY0 = 6 * 60, DAY1 = 24 * 60;
    const pos = t => { const m = mins(t); if (m == null) return null; return Math.max(0, Math.min(100, (m - DAY0) / (DAY1 - DAY0) * 100)); };

    const decRows = d.dec.length ? d.dec.map(it => {
      const a = attrs(it, true);
      const bad = /موقوف|قرار|محتاج|مستني/.test(String(it.reason || '')) || it.status === 'blocked' || it.status === 'failed';
      return '<div class="Crow"><span class="Csq' + (bad ? ' bad' : '') + '"></span><div class="Ct">' +
        '<b>' + u.esc(it.title || '') + '</b>' +
        '<small>' + u.esc(String(it.reason || it.blocker || 'مستني قرارك').trim()) + ' · ' + u.esc(it.platform || '') + '</small>' +
        '<div class="Cbtns"><button type="button" class="Cgo"' + a.quick + '>تم</button>' +
        '<button type="button"' + a.open + '>فتح</button></div></div></div>';
    }).join('') : '<div class="Cempty">مفيش قرارات معلّقة.</div>';

    const runRows = d.running.length ? d.running.map(it => {
      const a = attrs(it, false);
      const p = pos(it.time), n = pos(now / 60);
      return '<div class="Crun" role="button" tabindex="0"' + a.open + '>' +
        '<span class="Ctm">' + t24(it.time) + '</span><span class="Cx"><b>' + u.esc(it.title || '') + '</b>' +
        '<span class="Cbar2"><i style="width:' + (p == null ? 0 : p) + '%"></i>' +
        (n != null ? '<u style="right:' + n + '%"></u>' : '') + '</span></span></div>';
    }).join('') : '<div class="Cempty">مفيش حاجة مجدولة.</div>';

    const doneSq = d.done.length ? d.done.map(() => '<span>✓</span>').join('') : '';

    const src = CD.S.sources || {};
    const s = k => src[k] === 'ok' ? '<em>' + k.toUpperCase() + '</em>' : (src[k] === 'err' ? '<em class="no">' + k.toUpperCase() + '</em>' : '<em class="no">' + k.toUpperCase() + '</em>');

    page.innerHTML = '<div class="lab-root C">' +
      '<div class="Cbar"><span class="Clive"></span>OPS<span class="Csp"></span><bdi dir="ltr">' + String(new Date().getHours()).padStart(2, '0') + ':' + String(new Date().getMinutes()).padStart(2, '0') + '</bdi></div>' +
      '<div class="Cgrid">' +
      '<section class="Cp"><h4>قرارات معلّقة <i>' + u.ar(d.dec.length) + '</i></h4>' + decRows + '</section>' +
      '<section class="Cp"><h4>قيد التنفيذ <i>' + u.ar(d.running.length) + '</i></h4>' + runRows + '</section>' +
      '<section class="Cp"><h4>منجز النهاردة <i>' + u.ar(d.done.length) + '</i></h4>' +
      (d.done.length ? '<div class="Cdone">' + doneSq + '</div>' : '<div class="Cempty">لسه مفيش منجز.</div>') + '</section>' +
      '<div class="Csys"><span>SRC</span>' + s('content') + s('cells') + s('flow') + '</div>' +
      '</div>' + NAV('#/home') + '</div>';
    return '';
  };

  /* ---------- تشغيل ---------- */
  const m = /[?&]v3([abc])\b/.exec(location.search);
  if (!m) return;
  const which = m[1].toUpperCase();
  const view = L[which];

  const style = document.createElement('style');
  style.id = 'lab-css';
  style.textContent = BASE + (which === 'A' ? CSS_A : which === 'B' ? CSS_B : CSS_C);
  document.head.appendChild(style);

  function clearLab() {
    document.body.classList.remove('lab');
    document.body.style.background = '';
  }

  CD.views.home = function (page) {
    document.body.classList.add('lab');
    document.body.style.background = which === 'A' ? '#0A0A0A' : which === 'B' ? '#F6F1E6' : '#0F1518';
    page.className = '';
    view(page);
    return '';
  };

  /* زرار «تم» السريع: يفتح الشيت والحالة «تم» مختارة — مفيش كتابة غير بعد «حفظ» */
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-done-task]');
    if (b) {
      e.preventDefault(); e.stopPropagation();
      if (CD.taskSheet) CD.taskSheet(b.getAttribute('data-done-task'), 'done');
      return;
    }
    const q = e.target.closest && e.target.closest('[data-v3item]');
    if (q) {
      e.preventDefault(); e.stopPropagation();
      const it = (CD.dayStats().items || [])[Number(q.getAttribute('data-v3item'))];
      if (it) itemSheet(it);
    }
  }, true);

  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const q = e.target.closest && (e.target.closest('[data-v3item]') || e.target.closest('[data-task]'));
    if (!q) return;
    e.preventDefault();
    if (q.hasAttribute('data-task') && CD.taskSheet) CD.taskSheet(q.getAttribute('data-task'));
    else {
      const it = (CD.dayStats().items || [])[Number(q.getAttribute('data-v3item'))];
      if (it) itemSheet(it);
    }
  });

  window.addEventListener('hashchange', () => { if (!/^#\/home\b/.test(location.hash || '#/home')) clearLab(); });

  CD.lab = { which: which, views: L };
})(window);
