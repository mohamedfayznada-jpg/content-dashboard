/* ==========================================================================
   company-ui.js — واجهة المقر: KPIs، الأقسام، البانلات، HR، التقارير، النهاردة
   ========================================================================== */
(function (global) {
  'use strict';
  const CD = global.CD, u = CD.u, S = CD.S, HQ = global.HQ;

  const UI = { view: 'hq', tour: null, tourIdx: 0 };

  /* ---------- بيانات إضافية ---------- */
  async function loadExtra() {
    const out = { hires: [], advisors: [], assignments: {} };
    try { out.hires = (await CD.sb('hires?select=id,name,vendor,role,department,status,note,hired_at,url&order=id')) || []; } catch (e) { }
    try { out.advisors = (await CD.sb('advisor_notes?select=id,department,advisor,question,answer&order=id.desc&limit=40')) || []; } catch (e) { }
    try {
      const r = await CD.sb('app_settings?select=key,value&key=eq.assignments');
      out.assignments = (r && r.length ? (r[0].value || {}) : {}) || {};
    } catch (e) { }
    HQ.state.hires = out.hires;
    HQ.state.advisors = out.advisors;
    HQ.state.assignments = out.assignments;
  }

  /* ---------- أدوات ---------- */
  const stColor = k => k === 'done' ? '#2E7D5B' : k === 'scheduled' ? '#6B4E0C' : (k === 'failed' || k === 'blocked') ? '#A32A1C' : '#4A3F2C';
  const stLabel = k => ({ done: 'تم', scheduled: 'مجدول', failed: 'واقف', blocked: 'واقف', pending: 'مستني', in_progress: 'قيد الإنتاج', canceled: 'ملغي' }[k] || '—');

  /* كروت الأقسام بتقرا نفس dayStats بتاع اللوحة (مهام اليوم + تعديل الخلايا)،
     مش حالة الخلايا لوحدها — عشان رقم القسم ما يخالفش الرقم الكبير فوقه */
  function deptStats(d) {
    const day = (CD.dayStats && CD.dayStats()) || {};
    const ids = d.accounts || [];
    if (day.items && day.items.length) {
      const list = [];
      day.items.forEach(it => {
        const t = CD.taskForItem(it);
        if (!t || ids.indexOf(t.account && t.account.id) < 0) return;
        const st = it.status || 'pending';
        const k = (st === 'failed' || st === 'blocked') ? 'failed' : st;
        list.push({ task: t, account: t.account, state: { k, sub: it.reason || it.time || '' } });
      });
      const done = list.filter(x => x.state.k === 'done').length;
      const blocked = list.filter(x => x.state.k === 'failed').length;
      const scheduled = list.filter(x => x.state.k === 'scheduled').length;
      const total = list.filter(x => x.state.k !== 'canceled').length;
      return { list, done, blocked, scheduled, total, pct: total ? Math.round(done / total * 100) : 0 };
    }
    const list = HQ.tasksForAccountIds(ids);
    const done = list.filter(x => x.state.k === 'done').length;
    const blocked = list.filter(x => x.state.k === 'failed' || x.state.k === 'blocked').length;
    const scheduled = list.filter(x => x.state.k === 'scheduled').length;
    const total = list.length;
    return { list, done, blocked, scheduled, total, pct: total ? Math.round(done / total * 100) : 0 };
  }

  function unitStats(id) {
    if (id === 'flow') {
      const accs = (S.flow && S.flow.accounts) || [];
      const zero = accs.filter(a => Number(a.balance) === 0).length;
      return { total: accs.length, label: u.ar(accs.length) + ' حساب · ' + u.ar(zero) + ' صفر', pct: null };
    }
    if (id === 'hr') {
      const h = HQ.state.hires || [];
      const act = h.filter(x => x.status === 'active').length;
      return { total: h.length, label: u.ar(act) + ' متعيّن من ' + u.ar(h.length), pct: h.length ? Math.round(act / h.length * 100) : 0 };
    }
    if (id === 'tiktok') {
      const list = HQ.allTasks().filter(x => String(x.account.platform || '').indexOf('تيك') >= 0);
      const done = list.filter(x => x.state.k === 'done').length;
      return { total: list.length, label: u.ar(done) + ' من ' + u.ar(list.length), pct: list.length ? Math.round(done / list.length * 100) : 0 };
    }
    return { total: 0, label: '—', pct: 0 };
  }

  /* ---------- الهيدر ---------- */
  function renderKpis() {
    const st = CD.dayStats();
    const tasks = HQ.allTasks();
    /* المصدر واحد: نفس عدّاد «واقف» اللي اللوحة الرئيسية بتستخدمه (st.bad).
       بنود المحتوى الواقفة مالهاش صف مهمة في المصفوفة، فالعدّ من المهام كان بيرجّع صفر. */
    const blocked = (st.bad != null ? st.bad : tasks.filter(x => x.state.k === 'failed' || x.state.k === 'blocked').length);
    const waiting = st.pending != null ? st.pending : tasks.filter(x => x.state.k === 'pending').length;
    const up = (S.contentMeta && S.contentMeta.updated_at) || (S.matrix && S.matrix.updated_at);
    const meet = HQ.state.meeting;
    const fl = S.flow || {};
    const el = document.getElementById('kpis');
    if (!el) return;
    el.innerHTML =
      kpi(u.ar(st.activeN), 'مهام النهاردة', '') +
      kpi((st.pct == null ? '—' : u.ar(st.pct) + '%'), 'نسبة الإنجاز', 'ok') +
      kpi(u.ar(blocked), 'واقف', blocked ? 'bad' : '') +
      kpi(u.ar(waiting), 'مستني', waiting ? 'warn' : '') +
      kpi(u.ar((S.flow && S.flow.total) || 0), 'آخر رصيد معروف', fl.stale ? 'warn' : '', flowSub(fl));
    const badge = document.getElementById('meetBadge');
    if (badge) {
      badge.style.display = meet ? 'inline-flex' : 'none';
      if (meet) badge.textContent = 'اجتماع: ' + meet.dept;
    }
    const sub = document.getElementById('hsub');
    if (sub) {
      const nAg = (HQ.agents || []).length;
      sub.textContent = 'شركة محمد فايز للمحتوى · ' + u.ar((HQ.DEPTS || []).length) + ' أقسام' +
        (nAg ? ' · ' + u.ar(nAg) + ' موظف ومستشار' : ' · بنجيب عدد الفريق…') + (up ? ' · آخر تحديث ' + u.hm(up) : '');
    }
  }

  /* سطر كارت الأرصدة: الرقم الكبير «آخر رصيد معروف» لكل الحسابات،
     والسطر الصغير بيقول منهم كام مقروء النهاردة وكام حساب قراءته قديمة. */
  function flowSub(fl) {
    const accs = (fl && fl.accounts) || [];
    if (!accs.length) return 'مفيش قراءة';
    const today = accs.filter(a => !a.stale).reduce((s2, a) => s2 + Number(a.balance || 0), 0);
    const old = accs.filter(a => a.stale);
    let txt = u.ar(today) + ' منهم النهاردة';
    if (old.length) {
      const o = old[0];
      txt += ' · ' + u.ar(old.length) + ' قديم';
      if (old.length === 1) txt += ' (' + u.alias(o.email) + ' · ' + u.dhm(o.reading_at).split(' ')[0] + ')';
    }
    return txt;
  }

  function kpi(val, label, cls, sub) {
    return '<div class="kpi ' + (cls || '') + '"><b>' + val + '</b><span>' + label + '</span>' +
      (sub ? '<i class="ksub">' + sub + '</i>' : '') + '</div>';
  }

  /* ---------- الشرائح ---------- */
  function renderChips() {
    const el = document.getElementById('chips');
    if (!el) return;
    const items = [{ id: 'hq', label: 'المقر كله' }]
      .concat(HQ.DEPTS.map(d => ({ id: 'dep-' + d.id, label: d.name })))
      .concat([{ id: 'meet', label: 'الاجتماعات' }, { id: 'flowbal', label: 'أرصدة Flow' }, { id: 'hr', label: 'HR' }, { id: 'blocked', label: 'المتعطلات' }, { id: 'reports', label: 'التقارير' }]);
    el.innerHTML = items.map((x, i) => '<button type="button" data-room="' + x.id + '"' + (i === 0 ? ' class="on"' : '') + '>' + u.esc(x.label) + '</button>').join('');
    /* onclick مش addEventListener: الدالة دي بتتنادى أكتر من مرة فالمستمعين كانوا بيتراكموا */
    el.onclick = e => {
      const b = e.target.closest('[data-room]'); if (!b) return;
      el.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      const id = b.getAttribute('data-room');
      if (id === 'hq') { HQ.fit(); return; }
      HQ.focusRoom(id);
      const room = HQ.rooms.find(r => r.id === id);
      if (room) openRoom(room);
    };
  }

  /* ---------- البانلات ---------- */
  function sheet(title, html, onMount) {
    let host = document.getElementById('sheetHost');
    host.classList.add('on');
    document.getElementById('shTitle').textContent = title;
    const body = document.getElementById('shBody');
    body.innerHTML = html;
    if (onMount) onMount(body);
  }
  function closeSheet() { document.getElementById('sheetHost').classList.remove('on'); }

  function stageBar(stage) {
    return '<div class="stages">' + [1, 2, 3, 4, 5].map(n => {
      const names = ['إنشاء', 'مراجعة', 'تحسين', 'نشر', 'متابعة'];
      return '<span class="' + (n <= stage.n ? 'on' : '') + '">' + names[n - 1] + '</span>';
    }).join('') + '</div>';
  }

  function openAgent(a) {
    const tasks = a.dept ? HQ.tasksForAccountIds((HQ.DEPTS.find(d => d.id === a.dept) || {}).accounts || []) : [];
    const mine = a.task ? a.task : null;
    let html = '<div class="row"><span class="dot" style="background:' + (a.shirt || '#4A3F2C') + '"></span>' +
      '<span class="tx"><b>' + u.esc(a.name) + '</b><small>' + u.esc(a.role) + (a.dept ? ' · ' + u.esc((HQ.DEPTS.find(d => d.id === a.dept) || {}).name || '') : '') + '</small></span></div>';
    if (a.flow) {
      html += '<div class="row"><span class="tx"><b>' + (a.flow.balance == null ? '—' : u.ar(a.flow.balance)) + ' كريدت</b><small>آخر قراءة ' + u.age(a.flow.reading_at) + '</small></span></div>';
    }
    if (mine) {
      html += '<div class="sec"><h3>المهمة الحالية</h3></div>' +
        '<div class="row"><span class="dot" style="background:' + stColor(mine.state.k) + '"></span>' +
        '<span class="tx"><b>' + u.esc(mine.task.title) + '</b><small>' + u.esc(mine.account.name) + ' · ' + u.esc(mine.task.type || '') + '</small></span>' +
        '<span class="pill ' + mine.state.k + '">' + stLabel(mine.state.k) + '</span></div>' +
        stageBar(HQ.stageOf(mine.state.k)) +
        '<div class="row"><span class="tx"><b>المسؤول</b><small>' + u.esc(a.name) + ' — ' + u.esc(a.role) + '</small></span></div>';
    } else if (!a.advisor) {
      html += '<div class="row"><span class="tx"><b>مفيش مهمة مفتوحة</b><small>كل مهامه خلصت أو مفيش مهام مسجلة</small></span></div>';
    }
    if (a.advisor) {
      const notes = (HQ.state.advisors || []).filter(n => n.advisor === a.advisor);
      html += '<div class="sec"><h3>ملاحظات المستشار</h3></div>' + (notes.length
        ? notes.slice(0, 2).map(n => '<div class="row"><span class="tx"><b>' + u.esc(n.department) + '</b><small>' + u.esc(String(n.answer || '').slice(0, 160)) + '…</small></span></div>').join('')
        : '<div class="row"><span class="tx"><b>مفيش ملاحظات مسجلة</b></span></div>');
    }
    if (tasks.length) {
      html += '<div class="sec"><h3>مهام القسم (' + u.ar(tasks.length) + ')</h3></div>' +
        tasks.slice(0, 8).map(x => '<div class="row"><span class="dot" style="background:' + stColor(x.state.k) + '"></span>' +
          '<span class="tx"><b>' + u.esc(x.task.title) + '</b><small>' + u.esc(x.account.name) + '</small></span>' +
          '<span class="pill ' + x.state.k + '">' + stLabel(x.state.k) + '</span></div>').join('');
    }
    sheet(a.name, html);
  }

  function openDept(d) {
    const st = deptStats(d);
    const blockedList = st.list.filter(x => x.state.k === 'failed' || x.state.k === 'blocked');
    const team = HQ.agents.filter(a => a.dept === d.id && !a.advisor);
    let html = '<div class="row"><span class="tx"><b>' + u.ar(st.done) + ' من ' + u.ar(st.total) + '</b><small>نسبة الإنجاز ' + u.ar(st.pct) + '%</small></span></div>' +
      '<div class="bar"><i style="width:' + st.pct + '%"></i></div>' +
      '<div class="sec"><h3>الفريق</h3></div>' +
      team.map(a => '<div class="row"><span class="dot" style="background:' + a.shirt + '"></span><span class="tx"><b>' + u.esc(a.name) + '</b><small>' + u.esc(a.role) + (a.task ? ' · ' + u.esc(a.task.task.title) : '') + '</small></span></div>').join('');
    if (blockedList.length) {
      html += '<div class="sec"><h3>متعطل (' + u.ar(blockedList.length) + ')</h3></div>' +
        blockedList.map(x => '<div class="row"><span class="dot" style="background:#A32A1C"></span><span class="tx"><b>' + u.esc(x.task.title) + '</b><small>' + u.esc(x.state.sub) + '</small></span></div>').join('');
    }
    html += '<button class="btn ghost wide" style="margin-top:10px" id="askDept">اسأله بنفسك — جهّز البرومبت</button>';
    sheet(d.name, html, body => {
      const b = body.querySelector('#askDept');
      if (b) b.addEventListener('click', () => askPrompt(d));
    });
  }

  function openRoom(r) {
    if (r.type === 'dept' && r.dept) return openDept(r.dept);
    if (r.id === 'flow' || r.type === 'flow' || r.id === 'flowbal') return openFlow();
    if (r.id === 'hr') return openHR();
    if (r.id === 'meet') return openMeeting();
    if (r.id === 'blocked') return openBlocked();
    if (r.id === 'reports') return openReports();
    if (r.id === 'tiktok') return openTikTok();
    sheet(r.name, '<div class="row"><span class="tx"><b>' + u.esc(r.name) + '</b><small>غرفة في المقر</small></span></div>');
  }

  function openMeeting() {
    const d = HQ.state.meeting;
    sheet('قاعة الاجتماعات', '<div class="row"><span class="tx"><b>' + (d ? 'اجتماع شغّال: ' + u.esc(d.dept) : 'مفيش اجتماع دلوقتي') + '</b><small>بيبدأ كل ~٣٥ ثانية لقسم عشوائي وبيقعد ١٦ ثانية</small></span></div>' +
      '<button class="btn gold wide" style="margin-top:10px" id="forceMeet">ابدأ اجتماع دلوقتي</button>',
      body => { const b = body.querySelector('#forceMeet'); if (b) b.addEventListener('click', () => { HQ.startMeeting(HQ.DEPTS[Math.floor(Math.random() * HQ.DEPTS.length)].id); closeSheet(); }); });
  }

  function openFlow() {
    const accs = (S.flow && S.flow.accounts) || [];
    const zero = accs.filter(a => Number(a.balance) === 0);
    sheet('مكتب أرصدة Flow',
      '<div class="row"><span class="tx"><b>' + u.ar((S.flow && S.flow.total) || 0) + ' كريدت</b><small>' + u.ar(accs.length) + ' حساب · ' + u.ar(zero.length) + ' رصيدهم صفر · آخر قراءة ' + u.age(S.flow && S.flow.last_read_at) + '</small></span></div>' +
      accs.map(a => '<div class="row"><span class="dot" style="background:' + (a.stale ? '#A32A1C' : '#2E7D5B') + '"></span>' +
        '<span class="tx"><b dir="ltr" style="text-align:right">' + u.esc(u.alias(a.email)) + '</b><small>آخر قراءة ' + u.age(a.reading_at) + '</small></span>' +
        '<span class="pill">' + (a.balance == null ? '—' : u.ar(a.balance)) + '</span></div>').join('') || '<div class="row"><span class="tx"><b>مفيش بيانات أرصدة</b></span></div>');
  }

  function openBlocked() {
    const tasks = HQ.allTasks().filter(x => x.state.k === 'failed' || x.state.k === 'blocked');
    sheet('غرفة المتعطلات',
      tasks.length ? tasks.map(x => '<div class="row"><span class="dot" style="background:#A32A1C"></span>' +
        '<span class="tx"><b>' + u.esc(x.task.title) + '</b><small>' + u.esc(x.account.name) + ' · ' + u.esc(x.state.sub) + '</small></span></div>').join('')
        : '<div class="row"><span class="tx"><b>مفيش حاجة متعطلة</b><small>كل المهام ماشية</small></span></div>');
  }

  function openTikTok() {
    const list = HQ.allTasks().filter(x => String(x.account.platform || '').indexOf('تيك') >= 0);
    const done = list.filter(x => x.state.k === 'done').length;
    sheet('مكتب تيك توك (@pixelbrain12)',
      '<div class="row"><span class="tx"><b>' + u.ar(done) + ' من ' + u.ar(list.length) + '</b><small>مهام الحساب الواحد</small></span></div>' +
      list.map(x => '<div class="row"><span class="dot" style="background:' + stColor(x.state.k) + '"></span><span class="tx"><b>' + u.esc(x.task.title) + '</b><small>' + stLabel(x.state.k) + '</small></span></div>').join(''));
  }

  /* ---------- HR والتعيين ---------- */
  function openHR() {
    const hires = HQ.state.hires || [];
    const open = HQ.allTasks().filter(x => x.state.k !== 'done');
    const cands = hires.filter(h => h.status !== 'active');
    let html = '<div class="row"><span class="tx"><b>' + u.ar(hires.filter(h => h.status === 'active').length) + ' متعيّن</b><small>من ' + u.ar(hires.length) + ' نموذج مسجّل في جدول hires</small></span></div>';
    html += '<div class="sec"><h3>نماذج مرشحة</h3></div>';
    html += cands.slice(0, 8).map(h => '<div class="row"><span class="dot" style="background:#7E5E10"></span>' +
      '<span class="tx"><b>' + u.esc(h.name) + '</b><small>' + u.esc(h.vendor || '') + ' · ' + u.esc(h.role || '').slice(0, 70) + '</small></span>' +
      '<button class="btn sm" data-hire="' + h.id + '" type="button">عيّن</button></div>').join('') || '<div class="row"><span class="tx"><b>مفيش مرشحين</b></span></div>';
    html += '<div class="sec"><h3>مهام مفتوحة للتعيين</h3></div>' +
      open.slice(0, 6).map(x => '<div class="row"><span class="tx"><b>' + u.esc(x.task.title) + '</b><small>' + u.esc(x.account.name) + '</small></span><span class="pill">' + stLabel(x.state.k) + '</span></div>').join('');
    sheet('التوظيف HR', html, body => {
      body.querySelectorAll('[data-hire]').forEach(btn => btn.addEventListener('click', () => {
        const id = Number(btn.getAttribute('data-hire'));
        const h = hires.find(x => x.id === id);
        if (!h) return;
        const target = open[0];
        confirmAssign(h, target);
      }));
    });
  }

  function confirmAssign(h, target) {
    const taskLine = target ? (target.task.title + ' — ' + target.account.name) : 'من غير مهمة محددة';
    sheet('تأكيد التعيين',
      '<div class="row"><span class="tx"><b>' + u.esc(h.name) + '</b><small>' + u.esc(h.role || '') + '</small></span></div>' +
      '<div class="row"><span class="tx"><b>المهمة</b><small>' + u.esc(taskLine) + '</small></span></div>' +
      '<div class="row"><span class="tx"><b>القسم</b><small>' + u.esc(h.department || '—') + '</small></span></div>' +
      '<p class="hint">هيتكتب في قاعدة البيانات: <bdi class="ltr">hires.status = active</bdi> + <bdi class="ltr">hired_at</bdi> + <bdi class="ltr">app_settings.assignments</bdi>.</p>' +
      '<button class="btn gold wide" id="doAssign">أكّد التعيين</button>',
      body => {
        body.querySelector('#doAssign').addEventListener('click', async ev => {
          const b = ev.currentTarget; b.disabled = true; b.textContent = 'بيكتب…';
          try {
            const now = new Date().toISOString();
            await CD.sb('hires?id=eq.' + h.id, {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
              body: JSON.stringify({ status: 'active', hired_at: now })
            });
            const map = Object.assign({}, HQ.state.assignments || {});
            map[h.id] = { task_id: target ? target.task.id : null, account: target ? target.account.id : null, at: now, department: h.department || null };
            await CD.sb('app_settings?on_conflict=key', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
              body: JSON.stringify([{ key: 'assignments', value: map }])
            });
            HQ.state.assignments = map;
            h.status = 'active';
            b.textContent = 'اتعيّن ✓';
            ui_toast('التعيين اتسجّل في قاعدة البيانات');
            setTimeout(() => { closeSheet(); openHR(); renderKpis(); }, 900);
          } catch (e) {
            b.disabled = false; b.textContent = 'مش قادر — جرّب تاني';
            ui_toast('الكتابة فشلت: ' + e.message);
          }
        });
      });
  }

  /* ---------- تقارير ---------- */
  function openReports() {
    const st = CD.dayStats();
    const targets = (S.matrix && S.matrix.targets) || {};
    const rows = ((S.matrix && S.matrix.accounts) || []).map(a => {
      const list = HQ.tasksForAccountIds([a.id]);
      const done = list.filter(x => x.state.k === 'done').length;
      const bad = list.filter(x => x.state.k === 'failed' || x.state.k === 'blocked').length;
      const vs = (a.tasks || []).map(t => CD.viewsFor(t)).filter(v => v && v.views != null);
      const views = vs.reduce((s, v) => s + Number(v.views || 0), 0);
      const pct = list.length ? Math.round(done / list.length * 100) : 0;
      return '<div class="row"><span class="dot" style="background:' + (bad ? '#A32A1C' : pct >= 50 ? '#2E7D5B' : '#6B4E0C') + '"></span>' +
        '<span class="tx"><b>' + u.esc(a.name) + '</b><small>' + u.ar(list.length) + ' مهمة · ' + u.ar(done) + ' تم · ' + u.ar(bad) + ' متعطل · ' + (vs.length ? u.ar(views) + ' مشاهدة' : 'مشاهدات مش متاحة') + '</small></span>' +
        '<span class="pill">' + pct + '%</span></div>';
    }).join('');
    const hires = HQ.state.hires || [];
    sheet('التقارير والتارجت',
      '<div class="row"><span class="tx"><b>' + u.ar(st.done) + ' من ' + u.ar(st.activeN) + '</b><small>إنجاز النهاردة' + (st.pct == null ? '' : ' · ' + u.ar(st.pct) + '%') + '</small></span></div>' +
      '<div class="row"><span class="tx"><b>التارجت اليومي</b><small>ريل ' + u.ar(targets.reel || 0) + ' · حلقة ' + u.ar(targets.episode || 0) + ' · فيديو ' + u.ar(targets.video || 0) + '</small></span></div>' +
      '<div class="sec"><h3>لكل حساب</h3></div>' + (rows || '<div class="row"><span class="tx"><b>مفيش بيانات</b></span></div>') +
      '<div class="sec"><h3>Flow والتوظيف</h3></div>' +
      '<div class="row"><span class="tx"><b>' + u.ar((S.flow && S.flow.total) || 0) + ' كريدت</b><small>' + u.ar(((S.flow && S.flow.accounts) || []).length) + ' حساب · آخر قراءة ' + u.age(S.flow && S.flow.last_read_at) + '</small></span></div>' +
      '<div class="row"><span class="tx"><b>' + u.ar(hires.filter(h => h.status === 'active').length) + ' متعيّن</b><small>من ' + u.ar(hires.length) + ' نموذج</small></span></div>');
  }

  /* ---------- النهاردة ---------- */
  function openToday() {
    const st = CD.dayStats();
    const items = (st.items || []).slice().sort((a, b) => u.tmin(a.time) - u.tmin(b.time));
    const groups = { done: [], scheduled: [], pending: [], failed: [], canceled: [] };
    items.forEach(x => { const k = groups[x.status] ? x.status : 'pending'; groups[k].push(x); });
    const sec = (key, label) => groups[key].length
      ? '<div class="sec"><h3>' + label + ' (' + u.ar(groups[key].length) + ')</h3></div>' +
        groups[key].map(x => '<div class="row"><span class="dot" style="background:' + stColor(x.status) + '"></span>' +
          '<span class="tx"><b>' + u.esc(x.title || '') + '</b><small>' + u.esc((x.time || '') + ' · ' + (x.platform || '')) + '</small></span>' +
          (x.url ? '<a class="pill" href="' + u.esc(u.safeUrl(x.url)) + '" target="_blank" rel="noopener">افتح</a>' : '') + '</div>').join('')
      : '';
    sheet('النهاردة',
      (items.length ? sec('done', 'تم') + sec('scheduled', 'مجدول') + sec('pending', 'مستني') + sec('failed', 'واقف') + sec('canceled', 'ملغي')
        : '<div class="row"><span class="tx"><b>مفيش بنود محتوى للنهاردة</b><small>بنقرا من app_settings مفتاح content:' + S.day + '</small></span></div>'));
  }

  /* ---------- برومبت القسم ---------- */
  function askPrompt(d) {
    const st = deptStats(d);
    const blocked = st.list.filter(x => x.state.k === 'failed' || x.state.k === 'blocked').map(x => x.task.title + ' (' + x.state.sub + ')');
    const text = 'انت ' + (d.manager || 'مدير') + ' في شركة محتوى. القسم: ' + d.name + '.\n' +
      'النهاردة: ' + st.total + ' مهمة، خلص ' + st.done + '، مجدول ' + st.scheduled + '، متعطل ' + st.blocked + '.\n' +
      (blocked.length ? 'المتعطل: ' + blocked.join(' · ') + '\n' : '') +
      'قولي إيه أهم ٣ خطوات عملية النهاردة عشان القسم يخلص أهدافه، وبأي ترتيب.';
    sheet('برومبت قسم ' + d.name,
      '<div class="row"><span class="tx"><b>جاهز للنسخ</b><small>الصقه في أي مساعد (ChatGPT/Claude/Gemini)</small></span></div>' +
      '<pre class="promptbox" dir="auto">' + u.esc(text) + '</pre>' +
      '<button class="btn gold wide" id="copyPrompt">انسخ البرومبت</button>',
      body => {
        body.querySelector('#copyPrompt').addEventListener('click', async ev => {
          const ok = await u.copy(text);
          ev.currentTarget.textContent = ok ? 'اتنسخ ✓' : 'مش قادر أنسخ';
        });
      });
  }


  /* ---------- خط الإنتاج ---------- */
  function openPipeline() {
    const all = HQ.allTasks();
    const stages = ['create', 'review', 'improve', 'publish', 'track'];
    const names = { create: 'إنشاء', review: 'مراجعة', improve: 'تحسين', publish: 'نشر', track: 'متابعة أداء' };
    const counts = {};
    stages.forEach(k => counts[k] = 0);
    all.forEach(x => { const st = HQ.stageOf(x.state.k); const key = stages[st.n - 1]; counts[key]++; });
    const max = Math.max(1, ...stages.map(k => counts[k]));
    sheet('خط الإنتاج',
      '<div class="row"><span class="tx"><b>' + u.ar(all.length) + ' مهمة على الخط</b><small>كل مرحلة وعدد المهام اللي فيها دلوقتي</small></span></div>' +
      stages.map(k => '<div class="row"><span class="tx"><b>' + names[k] + '</b><small>' + u.ar(counts[k]) + ' مهمة</small></span>' +
        '<span class="pg" style="width:70px;height:6px;border-radius:99px;background:#FBF6EA;overflow:hidden"><i style="display:block;height:100%;width:' + Math.round(counts[k] / max * 100) + '%;background:#7E5E10"></i></span></div>').join(''));
  }

  /* ---------- بانل المدير ---------- */
  function openManager() {
    const rows = HQ.DEPTS.map(d => {
      const st = deptStats(d);
      return '<div class="row"><span class="dot" style="background:' + d.color + '"></span>' +
        '<span class="tx"><b>' + u.esc(d.name) + '</b><small>' + u.esc(d.manager) + ' · ' + u.ar(st.done) + ' من ' + u.ar(st.total) + (st.blocked ? ' · ' + u.ar(st.blocked) + ' واقف' : '') + '</small></span></div>';
    }).join('');
    sheet('محمد فايز — المدير',
      '<div class="row"><span class="tx"><b>بيلف على الأقسام ويسأل كل مدير</b><small>اضغط «اسأل المدراء» وكل مدير هيقول موقفه في المشهد</small></span></div>' +
      rows + '<button class="btn gold wide" style="margin-top:10px" id="askMgrs">اسأل المدراء</button>',
      body => {
        const b = body.querySelector('#askMgrs');
        if (b) b.addEventListener('click', () => {
          HQ.DEPTS.forEach((d, i) => {
            const mgr = HQ.agents.find(a => a.id === 'm-' + d.id);
            const st = deptStats(d);
            if (mgr) setTimeout(() => HQ.say(mgr, d.name + ': ' + st.done + ' من ' + st.total, 6000), i * 700);
          });
          ui_toast('المدراء بيردّوا في المشهد');
        });
      });
  }

  /* ---------- جولة المدير ---------- */
  function startTour() {
    if (UI.tour) { stopTour(); return; }
    UI.tourIdx = 0;
    const step = () => {
      const d = HQ.DEPTS[UI.tourIdx % HQ.DEPTS.length];
      const room = HQ.rooms.find(r => r.id === 'dep-' + d.id);
      if (room) HQ.focusRoom(room.id);
      const mgr = HQ.agents.find(a => a.id === 'm-' + d.id);
      const st = deptStats(d);
      if (mgr) HQ.say(mgr, d.name + ': ' + st.done + ' من ' + st.total, 6000);
      ui_toast('جولة: ' + d.name + ' · ' + st.done + '/' + st.total);
      UI.tourIdx++;
    };
    step();
    UI.tour = setInterval(step, 9000);
    const b = document.getElementById('btnTour');
    if (b) b.textContent = '⏹ وقّف الجولة';
  }
  function stopTour() {
    clearInterval(UI.tour); UI.tour = null;
    const b = document.getElementById('btnTour');
    if (b) b.textContent = '🎥 جولة على الأقسام';
    HQ.fit();
  }

  /* ---------- قائمة الموبايل 2D ---------- */
  function renderMobileList() {
    const el = document.getElementById('moblist');
    if (!el) return;
    const rows = HQ.DEPTS.map(d => {
      const st = deptStats(d);
      const status = st.blocked ? 'متعطل ' + u.ar(st.blocked) : (st.total && st.done === st.total ? 'تمام' : (st.total ? 'شغال' : 'مفيش مهام'));
      return '<div class="mrow" data-dep="' + d.id + '">' +
        '<span class="dot" style="background:' + d.color + '"></span>' +
        '<span class="tx"><b>' + u.esc(d.name) + '</b><small>' + status + ' · ' + u.ar(st.done) + '/' + u.ar(st.total) + '</small></span>' +
        '<span class="pg"><i style="width:' + st.pct + '%"></i></span></div>';
    }).join('');
    const units = [['flow', 'مكتب أرصدة Flow', '#E6ECF3'], ['hr', 'التوظيف HR', '#C9A23F'], ['tiktok', 'مكتب تيك توك', '#D3C4A4']].map(([id, name, color]) => {
      const s = unitStats(id);
      return '<div class="mrow" data-unit="' + id + '"><span class="dot" style="background:' + color + '"></span>' +
        '<span class="tx"><b>' + u.esc(name) + '</b><small>' + u.esc(s.label) + '</small></span></div>';
    }).join('');
    el.innerHTML = rows + units;
    el.onclick = e => {
      const d = e.target.closest('[data-dep]');
      if (d) { const dep = HQ.DEPTS.find(x => x.id === d.getAttribute('data-dep')); if (dep) { HQ.focusRoom('dep-' + dep.id); openDept(dep); } return; }
      const un = e.target.closest('[data-unit]');
      if (un) {
        const id = un.getAttribute('data-unit');
        if (id === 'flow') openFlow(); else if (id === 'hr') openHR(); else openTikTok();
      }
    };
  }

  /* ---------- توست ---------- */
  function ui_toast(msg) {
    let t = document.getElementById('ctoast');
    if (!t) { t = document.createElement('div'); t.id = 'ctoast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on');
    clearTimeout(ui_toast._t);
    ui_toast._t = setTimeout(() => t.classList.remove('on'), 2400);
  }

  /* ---------- التشغيل ---------- */
  async function boot() {
    document.getElementById('btnApp').addEventListener('click', () => { location.href = './index.html#/home'; });
    document.getElementById('btnFit').addEventListener('click', () => HQ.fit());
    document.getElementById('btnIn').addEventListener('click', () => HQ.zoomIn());
    document.getElementById('btnOut').addEventListener('click', () => HQ.zoomOut());
    document.getElementById('btnTour').addEventListener('click', startTour);
    document.getElementById('btnToday').addEventListener('click', openToday);
    document.getElementById('btnReports').addEventListener('click', openReports);
    document.getElementById('btnHR').addEventListener('click', openHR);
    document.getElementById('btnPipeline').addEventListener('click', openPipeline);
    document.getElementById('btnManager').addEventListener('click', openManager);
    document.getElementById('btnRot').addEventListener('click', () => HQ.rotate());
    document.getElementById('btnAsk').addEventListener('click', () => {
      const d = HQ.DEPTS[0];
      askPrompt(d);
    });
    document.getElementById('sheetHost').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });

    const lite = window.matchMedia('(max-width: 430px)').matches || (navigator.hardwareConcurrency || 8) <= 4;
    HQ.state.lite = lite;
    const lt = document.getElementById('btnLite');
    if (lt) {
      lt.textContent = lite ? 'وضع LITE: شغال' : 'وضع LITE';
      lt.addEventListener('click', () => { HQ.toggleLite(!HQ.state.lite); lt.textContent = HQ.state.lite ? 'وضع LITE: شغال' : 'وضع LITE'; });
    }

    await CD.loadMatrix();
    await CD.loadAll({ force: true });
    await loadExtra();
    HQ.init(document.getElementById('cv'));
    /* بعد HQ.init بس: قبله مفيش غرف ولا وكلاء، فالهيدر كان بيكتب «٠ موظف ومستشار» */
    renderKpis();
    HQ.onPick = hit => {
      if (hit.kind === 'agent') openAgent(hit.ref);
      else if (hit.kind === 'room') openRoom(hit.ref);
    };
    renderChips();
    renderMobileList();
    document.getElementById('loading').style.display = 'none';
    setInterval(() => { renderKpis(); }, 60000);
    setInterval(() => { renderMobileList(); }, 120000);
    if (location.hash.indexOf('#room-') === 0) {
      const id = location.hash.replace('#room-', '');
      const r = HQ.rooms.find(x => x.id === id);
      if (r) { HQ.focusRoom(id); openRoom(r); }
    }
    if (location.search.indexOf('dbg') >= 0) {
      setTimeout(() => {
        const bad = HQ.agents.filter(a => {
          const r = HQ.rooms.find(x => x.id === a.roomId);
          if (!r) return true;
          return a.x < r.x - 0.5 || a.x > r.x + r.w + 0.5 || a.y < r.y - 0.5 || a.y > r.y + r.h + 0.5;
        }).map(a => a.id + '@' + a.x.toFixed(1) + ',' + a.y.toFixed(1) + ' room=' + a.roomId + ' path=' + (a.path ? a.path.length : 0));
        document.title = 'DBG ' + bad.length + ' | ' + bad.slice(0, 12).join(' ; ');
      }, 6000);
    }
    if (location.hash === '#hq') HQ.fit();
    if (location.hash === '#lite') HQ.toggleLite(true);
    if (location.hash === '#meet') setTimeout(() => HQ.startMeeting(HQ.DEPTS[0].id), 800);
  }

  UI.boot = boot;
  UI.openAgent = openAgent;
  UI.openDept = openDept;
  UI.openRoom = openRoom;
  global.CD.companyUI = UI;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
