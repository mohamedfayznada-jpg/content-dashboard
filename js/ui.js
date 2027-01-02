/* ==========================================================================
   ui.js — مكوّنات الواجهة (Obsidian Studio: أيقونات SVG، تبديل الثيم، الشيت، التوست)
   ========================================================================== */
(function (global) {
  'use strict';
  const CD = global.CD;
  const u = CD.u;
  const S = CD.S;
  const ui = {};
  const STATUS_LBL = { pending: 'مستني', scheduled: 'مجدول', done: 'تم', blocked: 'واقف' };

  const ICONS = {
    home: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/></svg>',
    tasks: '<svg viewBox="0 0 24 24"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    content: '<svg viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="M10 9l5 3-5 3z"/></svg>',
    accounts: '<svg viewBox="0 0 24 24"><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></svg>',
    balances: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/><path d="M6 15h4"/></svg>',
    agents: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    chain: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    company: '<svg viewBox="0 0 24 24"><path d="M3 21h18"/><path d="M5 21V7l7-4 7 4v14"/><path d="M9 21v-6h6v6"/><path d="M9 10h.01M15 10h.01M9 13h.01M15 13h.01"/></svg>'
  };

  ui.icon = name => ICONS[name] || '';

  ui.toast = function (msg, ms) {
    let t = document.getElementById('toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.setAttribute('role', 'status');
      t.setAttribute('aria-live', 'polite');
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(ui._tt);
    ui._tt = setTimeout(() => t.classList.remove('on'), ms || 2600);
  };

  ui.sheet = function (o) {
    ui.closeSheet();
    const host = document.createElement('div');
    host.className = 'sheet-host';
    host.id = 'sheetHost';
    host.innerHTML =
      '<div class="sheet-ovl" data-close></div>' +
      '<div class="sheet" role="dialog" aria-modal="true" aria-label="' + u.esc(o.title || '') + '">' +
        '<div class="sheet-grab"></div>' +
        '<div class="sheet-head">' +
          '<h3>' + u.esc(o.title || '') + '</h3>' +
          '<button type="button" class="icon-btn" data-close aria-label="إغلاق">×</button>' +
        '</div>' +
        '<div id="sheetBody">' + (o.body || '') + '</div>' +
      '</div>';
    document.body.appendChild(host);
    ui._lastFocus = document.activeElement;
    requestAnimationFrame(() => {
      host.classList.add('on');
      const first = host.querySelector('.sheet button, .sheet [href], .sheet input, .sheet textarea');
      if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
    });
    host.addEventListener('click', e => { if (e.target.closest('[data-close]')) ui.closeSheet(); });
    if (!ui._keyHandler) {
      ui._keyHandler = e => {
        if (e.key === 'Escape') { ui.closeSheet(); return; }
        if (e.key !== 'Tab') return;
        const h = document.getElementById('sheetHost');
        if (!h) return;
        const fs = h.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!fs.length) return;
        const first = fs[0], last = fs[fs.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      };
    }
    document.removeEventListener('keydown', ui._keyHandler);
    document.addEventListener('keydown', ui._keyHandler);
    if (typeof o.onMount === 'function') o.onMount(document.getElementById('sheetBody'), () => ui.closeSheet());
    return host;
  };

  ui.closeSheet = function () {
    const h = document.getElementById('sheetHost');
    if (!h) return;
    h.classList.remove('on');
    if (ui._chatTimer) { clearInterval(ui._chatTimer); ui._chatTimer = 0; }
    if (ui._keyHandler) document.removeEventListener('keydown', ui._keyHandler);
    setTimeout(() => h.remove(), 240);
    const back = ui._lastFocus;
    ui._lastFocus = null;
    if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) {} }
  };

  ui.taskSheet = function (id, preset) {
    const t = CD.allTasks().find(x => x.id === id) || CD.itemOfId(id);
    if (!t) { ui.toast('مش لاقي تفاصيل المهمة دي'); return; }
    const c = CD.cellOf(t) || {};
    const r = CD.realState(t);
    const shot = (S.shots || {})[id];
    const kv = [
      ['الحالة', u.esc(r.label)],
      ['التفاصيل', u.esc(r.sub)],
      (c.scheduled_at || c.scheduled_label) ? ['ميعاد النشر', u.esc(((c.scheduled_label || '') + ' ' + (c.scheduled_at ? u.hm(c.scheduled_at) : '')).trim())] : null,
      c.done_at ? ['اتنشرت', u.esc(u.hm(c.done_at) + ' · ' + u.age(c.done_at))] : null,
      c.blocker ? ['سبب الوقفة', u.esc(c.blocker)] : null,
      c.updated_at ? ['آخر تحديث', u.esc(u.hm(c.updated_at) + ' · ' + u.age(c.updated_at))] : null
    ].filter(Boolean).map(([k, v]) => '<div class="kv-row"><span>' + u.esc(k) + '</span><b>' + v + '</b></div>').join('');

    const curUrl = c.url || t.url || '';
    const safeLink = curUrl ? u.safeUrl(curUrl) : '#';
    const initialStatus = preset || (c.status === 'failed' ? 'blocked' : c.status) || 'pending';

    ui.sheet({
      title: t.title || 'تفاصيل المهمة',
      body:
        '<p class="hint" style="margin:0 0 8px">' + u.esc(t.account ? (t.account.name + ' · ' + t.account.platform) : '') + (t.auto ? ' · صف مولّد آليًا' : '') + '</p>' +
        kv +
        (safeLink !== '#' ? '<a class="btn wide" style="margin-top:12px" href="' + u.esc(safeLink) + '" target="_blank" rel="noopener">افتح المحتوى ↗</a>' : '') +
        (shot && u.safeUrl(shot) !== '#' ? '<img src="' + u.esc(u.safeUrl(shot)) + '" alt="صورة من الحساب" loading="lazy" style="width:100%;margin-top:12px;border-radius:12px;border:1px solid var(--line)">' : '') +
        '<div class="sec-head" style="margin:16px 0 6px"><h3>تعديل الحالة</h3></div>' +
        '<div class="seg" id="stSeg">' +
          ['pending', 'scheduled', 'done', 'blocked'].map(k =>
            '<button type="button" data-st="' + k + '" aria-pressed="' + (initialStatus === k) + '">' + STATUS_LBL[k] + '</button>'
          ).join('') +
        '</div>' +
        '<label class="field"><span>ميعاد النشر (مثال: 7:30 م)</span><input id="stTime" value="' + u.esc(c.scheduled_label || '') + '" placeholder="7:30 م"></label>' +
        '<label class="field"><span>لينك المحتوى</span><input id="stUrl" dir="ltr" value="' + u.esc(curUrl) + '" placeholder="https://..."></label>' +
        '<label class="field"><span>سبب الوقفة (لو واقفة)</span><input id="stBlock" value="' + u.esc(c.blocker || '') + '" placeholder="مثال: محتاج كريدت"></label>' +
        '<button type="button" class="btn gold wide" id="stSave" style="margin-top:14px">حفظ الحالة</button>' +
        '<p class="hint">الحفظ بيتكتب في قاعدة البيانات فورًا وبيظهر في كل الصفحات.</p>',
      onMount(body, close) {
        let st = initialStatus;
        body.querySelectorAll('[data-st]').forEach(btn => {
          btn.addEventListener('click', () => {
            st = btn.getAttribute('data-st');
            body.querySelectorAll('[data-st]').forEach(x => x.setAttribute('aria-pressed', String(x === btn)));
          });
        });
        body.querySelector('#stSave').addEventListener('click', async ev => {
          const saveBtn = ev.currentTarget;
          saveBtn.disabled = true; saveBtn.textContent = 'بيحفظ…';
          const time = body.querySelector('#stTime').value.trim();
          const url = body.querySelector('#stUrl').value.trim();
          const block = body.querySelector('#stBlock').value.trim();
          const ready = !!S.cellsReady && !S.cellsErr;
          const patch = { status: st };
          if (ready || time) patch.scheduled_label = time || null;
          if (ready || url) patch.url = url || null;
          if (ready || block) patch.blocker = block || null;
          if (st === 'done' && !c.done_at) patch.done_at = new Date().toISOString();
          try {
            await CD.saveCell(t.id, patch);
            ui.toast('الحالة اتحفظت');
            close();
            CD.router.render();
          } catch (e) {
            saveBtn.disabled = false; saveBtn.textContent = 'حفظ الحالة';
            ui.toast('مش قادر أحفظ — ' + e.message);
          }
        });
      }
    });
  };

  function toggleTheme() {
    const root = document.documentElement;
    const isLight = root.getAttribute('data-theme') === 'light';
    if (isLight) {
      root.removeAttribute('data-theme');
      try { localStorage.setItem('cd_theme', 'dark'); } catch (e) {}
    } else {
      root.setAttribute('data-theme', 'light');
      try { localStorage.setItem('cd_theme', 'light'); } catch (e) {}
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', isLight ? '#080C0F' : '#F6F7F8');
    const btn = document.getElementById('btnTheme');
    if (btn) btn.textContent = isLight ? '☀' : '☾';
  }

  ui.shell = function () {
    const app = document.getElementById('app');
    if (!app || app.dataset.built) return;
    app.dataset.built = '1';
    app.className = 'app-shell';
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';

    const mainRoutes = CD.ROUTES.filter(r => !r.external);
    const extRoutes = CD.ROUTES.filter(r => r.external);
    const renderLink = r =>
      '<a class="nav-link" href="' + r.href + '" data-nav="' + r.key + '">' +
        ui.icon(r.key) + '<span>' + r.label + '</span>' +
      '</a>';

    app.innerHTML =
      '<aside class="nav-rail" aria-label="أقسام اللوحة">' +
        '<div class="nav-brand">' +
          '<img src="./portrait.jpg" alt="محمد فايز" width="42" height="42">' +
          '<div><b>محمد فايز</b><small>صانع محتوى · إنتاج</small></div>' +
        '</div>' +
        '<nav class="nav-inner" id="navInner">' +
          '<span class="nav-group-label">اللوحة</span>' +
          mainRoutes.map(renderLink).join('') +
          '<span class="nav-sep"></span>' +
          '<span class="nav-group-label">المقر والوكلاء</span>' +
          extRoutes.map(renderLink).join('') +
        '</nav>' +
      '</aside>' +
      '<header class="topbar">' +
        '<div class="topbar-row">' +
          '<span class="brand-dot" id="brandDot" aria-hidden="true"></span>' +
          '<h1 class="topbar-title" id="topTitle">خط الإنتاج</h1>' +
          '<span class="topbar-sub" id="topSub"></span>' +
          '<span class="topbar-spacer"></span>' +
          '<span class="stop-chip" id="topStop" hidden>واقف <b id="topStopN">0</b></span>' +
          '<span class="clock" id="topClock">' + u.cairoClock() + '</span>' +
          '<button type="button" class="icon-btn" id="btnTheme" aria-label="تبديل المظهر" title="تبديل المظهر">' + (isLight ? '☾' : '☀') + '</button>' +
          '<button type="button" class="icon-btn" id="btnRefresh" aria-label="تحديث البيانات" title="تحديث">⟳</button>' +
        '</div>' +
      '</header>' +
      '<div class="freshbar" id="freshBar" role="status" aria-live="polite"></div>' +
      '<main class="main-area" id="page" aria-live="polite"><div class="skel"></div><div class="skel"></div><div class="skel"></div></main>' +
      '<button type="button" class="fab" id="fabChat" aria-label="كلّم بقلاوة"><span>كلّم بقلاوة</span></button>';

    document.getElementById('btnTheme').addEventListener('click', toggleTheme);
    document.getElementById('fabChat').addEventListener('click', () => ui.askInstinct());
    document.getElementById('btnRefresh').addEventListener('click', async ev => {
      const btn = ev.currentTarget;
      btn.classList.add('spin');
      ui.paintFresh('busy');
      try {
        await CD.loadAll({ force: true });
        await CD.router.render();
        ui.paintFresh();
        ui.toast('تم التحديث');
      } catch (e) {
        ui.paintFresh('err');
        ui.toast('تعذّر التحديث');
      } finally { btn.classList.remove('spin'); }
    });
  };

  /* ---------- شريط آخر تحديث (ثابت في كل الصفحات) ---------- */
  ui.paintFresh = function (mode) {
    const el = document.getElementById('freshBar');
    if (!el) return;
    if (mode === 'busy') { el.className = 'freshbar busy'; el.textContent = 'بيحدّث…'; return; }
    if (mode === 'err') { el.className = 'freshbar err'; el.textContent = 'تعذّر التحديث — جرّب تاني بعد شوية.'; return; }
    const f = S.flow || {};
    const last = f.updated_at || null;
    const mins = last ? u.mins(last) : null;
    const stale = mins == null || mins > 720;
    const contentUp = (S.contentMeta && S.contentMeta.updated_at) || (S.matrix && S.matrix.updated_at);
    const bits = [];
    if (contentUp) bits.push('آخر تحديث ' + u.hm(contentUp));
    bits.push(last ? 'الأرصدة ' + u.dhm(last) : 'الأرصدة: مفيش قراءة');
    if (stale) {
      el.className = 'freshbar stale';
      el.innerHTML = '<b>البيانات قديمة</b> · ' + u.esc(bits.join(' · ')) + (last ? ' · ' + u.esc(u.age(last)) : '');
    } else {
      el.className = 'freshbar ok';
      el.textContent = bits.join(' · ');
    }
  };

  /* ---------- كلّم بقلاوة: رسالة من التطبيق ---------- */
  ui.instinctContext = function () {
    const f = S.flow || {};
    const accs = f.accounts || [];
    const newest = f.updated_at ? new Date(u.iso(f.updated_at)).getTime() : null;
    const inCur = a => {
      const t = a.reading_at ? new Date(u.iso(a.reading_at)).getTime() : NaN;
      return newest != null && !isNaN(t) && Math.abs(newest - t) < 30 * 60000;
    };
    const cur = accs.filter(a => a.balance != null && inCur(a));
    const total = cur.reduce((s, a) => s + Number(a.balance || 0), 0);
    return 'من التطبيق · الصفحة ' + (location.hash || '#/home') +
      ' · الأرصدة ' + u.num(total) + ' كريدت (' + cur.length + ' من ' + accs.length + ' حساب مقروء)' +
      (f.updated_at ? ' · آخر قراءة ' + u.dhm(f.updated_at) + ' (' + u.age(f.updated_at) + ')' : ' · مفيش قراءة');
  };

  /* ---------- كلّم بقلاوة: شات حقيقي مع الوكلاء (dash_messages / dash_replies) ---------- */
  const CHAT_KEY = 'cd_chat_v1';
  const CHAT_POLL = 15000;

  function chatLoad() {
    try { return JSON.parse(localStorage.getItem(CHAT_KEY) || '[]') || []; } catch (e) { return []; }
  }
  function chatSave(list) {
    try { localStorage.setItem(CHAT_KEY, JSON.stringify(list.slice(-40))); } catch (e) {}
  }
  function chatId() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === 'x' ? r : (r & 3 | 8)).toString(16);
    });
  }

  /* السياق اللي بيتبعت مع الرسالة: الصفحة + الأرصدة اللي شايفها */
  ui.chatContext = function () {
    const f = S.flow || {};
    const accs = f.accounts || [];
    const newest = f.updated_at ? new Date(u.iso(f.updated_at)).getTime() : null;
    const inCur = a => {
      const t = a.reading_at ? new Date(u.iso(a.reading_at)).getTime() : NaN;
      return newest != null && !isNaN(t) && Math.abs(newest - t) < 30 * 60000;
    };
    const cur = accs.filter(a => a.balance != null && inCur(a));
    return {
      page: location.hash || '#/home',
      title: document.title,
      balances: {
        total: cur.reduce((s, a) => s + Number(a.balance || 0), 0),
        readable: cur.length,
        accounts: accs.length,
        updated_at: f.updated_at || null,
        items: cur.map(a => ({ account: a.email, balance: a.balance }))
      },
      text: ui.instinctContext(),
      client_at: new Date().toISOString()
    };
  };

  function chatPost(m) {
    return CD.sb('dash_messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify([{ id: m.id, body: m.body, page: m.page, context: m.context }]),
      timeout: 15000
    });
  }

  ui.askInstinct = function (prefill) {
    if (ui._chatTimer) { clearInterval(ui._chatTimer); ui._chatTimer = 0; }
    ui.sheet({
      title: 'كلّم بقلاوة',
      body: '<div class="msgbox chat">' +
        '<div class="chat-thread" id="chatThread"></div>' +
        '<textarea id="msgText" rows="3" class="msg-input" placeholder="اكتب هنا…">' + u.esc(prefill || '') + '</textarea>' +
        '<div class="msg-actions">' +
          '<button type="button" class="btn gold" id="msgSend">ابعت</button>' +
        '</div>' +
        '<div class="hint" id="msgState">الرسالة بتروح للوكلاء فعلًا، والرد بيرجع هنا في نفس الشيت.</div>' +
        '<div class="msg-ctx">' + u.esc(ui.instinctContext()) + '</div>' +
      '</div>'
    });
    const body = document.getElementById('sheetBody');
    if (!body) return;
    const thread = body.querySelector('#chatThread');
    const ta = body.querySelector('#msgText');
    const state = body.querySelector('#msgState');
    const sendBtn = body.querySelector('#msgSend');
    let busy = false;

    const render = () => {
      const list = chatLoad();
      if (!list.length) {
        thread.innerHTML = '<div class="hint">مفيش رسايل لسه. اكتب تحت وابعتها.</div>';
        return;
      }
      thread.innerHTML = list.map(m => {
        let h = '<div class="bubble me' + (m.sent ? '' : ' queued') + '">' + u.esc(m.body) +
          '<span class="bt">' + u.hm(m.at) + (m.sent ? '' : ' · مستنية الشبكة') + '</span></div>';
        (m.replies || []).forEach(r => {
          h += '<div class="bubble them">' + u.esc(r.body) + '<span class="bt">' + u.hm(r.at) + '</span></div>';
        });
        return h;
      }).join('');
      thread.scrollTop = thread.scrollHeight;
    };

    /* أي رسالة محفوظة ومش متبعتة بتتبعت أول ما الشبكة ترجع */
    const flush = async () => {
      const list = chatLoad();
      let changed = false;
      for (const m of list) {
        if (m.sent) continue;
        try {
          await chatPost(m);
          m.sent = true; m.at = new Date().toISOString(); changed = true;
        } catch (e) {}
      }
      if (changed) { chatSave(list); render(); }
      return changed;
    };

    const poll = async () => {
      const list = chatLoad().filter(m => m.sent);
      if (!list.length) return;
      const ids = list.slice(-15).map(m => m.id);
      try {
        const rows = await CD.sb('dash_replies?select=message_id,at,body&message_id=in.(' + ids.join(',') + ')&order=at.asc', { timeout: 12000 }) || [];
        const all = chatLoad();
        let changed = false;
        all.forEach(m => {
          const mine = rows.filter(r => r.message_id === m.id).map(r => ({ at: r.at, body: r.body }));
          if (JSON.stringify(mine) !== JSON.stringify(m.replies || [])) { m.replies = mine; changed = true; }
        });
        if (changed) { chatSave(all); render(); }
      } catch (e) {}
    };

    const tick = async () => {
      if (!document.getElementById('sheetHost')) { clearInterval(ui._chatTimer); ui._chatTimer = 0; return; }
      await flush();
      await poll();
    };

    sendBtn.addEventListener('click', async () => {
      const txt = (ta.value || '').trim();
      if (!txt) { state.textContent = 'اكتب حاجة الأول.'; return; }
      if (busy) return;
      busy = true; sendBtn.disabled = true;
      state.innerHTML = '<span class="spin"></span> بيبعت…';
      const m = { id: chatId(), body: txt, page: location.hash || '#/home', context: ui.chatContext(), at: new Date().toISOString(), sent: false, replies: [] };
      const list = chatLoad(); list.push(m); chatSave(list); render();
      ta.value = '';
      try {
        await chatPost(m);
        const l2 = chatLoad();
        const it = l2.find(x => x.id === m.id);
        if (it) { it.sent = true; it.at = new Date().toISOString(); chatSave(l2); }
        state.textContent = 'اتبعتت ✓ — الرد هيظهر هنا أول ما يوصل.';
        ui.toast('اتبعتت');
        render();
        poll();
      } catch (e) {
        state.textContent = 'النت واقع — الرسالة اتحفظت هنا وهتتبعت لوحدها أول ما الشبكة ترجع.';
        render();
      }
      busy = false; sendBtn.disabled = false;
    });

    ta.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); sendBtn.click(); }
    });
    window.addEventListener('online', () => { flush().then(poll); });

    render();
    flush().then(poll);
    ui._chatTimer = setInterval(tick, CHAT_POLL);
  };

  /* نسخ نص للحافظة — مشترك بين زرار القراءة وزرار الرسالة */
  ui.copyText = async function (text, ta) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; }
    } catch (e) {}
    try {
      if (ta) { ta.value = text; ta.select(); }
      else {
        const tmp = document.createElement('textarea');
        tmp.value = text; tmp.style.position = 'fixed'; tmp.style.opacity = '0';
        document.body.appendChild(tmp); tmp.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(tmp);
        if (!ok) return false;
        return true;
      }
      return document.execCommand('copy');
    } catch (e) { return false; }
  };

  ui.paintNav = function (key, stopCount) {
    const route = CD.ROUTES.find(r => r.key === key);
    const titleEl = document.getElementById('topTitle');
    if (titleEl && route) titleEl.textContent = key === 'home' ? 'اليوم · خط الإنتاج' : route.label;

    document.querySelectorAll('[data-nav]').forEach(a => {
      if (a.getAttribute('data-nav') === key) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    const subEl = document.getElementById('topSub');
    if (subEl) {
      const up = (S.contentMeta && S.contentMeta.updated_at) || (S.matrix && S.matrix.updated_at);
      subEl.textContent = up ? ('آخر تحديث ' + u.hm(up) + ' · ' + u.age(up)) : '';
    }

    const n = stopCount != null ? stopCount : (CD.dayStats().items || []).filter(it => {
      const st = it.status || 'pending';
      if (st === 'canceled' || st === 'done') return false;
      const held = /موقوف|محتاج|مستني|قرار|واقف/.test(String(it.reason || it.blocker || ''));
      return st === 'failed' || st === 'blocked' || held;
    }).length;
    const chip = document.getElementById('topStop');
    const chipN = document.getElementById('topStopN');
    const dot = document.getElementById('brandDot');
    if (chip && chipN) { chip.hidden = n <= 0; chipN.textContent = String(n); }
    if (dot) dot.classList.toggle('has-stop', n > 0);
    ui.paintFresh();
  };

  CD.ui = ui;
  CD.taskSheet = ui.taskSheet;
})(window);
