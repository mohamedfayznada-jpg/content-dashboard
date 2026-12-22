/* ==========================================================================
   v3-shell.js — لغة «خط الإنتاج» على كل صفحات v2 (بس مع ?v3d)
   نفس المصادر ونفس الشيتات: مفيش رقم جديد ومفيش كتابة في الداتا.
   الصفحات: الرئيسية · المهام · المحتوى · الأرصدة · التسليم · الحسابات · الإنتاج
   ========================================================================== */
(function (global) {
  'use strict';
  const CD = global.CD, u = CD.u, S = CD.S, ui = CD.ui;
  const V3D = {};
  const ARD = '٠١٢٣٤٥٦٧٨٩';
  /* الأرقام لاتينية جوه bdi: خط المونو مفيهوش أرقام عربية-هندية،
     و«٥» كانت بتطلع دايرة زي «٠» فبتتلخبط */
  const hind = n => n == null || n === '' ? '' : '<bdi dir="ltr">' + String(n) + '</bdi>';
  const num = hind;
  const esc = u.esc;

  const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const mins = t => { try { const v = u.tmin(t); return isFinite(v) ? v : null; } catch (e) { return null; } };
  function t12(t) {
    const m = mins(t);
    if (m == null) return '';
    const h = Math.floor(m / 60) % 24, mm = m % 60, h12 = h % 12 || 12;
    return '<bdi dir="ltr">' + h12 + ':' + String(mm).padStart(2, '0') + '</bdi> ' + (h < 12 ? 'ص' : 'م');
  }
  const clock = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  function needsDecision(it) {
    const st = it.status || 'pending';
    const why = String(it.reason || it.blocker || '');
    return st === 'failed' || st === 'blocked' || /قرار|موقوف|محتاج|مستني/.test(why);
  }
  function stageOf(it) {
    const st = it.status || 'pending';
    const held = st !== 'done' && /موقوف|محتاج|مستني|قرار|واقف/.test(String(it.reason || ''));
    if (st === 'failed' || st === 'blocked' || held) return 'stop';
    if (st === 'done') return 'confirm';
    if (st === 'scheduled' || st === 'in_progress') {
      const m = mins(it.time);
      return (m != null && m < nowMin()) ? 'publish' : 'queue';
    }
    return 'make';
  }
  function attrs(it, doneBtn) {
    const t = CD.taskForItem(it);
    const open = t ? ' data-task="' + esc(t.id) + '"' : ' data-v3item="' + (CD.dayStats().items || []).indexOf(it) + '"';
    const quick = doneBtn && t ? ' data-done-task="' + esc(t.id) + '"' : '';
    return { open: open, quick: quick, task: t };
  }

  const ST = [
    { k: 'make', t: 'الإنتاج' },
    { k: 'queue', t: 'الجدولة' },
    { k: 'publish', t: 'النشر' },
    { k: 'confirm', t: 'التأكيد' },
    { k: 'stop', t: 'واقف' }
  ];


  const CSS = `
  body.lab .hdr,body.lab .nav{display:none!important}
  body.lab #page{padding:0!important;max-width:none!important}
  body.lab .wrap{padding:0!important;max-width:none!important}
  body.lab #app{max-width:none!important}
  .lab-root{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;font-family:'Noto Kufi',system-ui,sans-serif;-webkit-font-smoothing:antialiased;background:#F2EDE4;color:#12100B}
  .lab-root *{box-sizing:border-box}
  .Dbar{position:sticky;top:0;z-index:9;display:flex;align-items:center;gap:8px;padding:11px 14px;background:rgba(242,237,228,.96);backdrop-filter:blur(6px);border-bottom:1px solid #14110C;font-size:11px;color:#5F5748}
  .Dlive{width:6px;height:6px;border-radius:50%;background:#146B44;box-shadow:0 0 7px #146B44;animation:pulse2 2.4s ease-in-out infinite}
  @keyframes pulse2{0%,100%{opacity:1}50%{opacity:.3}}
  .Dttl{font-size:12px;color:#12100B}
  .Dsp{flex:1}
  .Dchip{display:flex;align-items:center;gap:5px;border:1px solid #14110C;background:#F3D8D4;color:#8E1B12;font-size:10px;padding:3px 7px;border-radius:2px}
  .Dchip b{font-family:'IBM Plex Mono';font-weight:600;font-size:12px}
  .Dchip.pulse{animation:stopglow2 2.6s ease-in-out infinite}
  @keyframes stopglow2{0%,100%{box-shadow:0 0 0 rgba(142,27,18,0)}50%{box-shadow:0 0 10px rgba(142,27,18,.35)}}
  .Dclk{font-family:'IBM Plex Mono';font-weight:500;font-size:11.5px;color:#3D372C}
  .Dref{width:28px;height:28px;border:1px solid #14110C;background:#F8F2E6;color:#5F5748;border-radius:2px;font-size:13px;line-height:1;cursor:pointer;padding:0}
  .Dref.spin{animation:spin .9s linear infinite}
  @keyframes spin{to{transform:rotate(360deg)}}
  .Dmain{flex:1;display:flex;flex-direction:column}
  .Dline{padding:10px 10px 4px}
  .Dtrack{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}
  .Dst{cursor:pointer;position:relative}
  .Dpost{font-size:10.5px;color:#3D372C;text-align:center;padding-bottom:6px}
  .Dpost b{display:block;font-family:'IBM Plex Mono';font-weight:600;font-size:18px;color:#12100B;margin-top:2px;line-height:1.1}
  .Dst.on .Dpost,.Dst.on .Dpost b{color:#B83222}
  .Dst.st .Dpost,.Dst.st .Dpost b{color:#8E1B12}
  .Dbin{height:112px;background:#FFFCF4;border:1px solid #14110C;border-radius:2px;padding:3px;display:flex;flex-wrap:wrap;gap:2px;align-content:flex-start;overflow:hidden}
  .Dst.on .Dbin{border-color:#14110C;background:#DCEDE2;box-shadow:inset 0 0 0 1px rgba(184,50,34,.18)}
  .Dst.st .Dbin{border-color:#8E1B12;background:#F3D8D4;animation:binpulse 2.4s ease-in-out infinite}
  @keyframes binpulse{0%,100%{box-shadow:inset 0 0 0 rgba(142,27,18,0)}50%{box-shadow:inset 0 0 18px rgba(142,27,18,.25)}}
  .Dst.st:before{content:'';position:absolute;top:0;right:0;left:0;height:2px;background:#8E1B12}
  .Dtok{width:30px;height:30px;padding:0;border:0;background:transparent;display:flex;align-items:center;justify-content:center;cursor:pointer}
  .Dtok i{width:18px;height:18px;border-radius:2px;display:block;background:linear-gradient(160deg,#14110C,#EDE5D5);border:1px solid #14110C;animation:bob 3.4s ease-in-out infinite}
  .Dtok.q i{background:linear-gradient(160deg,#14110C,#F7DDD6);border-color:#9C2818}
  .Dtok.st i{background:#F3D8D4;border-color:#8E1B12;animation:none}
  .Dtok.ok i{background:linear-gradient(160deg,#14110C,#DCEDE2);border-color:#146B44;animation:none}
  @keyframes bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
  .Dmore{width:100%;font-size:9px;color:#5F5748;font-family:'IBM Plex Mono';padding:2px 4px}
  .Dbelt{height:8px;margin:7px 2px 0;border-radius:1px;background:#EDE5D5;position:relative}
  .Dbelt:before{content:'';position:absolute;inset:0;border-radius:1px;overflow:hidden;background-image:repeating-linear-gradient(90deg,#14110C 0 8px,transparent 8px 18px);animation:beltmove 1.1s linear infinite}
  @keyframes beltmove{from{background-position-x:0}to{background-position-x:-36px}}
  .Dnow{position:absolute;top:-4px;bottom:-4px;width:2px;background:#B83222;box-shadow:0 0 8px rgba(184,50,34,.7)}
  .Dnow:after{content:attr(data-t);position:absolute;top:-13px;right:50%;transform:translateX(50%);font-family:'IBM Plex Mono';font-weight:500;font-size:8.5px;color:#B83222;white-space:nowrap}
  .Dline.small .Dbin{height:88px}
  .Dpanel{flex:1;padding:4px 12px 0;display:flex;flex-direction:column}
  .Dph{display:flex;align-items:baseline;gap:8px;margin:8px 0 6px}
  .Dph h4{margin:0;font-size:12.5px;color:#B83222;font-weight:400}
  .Dph small{font-size:10px;color:#5F5748}
  .Drow{display:flex;gap:9px;align-items:center;padding:11px 0;border-bottom:1px solid #EDE5D5}
  .Dk{width:6px;height:6px;flex:0 0 auto;background:#1220C4}
  .Dk.st{background:#8E1B12}.Dk.ok{background:#146B44}
  .Dx{flex:1;min-width:0}
  .Dx b{display:block;font-size:12px;font-weight:400;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .Dx small{display:block;font-size:9.5px;color:#5F5748;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .Dbtns{display:flex;gap:5px}
  .Dbtns button{font:inherit;font-size:10px;padding:6px 10px;border-radius:2px;cursor:pointer;border:1px solid #14110C;background:transparent;color:#3D372C}
  .Dbtns button.Dgo{background:#B83222;border-color:#B83222;color:#F2EDE4;font-weight:700}
  .Dempty{font-size:11px;color:#5F5748;padding:10px 0;line-height:1.9}
  .Dhint{margin:14px 2px 10px;font-size:9.5px;color:#706858}
  .Dlegend{margin-top:auto;border-top:1px solid #EDE5D5;padding:12px 2px 14px;display:flex;flex-wrap:wrap;gap:12px;font-size:9.5px;color:#5F5748}
  .Dlegend span{display:flex;align-items:center;gap:5px}
  .Dlegend i{width:9px;height:9px;border-radius:2px;display:inline-block;border:1px solid #14110C;background:#EDE5D5}
  .Dlegend i.q{background:#F7DDD6;border-color:#9C2818}
  .Dlegend i.s{background:#F3D8D4;border-color:#8E1B12}
  .Dlegend i.o{background:#DCEDE2;border-color:#146B44}
  .Dsrc{width:100%;color:#706858;font-size:9px}
  .Dwarn{background:#F3D8D4;border:1px solid #14110C;color:#8E1B12;font-size:10px;padding:8px 10px;border-radius:2px;margin:6px 0 10px}
  .Dfilters{display:flex;gap:6px;overflow-x:auto;padding:10px 12px 2px;scrollbar-width:none}
  .Dfilters::-webkit-scrollbar{display:none}
  .Df{flex:0 0 auto;font:inherit;font-size:10px;padding:5px 10px;border-radius:2px;border:1px solid #14110C;background:#F8F2E6;color:#5F5748;cursor:pointer}
  .Df.on{background:#B83222;border-color:#B83222;color:#F2EDE4;font-weight:700}
  .Dgrp{border:1px solid #14110C;border-radius:2px;margin-bottom:8px;background:#FFFCF4}
  .Dgrp.bad{border-color:#14110C}
  .Dgh{width:100%;display:flex;align-items:center;gap:8px;font:inherit;font-size:11.5px;color:#12100B;background:transparent;border:0;padding:10px 12px;cursor:pointer;text-align:right}
  .Dgrp.bad .Dgh{color:#8E1B12}
  .Dgh b{font-family:'IBM Plex Mono';font-weight:600;font-size:13px;color:#12100B}
  .Dgrp.bad .Dgh b{color:#8E1B12}
  .Dgh i{margin-right:auto;font-style:normal;color:#5F5748;font-size:14px}
  .Dgb{padding:0 12px 6px}
  .Dclist{display:flex;flex-direction:column}
  .Dcrow{display:flex;align-items:center;gap:12px;width:100%;background:transparent;border:0;border-bottom:1px solid #EDE5D5;padding:11px 2px;cursor:pointer;text-align:right;font:inherit}
  .Dcv{font-family:'IBM Plex Mono';font-weight:600;font-size:15px;color:#B83222;min-width:56px;text-align:left}
  .Dcx{flex:1;min-width:0}
  .Dcx b{display:block;font-size:12px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .Dcx small{display:block;font-size:9.5px;color:#5F5748;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .Dgo2{color:#1220C4;font-size:12px}
  .Dbal{background:#FFFCF4;border:1px solid #14110C;border-radius:2px;padding:12px;margin-bottom:8px}
  .Dbalh{display:flex;align-items:center;gap:8px;font-size:10.5px;color:#5F5748}
  .Dbaln{font-family:'IBM Plex Mono';font-weight:500;font-size:11px;color:#12100B}
  .Dfresh{margin-right:auto;color:#146B44;font-size:9px}
  .Dstale{margin-right:auto;color:#8E1B12;font-size:9px}
  .Dbalv{display:flex;align-items:baseline;gap:6px;margin:6px 0 4px}
  .Dbalv b{font-family:'IBM Plex Mono';font-weight:600;font-size:34px;line-height:1;color:#B83222;letter-spacing:-.01em}
  .Dbalv span{font-size:10px;color:#5F5748}
  .Dbalf{display:flex;gap:10px;flex-wrap:wrap;font-size:9.5px;color:#5F5748}
  .Dren{color:#3D372C}
  .Dren.soon{color:#B83222}
  .Drmiss{color:#8E1B12}
  .Dno{font-size:9.5px;color:#5F5748;border:1px dashed #14110C;border-radius:2px;padding:5px 9px;white-space:nowrap}
  .Dunit{background:#FFFCF4;border:1px solid #14110C;border-radius:2px;padding:10px;margin-bottom:10px}
  .Dunit header{display:flex;align-items:baseline;gap:8px;margin-bottom:8px}
  .Dep{font-family:'IBM Plex Mono';font-weight:600;font-size:10px;color:#F2EDE4;background:#B83222;padding:2px 6px;border-radius:2px}
  .Dut{font-size:12px;color:#12100B;flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .Dcov{width:100%;max-height:230px;object-fit:cover;border-radius:2px;border:1px solid #14110C;display:block}
  .Dmeta{font-size:9.5px;color:#5F5748;margin:6px 0}
  .Dcap{margin-top:8px}
  .Dcaph{display:flex;align-items:center;gap:8px;font-size:10px;color:#5F5748;margin-bottom:5px}
  .Dcopy{margin-right:auto;font:inherit;font-size:10px;padding:4px 10px;border-radius:2px;border:1px solid #14110C;background:transparent;color:#3D372C;cursor:pointer}
  .Dcaptxt{font-size:11px;line-height:1.9;white-space:pre-wrap;background:#FFFCF4;border:1px solid #14110C;border-radius:2px;padding:9px;max-height:150px;overflow:auto;color:#3D372C}
  .Dunit video{width:100%;border-radius:2px;margin-top:8px;background:#F2EDE4}
  .Dacts{display:flex;align-items:center;gap:10px;margin-top:6px}
  .Dvs{font-size:9.5px;color:#5F5748}
  .Dvs.ok{color:#146B44}.Dvs.bad{color:#8E1B12}
  .Ddl{margin-right:auto;font-size:10px;color:#B83222;border:1px solid #14110C;padding:5px 10px;border-radius:2px;text-decoration:none}
  .Dlinks{display:flex;gap:7px;flex-wrap:wrap;margin-top:8px}
  .Dlinks a{font-size:10px;color:#3D372C;border:1px solid #14110C;padding:4px 9px;border-radius:2px;text-decoration:none}
  .Dacc{display:flex;align-items:center;gap:10px;padding:11px 0;border-bottom:1px solid #EDE5D5}
  .Daccp{font-size:8.5px;color:#5F5748;border:1px solid #14110C;padding:2px 5px;border-radius:2px;flex:0 0 auto}
  .Daccn{flex:1;min-width:0}
  .Daccn b{display:block;font-size:12px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .Daccn small{display:block;font-size:9.5px;color:#5F5748;margin-top:2px}
  .Daccv{font-family:'IBM Plex Mono';font-weight:600;font-size:13px;color:#12100B;text-align:left}
  .Daccv i{display:block;font-style:normal;font-family:'Noto Kufi';font-weight:400;font-size:8px;color:#5F5748}
  .lab-nav{position:sticky;bottom:0;display:flex;justify-content:space-around;align-items:center;border-top:1px solid #14110C;background:rgba(255,252,244,.97);padding:6px 0 10px;font-size:9px}
  .lab-nav a{display:flex;flex-direction:column;align-items:center;gap:2px;text-decoration:none;color:#706858;padding:2px 3px}
  .lab-nav a i{font-style:normal;font-size:12px;line-height:1}
  .lab-nav a[aria-current="page"]{color:#B83222}
  @media (prefers-reduced-motion:reduce){.lab-root *{animation:none!important}}
  `;

  /* ---------- الشريط الثابت + التنقّل ---------- */
  const ROUTES = [
    ['#/home', 'اليوم', '▦'],
    ['#/tasks', 'المهام', '✓'],
    ['#/content', 'المحتوى', '▶'],
    ['#/production', 'الإنتاج', '◈'],
    ['#/deliveries', 'التسليم', '⤓'],
    ['#/accounts', 'الحسابات', '◎'],
    ['#/balances', 'الأرصدة', '◍'],
    ['#/agents', 'الوكلاء', '💬'],
    ['#/company', 'الشركة', '▤']
  ];

  function nav(active) {
    return '<nav class="lab-nav">' + ROUTES.map(([h, t, i]) =>
      '<a href="' + h + '"' + (h === active ? ' aria-current="page"' : '') + '><i>' + i + '</i>' + t + '</a>').join('') + '</nav>';
  }

  function bar(title, stopN) {
    return '<div class="Dbar"><span class="Dlive"></span><span class="Dttl">' + esc(title) + '</span><span class="Dsp"></span>' +
      (stopN ? '<span class="Dchip pulse">واقف <b>' + hind(stopN) + '</b></span>' : '') +
      '<span class="Dclk">' + clock() + '</span>' +
      '<button type="button" class="Dref" data-dref aria-label="تحديث">⟳</button></div>';
  }

  function shell(active, title, body, stopN) {
    if (stopN == null) { try { stopN = (CD.dayStats().items || []).filter(function (it) { return stageOf(it) === 'stop'; }).length; } catch (e) { stopN = 0; }
      if (!stopN) setTimeout(function () {
        var n = 0; try { n = (CD.dayStats().items || []).filter(function (it) { return stageOf(it) === 'stop'; }).length; } catch (e) { n = 0; }
        var b = document.querySelector('.Dbar');
        if (n > 0 && b && !b.querySelector('.Dchip')) {
          var c = document.createElement('span'); c.className = 'Dchip pulse'; c.innerHTML = 'واقف <b>' + hind(n) + '</b>';
          var clk = b.querySelector('.Dclk'); if (clk) b.insertBefore(c, clk); else b.appendChild(c);
        }
      }, 500); }
    document.body.classList.add('lab');
    document.body.style.background = '#F2EDE4';
    return '<div class="lab-root D">' + bar(title, stopN) + '<main class="Dmain">' + body + '</main>' + nav(active) + '</div>';
  }

  function bindRefresh(page) {
    const rf = page.querySelector('[data-dref]');
    if (!rf) return;
    rf.addEventListener('click', e => {
      e.preventDefault();
      rf.classList.add('spin');
      try { CD.loadAll({ force: true, onFast: () => { try { CD.router.render(CD.router.current); } catch (err) { } } }); } catch (err) { }
    });
  }

  /* الساعة بتتحدّث كل دقيقة */
  let timer = null;
  function tickClock(page) {
    clearInterval(timer);
    const tick = () => {
      const c = page.querySelector('.Dclk');
      if (!c || !document.body.classList.contains('lab')) { clearInterval(timer); return; }
      c.textContent = clock();
      try {
        const nn = (CD.dayStats().items || []).filter(function (it) { return stageOf(it) === 'stop'; }).length;
        const b = page.querySelector('.Dbar');
        let ch = b && b.querySelector('.Dchip');
        if (nn > 0 && b) {
          if (!ch) { ch = document.createElement('span'); ch.className = 'Dchip pulse'; b.insertBefore(ch, c); }
          ch.innerHTML = 'واقف <b>' + hind(nn) + '</b>';
        } else if (ch) { ch.remove(); }
      } catch (e) { }
      const n = page.querySelector('.Dnow');
      if (n) { n.style.right = nowPos() + '%'; n.setAttribute('data-t', clock()); }
    };
    tick();
    timer = setInterval(tick, 20000);
  }

  /* ---------- اللاين ---------- */
  const DAY0 = 6 * 60, DAY1 = 24 * 60;
  const nowPos = () => Math.max(3, Math.min(97, (nowMin() - DAY0) / (DAY1 - DAY0) * 100));

  function hash(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return h; }

  function token(it) {
    const a = attrs(it, false);
    const k = stageOf(it);
    const cls = k === 'stop' ? ' st' : k === 'confirm' ? ' ok' : k === 'queue' ? ' q' : '';
    const delay = (Math.abs(hash(it.title || '')) % 24) / 10;
    return '<button type="button" class="Dtok' + cls + '" style="animation-delay:' + delay + 's" aria-label="' + esc(it.title || '') + '"' + a.open + '><i></i></button>';
  }

  function line(buckets, sel, maxTok) {
    return '<div class="Dtrack">' + ST.map(st => {
      const arr = buckets[st.k] || [];
      const shown = arr.slice(0, maxTok || 4);
      const cls = st.k === 'stop' ? ' st' : '';
      return '<div class="Dst' + (sel === st.k ? ' on' : '') + cls + '" data-dst="' + st.k + '">' +
        '<div class="Dpost">' + st.t + '<b>' + hind(arr.length) + '</b></div>' +
        '<div class="Dbin">' + shown.map(token).join('') +
        (arr.length > (maxTok || 4) ? '<span class="Dmore">+' + hind(arr.length - (maxTok || 4)) + '</span>' : '') + '</div></div>';
    }).join('') + '</div>' +
      '<div class="Dbelt"><span class="Dnow" data-t="' + clock() + '" style="right:' + nowPos() + '%"></span></div>';
  }

  function row(it, opts) {
    opts = opts || {};
    const a = attrs(it, opts.quick !== false);
    const k = stageOf(it);
    const sub = [it.time ? t12(it.time) : '', it.platform, it.reason].filter(Boolean).join(' · ');
    return '<div class="Drow"><span class="Dk' + (k === 'stop' ? ' st' : k === 'confirm' ? ' ok' : '') + '"></span>' +
      '<div class="Dx"><b>' + esc(it.title || '') + '</b><small>' + esc(sub) + '</small></div>' +
      '<div class="Dbtns">' + (opts.quick !== false ? (a.quick ? '<button type="button" class="Dgo"' + a.quick + '>تم</button>' : '<span class="Dno" title="مفيش مهمة مربوطة بالبند ده">مش مربوط</span>') : '') +
      '<button type="button"' + a.open + '>' + (opts.openLabel || 'فتح') + '</button></div></div>';
  }

  /* ======================= الرئيسية ======================= */
  V3D.home = function (page) {
    const st = CD.dayStats();
    const items = st.items || [];
    const buckets = { make: [], queue: [], publish: [], confirm: [], stop: [] };
    items.forEach(it => buckets[stageOf(it)].push(it));
    let sel = ['stop', 'publish', 'queue', 'make', 'confirm'].find(k => buckets[k].length) || 'make';

    function panel() {
      const arr = buckets[sel] || [];
      const nm = ST.find(x => x.k === sel).t;
      return '<div class="Dph"><h4>' + (sel === 'stop' ? 'واقف على اللاين' : nm) + '</h4><small>' + hind(arr.length) + ' بند</small></div>' +
        (arr.length ? arr.map(x => row(x)).join('') : '<div class="Dempty">مفيش بند في المحطة دي.</div>');
    }
    page.innerHTML = shell('#/home', 'خط الإنتاج', '<section class="Dline">' + line(buckets, sel, 4) + '</section>' +
      '<section class="Dpanel">' + panel() +
      '<p class="Dhint">اللاين ماشي من اليمين للشمال · دوس على توكن يفتح شيت المهمة · دوس على اسم المحطة تشوف اللي فيها</p>' +
      '<div class="Dlegend"><span><i></i>في الإنتاج</span><span><i class="q"></i>مستني ميعاده</span>' +
      '<span><i class="s"></i>واقف</span><span><i class="o"></i>اتنشر واتأكد</span>' +
      '<span class="Dsrc">الداتا: بنود المحتوى النهاردة + حالات المهام. المحطة بتتحدد من الحالة والسبب المسجّل — مفيش مرحلة مخترعة.</span></div></section>',
      buckets.stop.length);
    bindRefresh(page); tickClock(page);
    page.onclick = e => {
      const s2 = e.target.closest && e.target.closest('[data-dst]');
      if (!s2) return;
      sel = s2.getAttribute('data-dst');
      page.querySelector('.Dline').innerHTML = line(buckets, sel, 4);
      page.querySelector('.Dpanel').innerHTML = panel();
    };
  };

  /* ======================= المهام ======================= */
  V3D.tasks = function (page) {
    const st = CD.dayStats();
    const items = st.items || [];
    const buckets = { make: [], queue: [], publish: [], confirm: [], stop: [] };
    items.forEach(it => buckets[stageOf(it)].push(it));
    const accs = [...new Set(items.map(x => String(x.platform || '·').split('·').slice(1).join('·').trim()).filter(Boolean))];
    let acc = 'الكل', openK = 'stop';
    const stopN = buckets.stop.length;

    function lists() {
      const pick = arr => acc === 'الكل' ? arr : arr.filter(x => String(x.platform || '').indexOf(acc) >= 0);
      const order = ['stop', 'publish', 'queue', 'make', 'confirm'];
      return order.map(k => {
        const arr = pick(buckets[k] || []);
        const nm = k === 'stop' ? 'واقف' : ST.find(s2 => s2.k === k).t;
        const isOpen = openK === k;
        return '<section class="Dgrp' + (k === 'stop' ? ' bad' : '') + '">' +
          '<button type="button" class="Dgh" data-gk="' + k + '"><span>' + nm + '</span><b>' + hind(arr.length) + '</b><i>' + (isOpen ? '−' : '+') + '</i></button>' +
          (isOpen ? '<div class="Dgb">' + (arr.length ? arr.map(x => row(x)).join('') : '<div class="Dempty">مفيش بند هنا.</div>') + '</div>' : '') +
          '</section>';
      }).join('');
    }

    page.innerHTML = shell('#/tasks', 'المهام', '<section class="Dline small">' + line(buckets, openK, 3) + '</section>' +
      '<div class="Dfilters">' + ['الكل'].concat(accs).map(a =>
        '<button type="button" class="Df' + (a === acc ? ' on' : '') + '" data-acc="' + esc(a) + '">' + esc(a) + '</button>').join('') + '</div>' +
      '<section class="Dpanel">' + lists() + '</section>', stopN);
    bindRefresh(page); tickClock(page);
    page.onclick = e => {
      const a = e.target.closest && e.target.closest('[data-acc]');
      if (a) { acc = a.getAttribute('data-acc'); page.querySelectorAll('[data-acc]').forEach(x => x.classList.toggle('on', x === a)); page.querySelector('.Dpanel').innerHTML = lists(); return; }
      const g = e.target.closest && e.target.closest('[data-gk]');
      if (g) { openK = g.getAttribute('data-gk'); page.querySelector('.Dpanel').innerHTML = lists(); page.querySelector('.Dline').innerHTML = line(buckets, openK, 3); return; }
    };
  };

  /* ======================= المحتوى ======================= */
  V3D.content = function (page) {
    const all = CD.allTasks();
    const rows = [];
    all.forEach(t => {
      const vv = CD.viewsFor(t);
      if (vv || t.url) rows.push({ t: t, vv: vv, acc: t.account || {} });
    });
    rows.sort((a, b) => ((b.vv && b.vv.views) || -1) - ((a.vv && a.vv.views) || -1));
    const plats = ['الكل'].concat([...new Set(rows.map(x => String(x.acc.platform || '').split('·')[0].trim()).filter(Boolean))]);
    const pubs = CD.publishedToday();
    let plat = 'الكل';

    function list() {
      const l = rows.filter(x => plat === 'الكل' || String(x.acc.platform || '').split('·')[0].trim() === plat);
      if (!l.length) return '<div class="Dempty">مفيش بند محتوى بالفلتر ده.</div>';
      return l.map(({ t, vv, acc }) => {
        const views = vv && vv.views != null ? hind(vv.views) : '—';
        const when = vv && vv.fetched_at ? u.age(vv.fetched_at) : '';
        return '<button type="button" class="Dcrow" data-task="' + esc(t.id) + '">' +
          '<span class="Dcv">' + views + '</span>' +
          '<span class="Dcx"><b>' + esc(t.title || '') + '</b><small>' + esc(acc.name || '') + ' · ' + esc(acc.platform || '') + (when ? ' · ' + when : '') + '</small></span>' +
          '</button>';
      }).join('');
    }

    page.innerHTML = shell('#/content', 'المحتوى', '<div class="Dfilters">' + plats.map(p =>
      '<button type="button" class="Df' + (p === plat ? ' on' : '') + '" data-plat="' + esc(p) + '">' + esc(p) + '</button>').join('') + '</div>' +
      '<section class="Dpanel"><div class="Dph"><h4>بنود المحتوى</h4><small>مرتّبة بالمشاهدات · دوس على البند يفتح المهمة</small></div>' +
      '<div class="Dclist">' + list() + '</div>' +
      '<div class="Dph" style="margin-top:18px"><h4>نزل النهاردة</h4><small>' + hind(pubs.length) + ' لينك</small></div>' +
      (pubs.length ? pubs.map(p => '<a class="Dcrow" href="' + esc(u.safeUrl(p.url)) + '" target="_blank" rel="noopener" style="text-decoration:none">' +
        '<span class="Dk ok" style="margin:0 4px 0 0"></span><span class="Dcx"><b>' + esc(p.title || '') + '</b><small>' + esc(p.platform || '') + '</small></span>' +
        '<span class="Dgo2">↗</span></a>').join('') : '<div class="Dempty">مفيش نشر النهاردة — اللينكات بتظهر هنا أول ما تتنشر.</div>') +
      '</section>', 0);
    bindRefresh(page); tickClock(page);
    page.onclick = e => {
      const b = e.target.closest && e.target.closest('[data-plat]');
      if (!b) return;
      plat = b.getAttribute('data-plat');
      page.querySelectorAll('[data-plat]').forEach(x => x.classList.toggle('on', x === b));
      page.querySelector('.Dclist').innerHTML = list();
    };
  };

  /* ======================= الأرصدة ======================= */
  V3D.balances = function (page) {
    const f = S.flow || { accounts: [] };
    const rn = S.renewals || {};
    /* الترتيب بيتحسب وقت العرض: اللي له رصيد وتجديده أقرب يطلع الأول،
       واللي مش مقروء أو رصيده صفر ينزل تحت. مفيش ترتيب ثابت في الكود. */
    const renewAt = nm => { const r = rn[nm]; const t = r && r.renews_at ? new Date(u.iso(r.renews_at)).getTime() : null; return t && !isNaN(t) ? t : null; };
    const rank = a => {
      const nm = u.alias(a.email);
      const bal = Number(a.balance || 0);
      const unread = !a.reading_at || a.balance == null;
      const t = renewAt(nm);
      const soon = t ? t - Date.now() : null;
      if (unread || bal <= 0) return [2, soon == null ? 1e15 : soon, -bal];
      return [soon != null && soon > 0 ? 0 : 1, soon == null ? 1e15 : soon, -bal];
    };
    const accs = (f.accounts || []).slice().sort((a, b) => {
      const ra = rank(a), rb = rank(b);
      return ra[0] - rb[0] || ra[1] - rb[1] || ra[2] - rb[2];
    });
    const readCount = accs.filter(a => a.reading_at).length;
    const unreadCount = accs.length - readCount;

    function renewLine(name) {
      const r = rn[name];
      if (!r || !r.renews_at) return '<span class="Drmiss">التجديد: غير معروف</span>';
      const ms = new Date(u.iso(r.renews_at)).getTime() - Date.now();
      if (isNaN(ms)) return '<span class="Drmiss">التجديد: غير معروف</span>';
      const h = Math.floor(ms / 3600000);
      const left = h <= 0 ? 'فات' : h < 1 ? 'أقل من ساعة' : h < 24 ? hind(h) + ' ساعة' : h < 48 ? 'بكرة' : hind(Math.round(h / 24)) + ' يوم';
      return '<span class="Dren' + (h <= 24 ? ' soon' : '') + '">التجديد <bdi dir="ltr">' + u.hm(r.renews_at) + '</bdi> · فاضل ' + left + '</span>';
    }

    /* صف «استغل النقاط»: الزرار = موافقة محمد على صرف نقاط الحساب ده */
    const REQ = S.pointReqs || {};
    function spendRow(nm, a) {
      const r = REQ[nm];
      const bal = Number(a.balance || 0);
      if (r && r.status === 'done') {
        return '<div class="DspendRow"><span class="DspendSt done">خلص · ' + (r.points || 0) + ' نقطة اتصرفوا</span>' +
          (r.result_url ? '<a class="DspendL" href="' + esc(r.result_url) + '" target="_blank" rel="noopener">افتح اللي اتعمل ↗</a>' : '') + '</div>';
      }
      if (r && r.status === 'working') return '<div class="DspendRow"><span class="DspendSt work">شغال عليه في المكتب · ' + (r.points || 0) + ' نقطة</span></div>';
      if (r && r.status === 'requested') return '<div class="DspendRow"><span class="DspendSt req">مطلوب · مستني المكتب يستلم</span></div>';
      if (!a.reading_at || bal <= 0) return '';
      return '<div class="DspendRow"><button type="button" class="Dspend" data-spend="' + esc(nm) + '" data-pts="' + bal + '">' +
        'استغل ' + hind(bal) + ' نقطة</button><small>هيتسجّل طلب صرف للمكتب — مش صرف أوتوماتيك</small></div>';
    }

    page.innerHTML = shell('#/balances', 'الأرصدة',
      '<section class="Dpanel">' +
      '<div class="Dph"><h4>أرصدة Flow</h4><small>' + (f.updated_at ? 'آخر قراءة ' + u.age(f.updated_at) : 'مفيش قراءة مسجلة') + '</small></div>' +
      (f.stale || S.flowErr ? '<div class="Dwarn">الرقم مش لايف — آخر قراءة مسجلة' + (f.updated_at ? ' ' + u.dhm(f.updated_at) : '') + '. القراءة الجديدة من Flow بتحصل أوتوماتيك كل ٣ ساعات؛ ⟳ بيقرا آخر قراءة مسجّلة بس.</div>' : '') +
      (accs.length ? accs.map(a => {
        const nm = u.alias(a.email);
        return '<div class="Dbal"><div class="Dbalh"><span class="Dbaln" dir="ltr">' + esc(nm) + '</span>' +
          ((!a.reading_at) ? '<span class="Dstale">مش مقروء</span>'
            : a.stale ? '<span class="Dstale">مقروء قبل كده · مش النهاردة</span>'
            : '<span class="Dfresh">مقروء النهاردة</span>') + '</div>' +
          '<div class="Dbalv"><b>' + (a.balance == null || !a.reading_at ? '—' : hind(a.balance)) + '</b><span>كريدت</span></div>' +
          '<div class="Dbalf">' + renewLine(nm) + '<span class="Drd">قراءة ' + (a.reading_at ? u.age(a.reading_at) : '—') + '</span></div>' +
          spendRow(nm, a) + '</div>';
      }).join('') : '<div class="Dempty">مفيش حسابات مسجّلة.</div>') +
      '<p class="Dhint" id="bNote">' +
        (f.updated_at
          ? 'آخر قراءة فعلية <bdi dir="ltr">' + u.dhm(f.updated_at) + '</bdi> (' + u.age(f.updated_at) + ') · اتقرأ ' +
            hind(readCount) + ' من ' + hind(accs.length) + ' حساب' + (unreadCount ? ' · ' + hind(unreadCount) + ' حساب مش مقروء' : '')
          : 'مفيش قراءة مسجّلة لسه · ' + hind(accs.length) + ' حساب كلهم مش مقروءين') +
        ' — الزرار ⟳ بيعيد قراءة آخر قراءة مسجّلة من الداتا، ومش بيشغّل قراءة من Flow نفسه.' + '</p>' +
      '</section>', 0);
    bindRefresh(page); tickClock(page);
    page.querySelectorAll('[data-spend]').forEach(btn => btn.addEventListener('click', async () => {
      const nm = btn.getAttribute('data-spend');
      const pts = Number(btn.getAttribute('data-pts') || 0);
      if (!confirm('هيتسجّل طلب صرف ' + pts + ' نقطة من حساب ' + nm + ' ويتبعت للمكتب كشغل. متأكد؟')) return;
      btn.disabled = true; btn.textContent = 'بيسجّل…';
      const at = new Date().toISOString();
      const val = { account: nm, points: pts, at: at, status: 'requested', balance_before: pts,
                    source: 'زر استغل النقاط', requested_by: 'محمد' };
      try {
        await CD.sb('app_settings?on_conflict=key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify([{ key: 'point_request:' + nm, value: val }])
        });
        S.pointReqs = Object.assign({}, S.pointReqs || {});
        S.pointReqs[nm] = val;
        CD.router.render('balances');
      } catch (e) {
        btn.disabled = false; btn.textContent = 'مش قادر أسجّل — جرّب تاني';
      }
    }));
    /* ⟳ على صفحة الأرصدة: نتيجة صريحة بدل ما الزرار يبان كأنه مش بيعمل حاجة */
    const rf = page.querySelector('[data-dref]');
    if (rf) rf.addEventListener('click', async () => {
      let n2 = page.querySelector('#bNote');
      if (n2) n2.innerHTML = '<span class="spin" aria-hidden="true"></span> بقرا آخر قراءة مسجّلة…';
      try { await CD.loadAll({ force: true }); } catch (e) { }
      await new Promise(r => setTimeout(r, 400));
      n2 = page.querySelector('#bNote');
      if (!n2) return;
      const accs2 = (S.flow && S.flow.accounts) || [];
      const readAt = (S.flow && S.flow.updated_at) || null;
      const fresh = (S.flow && S.flow.read_today) || 0;
      if (S.flowErr || !accs2.length) {
        n2.innerHTML = '<b style="color:#8E1B12">الحساب مش مقروء</b> — مفيش صف أرصدة متسجّل دلوقتي. القراءة الجديدة بتحصل أوتوماتيك، مش من المتصفح.';
      } else if (!fresh) {
        n2.innerHTML = '<b style="color:#B83222">محتاج قراءة جديدة</b> — آخر قراءة مسجّلة ' +
          (readAt ? u.dhm(readAt) + ' (' + u.age(readAt) + ')' : 'غير معروفة') +
          '، ومفيش قراءة النهاردة. الأرقام اللي فوق آخر رصيد معروف، مش لايف.';
      } else {
        n2.innerHTML = '<b style="color:#146B44">اتقرأ</b> — آخر قراءة ' +
          (readAt ? u.dhm(readAt) + ' (' + u.age(readAt) + ')' : '—') + ' · ' + hind(fresh) + ' من ' + hind(accs2.length) + ' حساب.';
      }
    });
  };

  /* ======================= التسليم ======================= */
  V3D.deliveries = function (page) {
    const eps = (S.deliveries || []).slice().sort((a, b) => String(b.added_at || '').localeCompare(String(a.added_at || '')));
    const base = new URL('./', location.href).href;
    const dl = f => base + String(f || '').replace(/^\.?\//, '');
    const size = b => !b ? '' : b >= 1048576 ? (b / 1048576).toFixed(1) + ' ميجا' : Math.round(b / 1024) + ' كيلو';
    const dur = s => { if (!s) return ''; const m = Math.floor(s / 60), ss = Math.round(s % 60); return (m ? m + ' د ' : '') + ss + ' ث'; };

    page.innerHTML = shell('#/deliveries', 'التسليم',
      '<section class="Dpanel"><div class="Dph"><h4>وحدات منتج تامة</h4><small>' + (eps.length ? hind(eps.length) + ' حلقة · آخر إضافة ' + u.age(eps[0].added_at) : 'مفيش ملف لسه') + '</small></div>' +
      (eps.length ? eps.map(e => {
        const v = e.video || {}, cv = e.cover || {}, cp = e.caption || {};
        const info = [dur(v.duration), (v.w && v.h) ? v.w + '×' + v.h : '', size(v.size)].filter(Boolean).join(' · ');
        return '<article class="Dunit">' +
          '<header><span class="Dep">حلقة <bdi dir="ltr">' + esc(e.ep) + '</bdi></span>' +
          '<span class="Dut">' + esc(e.title || e.series || '') + '</span></header>' +
          (cv.file ? '<img class="Dcov" src="' + esc(dl(cv.thumb || cv.file)) + '" alt="غلاف الحلقة ' + esc(e.ep) + '" loading="lazy">' : '') +
          '<div class="Dmeta">' + esc(e.series || '') + (e.published_at ? ' · اتنشرت ' + t12(u.hm(e.published_at)) : ' · مستنية النشر') + (info ? ' · ' + esc(info) : '') + '</div>' +
          (cp.file ? '<div class="Dcap"><div class="Dcaph"><span>الكابشن</span><button type="button" class="Dcopy" data-copy="' + esc(e.id) + '" disabled>نسخ</button></div>' +
            '<div id="cap-' + esc(e.id) + '" dir="auto" class="Dcaptxt">بيحمّل الكابشن…</div></div>' : '') +
          (v.file ? '<video id="vid-' + esc(e.id) + '" controls playsinline preload="metadata" poster="' + esc(dl(cv.thumb || cv.file)) + '"><source src="' + esc(dl(v.file)) + '" type="' + esc(v.mime || 'video/mp4') + '"></video>' +
            '<div class="Dacts"><span id="vs-' + esc(e.id) + '" class="Dvs">بيتحقق…</span>' +
            '<a class="Ddl" href="' + esc(dl(v.file)) + '" download="' + esc(v.name || 'final.mp4') + '">⤓ تحميل الفيديو</a></div>' : '') +
          (e.links && Object.keys(e.links).length ? '<div class="Dlinks">' + Object.keys(e.links).map(k =>
            '<a href="' + esc(u.safeUrl(e.links[k])) + '" target="_blank" rel="noopener">' + esc(k) + ' ↗</a>').join('') + '</div>' : '') +
          '</article>';
      }).join('') : '<div class="Dempty">مفيش تسليمات منشورة لسه.</div>') +
      '</section>', 0);
    bindRefresh(page); tickClock(page);

    /* نفس منطق الصفحة الأصلية: تحقق الفيديو + تحميل الكابشن + النسخ */
    const caps = page._caps = {};
    const cssEsc = s2 => (window.CSS && CSS.escape) ? CSS.escape(String(s2)) : String(s2).replace(/[^a-zA-Z0-9_-]/g, '\\$&');
    eps.forEach(e => {
      const vid = page.querySelector('#vid-' + cssEsc(e.id));
      if (vid) {
        const stt = page.querySelector('#vs-' + cssEsc(e.id));
        let settled = false;
        const ok = () => { if (!settled && stt) { stt.textContent = 'الفيديو اتقرأ ✓'; stt.className = 'Dvs ok'; settled = true; } };
        const bad = () => { if (!settled && stt) { stt.textContent = 'مش قادر أقرا الفيديو'; stt.className = 'Dvs bad'; settled = true; } };
        if (vid.readyState >= 2) ok(); else {
          vid.addEventListener('loadeddata', ok, { once: true });
          vid.addEventListener('error', bad, { once: true });
          setTimeout(() => { if (!settled && stt) { stt.textContent = 'المتصفح مش قادر يتأكد — جرّب تشغّل الفيديو'; settled = true; } }, 6000);
        }
      }
      if (cp(e)) {
        fetch(dl(e.caption.file) + '?x=' + Date.now(), { cache: 'no-store' })
          .then(r => r.ok ? r.text() : '').then(t => {
            const box = page.querySelector('#cap-' + cssEsc(e.id));
            const btn = page.querySelector('[data-copy="' + cssEsc(e.id) + '"]');
            if (!t || !t.trim()) { if (box) box.textContent = 'مش متاح'; return; }
            const tcl = String(t).replace(/<\/?bdi[^>]*>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[a-z][^>]*>/gi, '');
            caps[e.id] = tcl;
            if (box) box.textContent = tcl;
            if (btn) btn.disabled = false;
          }).catch(() => { const box = page.querySelector('#cap-' + cssEsc(e.id)); if (box) box.textContent = 'مش متاح'; });
      }
    });
    function cp(e) { return e.caption && e.caption.file; }

    if (!page._copyBound) {
      page._copyBound = true;
      page.addEventListener('click', async ev => {
        const b = ev.target.closest('[data-copy]');
        if (!b) return;
        const t = (page._caps || {})[b.getAttribute('data-copy')] || '';
        if (!t) return;
        const ok = await u.copy(t);
        const old = b.textContent;
        b.textContent = ok ? 'اتنسخ ✓' : 'مش قادر';
        setTimeout(() => { b.textContent = old; }, 1600);
      });
    }
  };

  /* ======================= الحسابات ======================= */
  V3D.accounts = function (page) {
    const accounts = (S.matrix && S.matrix.accounts) || [];
    const st = CD.dayStats();
    const items = (st.items || []).filter(x => x.status !== 'canceled');
    const norm = s2 => String(s2 || '').replace(/[\u0640\u064B-\u0652]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[«»@]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const score = (it, a) => {
      const parts = String(it.platform || '').split('·');
      const site = norm(parts[0]), handle = norm(parts.slice(1).join(' ')), nm = norm(a.name);
      let sc = 0;
      if (handle && nm && (handle.indexOf(nm) >= 0 || nm.indexOf(handle) >= 0)) sc += 2;
      if (site && norm(a.platform) && site.indexOf(norm(a.platform)) >= 0) sc += 1;
      return sc;
    };
    const byAcc = new Map();
    items.forEach(it => {
      let best = null, bs = 0;
      accounts.forEach(a => { const sc = score(it, a); if (sc > bs) { bs = sc; best = a; } });
      if (!best) return;
      if (!byAcc.has(best.id)) byAcc.set(best.id, []);
      byAcc.get(best.id).push(it);
    });

    const rows = accounts.map(a => {
      const list = byAcc.get(a.id) || [];
      const done = list.filter(x => x.status === 'done').length;
      const bad = list.filter(x => needsDecision(x)).length;
      const vs = (a.tasks || []).map(t => CD.viewsFor(t)).filter(v => v && v.views != null);
      const tv = vs.reduce((s2, v) => s2 + Number(v.views || 0), 0);
      return '<div class="Dacc"><span class="Daccp">' + esc(a.platform || '') + '</span>' +
        '<div class="Daccn"><b>' + esc(a.name || '') + '</b><small>' + (list.length ? hind(list.length) + ' بند النهاردة · ' + hind(done) + ' تم' + (bad ? ' · ' + hind(bad) + ' واقف' : '') : 'مفيش بنود النهاردة') + '</small></div>' +
        '<span class="Daccv">' + (tv ? hind(tv) : '—') + '<i>مشاهدة</i></span></div>';
    }).join('');

    page.innerHTML = shell('#/accounts', 'الحسابات',
      '<section class="Dpanel"><div class="Dph"><h4>الحسابات</h4><small>' + hind(accounts.length) + ' حساب في المصفوفة</small></div>' +
      (accounts.length ? rows : '<div class="Dempty">مفيش حسابات في المصفوفة.</div>') +
      '<p class="Dhint">المشاهدات من آخر قراءة لكل حساب. البنود مربوطة بالحساب من منصّته.</p></section>', 0);
    bindRefresh(page); tickClock(page);
  };

  /* ======================= الإنتاج ======================= */
  V3D.production = function (page) {
    const url = './production.html' + (location.search || '');
    page.innerHTML = shell('#/production', 'الإنتاج',
      '<section class="Dpanel"><div class="Dph"><h4>خطوات الإنتاج</h4><small>الوحدة الأصلية زي ما هي</small></div>' +
      '<div class="Dempty">بنفتح صفحة الإنتاج…</div>' +
      '<a class="Ddl" href="' + esc(url) + '" style="margin-top:10px">افتح صفحة الإنتاج</a></section>', 0);
    bindRefresh(page);
    setTimeout(() => { try { location.replace(url); } catch (e) { } }, 400);
  };

  /* ---------- تركيب ---------- */
  /* v3d بقى الافتراضي — أي باراميتر تاني (v1/v3/v3a/v3b/v3c/old) بيقفل السكين للمقارنة. */
  const q = location.search || '';
  const other = /[?&](v1|v3|v3a|v3b|v3c|old)\b/.test(q);
  const on = /[?&]v3d\b/.test(q) || !other;
  if (on) {
    const stl = document.createElement('style');
    stl.id = 'v3d-css';
    stl.textContent = CSS;
    document.head.appendChild(stl);
    ['home', 'tasks', 'content', 'balances', 'deliveries', 'accounts', 'production'].forEach(k => { CD.views[k] = V3D[k]; });
    window.V3D = V3D;
  }
})(window);
