/* ==========================================================================
   js/jobs.js — الطبقة المشتركة لطابور المهام الحية (Real-Time Company Engine)
   مشتركة بين agents.html و company.html — كل قراءة وكتابة مباشرة على Supabase.
   ========================================================================== */
(function (global) {
  'use strict';

  const JOB_PREFIX = 'job:';
  const EVENT_PREFIX = 'event:';
  const WORKER_KEY = 'worker_status';

  const ROLES = [
    { id: 'researcher', title: 'باحث', icon: '🔎', zone: 'RESEARCH', engine: 'GitHub API حي', live: true,
      desc: 'يبحث فعليًا في GitHub عن مشاريع وأدوات مفتوحة ويقارنها بمخزون HR.' },
    { id: 'production-manager', title: 'مدير إنتاج', icon: '📋', zone: 'OPS', engine: 'Supabase حي', live: true,
      desc: 'يدقّق إنجاز اليوم وبكرة، يكتشف البنود المتأخرة والواقفة والمكررة.' },
    { id: 'flow-manager', title: 'مسؤول Flow', icon: '💳', zone: 'FLOW DESK', engine: 'Supabase حي', live: true,
      desc: 'يفحص أرصدة flow_public وعمر القراءات وأوامر الصرف والتجديدات.' },
    { id: 'publisher', title: 'مسؤول نشر', icon: '🚀', zone: 'PUBLISHING', engine: 'HTTP + Storage', live: true,
      desc: 'يتحقق من صحة الروابط المنشورة وجودة ملفات deliveries/index.json.' },
    { id: 'analyst', title: 'مسؤول تحليلات', icon: '📊', zone: 'ANALYTICS', engine: 'Metrics حي', live: true,
      desc: 'يجمع أعلى الفيديوهات مشاهدة وفجوات السلسلة من البيانات الحقيقية.' },
    { id: 'brand-reviewer', title: 'مراجع جودة وهوية', icon: '🎨', zone: 'QA', engine: 'قواعد الهوية', live: true,
      desc: 'يراجع الأرقام اللاتينية، طول العناوين، الأغلفة، الكابشن، وسلامة الروابط.' },
    { id: 'technical-reviewer', title: 'مراجع فني', icon: '🛠️', zone: 'CODE & QA', engine: 'Smoke Test', live: true,
      desc: 'يشغّل smoke_test.py ويفحص سلامة آخر دورة pipeline_last.json.' },
    { id: 'script-writer', title: 'كاتب سكربت', icon: '✍️', zone: 'STUDIO', engine: 'باكت + AI', live: true,
      desc: 'يجهّز باكت إنتاج حقيقي، ويكتب سكربت كامل تلقائيًا عند توفر GEMINI_API_KEY.' }
  ];
  const ROLE_MAP = Object.fromEntries(ROLES.map(r => [r.id, r]));

  const QUICK_RECIPES = [
    { role: 'production-manager', title: 'تدقيق إنتاج اليوم وبكرة', priority: 'high',
      instructions: 'احسب الإنجاز الفعلي واكشف كل البنود الواقفة أو التي عدّى ميعادها.' },
    { role: 'flow-manager', title: 'فحص أرصدة Flow والقراءات القديمة', priority: 'high',
      instructions: 'اعرض كل حسابات Flow وحدد أي قراءة أقدم من 24 ساعة أو رصيد منخفض.' },
    { role: 'publisher', title: 'فحص روابط النشر والتسليمات', priority: 'normal',
      instructions: 'اختبر HTTP status لكل رابط منشور اليوم وتحقق من وجود الأغلفة والكابشن.' },
    { role: 'analyst', title: 'تقرير تحليلات حي للأداء', priority: 'normal',
      instructions: 'رتب أعلى الفيديوهات مشاهدة واستخرج فجوات السلسلة الحالية.' },
    { role: 'researcher', title: 'بحث أدوات مونتاج وأتمتة فيديو', priority: 'normal',
      instructions: 'ffmpeg video editing automation open source' },
    { role: 'brand-reviewer', title: 'فحص الهوية وجودة العناوين والتسليمات', priority: 'normal',
      instructions: 'تحقق من الأرقام اللاتينية وطول العناوين ووجود الأغلفة والكابشن.' },
    { role: 'technical-reviewer', title: 'فحص تقني للريبو والدورة الآلية', priority: 'normal',
      instructions: 'شغّل فحص السلامة وتأكد من خلو آخر دورة من الأخطاء.' },
    { role: 'script-writer', title: 'تجهيز باكت حلقة جديدة', priority: 'normal',
      instructions: 'استخرج أفضل العناوين السابقة كمرجع وجهّز خطة الحلقة الجديدة.' }
  ];

  const STATUS_META = {
    queued: { label: 'في الطابور', cls: 'warn' },
    running: { label: 'شغّال الآن', cls: 'gold' },
    review: { label: 'للمراجعة', cls: 'info' },
    approved: { label: 'معتمد', cls: 'ok' },
    rejected: { label: 'مرفوض', cls: 'bad' },
    failed: { label: 'فشل', cls: 'bad' },
    canceled: { label: 'ملغي', cls: '' }
  };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
  const safeUrl = x => (global.CD && CD.u && CD.u.safeUrl) ? CD.u.safeUrl(x) : '#';

  function stampId(prefix) {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    }).formatToParts(now).reduce((o, p) => { o[p.type] = p.value; return o; }, {});
    const rand = Math.random().toString(16).slice(2, 6);
    return prefix + '-' + parts.year + parts.month + parts.day + '-' + parts.hour + parts.minute + parts.second + '-' + rand;
  }

  async function sbUpsert(key, value) {
    return CD.sb('app_settings?on_conflict=key', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ key, value }])
    });
  }

  async function sbList(prefix, limit) {
    const rows = await CD.sb(
      'app_settings?select=key,value&key=like.' + encodeURIComponent(prefix + '*') +
      '&order=key.desc&limit=' + (limit || 60),
      { timeout: 10000 }
    );
    return Array.isArray(rows) ? rows : [];
  }

  async function emitEvent(kind, title, detail, role, jobId, level) {
    const id = stampId('ev');
    const ev = {
      id, kind, level: level || 'info', role: role || null, job_id: jobId || null,
      title: String(title || '').slice(0, 140),
      detail: String(detail || '').slice(0, 260),
      at: new Date().toISOString()
    };
    try { await sbUpsert(EVENT_PREFIX + id, ev); } catch (e) {}
    return ev;
  }

  const state = {
    jobs: [],
    events: [],
    worker: null,
    loaded: false,
    err: null,
    lastSyncAt: null,
    _prevStatuses: new Map(),
    _timer: null,
    _subs: new Set()
  };

  function roleInfo(id) {
    return ROLE_MAP[id] || { id: id || 'unknown', title: id || 'وكيل', icon: '◉', zone: 'OPS', engine: '—' };
  }

  function workerIsOnline() {
    const t = state.worker && state.worker.last_run_at;
    if (!t) return false;
    const ms = Date.now() - new Date(t).getTime();
    return !isNaN(ms) && ms < 12 * 60 * 1000;
  }

  function notify(changes) {
    state._subs.forEach(fn => { try { fn(state, changes || []); } catch (e) {} });
  }

  async function load() {
    try {
      const [jobRows, evRows, workerRows] = await Promise.all([
        sbList(JOB_PREFIX, 60),
        sbList(EVENT_PREFIX, 40),
        CD.sb('app_settings?select=value&key=eq.' + WORKER_KEY, { timeout: 8000 }).catch(() => [])
      ]);
      const jobs = jobRows
        .map(r => r && r.value)
        .filter(v => v && typeof v === 'object' && v.id)
        .sort((a, b) => String(b.created_at || b.id).localeCompare(String(a.created_at || a.id)));
      const events = evRows
        .map(r => r && r.value)
        .filter(v => v && typeof v === 'object' && v.id)
        .sort((a, b) => String(b.at || b.id).localeCompare(String(a.at || a.id)));
      const worker = (Array.isArray(workerRows) && workerRows[0] && workerRows[0].value) || null;

      const changes = [];
      if (state.loaded) {
        jobs.forEach(j => {
          const prev = state._prevStatuses.get(j.id);
          if (prev && prev !== j.status) changes.push({ job: j, from: prev, to: j.status });
        });
      }
      state._prevStatuses = new Map(jobs.map(j => [j.id, j.status]));
      state.jobs = jobs;
      state.events = events;
      state.worker = worker;
      state.loaded = true;
      state.err = null;
      state.lastSyncAt = new Date().toISOString();
      notify(changes);
      return state;
    } catch (e) {
      state.err = e.message || 'خطأ شبكة';
      notify([]);
      return state;
    }
  }

  function counts() {
    const c = { total: state.jobs.length, queued: 0, running: 0, review: 0, approved: 0, rejected: 0, failed: 0, active: 0 };
    state.jobs.forEach(j => {
      if (c[j.status] != null) c[j.status]++;
      if (j.status === 'queued' || j.status === 'running') c.active++;
    });
    return c;
  }

  function scheduleNext() {
    clearTimeout(state._timer);
    if (!state._subs.size) return;
    const hasActive = state.jobs.some(j => j.status === 'queued' || j.status === 'running');
    const delay = hasActive ? 5000 : 12000;
    state._timer = setTimeout(async () => {
      if (!document.hidden) await load();
      scheduleNext();
    }, delay);
  }

  function subscribe(fn) {
    state._subs.add(fn);
    if (state._subs.size === 1) scheduleNext();
    return () => {
      state._subs.delete(fn);
      if (!state._subs.size) clearTimeout(state._timer);
    };
  }

  async function createJob(opts) {
    const role = (opts && opts.role && ROLE_MAP[opts.role]) ? opts.role : 'production-manager';
    const title = String((opts && opts.title) || '').trim();
    if (!title) throw new Error('اكتب عنوان المهمة الأول');
    const id = stampId('job');
    const job = {
      id,
      title,
      role,
      priority: ['high', 'normal', 'low'].includes(opts.priority) ? opts.priority : 'normal',
      account_id: opts.account_id || null,
      task_id: opts.task_id || null,
      parent_job_id: opts.parent_job_id || null,
      instructions: String(opts.instructions || '').trim(),
      use_ai: !!opts.use_ai,
      status: 'queued',
      created_by: 'mohamed',
      created_at: new Date().toISOString(),
      started_at: null,
      finished_at: null,
      engine: null,
      runner: null,
      summary: null,
      result_md: null,
      artifacts: [],
      review_note: null,
      reviewed_at: null,
      error: null
    };
    await sbUpsert(JOB_PREFIX + id, job);
    await emitEvent('created', 'أمر شغل جديد: ' + job.title, 'الدور: ' + roleInfo(role).title, role, id, 'info');
    state.jobs.unshift(job);
    state._prevStatuses.set(id, job.status);
    notify([{ job, from: null, to: 'queued' }]);
    scheduleNext();
    return job;
  }

  async function updateJob(job, patch) {
    const next = Object.assign({}, job, patch);
    await sbUpsert(JOB_PREFIX + job.id, next);
    const idx = state.jobs.findIndex(x => x.id === job.id);
    if (idx >= 0) state.jobs[idx] = next;
    state._prevStatuses.set(job.id, next.status);
    notify([{ job: next, from: job.status, to: next.status }]);
    return next;
  }

  async function reviewJob(job, decision, note, requeue) {
    const now = new Date().toISOString();
    const cleanNote = String(note || '').trim();
    const updated = await updateJob(job, {
      status: decision === 'approve' ? 'approved' : 'rejected',
      review_note: cleanNote || null,
      reviewed_at: now
    });
    await emitEvent(
      decision === 'approve' ? 'approved' : 'rejected',
      (decision === 'approve' ? 'موافقة: ' : 'رفض: ') + job.title,
      cleanNote || ('الدور: ' + roleInfo(job.role).title),
      job.role,
      job.id,
      decision === 'approve' ? 'ok' : 'bad'
    );
    if (decision !== 'approve' && requeue) {
      await createJob({
        role: job.role,
        title: job.title + ' (مراجعة)',
        priority: 'high',
        account_id: job.account_id,
        task_id: job.task_id,
        parent_job_id: job.id,
        use_ai: job.use_ai,
        instructions: (job.instructions ? job.instructions + '\n' : '') + 'ملاحظة الرفض المطلوب إصلاحها: ' + (cleanNote || 'إعادة التنفيذ')
      });
    }
    return updated;
  }

  async function retryJob(job) {
    const updated = await updateJob(job, {
      status: 'queued',
      started_at: null,
      finished_at: null,
      error: null
    });
    await emitEvent('created', 'إعادة تشغيل: ' + job.title, 'أُعيد للطابور', job.role, job.id, 'info');
    scheduleNext();
    return updated;
  }

  async function cancelJob(job) {
    const updated = await updateJob(job, { status: 'canceled', finished_at: new Date().toISOString() });
    await emitEvent('canceled', 'إلغاء: ' + job.title, '', job.role, job.id, 'info');
    return updated;
  }

  /* ---------- محوّل Markdown آمن ---------- */
  function inlineMd(s) {
    let out = esc(s);
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
      const h = safeUrl(url);
      return h === '#' ? esc(label) : '<a href="' + esc(h) + '" target="_blank" rel="noopener">' + label + ' ↗</a>';
    });
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    return out;
  }

  function renderMd(md) {
    if (!md) return '<p style="color:var(--ink-3,var(--mut))">لا يوجد مخرجات بعد.</p>';
    const lines = String(md).replace(/\r/g, '').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const ln = lines[i];
      if (!ln.trim()) { i++; continue; }
      if (/^---+$/.test(ln.trim())) { out.push('<hr>'); i++; continue; }
      if (/^###\s+/.test(ln)) { out.push('<h4>' + inlineMd(ln.replace(/^###\s+/, '')) + '</h4>'); i++; continue; }
      if (/^##\s+/.test(ln)) { out.push('<h3>' + inlineMd(ln.replace(/^##\s+/, '')) + '</h3>'); i++; continue; }
      if (/^>\s+/.test(ln)) { out.push('<blockquote>' + inlineMd(ln.replace(/^>\s+/, '')) + '</blockquote>'); i++; continue; }
      if (/^\|/.test(ln.trim()) && i + 1 < lines.length && /^\|[\s:-]+\|/.test(lines[i + 1].trim())) {
        const parseRow = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
        const head = parseRow(ln);
        i += 2;
        const body = [];
        while (i < lines.length && /^\|/.test(lines[i].trim())) { body.push(parseRow(lines[i])); i++; }
        out.push('<div class="md-tw"><table><thead><tr>' +
          head.map(h => '<th>' + inlineMd(h) + '</th>').join('') +
          '</tr></thead><tbody>' +
          body.map(r => '<tr>' + r.map(c => '<td>' + inlineMd(c) + '</td>').join('') + '</tr>').join('') +
          '</tbody></table></div>');
        continue;
      }
      if (/^[-*]\s+/.test(ln) || /^\d+\.\s+/.test(ln)) {
        const ordered = /^\d+\.\s+/.test(ln);
        const tag = ordered ? 'ol' : 'ul';
        const items = [];
        while (i < lines.length && (ordered ? /^\d+\.\s+/ : /^[-*]\s+/).test(lines[i])) {
          items.push('<li>' + inlineMd(lines[i].replace(ordered ? /^\d+\.\s+/ : /^[-*]\s+/, '')) + '</li>');
          i++;
        }
        out.push('<' + tag + '>' + items.join('') + '</' + tag + '>');
        continue;
      }
      out.push('<p>' + inlineMd(ln) + '</p>');
      i++;
    }
    return '<div class="cdj-md">' + out.join('') + '</div>';
  }

  /* ---------- أنماط مشتركة للمودال والـMarkdown ---------- */
  function ensureStyles() {
    if (document.getElementById('cdj-styles')) return;
    const css = document.createElement('style');
    css.id = 'cdj-styles';
    css.textContent = `
      .cdj-ov{position:fixed;inset:0;z-index:120;background:rgba(4,7,10,.76);backdrop-filter:blur(8px);
        display:flex;align-items:center;justify-content:center;padding:16px}
      .cdj-box{width:min(720px,100%);max-height:88vh;display:flex;flex-direction:column;overflow:hidden;
        background:#0F151A;border:1px solid rgba(233,178,76,.32);border-radius:16px;
        color:#F2F6F8;font-family:'IBM Plex Sans Arabic','Noto Kufi',system-ui,sans-serif;box-shadow:0 24px 60px rgba(0,0,0,.55)}
      .cdj-hd{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid rgba(230,238,242,.1)}
      .cdj-hd h3{margin:0;flex:1;font-size:15px;color:#E9B24C;font-weight:700}
      .cdj-bd{padding:16px 18px;overflow:auto;display:flex;flex-direction:column;gap:12px}
      .cdj-ft{display:flex;gap:8px;flex-wrap:wrap;padding:12px 18px;border-top:1px solid rgba(230,238,242,.1);background:#0C1116}
      .cdj-field label{display:block;font-size:11.5px;color:#91A2AC;margin-bottom:5px;font-weight:500}
      .cdj-field input,.cdj-field select,.cdj-field textarea{width:100%;font:inherit;font-size:13px;color:#F2F6F8;
        background:#151D24;border:1px solid rgba(230,238,242,.16);border-radius:10px;padding:9px 12px}
      .cdj-field textarea{min-height:86px;resize:vertical}
      .cdj-field input:focus,.cdj-field select:focus,.cdj-field textarea:focus{outline:none;border-color:rgba(233,178,76,.55)}
      .cdj-row2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      @media(max-width:560px){.cdj-row2{grid-template-columns:1fr}}
      .cdj-btn{font:inherit;font-size:12px;font-weight:600;border-radius:10px;padding:8px 14px;cursor:pointer;
        border:1px solid rgba(230,238,242,.16);background:#1A242C;color:#F2F6F8;transition:.15s}
      .cdj-btn:hover{border-color:rgba(233,178,76,.45)}
      .cdj-btn.gold{background:#E9B24C;border-color:transparent;color:#111418}
      .cdj-btn.ok{background:rgba(53,208,165,.16);border-color:rgba(53,208,165,.42);color:#35D0A5}
      .cdj-btn.bad{background:rgba(239,107,82,.16);border-color:rgba(239,107,82,.42);color:#EF6B52}
      .cdj-btn:disabled{opacity:.55;cursor:default}
      .cdj-chips{display:flex;gap:6px;flex-wrap:wrap}
      .cdj-chip{font:inherit;font-size:11px;padding:4px 10px;border-radius:999px;cursor:pointer;
        border:1px solid rgba(230,238,242,.14);background:#151D24;color:#C9D6DD}
      .cdj-chip:hover{border-color:rgba(233,178,76,.45);color:#E9B24C}
      .cdj-meta{display:flex;gap:8px;flex-wrap:wrap;font-size:11px;color:#91A2AC}
      .cdj-meta span{background:#151D24;border:1px solid rgba(230,238,242,.1);border-radius:999px;padding:3px 10px}
      .cdj-md{font-size:12.8px;line-height:1.75;color:#DCE7EC}
      .cdj-md h3{font-size:14.5px;color:#E9B24C;margin:8px 0 6px}
      .cdj-md h4{font-size:13px;color:#35D0A5;margin:10px 0 4px}
      .cdj-md p,.cdj-md ul,.cdj-md ol{margin:4px 0 8px;padding-inline-start:18px}
      .cdj-md p{padding-inline-start:0}
      .cdj-md blockquote{margin:8px 0;padding:9px 12px;border-inline-start:3px solid #E9B24C;background:rgba(233,178,76,.08);border-radius:8px;color:#E9D4A6}
      .cdj-md code{font-family:'IBM Plex Mono',monospace;font-size:11.5px;background:#151D24;padding:1px 6px;border-radius:5px;direction:ltr;unicode-bidi:isolate}
      .cdj-md a{color:#35D0A5;text-decoration:none}
      .cdj-md a:hover{text-decoration:underline}
      .cdj-md hr{border:0;border-top:1px solid rgba(230,238,242,.1);margin:12px 0}
      .md-tw{overflow-x:auto;margin:8px 0;border:1px solid rgba(230,238,242,.1);border-radius:10px}
      .cdj-md table{width:100%;border-collapse:collapse;font-size:11.5px}
      .cdj-md th,.cdj-md td{padding:8px 10px;border-bottom:1px solid rgba(230,238,242,.08);text-align:right}
      .cdj-md th{background:#151D24;color:#91A2AC;font-weight:600}
      .cdj-md tr:last-child td{border-bottom:0}
    `;
    document.head.appendChild(css);
  }

  function openModalShell(title, bodyHtml, footHtml) {
    ensureStyles();
    const old = document.getElementById('cdj-modal');
    if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'cdj-modal';
    ov.className = 'cdj-ov';
    ov.innerHTML =
      '<div class="cdj-box" role="dialog" aria-modal="true">' +
        '<div class="cdj-hd"><h3>' + esc(title) + '</h3><button type="button" class="cdj-btn" data-cdj-x>إغلاق</button></div>' +
        '<div class="cdj-bd">' + bodyHtml + '</div>' +
        (footHtml ? '<div class="cdj-ft">' + footHtml + '</div>' : '') +
      '</div>';
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-cdj-x]')) close(); });
    const onKey = e => { if (e.key === 'Escape') { close(); removeEventListener('keydown', onKey); } };
    addEventListener('keydown', onKey);
    return { el: ov, close };
  }

  function openDispatch(defaults, onCreated) {
    const d = defaults || {};
    const roleOpts = ROLES.map(r =>
      '<option value="' + esc(r.id) + '"' + (d.role === r.id ? ' selected' : '') + '>' +
      r.icon + ' ' + esc(r.title) + ' (' + esc(r.engine) + ')</option>'
    ).join('');
    const recipeChips = QUICK_RECIPES.slice(0, 6).map((rc, i) =>
      '<button type="button" class="cdj-chip" data-rc="' + i + '">' + esc(rc.title) + '</button>'
    ).join('');
    const llmOn = !!(state.worker && state.worker.llm_enabled);

    const m = openModalShell('أمر شغل جديد للشركة',
      '<div class="cdj-chips">' + recipeChips + '</div>' +
      '<div class="cdj-row2">' +
        '<div class="cdj-field"><label>القسم / الدور المنفّذ</label><select id="cdjRole">' + roleOpts + '</select></div>' +
        '<div class="cdj-field"><label>الأولوية</label><select id="cdjPrio">' +
          '<option value="high"' + (d.priority === 'high' ? ' selected' : '') + '>عاجلة</option>' +
          '<option value="normal"' + (!d.priority || d.priority === 'normal' ? ' selected' : '') + '>عادية</option>' +
          '<option value="low"' + (d.priority === 'low' ? ' selected' : '') + '>منخفضة</option>' +
        '</select></div>' +
      '</div>' +
      '<div class="cdj-field"><label>عنوان المهمة</label><input id="cdjTitle" type="text" placeholder="مثال: تدقيق أرصدة Flow أو بحث أدوات مونتاج..." value="' + esc(d.title || '') + '"></div>' +
      '<div class="cdj-field"><label>تعليمات / كلمات مفتاحية (اختياري)</label><textarea id="cdjInstr" placeholder="اكتب أي تفاصيل أو كلمات بحث إنجليزية لدقة أعلى...">' + esc(d.instructions || '') + '</textarea></div>' +
      '<label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#91A2AC">' +
        '<input type="checkbox" id="cdjAi"' + (llmOn ? ' checked' : '') + '> تفعيل تحليل AI إضافي عند توفر <bdi dir="ltr">GEMINI_API_KEY</bdi>' +
      '</label>' +
      '<div style="font-size:11px;color:#6D7F89;line-height:1.6">يتحفظ الأمر فورًا في Supabase (<bdi dir="ltr">job:*</bdi>) ويلتقطه العامل الآلي خلال دقائق (أو فورًا خلال ثوانٍ لو <bdi dir="ltr">worker.py --watch</bdi> شغّال محليًا).</div>',
      '<button type="button" class="cdj-btn gold" id="cdjSubmit">إرسال للطابور والتنفيذ ←</button>' +
      '<button type="button" class="cdj-btn" data-cdj-x>إلغاء</button>'
    );

    m.el.querySelectorAll('[data-rc]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rc = QUICK_RECIPES[Number(btn.dataset.rc)];
        if (!rc) return;
        m.el.querySelector('#cdjRole').value = rc.role;
        m.el.querySelector('#cdjPrio').value = rc.priority;
        m.el.querySelector('#cdjTitle').value = rc.title;
        m.el.querySelector('#cdjInstr').value = rc.instructions;
      });
    });

    m.el.querySelector('#cdjSubmit').addEventListener('click', async () => {
      const btn = m.el.querySelector('#cdjSubmit');
      const title = m.el.querySelector('#cdjTitle').value.trim();
      if (!title) { m.el.querySelector('#cdjTitle').focus(); return; }
      btn.disabled = true; btn.textContent = 'جاري الإرسال…';
      try {
        const job = await createJob({
          role: m.el.querySelector('#cdjRole').value,
          priority: m.el.querySelector('#cdjPrio').value,
          title,
          instructions: m.el.querySelector('#cdjInstr').value,
          use_ai: m.el.querySelector('#cdjAi').checked,
          account_id: d.account_id || null,
          task_id: d.task_id || null
        });
        m.close();
        if (typeof onCreated === 'function') onCreated(job);
      } catch (e) {
        btn.disabled = false; btn.textContent = 'إرسال للطابور والتنفيذ ←';
        alert('تعذّر إرسال المهمة: ' + (e.message || 'خطأ شبكة'));
      }
    });
  }

  function openJobDetail(job, onUpdated) {
    if (!job) return;
    const r = roleInfo(job.role);
    const sm = STATUS_META[job.status] || { label: job.status, cls: '' };
    const arts = Array.isArray(job.artifacts) ? job.artifacts : [];
    const artHtml = arts.length ? '<div class="cdj-chips">' + arts.map(a => {
      const h = safeUrl(a.url);
      return h === '#' ? '' : '<a class="cdj-chip" href="' + esc(h) + '" target="_blank" rel="noopener" style="text-decoration:none">' + esc(a.label || 'رابط') + ' ↗</a>';
    }).join('') + '</div>' : '';

    const canReview = job.status === 'review';
    const canRetry = job.status === 'failed' || job.status === 'rejected' || job.status === 'canceled';
    const canCancel = job.status === 'queued' || job.status === 'running';

    const foot =
      (canReview ? '<button type="button" class="cdj-btn ok" id="cdjApprove">✓ اعتماد النتيجة</button><button type="button" class="cdj-btn bad" id="cdjReject">× رفض وإعادة</button>' : '') +
      (canRetry ? '<button type="button" class="cdj-btn gold" id="cdjRetry">↻ إعادة التشغيل</button>' : '') +
      (canCancel ? '<button type="button" class="cdj-btn bad" id="cdjCancel">إلغاء المهمة</button>' : '') +
      '<button type="button" class="cdj-btn" id="cdjCopyMd">نسخ التقرير</button>';

    const m = openModalShell(r.icon + ' ' + job.title,
      '<div class="cdj-meta">' +
        '<span>الحالة: <b>' + esc(sm.label) + '</b></span>' +
        '<span>الدور: ' + esc(r.title) + '</span>' +
        (job.engine ? '<span>المحرك: <bdi dir="ltr">' + esc(job.engine) + '</bdi></span>' : '') +
        (job.runner ? '<span>المنفّذ: <bdi dir="ltr">' + esc(job.runner) + '</bdi></span>' : '') +
        '<span><bdi dir="ltr">' + esc(job.id) + '</bdi></span>' +
      '</div>' +
      (job.summary ? '<div style="padding:10px 12px;border-radius:10px;background:rgba(53,208,165,.09);border:1px solid rgba(53,208,165,.28);font-size:12.5px;color:#BDF0E0">' + esc(job.summary) + '</div>' : '') +
      (job.error ? '<div style="padding:10px 12px;border-radius:10px;background:rgba(239,107,82,.12);border:1px solid rgba(239,107,82,.35);font-size:12px;color:#F8B3A6">' + esc(job.error) + '</div>' : '') +
      (job.review_note ? '<div style="font-size:11.5px;color:#E9B24C">ملاحظة المراجعة السابقة: ' + esc(job.review_note) + '</div>' : '') +
      artHtml +
      (job.result_md ? renderMd(job.result_md) : '<div style="font-size:12.5px;color:#91A2AC;padding:10px 0">' + (job.status === 'queued' ? 'المهمة في الطابور وتنتظر العامل الآلي (كل 5 دقائق على GitHub Actions أو فوري محليًا).' : 'لا يوجد ناتج محفوظ بعد.') + '</div>') +
      (canReview ? '<div class="cdj-field"><label>ملاحظة المراجعة (مطلوبة فقط لو هترفض وتعيد)</label><input id="cdjNote" type="text" placeholder="مثال: ركّز على أدوات MIT فقط أو ضيف تفاصيل أكتر..."></div>' : ''),
      foot
    );

    const done = updated => { m.close(); if (typeof onUpdated === 'function') onUpdated(updated); };
    const ap = m.el.querySelector('#cdjApprove');
    if (ap) ap.addEventListener('click', async () => { ap.disabled = true; done(await reviewJob(job, 'approve', m.el.querySelector('#cdjNote')?.value || '', false)); });
    const rj = m.el.querySelector('#cdjReject');
    if (rj) rj.addEventListener('click', async () => { rj.disabled = true; done(await reviewJob(job, 'reject', m.el.querySelector('#cdjNote')?.value || '', true)); });
    const rt = m.el.querySelector('#cdjRetry');
    if (rt) rt.addEventListener('click', async () => { rt.disabled = true; done(await retryJob(job)); });
    const cn = m.el.querySelector('#cdjCancel');
    if (cn) cn.addEventListener('click', async () => { cn.disabled = true; done(await cancelJob(job)); });
    m.el.querySelector('#cdjCopyMd').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(job.result_md || job.summary || job.title); } catch (e) {}
    });
  }

  global.CDJobs = {
    ROLES, ROLE_MAP, QUICK_RECIPES, STATUS_META, state,
    roleInfo, workerIsOnline, load, counts, subscribe,
    createJob, reviewJob, retryJob, cancelJob,
    renderMd, openDispatch, openJobDetail
  };
})(window);
