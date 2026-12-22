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
  .A{background:#FAF9F6;color:#FFFFFF;background-image:radial-gradient(120% 70% at 50% 8%,#EFE9FF 0%,#FAF9F6 62%)}
  .A .Ah{display:flex;justify-content:space-between;align-items:center;padding:18px 20px 14px;border-bottom:1px solid #EFE9FF}
  .A .Amf{font-family:'Lemonada';font-weight:700;font-size:15px;color:#4300C9;letter-spacing:.02em}
  .A .Adate{font-size:10.5px;color:#4A4A46}
  .A .Abody{flex:1;display:flex;flex-direction:column;justify-content:center;padding:0 22px 6px;position:relative}
  .A .Aeyebrow{font-size:10.5px;color:#4300C9;letter-spacing:.14em;margin-bottom:14px}
  .A .Atitle{font-family:'Lemonada';font-weight:700;font-size:28px;line-height:1.45;margin:0 0 16px;color:#FFFFFF;letter-spacing:-.01em}
  .A .Awhy{font-size:13px;line-height:1.9;color:#97948B;margin:0 0 10px}
  .A .Ameta{font-size:11px;color:#4A4A46;margin-bottom:26px}
  .A .Aacts{display:flex;gap:10px}
  .A .Aacts button{font:inherit;font-size:13px;font-weight:700;padding:14px 0;border-radius:2px;cursor:pointer;flex:1;border:1px solid #4300C9}
  .A .Ago{background:#4300C9;color:#FAF9F6}
  .A .Aout{background:transparent;color:#4300C9}
  .A .Adots{display:flex;gap:7px;margin-top:26px;align-items:center}
  .A .Adots button{width:26px;height:3px;border:0;background:#F1EFE8;padding:0;cursor:pointer}
  .A .Adots button[aria-current="true"]{background:#4300C9}
  .A .Aempty{font-size:13px;color:#4A4A46;line-height:2}
  .A .Afoot{border-top:1px solid #EFE9FF;padding:0}
  .A .Anext{display:flex;justify-content:space-between;align-items:center;padding:14px 22px;font-size:11.5px;color:#97948B}
  .A .Anext b{font-family:'IBM Plex Mono';font-weight:600;color:#4300C9;font-size:12px}
  .A .lab-nav{border-top:1px solid #EFE9FF;padding:6px 0 10px}
  .A .lab-nav a{color:#4A4A46}
  .A .lab-nav a[aria-current="page"]{color:#4300C9}
  `;

  const CSS_B = `
  .B{background:#FFFFFF;color:#EFE9FF}
  .B .Btop{display:flex;justify-content:space-between;align-items:baseline;padding:20px 22px 6px;font-size:9.5px;letter-spacing:.06em;color:#4A4A46;border-bottom:2px solid #EFE9FF;margin:0 22px}
  .B .Bmast{padding:14px 22px 0}
  .B .Bmast h1{font-family:'Amiri';font-weight:700;font-size:34px;margin:0;line-height:1.2}
  .B .Bmast p{font-family:'Amiri';font-size:13px;color:#4A4A46;margin:4px 0 0}
  .B .Bbody{flex:1;padding:6px 22px 10px}
  .B h2{font-family:'Amiri';font-weight:700;font-size:15px;margin:22px 0 10px;display:flex;gap:8px;align-items:baseline;border-bottom:1px solid #E4E1D8;padding-bottom:5px}
  .B h2 span{font-size:10px;letter-spacing:.1em;color:#36009F;font-family:'Noto Kufi'}
  .B .Bdec{list-style:none;margin:0;padding:0}
  .B .Bdec li{display:flex;gap:12px;padding:12px 0;border-bottom:1px dotted #E4E1D8}
  .B .Bdec li:last-child{border-bottom:0}
  .B .Bn{font-family:'Amiri';font-size:20px;color:#36009F;line-height:1;padding-top:2px;min-width:16px}
  .B .Bt{font-family:'Amiri';font-weight:700;font-size:16px;line-height:1.55;margin:0}
  .B .Bwhy{font-family:'Amiri';font-size:13px;font-style:italic;color:#4A4A46;margin:3px 0 0;line-height:1.7}
  .B .Bmeta{font-size:10px;color:#4A4A46;margin:4px 0 0;letter-spacing:.02em}
  .B .Bacts{display:flex;gap:14px;margin-top:8px}
  .B .Bacts button{font:inherit;font-size:11.5px;background:none;border:0;padding:2px 0;cursor:pointer;color:#EFE9FF;border-bottom:1px solid #EFE9FF}
  .B .Bacts button.Bgo{color:#36009F;border-color:#36009F}
  .B .Btl{list-style:none;margin:0;padding:0;position:relative}
  .B .Btl:before{content:'';position:absolute;right:44px;top:6px;bottom:6px;width:1px;background:#E4E1D8}
  .B .Btl li{display:flex;gap:14px;padding:9px 0;align-items:flex-start;position:relative}
  .B .Btl time{font-family:'IBM Plex Mono';font-weight:500;font-size:10.5px;color:#4A4A46;min-width:38px;padding-top:2px}
  .B .Btl .Bdot{position:absolute;right:40px;top:15px;width:7px;height:7px;border-radius:50%;background:#FFFFFF;border:1px solid #36009F}
  .B .Btl .Bx{flex:1;padding-right:14px}
  .B .Btl b{font-size:12.5px;font-weight:400;font-family:'Noto Kufi'}
  .B .Btl small{display:block;font-size:10px;color:#4A4A46;margin-top:2px}
  .B .Bdone{opacity:.62}
  .B .Bdone .Bdot{border-color:#0F6B44;background:#0F6B44}
  .B .Bempty{font-family:'Amiri';font-size:13px;color:#4A4A46;line-height:1.9}
  .B .Bfoot{border-top:2px solid #EFE9FF;margin:14px 22px 0;padding:8px 0 0;font-size:9px;color:#4A4A46;letter-spacing:.04em}
  .B .lab-nav{border-top:1px solid #E4E1D8;margin-top:12px;padding:6px 0 10px;color:#4A4A46}
  .B .lab-nav a{color:#4A4A46}
  .B .lab-nav a[aria-current="page"]{color:#EFE9FF;font-weight:700}
  `;

  const CSS_C = `
  .C{background:#FFFFFF;color:#0E0E0E;background-image:linear-gradient(#FAF9F6 1px,transparent 1px),linear-gradient(90deg,#FAF9F6 1px,transparent 1px);background-size:34px 34px;background-position:-1px -1px}
  .C .Cbar{display:flex;align-items:center;gap:8px;padding:12px 16px;background:#FAF9F6;border-bottom:1px solid #CFCBC0;font-family:'IBM Plex Mono';font-weight:500;font-size:10px;letter-spacing:.12em;color:#74726A}
  .C .Clive{width:6px;height:6px;background:#0F6B44;border-radius:50%;box-shadow:0 0 6px #0F6B44}
  .C .Cbar .Csp{flex:1}
  .C .Cgrid{flex:1;padding:14px 14px 6px;display:flex;flex-direction:column;gap:12px}
  .C .Cp{background:#FAF9F6;border:1px solid #CFCBC0;border-radius:2px;padding:0 0 4px}
  .C .Cp h4{margin:0;padding:9px 12px;font-size:10px;letter-spacing:.1em;color:#74726A;display:flex;align-items:center;gap:8px;border-bottom:1px solid #F1EFE8;font-weight:400}
  .C .Cp h4 i{font-style:normal;font-family:'IBM Plex Mono';font-weight:600;color:#4300C9;margin-right:auto}
  .C .Crow{display:flex;gap:9px;align-items:flex-start;padding:9px 12px;border-bottom:1px solid #E4E1D8}
  .C .Crow:last-child{border-bottom:0}
  .C .Csq{width:7px;height:7px;flex:0 0 auto;margin-top:6px;background:#4300C9}
  .C .Csq.bad{background:#B3241A}
  .C .Csq.ok{background:#0F6B44}
  .C .Crow .Ct{flex:1;min-width:0}
  .C .Crow b{display:block;font-size:12px;font-weight:400;line-height:1.6}
  .C .Crow small{display:block;font-size:10px;color:#74726A;margin-top:3px;line-height:1.6}
  .C .Cbtns{display:flex;gap:6px;margin-top:6px}
  .C .Cbtns button{font:inherit;font-size:10.5px;padding:6px 12px;border-radius:2px;cursor:pointer;border:1px solid #CFCBC0;background:transparent;color:#4A4A46}
  .C .Cbtns button.Cgo{background:#4300C9;border-color:#4300C9;color:#FFFFFF;font-weight:700}
  .C .Crun{display:flex;gap:10px;align-items:center;padding:8px 12px}
  .C .Crun .Ctm{font-family:'IBM Plex Mono';font-weight:500;font-size:10px;color:#74726A;min-width:34px}
  .C .Crun .Cx{flex:1;min-width:0}
  .C .Crun b{font-size:11.5px;font-weight:400;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .C .Cbar2{height:4px;background:#E4E1D8;margin-top:6px;position:relative;overflow:visible}
  .C .Cbar2 i{position:absolute;top:0;bottom:0;right:0;background:linear-gradient(90deg,#EAF2F8,#0F6B44)}
  .C .Cbar2 u{position:absolute;top:-3px;width:2px;height:9px;background:#4300C9}
  .C .Cdone{display:flex;flex-wrap:wrap;gap:5px;padding:10px 12px}
  .C .Cdone span{width:22px;height:22px;border:1px solid #CFCBC0;display:flex;align-items:center;justify-content:center;font-size:10px;color:#0F6B44;font-family:'IBM Plex Mono'}
  .C .Csys{font-family:'IBM Plex Mono';font-weight:500;font-size:9px;letter-spacing:.08em;color:#74726A;display:flex;gap:14px;padding:2px 4px 6px}
  .C .Csys em{font-style:normal;color:#0F6B44}
  .C .Csys em.no{color:#B3241A}
  .C .Cempty{font-size:11.5px;color:#74726A;padding:12px;line-height:1.9}
  .C .lab-nav{border-top:1px solid #CFCBC0;background:#FAF9F6;padding:6px 0 10px}
  .C .lab-nav a{color:#74726A}
  .C .lab-nav a[aria-current="page"]{color:#4300C9}
  `;


  const CSS_D = `
  .D{background:#FAF9F6;color:#0E0E0E;overflow-x:hidden}
  /* شريط ثابت: «واقف» والساعة وزرار التحديث دايمًا في الشاشة */
  .D .Dbar{position:sticky;top:0;z-index:9;display:flex;align-items:center;gap:8px;padding:11px 14px;background:rgba(250,249,246,.96);backdrop-filter:blur(6px);border-bottom:1px solid #E4E1D8;font-size:11px;color:#6E6C64}
  .D .Dlive{width:6px;height:6px;border-radius:50%;background:#0F6B44;box-shadow:0 0 7px #0F6B44;animation:pulse2 2.4s ease-in-out infinite}
  @keyframes pulse2{0%,100%{opacity:1}50%{opacity:.3}}
  .D .Dsp{flex:1}
  .D .Dchip{display:flex;align-items:center;gap:5px;border:1px solid #F0C9C5;background:#FBEAE8;color:#B3241A;font-size:10px;padding:3px 7px;border-radius:2px}
  .D .Dchip b{font-family:'IBM Plex Mono';font-weight:600;font-size:12px}
  .D .Dchip.pulse{animation:stopglow2 2.6s ease-in-out infinite}
  @keyframes stopglow2{0%,100%{box-shadow:0 0 0 rgba(179,36,26,0)}50%{box-shadow:0 0 10px rgba(179,36,26,.35)}}
  .D .Dclk{font-family:'IBM Plex Mono';font-weight:500;font-size:11.5px;color:#4A4A46;letter-spacing:.02em}
  .D .Dref{width:28px;height:28px;border:1px solid #CFCBC0;background:#FAF9F6;color:#6E6C64;border-radius:2px;font-size:13px;line-height:1;cursor:pointer;padding:0}
  .D .Dref:active{background:#E4E1D8}
  .D .Dref.spin{animation:spin .9s linear infinite}
  @keyframes spin{to{transform:rotate(360deg)}}

  .D .Dline{padding:10px 10px 4px;position:relative}
  .D .Dstoprail{display:flex;align-items:center;gap:7px;background:#FBEAE8;border:1px solid #F0C9C5;color:#B3241A;font-size:10.5px;padding:7px 10px;border-radius:2px;margin:0 2px 10px}
  .D .Dstoprail i{font-style:normal;font-family:'IBM Plex Mono';font-weight:600}
  .D .Dstoprail.pulse{animation:stopglow 2.6s ease-in-out infinite}
  @keyframes stopglow{0%,100%{box-shadow:inset 0 0 0 0 rgba(179,36,26,0)}50%{box-shadow:inset 0 0 22px rgba(179,36,26,.2)}}

  .D .Dtrack{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;position:relative}
  .D .Dst{position:relative;z-index:2;cursor:pointer}
  .D .Dpost{font-size:10.5px;color:#4A4A46;text-align:center;padding-bottom:6px;letter-spacing:.02em;font-weight:400}
  .D .Dpost b{display:block;font-family:'IBM Plex Mono';font-weight:600;font-size:18px;color:#0E0E0E;margin-top:2px;line-height:1.1}
  .D .Dst.on .Dpost{color:#4300C9}
  .D .Dst.on .Dpost b{color:#4300C9}
  .D .Dst.st .Dpost{color:#B3241A}
  .D .Dst.st .Dpost b{color:#B3241A}
  .D .Dbin{height:112px;background:#FFFFFF;border:1px solid #E4E1D8;border-radius:2px;padding:3px;display:flex;flex-wrap:wrap;gap:2px;align-content:flex-start;position:relative;overflow:hidden}
  .D .Dst.on .Dbin{border-color:#D9CCFF;background:#EAF4EE;box-shadow:inset 0 0 0 1px rgba(67,0,201,.18)}
  .D .Dst.st .Dbin{border-color:#B3241A;background:#FBEAE8;animation:binpulse 2.4s ease-in-out infinite}
  @keyframes binpulse{0%,100%{box-shadow:inset 0 0 0 rgba(179,36,26,0)}50%{box-shadow:inset 0 0 18px rgba(179,36,26,.25)}}
  .D .Dst.st:before{content:'';position:absolute;top:0;right:0;left:0;height:2px;background:#B3241A;opacity:.9}
  .D .Dtok{width:30px;height:30px;padding:0;border:0;background:transparent;display:flex;align-items:center;justify-content:center;cursor:pointer}
  .D .Dtok i{width:18px;height:18px;border-radius:2px;display:block;background:linear-gradient(160deg,#CFCBC0,#F1EFE8);border:1px solid #CFCBC0;animation:bob 3.4s ease-in-out infinite}
  .D .Dtok.q i{background:linear-gradient(160deg,#D9CCFF,#EFE9FF);border-color:#36009F}
  .D .Dtok.st i{background:#FBEAE8;border-color:#B3241A;animation:none}
  .D .Dtok.ok i{background:linear-gradient(160deg,#CFE6DA,#EAF4EE);border-color:#0F6B44;animation:none}
  .D .Dtok:active i{transform:scale(.88)}
  @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
  .D .Dmore{width:100%;font-size:9px;color:#6E6C64;font-family:'IBM Plex Mono';padding:2px 4px}

  .D .Dbelt{height:8px;margin:7px 2px 0;border-radius:1px;background:#F1EFE8;position:relative;overflow:visible}
  .D .Dbelt:before{content:'';position:absolute;inset:0;border-radius:1px;overflow:hidden;background-image:repeating-linear-gradient(90deg,#CFCBC0 0 8px,transparent 8px 18px);animation:beltmove 1.1s linear infinite}
  @keyframes beltmove{from{background-position-x:0}to{background-position-x:-36px}}
  .D .Dnow{position:absolute;top:-4px;bottom:-4px;width:2px;background:#4300C9;box-shadow:0 0 8px rgba(67,0,201,.7)}
  .D .Dnow:after{content:attr(data-t);position:absolute;top:-13px;right:50%;transform:translateX(50%);font-family:'IBM Plex Mono';font-weight:500;font-size:8.5px;color:#4300C9;white-space:nowrap}
  @media (prefers-reduced-motion:reduce){.D *{animation:none!important}}

  .D .Dpanel{flex:1;padding:4px 12px 0;display:flex;flex-direction:column}
  .D .Dph{display:flex;align-items:baseline;gap:8px;margin:8px 0 6px}
  .D .Dph h4{margin:0;font-size:12.5px;color:#4300C9;font-weight:400}
  .D .Dph small{font-size:10px;color:#6E6C64}
  .D .Drow{display:flex;gap:9px;align-items:center;padding:11px 0;border-bottom:1px solid #F1EFE8}
  .D .Drow .Dk{width:6px;height:6px;flex:0 0 auto;background:#0B5FA5}
  .D .Drow .Dk.st{background:#B3241A}
  .D .Drow .Dk.ok{background:#0F6B44}
  .D .Drow .Dx{flex:1;min-width:0}
  .D .Drow b{display:block;font-size:12px;font-weight:400;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .D .Drow small{display:block;font-size:9.5px;color:#6E6C64;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .D .Drow .Dbtns{display:flex;gap:5px}
  .D .Drow .Dbtns button{font:inherit;font-size:10px;padding:6px 10px;border-radius:2px;cursor:pointer;border:1px solid #CFCBC0;background:transparent;color:#4A4A46}
  .D .Drow .Dbtns button.Dgo{background:#4300C9;border-color:#4300C9;color:#FAF9F6;font-weight:700}
  .D .Dempty{font-size:11px;color:#6E6C64;padding:10px 0}
  .D .Dhint{margin:14px 2px 10px;font-size:9.5px;color:#74726A;letter-spacing:.02em}
  .D .Dlegend{margin-top:auto;border-top:1px solid #F1EFE8;padding:12px 2px 14px;display:flex;flex-wrap:wrap;gap:12px;font-size:9.5px;color:#6E6C64}
  .D .Dlegend span{display:flex;align-items:center;gap:5px}
  .D .Dlegend i{width:9px;height:9px;border-radius:2px;display:inline-block;border:1px solid #CFCBC0;background:#F1EFE8}
  .D .Dlegend i.q{background:#EFE9FF;border-color:#36009F}
  .D .Dlegend i.s{background:#FBEAE8;border-color:#B3241A}
  .D .Dlegend i.o{background:#EAF4EE;border-color:#0F6B44}
  .D .Dsrc{width:100%;color:#74726A;font-size:9px}
  .D .lab-nav{position:sticky;bottom:0;border-top:1px solid #E4E1D8;background:rgba(255,255,255,.97);padding:6px 0 10px}
  .D .lab-nav a{color:#74726A}
  .D .lab-nav a[aria-current="page"]{color:#4300C9}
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


  /* ======================= D) خط إنتاج ======================= */
  L.D = function (page) {
    const d = prep();
    /* المحطات + «واقف» كعمود أحمر على طرف اللاين — بيبان حتى لو الشريط العلوي
       اتخفى بالسكرول */
    const ST = [
      { k: 'make', t: 'الإنتاج' },
      { k: 'queue', t: 'الجدولة' },
      { k: 'publish', t: 'النشر' },
      { k: 'confirm', t: 'التأكيد' },
      { k: 'stop', t: 'واقف' }
    ];
    const stageOf = it => {
      const st = it.status || 'pending';
      /* «واقف» مش بس blocked: بنود كتير حالتها scheduled وسببها مكتوب فيه
         «موقوفة على موافقة…» — دي واقفة فعليًا على اللاين */
      const held = st !== 'done' && /موقوف|محتاج|مستني|قرار|واقف/.test(String(it.reason || ''));
      if (st === 'failed' || st === 'blocked' || held) return 'stop';
      if (st === 'done') return 'confirm';
      if (st === 'scheduled' || st === 'in_progress') {
        const m = mins(it.time);
        return (m != null && m < nowMin()) ? 'publish' : 'queue';
      }
      return 'make';
    };
    const buckets = { make: [], queue: [], publish: [], confirm: [], stop: [] };
    d.items.forEach(it => buckets[stageOf(it)].push(it));
    let sel = ['stop', 'publish', 'queue', 'make', 'confirm'].find(k => buckets[k].length) || 'make';

    /* موضع «الآن» على السير = موقع الساعة الحالية في يوم العمل (٦ص → ١٢م) */
    const DAY0 = 6 * 60, DAY1 = 24 * 60;
    const nowPos = () => Math.max(3, Math.min(97, (nowMin() - DAY0) / (DAY1 - DAY0) * 100));
    const clock = () => String(new Date().getHours()).padStart(2, '0') + ':' + String(new Date().getMinutes()).padStart(2, '0');

    function hash(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return h; }

    function tok(it) {
      const a = attrs(it, false);
      const k = stageOf(it);
      const cls = k === 'stop' ? ' st' : k === 'confirm' ? ' ok' : k === 'queue' ? ' q' : '';
      const delay = (Math.abs(hash(it.title || '')) % 24) / 10;
      return '<button type="button" class="Dtok' + cls + '" style="animation-delay:' + delay + 's" aria-label="' + u.esc(it.title || '') + '"' + a.open + '><i></i></button>';
    }

    function lineHtml() {
      return '<div class="Dtrack">' + ST.map(st => {
        const arr = buckets[st.k];
        const shown = arr.slice(0, 4);
        const cls = st.k === 'stop' ? ' st' : '';
        return '<div class="Dst' + (sel === st.k ? ' on' : '') + cls + '" data-dst="' + st.k + '">' +
          '<div class="Dpost">' + st.t + '<b>' + u.ar(arr.length) + '</b></div>' +
          '<div class="Dbin">' + shown.map(tok).join('') +
          (arr.length > 4 ? '<span class="Dmore">+' + u.ar(arr.length - 4) + '</span>' : '') + '</div></div>';
      }).join('') + '</div>' +
        '<div class="Dbelt"><span class="Dnow" data-t="' + clock() + '" style="right:' + nowPos() + '%"></span></div>';
    }

    function panelHtml() {
      const arr = buckets[sel] || [];
      const nm = sel === 'stop' ? 'واقف على اللاين' : (ST.find(x => x.k === sel) || {}).t;
      const head = '<div class="Dph"><h4>' + nm + '</h4><small>' + u.ar(arr.length) + ' بند</small></div>';
      const rows = arr.length ? arr.map(it => {
        const a = attrs(it, true);
        const k = stageOf(it);
        return '<div class="Drow"><span class="Dk' + (k === 'stop' ? ' st' : k === 'confirm' ? ' ok' : '') + '"></span>' +
          '<div class="Dx"><b>' + u.esc(it.title || '') + '</b>' +
          '<small>' + u.esc([it.time, it.platform, it.reason].filter(Boolean).join(' · ')) + '</small></div>' +
          '<div class="Dbtns"><button type="button" class="Dgo"' + a.quick + '>تم</button>' +
          '<button type="button"' + a.open + '>فتح</button></div></div>';
      }).join('') : '<div class="Dempty">مفيش بند في المحطة دي.</div>';
      return head + rows;
    }

    function stopRail() {
      return buckets.stop.length
        ? '<div class="Dstoprail pulse"><i>' + u.ar(buckets.stop.length) + '</i> واقف — محتاج قرار</div>'
        : '';
    }

    page.innerHTML = '<div class="lab-root D">' +
      '<div class="Dbar"><span class="Dlive"></span>خط الإنتاج<span class="Dsp"></span>' +
      (buckets.stop.length ? '<span class="Dchip pulse">واقف <b>' + u.ar(buckets.stop.length) + '</b></span>' : '') +
      '<span class="Dclk">' + clock() + '</span>' +
      '<button type="button" class="Dref" data-dref aria-label="تحديث">⟳</button></div>' +
      '<section class="Dline">' + stopRail() + lineHtml() + '</section>' +
      '<section class="Dpanel">' + panelHtml() +
      '<p class="Dhint">اللاين ماشي من اليمين للشمال · دوس على توكن يفتح شيت المهمة · دوس على اسم المحطة تشوف اللي فيها</p>' +
      '<div class="Dlegend"><span><i></i>في الإنتاج</span><span><i class="q"></i>مستني ميعاده</span>' +
      '<span><i class="s"></i>واقف</span><span><i class="o"></i>اتنشر واتأكد</span>' +
      '<span class="Dsrc">الداتا: بنود المحتوى النهاردة + حالات المهام. المحطة بتتحدد من الحالة والسبب المسجّل — مفيش مرحلة مخترعة.</span></div>' +
      '</section>' + NAV('#/home') + '</div>';

    page.onclick = e => {
      const rf = e.target.closest && e.target.closest('[data-dref]');
      if (rf) {
        e.preventDefault();
        rf.classList.add('spin');
        try {
          CD.loadAll({ force: true, onFast: () => { try { CD.router.render(CD.router.current); } catch (err) { } } });
        } catch (err) { }
        return;
      }
      const s2 = e.target.closest && e.target.closest('[data-dst]');
      if (!s2) return;
      sel = s2.getAttribute('data-dst');
      page.querySelector('.Dline').innerHTML = stopRail() + lineHtml();
      page.querySelector('.Dpanel').innerHTML = panelHtml() +
        '<p class="Dhint">اللاين ماشي من اليمين للشمال · دوس على توكن يفتح شيت المهمة · دوس على اسم المحطة تشوف اللي فيها</p>';
    };

    /* الساعة ومؤشر «الآن» بيتحدّثوا كل دقيقة من غير ما نلمس الداتا */
    clearInterval(D.timer);
    D.timer = setInterval(() => {
      const c = page.querySelector('.Dclk');
      if (!c || !document.body.classList.contains('lab')) { clearInterval(D.timer); return; }
      c.textContent = clock();
      const n = page.querySelector('.Dnow');
      if (n) { n.style.right = nowPos() + '%'; n.setAttribute('data-t', clock()); }
    }, 30000);
    return '';
  };
  const D = { timer: null };

  /* ---------- تشغيل ---------- */
  const m = /[?&]v3([abcd])\b/.exec(location.search);
  if (!m) return;
  const which = m[1].toUpperCase();
  const view = L[which];

  const style = document.createElement('style');
  style.id = 'lab-css';
  style.textContent = BASE + (which === 'A' ? CSS_A : which === 'B' ? CSS_B : which === 'C' ? CSS_C : CSS_D);
  document.head.appendChild(style);

  function clearLab() {
    document.body.classList.remove('lab');
    document.body.style.background = '';
  }

  CD.views.home = function (page) {
    document.body.classList.add('lab');
    document.body.style.background = which === 'A' ? '#FAF9F6' : which === 'B' ? '#FFFFFF' : which === 'C' ? '#FFFFFF' : '#FAF9F6';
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
