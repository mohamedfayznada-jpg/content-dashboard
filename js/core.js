/* ==========================================================================
   core.js — طبقة البيانات والأدوات والراوتر (النسخة النظيفة)
   مصدر واحد لتوقيت القاهرة، التحميل المستقل لكل مصدر، والحماية من الروابط الضارة.
   ========================================================================== */
(function (global) {
  'use strict';

  const CFG = {
    sb: 'https://vfxuclytapxjgxgbnprp.supabase.co',
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeHVjbHl0YXB4amd4Z2JucHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTc2MTksImV4cCI6MjExMjkzMzYxOX0.-SsH_4FMtJLxJyNelH_sb-aXKhT53pbk8PrWH3Ood5c',
    tz: 'Africa/Cairo',
    cellsTtl: 45 * 1000,
    viewsTtl: 5 * 60 * 1000,
    base: (function () {
      try {
        const src = (document.currentScript && document.currentScript.src) || '';
        if (src) return new URL('..', src).href;
      } catch (e) {}
      return new URL('./', location.href).href;
    })()
  };

  /* ---------- أدوات موحّدة ---------- */
  const u = {
    esc(s) {
      return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
      ));
    },
    num(n) {
      return n == null || n === '' || isNaN(Number(n)) ? '—' : Number(n).toLocaleString('en-US');
    },
    ar(n) {
      return u.num(n);
    },
    iso(s) {
      if (!s) return null;
      const str = String(s);
      return /[Zz]$|[+-]\d\d:?\d\d$/.test(str) ? str : str + 'Z';
    },
    hm(s) {
      const v = u.iso(s);
      if (!v) return '—';
      const t = new Date(v);
      if (isNaN(t)) return '—';
      return t.toLocaleTimeString('ar-EG-u-nu-latn', { timeZone: CFG.tz, hour: '2-digit', minute: '2-digit' });
    },
    dhm(s) {
      const v = u.iso(s);
      if (!v) return '—';
      const t = new Date(v);
      if (isNaN(t)) return '—';
      return t.toLocaleDateString('ar-EG-u-nu-latn', { timeZone: CFG.tz, day: 'numeric', month: 'numeric' }) + ' ' + u.hm(s);
    },
    cairoClock(d) {
      const t = d || new Date();
      try {
        return new Intl.DateTimeFormat('en-GB', {
          timeZone: CFG.tz, hour: '2-digit', minute: '2-digit', hour12: false
        }).format(t);
      } catch (e) {
        return String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0');
      }
    },
    nowMin() {
      const parts = u.cairoClock().split(':');
      return (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0);
    },
    dayStr(d) {
      const x = d || new Date();
      try {
        return new Intl.DateTimeFormat('en-CA', {
          timeZone: CFG.tz, year: 'numeric', month: '2-digit', day: '2-digit'
        }).format(x);
      } catch (e) {
        return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
      }
    },
    age(s) {
      const v = u.iso(s);
      if (!v) return 'من غير وقت';
      const ms = new Date(v).getTime();
      if (isNaN(ms)) return 'من غير وقت';
      const m = Math.max(0, Math.round((Date.now() - ms) / 60000));
      if (m < 2) return 'أقل من دقيقتين';
      if (m < 60) return 'من ' + u.num(m) + ' دقيقة';
      const h = Math.round(m / 60);
      if (h < 24) return 'من ' + u.num(h) + ' ساعة';
      return 'من ' + u.num(Math.round(h / 24)) + ' يوم';
    },
    mins(s) {
      const v = u.iso(s);
      if (!v) return null;
      const ms = new Date(v).getTime();
      return isNaN(ms) ? null : Math.round((Date.now() - ms) / 60000);
    },
    safeUrl(x) {
      if (!x) return '#';
      try {
        const p = new URL(String(x), location.href);
        return /^https?:$/.test(p.protocol) ? p.href : '#';
      } catch (e) {
        return '#';
      }
    },
    ytThumb(url, id) {
      const s = String(url || '');
      const m = s.match(/(?:shorts\/|watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
      const v = [id, m && m[1]].map(x => String(x || '')).find(x => /^[A-Za-z0-9_-]{11}$/.test(x));
      return v ? 'https://i.ytimg.com/vi/' + v + '/hqdefault.jpg' : null;
    },
    /* يرجّع null عند عدم القدرة على قراءة الوقت (بدل 9999 التي كانت تُعرض 10:39 م!) */
    tmin(t) {
      const s = String(t || '').replace(/[\u0660-\u0669]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim();
      const m = s.match(/(?:^|\D)(\d{1,2}):(\d{2})\s*(ص|م|AM|PM)?/i);
      if (!m) return null;
      let h = parseInt(m[1], 10);
      const mm = parseInt(m[2], 10);
      const p = (m[3] || '').toLowerCase();
      if (isNaN(h) || isNaN(mm) || mm < 0 || mm > 59 || h < 0 || h > 23) return null;
      if (p) {
        if (h > 12) return null;
        h = h % 12;
        if (p === 'م' || p === 'pm') h += 12;
      }
      return h * 60 + mm;
    },
    t12(t) {
      const m = u.tmin(t);
      if (m == null) return '';
      const h = Math.floor(m / 60) % 24;
      const mm = m % 60;
      const h12 = h % 12 || 12;
      return h12 + ':' + String(mm).padStart(2, '0') + ' ' + (h < 12 ? 'ص' : 'م');
    },
    alias(email) {
      return String(email || '').split('@')[0];
    },
    norm(s) {
      return String(s || '')
        .replace(/[\u0640\u064B-\u0652]/g, '')
        .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
        .replace(/[«»@]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
    },
    async copy(text) {
      try { await navigator.clipboard.writeText(text); return true; } catch (e) {}
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch (e) {
        return false;
      }
    }
  };

  /* ---------- شبكة بـAbortController واحد ---------- */
  async function sb(path, opt) {
    opt = opt || {};
    const headers = Object.assign({
      apikey: CFG.key,
      Authorization: 'Bearer ' + CFG.key,
      Accept: 'application/json'
    }, opt.headers || {});
    const ms = Number(opt.timeout || 12000);
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) {} }, ms) : 0;
    let res;
    try {
      res = await fetch(CFG.sb + '/rest/v1/' + path, {
        method: opt.method || 'GET',
        headers,
        body: opt.body,
        cache: 'no-store',
        signal: ctl ? ctl.signal : undefined
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('انتهت مهلة الاتصال (' + ms + 'ms)');
      throw e;
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!res.ok) throw new Error('خطأ Supabase ' + res.status + ' · ' + path.split('?')[0]);
    if (res.status === 204) return null;
    const txt = await res.text();
    return txt ? JSON.parse(txt) : null;
  }

  async function file(rel, timeoutMs) {
    const ms = Number(timeoutMs || 10000);
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) {} }, ms) : 0;
    try {
      const res = await fetch(new URL(rel, CFG.base).href + '?v=' + Math.floor(Date.now() / 30000), {
        signal: ctl ? ctl.signal : undefined
      });
      if (!res.ok) throw new Error('ملف غير متاح ' + res.status + ' · ' + rel);
      return await res.json();
    } catch (e) {
      if (e && e.name === 'AbortError') throw new Error('انتهت مهلة تحميل ' + rel);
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
    cells: {}, cellsErr: false, cellsReady: false, cellsAt: 0,
    itemsById: {},
    shots: {},
    prevContent: null,
    flow: null, flowErr: false, flowNote: '', renewals: {}, flowNotes: {}, pointReqs: {},
    views: {}, viewsErr: false, viewsAt: 0,
    metrics: {},
    sources: {},
    bootAt: Date.now(),
    lastRefreshAt: 0
  };

  function ensureDay() {
    const d = u.dayStr();
    if (d === S.day) return false;
    S.day = d;
    S.cells = {}; S.cellsReady = false; S.cellsErr = false; S.cellsAt = 0;
    S.content = []; S.contentErr = false; S.prevContent = null;
    return true;
  }

  /* ---------- التحميل ---------- */
  async function loadMatrix() {
    try {
      const m = await file('matrix.json');
      if (!Array.isArray(m.accounts)) m.accounts = [];
      m.accounts.forEach(a => { if (!Array.isArray(a.tasks)) a.tasks = []; });
      S.matrix = m; S.matrixErr = false; S.sources.matrix = 'ok';
    } catch (e) {
      S.matrixErr = true; S.sources.matrix = 'err';
    }
    if (!S.matrix) S.matrix = { date: S.day, updated_at: null, accounts: [], published: [], prev: null };
  }

  async function loadCells(force) {
    if (!force && S.cellsReady && Date.now() - S.cellsAt < CFG.cellsTtl) return;
    ensureDay();
    S.sources.cells = 'wait';
    try {
      const rows = await sb('task_cells?select=task_id,status,scheduled_at,scheduled_label,blocker,url,done_at,updated_at&day=eq.' + S.day, { timeout: 8000 });
      const next = {};
      (rows || []).forEach(r => { next[r.task_id] = r; });
      S.cells = next; S.cellsErr = false; S.sources.cells = 'ok';
      S.cellsReady = true; S.cellsAt = Date.now();
    } catch (e) {
      S.cellsErr = true; S.sources.cells = 'err';
    }
    try {
      const rs = await sb('app_settings?select=key,value&key=like.shot:*', { timeout: 6000 });
      S.shots = {};
      (rs || []).forEach(x => { S.shots[String(x.key).replace('shot:', '')] = (x.value || {}).url || null; });
    } catch (e) {}
  }

  async function loadContent() {
    ensureDay();
    S.sources.content = 'wait';
    try {
      const rc = await sb('app_settings?select=key,value&key=eq.' + encodeURIComponent('content:' + S.day), { timeout: 8000 });
      const v = rc && rc.length ? (rc[0].value || {}) : {};
      S.content = Array.isArray(v.items) ? v.items : [];
      S.contentMeta = { updated_at: v.updated_at || null };
      S.contentErr = false; S.sources.content = 'ok';
    } catch (e) {
      S.contentErr = true; S.sources.content = 'err';
    }
    try {
      const y = u.dayStr(new Date(Date.now() - 86400000));
      const ry = await sb('app_settings?select=value&key=eq.' + encodeURIComponent('content:' + y), { timeout: 6000 });
      const its = (ry && ry.length ? (ry[0].value || {}).items : []) || [];
      if (its.length) {
        /* الباكفيل مش من بنود الخطة — ميتحسبش في رقم أمس */
        const plan = its.filter(x => x.group !== 'backfill');
        S.prevContent = {
          day: y,
          done: plan.filter(x => x.status === 'done').length,
          total: plan.filter(x => x.status !== 'canceled').length
        };
      }
    } catch (e) {}
  }

  async function loadFlow() {
    S.sources.flow = 'wait';
    try {
      const [rn, rq, rows] = await Promise.all([
        sb('app_settings?select=key,value&key=in.(flow_note,flow_renewals,flow_notes)', { timeout: 8000 }).catch(() => []),
        /* استعلام ضيّق بدل سحب جدول app_settings بالكامل */
        sb('app_settings?select=key,value&key=like.point_request:*', { timeout: 8000 }).catch(() => []),
        sb('flow_public?select=alias,balance,read_at&order=alias', { timeout: 8000 })
      ]);
      (rn || []).forEach(x => {
        const v = x.value || {};
        if (x.key === 'flow_note') S.flowNote = v.text || '';
        if (x.key === 'flow_renewals') S.renewals = v.items || {};
        if (x.key === 'flow_notes') S.flowNotes = v.items || {};
      });
      const map = {};
      (rq || []).forEach(x => {
        const key = String(x.key || '');
        if (key.indexOf('point_request:') === 0) map[key.slice('point_request:'.length)] = x.value || {};
      });
      S.pointReqs = map;

      const todayCairo = u.dayStr();
      const all = rows || [];
      const isToday = x => x.read_at && u.dayStr(new Date(u.iso(x.read_at))) === todayCairo;
      const todayRows = all.filter(isToday);
      const lastRead = all.map(x => x.read_at).filter(Boolean).sort().pop() || null;
      S.flow = {
        accounts: all.map(x => ({
          email: x.alias,
          balance: x.balance,
          reading_at: x.read_at,
          stale: !isToday(x)
        })),
        total: all.reduce((sum, x) => sum + Number(x.balance || 0), 0),
        read_today: todayRows.length,
        rows_total: all.length,
        updated_at: lastRead,
        stale: todayRows.length === 0
      };
      S.flowErr = false; S.sources.flow = 'ok';
    } catch (e) {
      S.flowErr = true; S.sources.flow = 'err';
    }
  }

  async function loadViews(force) {
    if (!force && S.viewsAt && Date.now() - S.viewsAt < CFG.viewsTtl) return;
    S.sources.views = 'wait';
    try {
      const rows = await sb('views?select=task_id,platform,views,url,fetched_at&order=fetched_at.desc&limit=400', { timeout: 8000 });
      const next = {};
      (rows || []).forEach(x => {
        const cur = next[x.task_id];
        if (!cur || new Date(u.iso(x.fetched_at)) > new Date(u.iso(cur.fetched_at))) {
          next[x.task_id] = { views: x.views, fetched_at: x.fetched_at, url: x.url, source: x.platform };
        }
      });
      S.views = next; S.viewsErr = false; S.sources.views = 'ok'; S.viewsAt = Date.now();
    } catch (e) {
      S.viewsErr = true; S.sources.views = 'err';
    }
  }

  async function loadAll(opts) {
    opts = opts || {};
    const fast = Promise.all([
      loadMatrix().catch(() => {}),
      loadContent().catch(() => {}),
      loadCells(opts.force).catch(() => {})
    ]);
    if (typeof opts.onFast === 'function') {
      fast.then(() => { try { opts.onFast(); } catch (e) {} });
    }
    await fast;
    await Promise.all([
      loadFlow().catch(() => {}),
      loadViews(opts.force).catch(() => {}),
      file('metrics.json').then(m => { S.metrics = m || {}; }).catch(() => {})
    ]);
    S.lastRefreshAt = Date.now();
    if (typeof opts.onDone === 'function') { try { opts.onDone(); } catch (e) {} }
  }

  /* ---------- الكتابة ---------- */
  async function saveCell(taskId, patch) {
    ensureDay();
    const c = S.cells[taskId] || {};
    const status = patch.status || c.status || 'pending';
    const row = {
      status,
      scheduled_label: ('scheduled_label' in patch) ? patch.scheduled_label : (c.scheduled_label || null),
      url: ('url' in patch) ? patch.url : (c.url || null),
      blocker: ('blocker' in patch) ? patch.blocker : (c.blocker || null),
      done_at: status === 'done' ? (patch.done_at || c.done_at || new Date().toISOString()) : null
    };
    await sb('rpc/stc', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p: taskId + '@' + S.day, q: taskId, d: S.day, s: row.status,
        l: row.scheduled_label, u: row.url, b: row.blocker, t: row.done_at
      })
    });
    S.cells[taskId] = Object.assign({}, c, row, { updated_at: new Date().toISOString() });
    return row;
  }

  /* ---------- مشتقات ---------- */
  function cellOf(task) { return S.cells[task.id] || null; }

  function realState(task) {
    const c = cellOf(task);
    if (!c && !S.cellsReady) return { k: 'loading', label: 'بيحمّل…', sub: 'بنجيب حالة المهام' };
    if (!c && S.cellsErr) return { k: 'nodata', label: 'غير معروفة', sub: 'حالة المهام مش محمّلة' };
    if (!c) {
      const mDate = S.matrix && S.matrix.date ? String(S.matrix.date) : null;
      if (mDate && mDate !== String(S.day)) {
        return { k: 'pending', label: 'لسه', sub: 'المصفوفة بتاعة ' + mDate };
      }
      const t = String(task.status || '').toLowerCase();
      if (t === 'done') return { k: 'done', label: 'تم', sub: task.url ? 'اللينك موجود' : 'من غير لينك' };
      if (t === 'scheduled') return { k: 'scheduled', label: 'مجدولة', sub: 'مجدولة' };
      return { k: 'pending', label: 'لسه', sub: 'لسه ما اتنشرتش' };
    }
    const st = String(c.status || '').toLowerCase();
    if (st === 'done') return { k: 'done', label: 'تم', sub: (c.done_at ? u.hm(c.done_at) + ' · ' : '') + (c.url ? 'اللينك موجود' : 'من غير لينك') };
    if (st === 'scheduled') return { k: 'scheduled', label: 'مجدولة', sub: 'هتنزل ' + (c.scheduled_label || u.hm(c.scheduled_at)) };
    if (st === 'confirm') return { k: 'scheduled', label: 'مستنية تأكيد', sub: c.blocker || 'مستنية تأكيد النشر' };
    if (st === 'failed' || st === 'blocked') return { k: 'failed', label: 'واقفة', sub: c.blocker || 'السبب مش مكتوب' };
    return { k: 'pending', label: 'لسه', sub: c.blocker || (c.scheduled_label ? 'معاد ' + c.scheduled_label : 'لسه ما اتنشرتش') };
  }

  function accountOfItem(item, accounts) {
    const list = accounts || (S.matrix && S.matrix.accounts) || [];
    if (!item) return null;
    const ids = Array.isArray(item.accounts) ? item.accounts.map(String) : [];
    if (item.account_id != null) ids.unshift(String(item.account_id));
    for (let i = 0; i < ids.length; i++) {
      const a = list.find(x => String(x.id) === ids[i]);
      if (a) return a;
    }
    const segs = String(item.platform || '').split('·').map(u.norm).filter(Boolean);
    if (segs.length) {
      return list.find(x => { const n = u.norm(x.name); return n && segs.indexOf(n) >= 0; }) || null;
    }
    return null;
  }

  function accountsOfItem(item, accounts) {
    /* البند الواحد ممكن يخص أكتر من حساب (فيسبوك + يوتيوب مثلًا) */
    const list = accounts || (S.matrix && S.matrix.accounts) || [];
    if (!item) return [];
    const out = [];
    const push = a => { if (a && out.indexOf(a) < 0) out.push(a); };
    const ids = Array.isArray(item.accounts) ? item.accounts.map(String) : [];
    if (item.account_id != null) ids.unshift(String(item.account_id));
    ids.forEach(id => push(list.find(x => String(x.id) === id)));
    const segs = String(item.platform || '').split('·').map(u.norm).filter(Boolean);
    if (segs.length) list.forEach(a => { const n = u.norm(a.name); if (n && segs.indexOf(n) >= 0) push(a); });
    return out;
  }

  function itemKey(it) {
    const a = (Array.isArray(it.accounts) && it.accounts[0]) || it.platform || '';
    const s = String(a) + '|' + String(it.at || it.time || '') + '|' + String(it.title || '');
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return 'item-' + (h >>> 0).toString(36);
  }

  function registerItem(id, it) {
    S.itemsById[id] = {
      id, title: it.title || '', url: it.url || '', status: it.status || 'pending',
      item: it, synthetic: true,
      account: { id: (Array.isArray(it.accounts) && it.accounts[0]) || null, name: it.platform || '', platform: it.platform || '' }
    };
    return S.itemsById[id];
  }

  function itemOfId(id) { return S.itemsById[id] || null; }

  function itemTime(it) {
    if (it && it.time) return it.time;
    const iso = it && it.at;
    if (!iso) return '';
    const hm = u.hm(iso);
    return hm === '—' ? '' : hm;
  }

  function allTasks() {
    return (S.matrix && S.matrix.accounts ? S.matrix.accounts : []).flatMap(a =>
      (a.tasks || []).map(t => Object.assign({ account: a }, t))
    );
  }

  function viewsFor(task) {
    return S.views[task.content_id || task.id]
      || S.views[task.id]
      || (task.content_id && S.metrics && S.metrics.items ? S.metrics.items[task.content_id] : null)
      || null;
  }

  function matrixCounts() {
    /* صفوف auto- سجل مطابقة للمنشور، مش خانات خطة — متتحسبش في المقام */
    const all = allTasks().filter(t => !(t.auto === true || String(t.id || '').indexOf('auto-') === 0));
    const c = { done: 0, scheduled: 0, failed: 0, pending: 0, nodata: 0 };
    all.forEach(t => { const k = realState(t).k; c[k] = (c[k] || 0) + 1; });
    return { all, c, done: c.done, total: all.length, pct: all.length ? Math.round(c.done / all.length * 100) : 0 };
  }

  function taskForItem(item) {
    const all = allTasks();
    const vid = u2 => { const m = String(u2 || '').match(/([A-Za-z0-9_-]{11})(?:[?#].*)?$/); return m ? m[1] : ''; };
    const id = item.task_id || item.taskId || item.task || null;
    if (id) return all.find(t => String(t.id) === String(id)) || null;
    const iv = vid(item.url);
    if (iv) {
      const byUrl = all.filter(t => t.url && vid(t.url) === iv);
      if (byUrl.length === 1) return byUrl[0];
      if (byUrl.length > 1) {
        const accIds0 = Array.isArray(item.accounts) ? item.accounts.map(String) : [];
        const one = byUrl.filter(t => accIds0.indexOf(String((t.account || {}).id)) >= 0);
        if (one.length === 1) return one[0];
      }
    }
    const title = String(item.title || '').trim();
    if (!title) return null;
    const accIds = Array.isArray(item.accounts) ? item.accounts.map(String) : [];
    const accId = item.account_id || item.accountId || null;
    if (accId && accIds.indexOf(String(accId)) < 0) accIds.push(String(accId));
    const segs = String(item.platform || '').split('·').map(x => x.trim()).filter(Boolean);
    const sameAcc = t => {
      const a = t.account || {};
      if (accIds.length) return accIds.indexOf(String(a.id)) >= 0;
      const n = String(a.name || '').trim();
      return !!n && segs.indexOf(n) >= 0;
    };
    const exact = all.filter(t => String(t.title).trim() === title && sameAcc(t));
    if (exact.length === 1) return exact[0];
    if (title.length >= 6) {
      const near = all.filter(t => {
        if (!sameAcc(t)) return false;
        const tt = String(t.title || '').trim();
        return tt.length >= 6 && (title.indexOf(tt) >= 0 || tt.indexOf(title) >= 0);
      });
      if (near.length === 1) return near[0];
    }
    return null;
  }

  function dayStats() {
    const raw = S.content || [];
    const mapped = raw.map(x => {
      const t = taskForItem(x);
      const c = (t ? cellOf(t) : null) || S.cells[itemKey(x)] || null;
      let st2 = (c && c.status && c.status !== 'pending') ? c.status : x.status;
      if (st2 === 'done' && !x.url && !x.at && !x.note && !(c && c.url)) {
        st2 = x.reason ? 'blocked' : 'scheduled';
      }
      return st2 === x.status ? x : Object.assign({}, x, { status: st2 });
    });
    const backfill = mapped.filter(x => x.group === 'backfill');
    const items = mapped.filter(x => x.group !== 'backfill');
    if (items.length || backfill.length) {
      const canceled = items.filter(x => x.status === 'canceled').length;
      const activeN = Math.max(0, items.length - canceled);
      const done = items.filter(x => x.status === 'done').length;
      const sch = items.filter(x => x.status === 'scheduled' || x.status === 'confirm').length;
      const bad = items.filter(x => x.status === 'failed' || x.status === 'blocked').length;
      return {
        items, backfill, bfN: backfill.length, done, activeN, canceled, sch, bad,
        pending: Math.max(0, activeN - done - sch - bad),
        pct: activeN ? Math.round(done / activeN * 100) : 0,
        src: 'content'
      };
    }
    if (S.contentErr) {
      return { items: [], backfill: [], bfN: 0, done: 0, activeN: 0, canceled: 0, sch: 0, bad: 0, pending: 0, pct: null, src: 'unknown' };
    }
    const k = matrixCounts();
    return {
      items: [], backfill: [], bfN: 0, done: k.done, activeN: k.total, canceled: 0,
      sch: k.c.scheduled || 0, bad: k.c.failed || 0, pending: k.c.pending || 0, pct: k.pct, src: 'cells'
    };
  }

  /* تفصيل الواقف: ناقص محتوى من المصدر ولا مشكلة حقيقية */
  function stopBreakdown() {
    const items = (dayStats().items || []).filter(x => x.status === 'blocked' || x.status === 'failed');
    /* مشكلة الأولوية: لو السبب فيه إشارة لمشكلة تبقى مشكلة، وإلا لو «مفيش…» يبقى ناقص محتوى */
    const isIssue = /سقف|مش معتمد|مش مسجل|مش عند|محتاج|محتاجة|مشكلة|مش جاهز|مش متاح|تعذر|فشل/;
    const noContent = /مفيش/;
    let noc = 0, issue = 0;
    items.forEach(x => {
      const r = String(x.reason || '');
      if (isIssue.test(r)) issue++;
      else if (noContent.test(r)) noc++;
      else issue++;
    });
    return { total: items.length, nocontent: noc, issue: issue };
  }

  /* سجل النشر: من بورد اليوم نفسه (خطة + برّه الخطة) — بيشيل التكرار ويشمل فيسبوك */
  function publishedToday() {
    const st = dayStats();
    const items = [].concat(st.items || [], st.backfill || []);
    const out = [];
    const seen = new Set();
    items.forEach(it => {
      if (it.status !== 'done') return;
      const key = u.norm(it.title || '') + '|' + (it.url || it.at || '');
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ title: it.title || '', platform: it.platform || '', url: it.url || '', at: it.at || '', note: it.note || '' });
    });
    if (out.length) return out;
    const pubs = (S.matrix && S.matrix.published) || [];
    return pubs.filter(p => !p.date || p.date === S.day);
  }

  function statusMeta(k) {
    return {
      done: { label: 'تم', cls: 'ok' },
      scheduled: { label: 'مجدول', cls: 'q' },
      blocked: { label: 'واقف', cls: 'st' },
      failed: { label: 'واقف', cls: 'st' },
      pending: { label: 'مستني', cls: '' },
      in_progress: { label: 'قيد الإنتاج', cls: 'q' },
      canceled: { label: 'ملغي', cls: '' }
    }[k] || { label: '—', cls: '' };
  }

  /* ---------- راوتر ---------- */
  const ROUTES = [
    { key: 'home', label: 'اليوم', icon: '▦', href: '#/home' },
    { key: 'tasks', label: 'المهام', icon: '✓', href: '#/tasks' },
    { key: 'content', label: 'المحتوى', icon: '▶', href: '#/content' },
    { key: 'accounts', label: 'الحسابات', icon: '◎', href: '#/accounts' },
    { key: 'balances', label: 'الأرصدة', icon: '◍', href: '#/balances' },
    { key: 'agents', label: 'الوكلاء', icon: '◉', href: './agents.html', external: true },
    { key: 'chain', label: 'السلسلة', icon: '⇄', href: './chain.html', external: true },
    { key: 'company', label: 'الشركة', icon: '▤', href: './company.html', external: true }
  ];

  const router = {
    current: 'home',
    parse() {
      const h = String(location.hash || '').replace(/^#\/?/, '').split('?')[0] || 'home';
      const r = ROUTES.find(x => x.key === h && !x.external);
      return r ? r.key : 'home';
    },
    go(key) {
      const r = ROUTES.find(x => x.key === key);
      if (r && r.external) { location.href = r.href; return; }
      if (location.hash === '#/' + key) { router.render(key); return; }
      location.hash = '#/' + key;
    },
    async render(key) {
      key = key || router.parse();
      router.current = key;
      document.body.dataset.page = key;
      const view = (global.CD.views || {})[key];
      const main = document.getElementById('page');
      if (!main) return;
      main.setAttribute('aria-busy', 'true');
      try {
        if (view) await view(main);
        else main.innerHTML = '<div class="empty-box">الصفحة دي مش موجودة.</div>';
      } catch (e) {
        main.innerHTML = '<div class="notice">حصل خطأ في رسم الصفحة: ' + u.esc(e.message) + '</div>';
      }
      main.removeAttribute('aria-busy');
      if (global.CD.ui && global.CD.ui.paintNav) global.CD.ui.paintNav(key);
    }
  };

  global.CD = {
    CFG, u, sb, file, S, loadMatrix, loadCells, loadContent, loadFlow, loadViews, loadAll,
    saveCell, ensureDay, cellOf, realState, allTasks, viewsFor, matrixCounts, dayStats,
    publishedToday, stopBreakdown, taskForItem, accountOfItem, accountsOfItem, itemKey, registerItem, itemOfId, itemTime,
    statusMeta, ROUTES, router, views: {}
  };
})(window);
