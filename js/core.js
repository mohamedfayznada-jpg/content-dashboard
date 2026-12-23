/* ==========================================================================
   core.js — البيانات والأدوات والراوتر (نسخة ٢)
   كل مصدر بيتحمّل لوحده: فشل واحد مايوقّعش الصفحة، وكل مصدر له حالة واضحة.
   ========================================================================== */
(function (global) {
  'use strict';

  const CFG = {
    sb: 'https://vfxuclytapxjgxgbnprp.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeHVjbHl0YXB4amd4Z2JucHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTc2MTksImV4cCI6MjExMjkzMzYxOX0.-SsH_4FMtJLxJyNelH_sb-aXKhT53pbk8PrWH3Ood5c',
    flowStaleMin: 60,
    cellsTtl: 45 * 1000,
    viewsTtl: 5 * 60 * 1000,
    /* base بتتحسب من مكان core.js نفسه — تشتغل من الجذر ومن /v2/ ومن أي مسار
       من غير ما نفترض إن الصفحة جوّه فولدر. */
    base: (function () {
      try {
        const src = (document.currentScript && document.currentScript.src) || '';
        if (src) return new URL('..', src).href;
      } catch (e) { }
      return new URL('./', location.href).href;
    })()
  };

  /* ---------- أدوات ---------- */
  const u = {
    esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    },
    ar(n) { return n == null || n === '' || isNaN(Number(n)) ? '—' : Number(n).toLocaleString('en-US'); },
    iso(s) {
      if (!s) return null;
      s = String(s);
      return /[Zz]$|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z';
    },
    hm(s) {
      const v = u.iso(s); if (!v) return '—';
      const t = new Date(v); if (isNaN(t)) return '—';
      return t.toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
    },
    age(s) {
      const v = u.iso(s); if (!v) return 'من غير وقت';
      const ms = new Date(v).getTime(); if (isNaN(ms)) return 'من غير وقت';
      const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
      if (m < 2) return 'أقل من دقيقتين';
      if (m < 60) return 'من ' + u.ar(m) + ' دقيقة';
      const h = Math.round(m / 60);
      if (h < 24) return 'من ' + u.ar(h) + ' ساعة';
      return 'من ' + u.ar(Math.round(h / 24)) + ' يوم';
    },
    dhm(s) {
      const v = u.iso(s); if (!v) return '—';
      const t = new Date(v); if (isNaN(t)) return '—';
      return t.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'numeric' }) + ' ' + u.hm(s);
    },
    mins(s) {
      const v = u.iso(s); if (!v) return null;
      const ms = new Date(v).getTime();
      return isNaN(ms) ? null : Math.round((Date.now() - ms) / 60000);
    },
    dayStr(d) {
      const x = d || new Date();
      /* تاريخ اليوم بتوقيت القاهرة، مش ساعة الجهاز: جهاز على توقيت تاني كان بيفتح
         يوم غلط، والحفظ يروح على صف يوم تاني. */
      try {
        return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(x);
      } catch (e) {
        return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
      }
    },
    safeUrl(x) {
      try { const p = new URL(String(x || ''), location.href); return /^https?:$/.test(p.protocol) ? p.href : '#'; } catch (e) { return '#'; }
    },
    ytThumb(url, id) {
      const s = String(url || '');
      const m = s.match(/(?:shorts\/|watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
      const v = [id, m && m[1]].map(x => String(x || '')).find(x => /^[A-Za-z0-9_-]{11}$/.test(x));
      return v ? 'https://i.ytimg.com/vi/' + v + '/hqdefault.jpg' : null;
    },
    tmin(t) {
      const s = String(t || '').replace(/[\u0660-\u0669]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
      const m = s.match(/(\d{1,2}):(\d{2})\s*(ص|م|AM|PM)?/i);
      if (!m) return 9999;
      let h = (+m[1]) % 12; const mm = +m[2];
      const p = (m[3] || '').toLowerCase();
      if (p === 'م' || p === 'pm') h += 12;
      return h * 60 + mm;
    },
    alias(email) { return String(email || '').split('@')[0]; },
    withTimeout(p, ms, label) {
      return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error((label || 'request') + ' timeout')), ms))]);
    },
    async copy(text) {
      try { await navigator.clipboard.writeText(text); return true; } catch (e) { }
      try {
        const ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy'); ta.remove(); return ok;
      } catch (e) { return false; }
    }
  };

  /* ---------- شبكة ---------- */
  async function sb(path, opt) {
    opt = opt || {};
    const headers = Object.assign({ apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, Accept: 'application/json' }, opt.headers || {});
    /* مهلة حقيقية: من غيرها أي تعليق في الشبكة بيسيب الصفحة «بيحمّل…» للأبد.
       بنقطع الطلب نفسه (AbortController) مش بس بنستنى بسباق وعود. */
    const ms = Number(opt.timeout || 15000);
    const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) { } }, ms) : 0;
    let res;
    try {
      res = await fetch(CFG.sb + '/rest/v1/' + path, {
        method: opt.method || 'GET',
        headers: headers,
        body: opt.body,
        cache: 'no-store',
        signal: ctl ? ctl.signal : undefined
      });
    } catch (e) {
      if (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')))) {
        throw new Error('timeout ' + ms + 'ms · ' + path.split('?')[0]);
      }
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!res.ok) throw new Error('supabase ' + res.status + ' · ' + path.split('?')[0]);
    if (res.status === 204) return null;
    const txt = await res.text();
    return txt ? JSON.parse(txt) : null;
  }
  async function file(rel, fallback) {
    /* نفس مهلة sb(): لو ملف الداتا علّق، ما نسيبهوش يعلّق السكيليتون للأبد */
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 12000) : null;
    try {
      const res = await fetch(new URL(rel, CFG.base).href + '?x=' + Date.now(),
        { cache: 'no-store', signal: ctrl ? ctrl.signal : undefined });
      if (!res.ok) throw new Error('file ' + res.status + ' · ' + rel);
      return await res.json();
    } catch (e) {
      if (e && (e.name === 'AbortError' || /abort/i.test(String(e.message || '')))) {
        throw new Error('timeout 12000ms · ' + rel);
      }
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /* ---------- الحالة ---------- */
  const S = {
    day: u.dayStr(),
    matrix: null, matrixErr: false,
    content: [], contentMeta: null, contentErr: false,
    cells: {}, cellsErr: false, cellsReady: false, cellsAt: 0, itemsById: {},
    shots: {},
    prevContent: null,
    flow: null, flowErr: false, flowNote: '', renewals: {},
    views: {}, viewsErr: false, viewsAt: 0,
    metrics: {}, comments: [],
    sources: {},          /* اسم المصدر → 'ok' | 'err' | 'wait' */
    bootAt: Date.now()
  };

  /* اليوم بيتحسب مرة واحدة وقت التحميل. لو الصفحة فضلت مفتوحة بعد نص الليل،
     بنحدّثه ونرمي كاش اليوم القديم — عشان ما نكتبش على صف امبارح. */
  function ensureDay() {
    const d = u.dayStr();
    if (d === S.day) return false;
    S.day = d;
    S.cells = {}; S.cellsReady = false; S.cellsErr = false; S.cellsAt = 0;
    S.content = []; S.contentErr = false; S.prevContent = null;
    return true;
  }

  const SOURCES = ['matrix', 'content', 'cells', 'flow', 'views'];

  /* ---------- التحميل ---------- */
  async function loadMatrix() {
    try {
      const m = await file('matrix.json');
      if (!Array.isArray(m.accounts)) m.accounts = [];
      m.accounts.forEach(a => { if (!Array.isArray(a.tasks)) a.tasks = []; });
      S.matrix = m; S.matrixErr = false; S.sources.matrix = 'ok';
    } catch (e) { S.matrixErr = true; S.sources.matrix = 'err'; }
    if (!S.matrix) S.matrix = { date: S.day, updated_at: null, accounts: [], published: [], prev: null };
  }

  async function loadCells(force) {
    if (!force && S.cellsReady && Date.now() - S.cellsAt < CFG.cellsTtl) return;
    ensureDay();
    S.sources.cells = 'wait';
    try {
      const rows = await u.withTimeout(sb('task_cells?select=task_id,status,scheduled_at,scheduled_label,blocker,url,done_at,updated_at&day=eq.' + S.day), 8000, 'cells');
      const next = {};
      (rows || []).forEach(r => { next[r.task_id] = r; });
      S.cells = next; S.cellsErr = false; S.sources.cells = 'ok';
      /* «جاهزة» معناها الطلب نجح — مش إننا حاولنا. لو فشل، شيت الحفظ مايكتبش null
         على حقول موجودة، والمحاولة الجاية بتعيد من غير ما تتقفل بالـTTL. */
      S.cellsReady = true; S.cellsAt = Date.now();
    } catch (e) { S.cellsErr = true; S.sources.cells = 'err'; }
    /* صور الشاشة (اختياري) */
    try {
      const rs = await sb('app_settings?select=key,value&key=like.shot:*');
      S.shots = {};
      (rs || []).forEach(x => { S.shots[String(x.key).replace('shot:', '')] = (x.value || {}).url || null; });
    } catch (e) { }
  }

  async function loadContent() {
    ensureDay();
    S.sources.content = 'wait';
    try {
      const rc = await u.withTimeout(sb('app_settings?select=key,value&key=eq.' + encodeURIComponent('content:' + S.day)), 8000, 'content');
      const v = rc && rc.length ? (rc[0].value || {}) : {};
      S.content = Array.isArray(v.items) ? v.items : [];
      S.contentMeta = { updated_at: v.updated_at || null };
      S.contentErr = false; S.sources.content = 'ok';
    } catch (e) { S.contentErr = true; S.sources.content = 'err'; }
    /* محتوى أمس للمقارنة */
    try {
      const y = u.dayStr(new Date(Date.now() - 86400000));
      const ry = await sb('app_settings?select=value&key=eq.' + encodeURIComponent('content:' + y));
      const its = (ry && ry.length ? (ry[0].value || {}).items : []) || [];
      if (its.length) S.prevContent = { day: y, done: its.filter(x => x.status === 'done').length, total: its.filter(x => x.status !== 'canceled').length };
    } catch (e) { }
  }

  async function loadFlow() {
    S.sources.flow = 'wait';
    try {
      const rn = await sb('app_settings?select=key,value&key=in.(flow_note,flow_renewals)');
      (rn || []).forEach(x => {
        const v = x.value || {};
        if (x.key === 'flow_note') S.flowNote = v.text || '';
        if (x.key === 'flow_renewals') S.renewals = v.items || {};
      });
    } catch (e) { }
    /* طلبات صرف النقاط المسجّلة (بتتكتب من زرار «استغل النقاط») */
    try {
      const rq = await u.withTimeout(sb('app_settings?select=key,value'), 8000, 'flowreq');
      const map = {};
      (rq || []).forEach(x => {
        const key = String(x.key || '');
        if (key.indexOf('point_request:') !== 0) return;
        const k = key.slice('point_request:'.length);
        if (k) map[k] = x.value || {};
      });
      S.pointReqs = map;
    } catch (e) { S.pointReqs = S.pointReqs || {}; }
    try {
      const rows = await u.withTimeout(sb('flow_public?select=alias,balance,read_at&order=alias'), 8000, 'flow');
      const d0 = new Date(); d0.setHours(0, 0, 0, 0); const t0 = d0.getTime();
      const ts = x => { const v = u.iso(x.read_at); return v ? new Date(v).getTime() : 0; };
      const all = rows || [];
      const today = all.filter(x => ts(x) >= t0);
      const lastRead = all.map(x => x.read_at).filter(Boolean).sort().pop() || null;
      S.flow = {
        accounts: all.map(x => ({ email: x.alias, balance: x.balance, reading_at: x.read_at, stale: !(ts(x) >= t0) })),
        /* رقم واحد للعرض: مجموع آخر رصيد معروف لكل حساب (+ تاريخه).
           مفيش رقم تاني بالاسم ده — عشان ما يبقاش فيه ٠ و٣٥٠ في نفس اللحظة. */
        total: all.reduce((s, x) => s + Number(x.balance || 0), 0),
        read_today: today.length,
        rows_total: all.length,
        updated_at: lastRead,
        last_read_at: lastRead,
        stale: today.length === 0
      };
      S.flowErr = false; S.sources.flow = 'ok';
    } catch (e) { S.flowErr = true; S.sources.flow = 'err'; }
  }

  async function loadViews(force) {
    if (!force && S.viewsAt && Date.now() - S.viewsAt < CFG.viewsTtl) return;
    S.sources.views = 'wait';
    try {
      const rows = await u.withTimeout(sb('views?select=task_id,platform,views,url,fetched_at&order=fetched_at.desc&limit=400'), 8000, 'views');
      const next = {};
      (rows || []).forEach(x => {
        const cur = next[x.task_id];
        if (!cur || new Date(u.iso(x.fetched_at)) > new Date(u.iso(cur.fetched_at))) next[x.task_id] = { views: x.views, fetched_at: x.fetched_at, url: x.url, source: x.platform };
      });
      S.views = next; S.viewsErr = false; S.sources.views = 'ok'; S.viewsAt = Date.now();
    } catch (e) { S.viewsErr = true; S.sources.views = 'err'; }
  }


  async function loadAll(opts) {
    opts = opts || {};
    /* المصادر الأساسية الأول (المصفوفة + بنود اليوم + الخلايا) وبعدها نرسم،
       والأرصدة والمشاهدات بيكمّلوا في الخلفية — مش لازم يعطّلوا أول رسم.
       وكل مصدر بيفشل لوحده (allSettled) فمصدر واحد واقع ما يوقفش الباقي. */
    const fast = [
      loadMatrix().catch(() => { }),
      loadContent().catch(() => { }),
      loadCells(opts.force).catch(() => { })
    ];
    const first = Promise.all(fast);
    if (typeof opts.onFast === 'function') first.then(() => { try { opts.onFast(); } catch (e) { } });
    await first;
    await Promise.all([
      loadFlow().catch(() => { }),
      loadViews(opts.force).catch(() => { }),
    ]);
    try { S.metrics = await file('metrics.json'); } catch (e) { }
    try { const c = await file('comments.json'); S.comments = (c && c.items) || []; } catch (e) { }
    if (typeof opts.onDone === 'function') { try { opts.onDone(); } catch (e) { } }
  }

  /* ---------- الكتابة ---------- */
  async function saveCell(taskId, patch) {
    ensureDay();
    const c = S.cells[taskId] || {};
    const status = patch.status || c.status || 'pending';
    const row = {
      status: status,
      scheduled_label: ('scheduled_label' in patch) ? patch.scheduled_label : (c.scheduled_label || null),
      url: ('url' in patch) ? patch.url : (c.url || null),
      blocker: ('blocker' in patch) ? patch.blocker : (c.blocker || null),
      /* done_at معناها «امتى اتعمل». لما الحالة تخرج من done (رجعت لسه أو مجدولة
         أو واقفة) مالهاش معنى، وكان الصف بيفضل شايل pending وdone_at مع بعض. */
      done_at: status === 'done' ? (patch.done_at || c.done_at || new Date().toISOString()) : null
    };
    /* الكتابة بقت من دالة واحدة ضيقة (rpc/stc) — الجدول نفسه مقفول للكتابة من المتصفح */
    await sb('rpc/stc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ p: taskId + '@' + S.day, q: taskId, d: S.day, s: row.status,
                             l: row.scheduled_label, u: row.url, b: row.blocker, t: row.done_at })
    });
    S.cells[taskId] = Object.assign({}, c, row, { updated_at: new Date().toISOString() });
    return row;
  }

  /* ---------- مشتقات ---------- */
  function cellOf(task) { return S.cells[task.id] || null; }

  function realState(task) {
    const c = cellOf(task);
    if (!c && !S.cellsReady) return { k: 'loading', label: 'بيحمّل…', sub: 'بنجيب حالة المهام', color: '#4A3F2C' };
    if (!c && S.cellsErr) return { k: 'nodata', label: 'غير معروفة', sub: 'حالة المهام مش محمّلة', color: '#4A3F2C' };
    if (!c) {
      /* matrix.json بيوصف يوم معيّن. لو المصفوفة بتاعة يوم تاني، حالتها مش دليل
         على النهاردة — ما ناخدهاش «تم» من غير خلية. */
      const mDate = S.matrix && S.matrix.date ? String(S.matrix.date) : null;
      if (mDate && mDate !== String(S.day)) {
        return { k: 'pending', label: 'لسه', sub: 'المصفوفة بتاعة ' + mDate + ' — مش النهاردة', color: '#4A3F2C' };
      }
      const t = String(task.status || '').toLowerCase();
      if (t === 'done') return { k: 'done', label: 'تم', sub: task.url ? 'اللينك موجود' : 'من غير لينك', color: '#2E7D5B' };
      if (t === 'scheduled') return { k: 'scheduled', label: 'مجدولة', sub: 'مجدولة', color: '#6B4E0C' };
      return { k: 'pending', label: 'لم يتم', sub: 'مفيش حالة متسجلة — لسه ما اتنشرتش', color: '#4A3F2C' };
    }
    const st = String(c.status || '').toLowerCase();
    if (st === 'done') return { k: 'done', label: 'تم', sub: (c.done_at ? u.hm(c.done_at) + ' · ' : '') + (c.url ? 'اللينك موجود' : 'من غير لينك'), color: '#2E7D5B' };
    if (st === 'scheduled') return { k: 'scheduled', label: 'مجدولة', sub: 'هتنزل ' + (c.scheduled_label || u.hm(c.scheduled_at)), color: '#6B4E0C' };
    if (st === 'failed' || st === 'blocked') return { k: 'failed', label: 'واقفة', sub: c.blocker || 'السبب مش مكتوب', color: '#A32A1C' };
    if (c.scheduled_at || c.scheduled_label || c.url || c.blocker) return { k: 'pending', label: 'لسه', sub: c.blocker || (c.scheduled_label ? 'معاد ' + c.scheduled_label : 'لسه ما اتنشرتش'), color: '#4A3F2C' };
    return { k: 'pending', label: 'لسه', sub: 'مسجّلة النهاردة — مفيش تفاصيل لسه', color: '#4A3F2C' };
  }

  /* الحساب المسؤول عن بند المحتوى — دالة واحدة لكل الصفحات.
     بند واحد = كارت واحد: بناخد أول حساب مكتوب على البند نفسه (accounts)،
     وبعده account_id، وبعده اسم الحساب اللي في نص المنصة («يوتيوب · رعب مصري»).
     لو البند مالوش حساب خالص بنرجّع null — والصفحة بتعرضه في «بنود من غير حساب»
     بدل ما تخفيه، عشان مجموع الكروت يفضل مساوي عدد البنود. */
  function accountOfItem(item, accounts) {
    const list = accounts || (S.matrix && S.matrix.accounts) || [];
    if (!item) return null;
    const ids = Array.isArray(item.accounts) ? item.accounts.map(String) : [];
    if (item.account_id != null) ids.unshift(String(item.account_id));
    if (item.accountId != null) ids.unshift(String(item.accountId));
    for (let i = 0; i < ids.length; i++) {
      const a = list.find(x => String(x.id) === ids[i]);
      if (a) return a;
    }
    const norm = s2 => String(s2 || '')
      .replace(/[\u0640\u064B-\u0652]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/[«»@]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    const segs = String(item.platform || '').split('·').map(norm).filter(Boolean);
    if (segs.length) {
      const a = list.find(x => { const n = norm(x.name); return n && segs.indexOf(n) >= 0; });
      if (a) return a;
    }
    return null;
  }

  /* ---------- بند من غير مهمة: بند المحتوى نفسه يبقى وحدة شغل ----------
     بعض بنود النهاردة مش مربوطة بمهمة في المصفوفة. بدل ما الزرار يبقى ميت
     أو البند يختفي، بنعمل للبند مفتاح ثابت من بياناته (الحساب + الوقت + العنوان)
     وبنستخدمه في task_cells زي أي مهمة — فالفتح والتعديل والحفظ بيشتغلوا عليه. */
  function itemKey(it) {
    const a = (Array.isArray(it.accounts) && it.accounts[0]) || it.platform || '';
    const s = String(a) + '|' + String(it.at || it.time || '') + '|' + String(it.title || '');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return 'item-' + (h >>> 0).toString(36);
  }
  function registerItem(id, it) {
    S.itemsById = S.itemsById || {};
    S.itemsById[id] = {
      id: id, title: it.title || '', url: it.url || '', status: it.status || 'pending',
      item: it, synthetic: true,
      account: { id: (Array.isArray(it.accounts) && it.accounts[0]) || null, name: it.platform || '', platform: it.platform || '' }
    };
    return S.itemsById[id];
  }
  function itemOfId(id) { return (S.itemsById || {})[id] || null; }

  /* وقت البند: النص اللي في الداتا، وإلا من التوقيت الحقيقي (at) */
  function itemTime(it) {
    if (it && it.time) return it.time;
    const iso = it && it.at;
    if (!iso) return '';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      const h = d.getHours() % 12 || 12;
      return h + ':' + String(d.getMinutes()).padStart(2, '0') + (d.getHours() < 12 ? 'ص' : 'م');
    } catch (e) { return ''; }
  }

  /* خانة الوقت: الوقت لو موجود، وإلا حالة البند الحقيقية (سبب الوقفة أو الحالة) */
  function timeOrState(it) {
    const tt = itemTime(it);
    if (tt) return tt;
    const why = String((it && (it.reason || it.blocker)) || '').trim();
    if (why) return why;
    const m = statusMeta(it && it.status);
    return m ? m.label : '';
  }

  function allTasks() {
    return (S.matrix && S.matrix.accounts ? S.matrix.accounts : []).flatMap(a => (a.tasks || []).map(t => Object.assign({ account: a }, t)));
  }

  function viewsFor(task) {
    return S.views[task.content_id || task.id] || S.views[task.id] || (task.content_id && S.metrics && S.metrics.items ? S.metrics.items[task.content_id] : null) || null;
  }

  function matrixCounts() {
    const all = allTasks();
    const c = { done: 0, scheduled: 0, failed: 0, pending: 0, nodata: 0 };
    all.forEach(t => { const k = realState(t).k; c[k] = (c[k] || 0) + 1; });
    return { all, c, done: c.done, total: all.length, pct: all.length ? Math.round(c.done / all.length * 100) : 0 };
  }

  /* مصدر واحد للأرقام: بنود محتوى النهاردة، وإلا خانات المهام */
  function dayStats() {
    const raw = S.content || [];
    /* بنود المحتوى بتيجي من app_settings بحالتها وقت الكتابة. لو المستخدم عدّل الحالة
       من اللوحة، الحقيقة بقت في task_cells — فبنقراها من هناك عشان الحفظ يبان في كل الصفحات. */
    const mapped = raw.map(x => {
      const t = taskForItem(x);
      const c = (t ? cellOf(t) : null) || (S.cells || {})[itemKey(x)] || null;
      /* خلية 'pending' معناها «محدش لمس المهمة» — مش معناها إن البند رجع لسه.
         بنسيب حالة البند زي ما هي لحد ما حد يغيّر الخلية فعلاً (تم/مجدول/واقف). */
      let st2 = (c && c.status && c.status !== 'pending') ? c.status : x.status;
      /* «تم» بلا دليل (لينك أو وقت نشر أو ملاحظة نشر) مش «تم» — الخلية ممكن تكون دوسة تجربة */
      if (st2 === 'done' && !x.url && !x.at && !x.note && !(c && c.url)) st2 = x.reason ? 'blocked' : 'scheduled';
      return st2 === x.status ? x : Object.assign({}, x, { status: st2 });
    });
    /* مجموعتين: خطة اليوم (اللي بتتحسب) والباكفيل (اللي نزل زيادة — بيتعرض بس مش بيتحسب) */
    const backfill = mapped.filter(x => x.group === 'backfill');
    const items = mapped.filter(x => x.group !== 'backfill');
    if (items.length || backfill.length) {
      const canceled = items.filter(x => x.status === 'canceled').length;
      const activeN = Math.max(0, items.length - canceled);
      const done = items.filter(x => x.status === 'done').length;
      const sch = items.filter(x => x.status === 'scheduled').length;
      const bad = items.filter(x => x.status === 'failed' || x.status === 'blocked').length;
      return { items, backfill, bfN: backfill.length, done, activeN, canceled, sch, bad, pending: Math.max(0, activeN - done - sch - bad), pct: activeN ? Math.round(done / activeN * 100) : 0, src: 'content' };
    }
    if (S.contentErr) return { items: [], done: 0, activeN: 0, canceled: 0, sch: 0, bad: 0, pending: 0, pct: null, src: 'unknown' };
    const k = matrixCounts();
    return { items: [], done: k.done, activeN: k.total, canceled: 0, sch: k.c.scheduled || 0, bad: k.c.failed || 0, pending: k.c.pending || 0, pct: k.pct, src: 'cells' };
  }

  function publishedToday() {
    const pubs = (S.matrix && S.matrix.published) || [];
    return pubs.filter(p => !p.date || p.date === S.day);
  }

  /* مطابقة بند محتوى مع مهمة في المصفوفة — عشان نسمح بالتعديل */
  function taskForItem(item) {
    const all = allTasks();
    const title = String(item.title || '').trim();
    /* رقم الحلقة/البند: «TPM EP24» و«TPM حلقة ٢٤» نفس الرقم. من غير المطابقة دي
       كنا بنربط بند رقمه ٢٤ بأول مهمة TPM على الحساب (حلقة ١) ونكتب على مهمة تانية. */
    const numOf = s2 => {
      const m = String(s2 || '').match(/[0-9\u0660-\u0669]+/);
      if (!m) return null;
      return Number(m[0].replace(/[\u0660-\u0669]/g, ch => String('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(ch))));
    };
    /* ١) لو البند شايل id المهمة، المطابقة بيه وبس */
    const id = item.task_id || item.taskId || item.task || null;
    /* id صريح مش موجود في المصفوفة؟ يبقى البند مش مربوط — مش نكمّل تخمين لحد ما نلاقي
       أي مهمة (ده اللي كان بيربط صفوف auto- بحاجة تانية). */
    if (id) { return all.find(t => String(t.id) === String(id)) || null; }
    if (!title) return null;
    /* ٢) الحسابات بتيجي مع البند نفسه (accounts: ['fb-story','yt-horror'])
       وده أدق من اسم الحساب في نص المنصة، لأن نص المنصة بيسمّي القسم
       («الرعب») مش الحساب («رعب مصري») */
    const accIds = Array.isArray(item.accounts) ? item.accounts.map(String) : [];
    const accId = item.account_id || item.accountId || null;
    if (accId && accIds.indexOf(String(accId)) < 0) accIds.push(String(accId));
    const plat = String(item.platform || '');
    const segs = plat.split('·').map(x => x.trim()).filter(Boolean);
    const sameAcc = t => {
      const a = t.account || {};
      if (accIds.length && accIds.indexOf(String(a.id)) >= 0) return true;
      if (accIds.length) return false;
      const n = String(a.name || '').trim();
      return !!n && segs.indexOf(n) >= 0;
    };
    const kindOf = s2 => {
      const t = String(s2 || '');
      if (/عرضي/.test(t)) return 'promo';
      if (/TPM/i.test(t)) return 'tpm';
      if (/ريل|reel|shorts/i.test(t)) return 'reel';
      if (/حلق/.test(t)) return 'ep';
      return '';
    };
    /* ٣) عنوان مطابق بالظبط على نفس الحساب */
    const exact = all.filter(t => String(t.title).trim() === title);
    const onAcc = exact.filter(sameAcc);
    if (onAcc.length) return onAcc[0];
    if (exact.length === 1) return exact[0];
    /* ٤) عنوان المهمة جوه عنوان البند («قصة رعب ١ — ريل الأسطورة» ← «ريل الأسطورة»)
       على حسابات البند بس، وأول مرشّح بترتيب حسابات البند — مفيش لبس */
    if (title.length >= 6) {
      const near = all.filter(t => {
        if (!sameAcc(t)) return false;
        const tt = String(t.title || '').trim();
        return tt.length >= 6 && (title.indexOf(tt) >= 0 || tt.indexOf(title) >= 0);
      });
      if (near.length) return near[0];
      /* ٥) آخر باب: حسابات البند عليها مهمة واحدة بس. مش ربط أعمى: لازم دليل —
         نفس الرقم، أو نفس النوع (TPM/ريل/عرضي/حلقة)، أو مفيش دليل مضاد خالص.
         لو فيه دليل بيقول إنهم مختلفين، البند يفضل «خارج المصفوفة». */
      const onAccs = all.filter(sameAcc);
      if (onAccs.length === 1) {
        const tt = String(onAccs[0].title || '');
        const nItem = numOf(title), nTask = numOf(tt);
        const kItem = kindOf(title), kTask = kindOf(tt);
        const numOk = (nItem === null || nTask === null) ? null : (nItem === nTask);
        const kindOk = (kItem && kTask) ? (kItem === kTask) : null;
        if (numOk === true || kindOk === true) return onAccs[0];
        if (numOk === null && kindOk === null) return onAccs[0];
      }
    }
    /* توكن مميز في عنوان البند (TPM، كوتشينج) بيربط على نفس الحساب — بشرط تطابق الرقم.
       «TPM EP24» مش «TPM حلقة ١»: الربط بالتوكن لوحده كان بيكتب على مهمة تانية. */
    const tokens = ['TPM', 'كوتشينج'].filter(k => title.indexOf(k) >= 0);
    if (tokens.length) {
      const cand = all.filter(t => sameAcc(t) && tokens.some(k => String(t.title).indexOf(k) >= 0));
      const n = numOf(title);
      /* من غير رقم في البند: مفيش لبس بس لو فيه مهمة واحدة بالتوكن */
      if (n === null) return cand.length === 1 ? cand[0] : null;
      const hit = cand.find(t => numOf(String(t.title)) === n);
      if (hit) return hit;
      /* البند فيه رقم ومافيش مهمة بالرقم ده — مانربطش مهمة غلط */
      return null;
    }
    /* ٦) سلوت عام: مهمة الحساب اللي عنوانها رقم عام («ريل ٢»، «فيديو عرضي ١»)
       بتتقابل مع بند من نفس النوع بنفس الترتيب الزمني النهاردة. أما المهمة اللي عنوانها
       بيسمّي سلسلة معيّنة («حلقة الكوتشينج»، «ريل الأسطورة») فمش بتتقابل بالترتيب —
       لازم عنوان البند يطابقها، وإلا البند يفضل «خارج المصفوفة» بدل ما نربطه بمهمة غلط. */
    const genericT = s2 => /^(ريل|فيديو عرضي|بوست|فيديو|شورت|reel)\s*[٠-٩0-9]*\s*$/.test(String(s2 || '').trim());
    const onAcc2 = all.filter(sameAcc);
    const generic = onAcc2.filter(t2 => genericT(t2.title) && (!kindOf(title) || kindOf(t2.title) === kindOf(title)));
    if (generic.length && Array.isArray(S.content) && S.content.length) {
      const minsOf = s2 => {
        const m = String(s2 || '').match(/(\d{1,2}):(\d{2})/);
        if (!m) return 1e9;
        let h = Number(m[1]);
        if (/م/.test(s2) && h < 12) h += 12;
        if (/ص/.test(s2) && h === 12) h = 0;
        return h * 60 + Number(m[2]);
      };
      const accTail = String((item.platform || '').split('·').pop() || '').trim();
      const sibs = S.content
        .filter(x => accTail && String(x.platform || '').indexOf(accTail) >= 0 && kindOf(x.title) === kindOf(title))
        .sort((a2, b2) => minsOf(a2.time) - minsOf(b2.time));
      const idx = sibs.findIndex(x => x === item || (x.title === item.title && x.time === item.time && x.at === item.at));
      if (idx >= 0 && generic[idx]) return generic[idx];
    }
    return null;
  }


  function statusMeta(k) {
    return {
      done: { label: 'تم', cls: 'done', color: '#2E7D5B' },
      scheduled: { label: 'مجدول', cls: 'scheduled', color: '#6B4E0C' },
      blocked: { label: 'واقف', cls: 'blocked', color: '#A32A1C' },
      failed: { label: 'واقف', cls: 'failed', color: '#A32A1C' },
      pending: { label: 'مستني', cls: 'pending', color: '#4A3F2C' },
      in_progress: { label: 'قيد الإنتاج', cls: 'scheduled', color: '#6B4E0C' },
      canceled: { label: 'ملغي', cls: 'pending', color: '#4A3F2C' }
    }[k] || { label: '—', cls: 'pending', color: '#4A3F2C' };
  }

  /* ---------- راوتر ---------- */
  const ROUTES = [
    { key: 'home', label: 'الرئيسية', icon: '▦' },
    { key: 'content', label: 'المحتوى', icon: '▶' },
    { key: 'tasks', label: 'المهام', icon: '✓' },
    { key: 'accounts', label: 'الحسابات', icon: '◎' },
    { key: 'balances', label: 'الأرصدة', icon: '◍' },
    { key: 'agents', label: 'الوكلاء', icon: '💬' },
    { key: 'company', label: 'الشركة', icon: '▤' }
  ];

  const router = {
    current: 'home',
    parse() {
      const h = String(location.hash || '').replace(/^#\/?/, '');
      const k = h.split('?')[0] || 'home';
      return ROUTES.some(r => r.key === k) ? k : 'home';
    },
    go(key) {
      if (location.hash === '#/' + key) { router.render(key); return; }
      location.hash = '#/' + key;
    },
    async render(key) {
      key = key || router.parse();
      router.current = key;
      document.body.dataset.page = key;
      const view = (global.CD.views || {})[key];
      const page = document.getElementById('page');
      if (!page) return;
      if (key === 'company') { location.href = './company.html'; return; }
      if (key === 'agents') { location.href = './agents.html'; return; }
      page.setAttribute('aria-busy', 'true');
      try {
        if (view) await view(page);
        else page.innerHTML = '<div class="card"><div class="empty">الصفحة دي لسه مش موجودة</div></div>';
      } catch (e) {
        page.innerHTML = '<div class="card"><div class="errwarn">حصل خطأ في رسم الصفحة: ' + u.esc(e.message) + '</div></div>';
      }
      page.removeAttribute('aria-busy');
      global.CD.ui.paintNav(key);
      window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    }
  };

  global.CD = { CFG, u, sb, file, S, SOURCES, loadMatrix, loadCells, loadContent, loadFlow, loadViews, loadAll, saveCell, ensureDay, cellOf, realState, allTasks, viewsFor, matrixCounts, dayStats, publishedToday, taskForItem, accountOfItem, itemKey, registerItem, itemOfId, itemTime, timeOrState, statusMeta, ROUTES, router, views: {} };
})(window);
