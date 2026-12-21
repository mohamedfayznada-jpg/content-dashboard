/* ==========================================================================
   company-core.js — محرّك مقر الشركة (نسخة ٢)
   أقسام حقيقية بأدوار، ٢٤ غرفة، وكلاء بيمشوا بـA*، اجتماعات، وربط كل شخص
   بمهمة حقيقية من بيانات النهاردة.
   ========================================================================== */
(function (global) {
  'use strict';
  const CD = global.CD, u = CD.u, S = CD.S;

  const HQ = global.HQ = { state: {}, rooms: [], agents: [], desks: [], grid: null };

  /* ---------- ١) النموذج: الأقسام والأدوار ---------- */
  const DEPTS = [
    {
      id: 'eng', name: 'المحتوى الهندسي', color: '#2B4A6F', accounts: ['yt-datum', 'fb-datum'],
      manager: 'مدير المحتوى الهندسي',
      roles: [
        { id: 'prod-ep', name: 'منتج الحلقات', types: ['episode'] },
        { id: 'prod-reel', name: 'منتج الريلز', types: ['reel'] },
        { id: 'editor', name: 'مونتير الفيديو', types: ['video'] }
      ]
    },
    {
      id: 'horror', name: 'الرعب', color: '#5A2B33', accounts: ['fb-story', 'yt-horror'],
      manager: 'كاتب الرعب',
      roles: [
        { id: 'writer', name: 'كاتب الحكايات', types: ['reel', 'episode'] },
        { id: 'prod-vid', name: 'منتج الفيديوهات', types: ['video'] }
      ]
    },
    {
      id: 'athar', name: 'أثر باقي', color: '#3B4A2B', accounts: ['yt-athar'],
      manager: 'مدير أثر باقي',
      roles: [
        { id: 'researcher', name: 'باحث', types: ['episode'] },
        { id: 'editor2', name: 'محرّر', types: ['reel', 'video'] }
      ]
    },
    {
      id: 'kids', name: 'الأطفال', color: '#6B4A1F', accounts: ['yt-lise'],
      manager: 'مدير الأطفال',
      roles: [
        { id: 'song', name: 'كاتب الأغاني', types: ['reel'] },
        { id: 'anim', name: 'منتج الأنيميشن', types: ['episode', 'video'] }
      ]
    },
    {
      id: 'pub', name: 'النشر والتفاعل', color: '#2F3F4A', accounts: [],
      manager: 'مدير النشر',
      roles: [
        { id: 'sched', name: 'مجدول النشر', types: ['sched'] },
        { id: 'engage', name: 'مسؤول التفاعل', types: ['engage'] }
      ]
    }
  ];

  const UNITS = [
    { id: 'flow', name: 'مكتب أرصدة Flow', color: '#20303F' },
    { id: 'hr', name: 'التوظيف HR', color: '#33302A' },
    { id: 'tiktok', name: 'مكتب تيك توك', color: '#2A2A34' }
  ];

  /* ---------- ٢) الغرف ---------- */
  function room(id, name, type, x, y, w, h, extra) {
    return Object.assign({ id, name, type, x, y, w, h, color: '#2B2B36' }, extra || {});
  }

  function buildRooms() {
    const R = [];
    /* الصف العلوي */
    R.push(room('recep', 'استقبال', 'recep', 1, 1, 5, 5, { color: '#3A3630' }));
    R.push(room('meet', 'قاعة الاجتماعات', 'meet', 8, 1, 9, 6, { color: '#2A2A34' }));
    R.push(room('reports', 'قاعة التقارير والتارجت', 'reports', 19, 1, 8, 5, { color: '#33302A' }));
    R.push(room('hr', 'التوظيف HR', 'hr', 29, 1, 6, 5, { color: '#33302A' }));
    R.push(room('tiktok', 'مكتب تيك توك', 'tiktok', 37, 1, 7, 5, { color: '#2A2A34' }));
    /* الأقسام */
    const deptX = [1, 10, 19, 28, 37];
    DEPTS.forEach((d, i) => {
      R.push(room('dep-' + d.id, d.name, 'dept', deptX[i], 9, 7, 6, { color: d.color, dept: d }));
    });
    /* الصف السفلي الأوسط */
    R.push(room('blocked', 'غرفة المتعطلات', 'blocked', 1, 17, 6, 5, { color: '#3A2626' }));
    R.push(room('rest', 'استراحة', 'rest', 8, 17, 6, 5, { color: '#26332B' }));
    R.push(room('montage', 'مكتب مونتاج', 'montage', 15, 17, 5, 5, { color: '#2E2E3A' }));
    R.push(room('pubdesk', 'مكتب نشر', 'pubdesk', 21, 17, 5, 5, { color: '#3A2E28' }));
    R.push(room('flowbal', 'مكتب أرصدة Flow', 'flowbal', 27, 17, 6, 5, { color: '#20303F' }));
    /* ٨ أقسام Flow */
    const fx = [1, 8, 15, 22];
    for (let i = 0; i < 8; i++) {
      const col = i % 4, row = Math.floor(i / 4);
      R.push(room('flow-' + i, 'Flow ' + (i + 1), 'flow', fx[col], 25 + row * 3.4, 6, 3, { color: '#20303F', flowIndex: i }));
    }
    return R;
  }

  /* ---------- ٣) الجريد والمسارات ---------- */
  const GW = 46, GH = 32;
  function buildGrid(rooms) {
    const g = new Uint8Array(GW * GH);   /* 0 = جدار، 1 = أرضية، 2 = مكتب (عائق) */
    rooms.forEach(r => {
      for (let x = Math.ceil(r.x); x < r.x + r.w; x++)
        for (let y = Math.ceil(r.y); y < r.y + r.h; y++)
          if (x >= 0 && x < GW && y >= 0 && y < GH) g[y * GW + x] = 1;
    });
    /* كوريدورات أفقية */
    [7.4, 8.2, 15.6, 16.4, 23.4, 24.2].forEach(y => {
      for (let x = 1; x < 45; x++) { const yy = Math.round(y); if (yy < GH) g[yy * GW + x] = 1; }
    });
    /* كوريدورات رأسية */
    [7.3, 9.2, 18.2, 27.2, 36.2].forEach(x => {
      for (let y = 1; y < 31; y++) { const xx = Math.round(x); if (xx < GW) g[y * GW + xx] = 1; }
    });
    return g;
  }

  function walkable(x, y) {
    if (x < 0 || y < 0 || x >= GW || y >= GH) return false;
    return HQ.grid[y * GW + x] === 1;
  }

  /* A* على الجريد */
  function findPath(sx, sy, tx, ty) {
    const s = [Math.round(sx), Math.round(sy)], t = [Math.round(tx), Math.round(ty)];
    if (!walkable(t[0], t[1])) {
      /* أقرب خلية سالكة */
      let best = null, bd = 1e9;
      for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
        const nx = t[0] + dx, ny = t[1] + dy;
        if (walkable(nx, ny)) { const d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [nx, ny]; } }
      }
      if (!best) return null;
      t[0] = best[0]; t[1] = best[1];
    }
    if (!walkable(s[0], s[1])) return [[t[0], t[1]]];
    const key = (x, y) => y * GW + x;
    const open = [s], came = new Map(), gs = new Map([[key(s[0], s[1]), 0]]);
    const h = (x, y) => Math.abs(x - t[0]) + Math.abs(y - t[1]);
    const f = new Map([[key(s[0], s[1]), h(s[0], s[1])]]);
    const closed = new Set();
    let guard = 0;
    while (open.length && guard++ < 4000) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if ((f.get(key(open[i][0], open[i][1])) || 1e9) < (f.get(key(open[bi][0], open[bi][1])) || 1e9)) bi = i;
      const cur = open.splice(bi, 1)[0];
      const ck = key(cur[0], cur[1]);
      if (cur[0] === t[0] && cur[1] === t[1]) {
        const path = []; let k = ck;
        while (k !== undefined) { path.push([k % GW, Math.floor(k / GW)]); k = came.get(k); }
        return path.reverse();
      }
      closed.add(ck);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = cur[0] + dx, ny = cur[1] + dy;
        if (!walkable(nx, ny)) continue;
        const nk = key(nx, ny);
        if (closed.has(nk)) continue;
        const ng = (gs.get(ck) || 0) + (dx && dy ? 1.41 : 1);
        if (ng < (gs.get(nk) || 1e9)) {
          came.set(nk, ck); gs.set(nk, ng); f.set(nk, ng + h(nx, ny));
          if (!open.some(p => p[0] === nx && p[1] === ny)) open.push([nx, ny]);
        }
      }
    }
    return null;
  }

  /* ---------- ٤) ربط المهام بالأشخاص ---------- */
  const STAGE = {
    create: { n: 1, label: 'إنشاء' }, review: { n: 2, label: 'مراجعة' },
    improve: { n: 3, label: 'تحسين' }, publish: { n: 4, label: 'نشر' },
    track: { n: 5, label: 'متابعة أداء' }
  };

  function stageOf(status) {
    switch (status) {
      case 'pending': return STAGE.create;
      case 'in_progress': return STAGE.improve;
      case 'scheduled': return STAGE.publish;
      case 'done': return STAGE.track;
      case 'failed': case 'blocked': return STAGE.review;
      default: return STAGE.create;
    }
  }

  function allTasks() {
    const out = [];
    ((S.matrix && S.matrix.accounts) || []).forEach(a => (a.tasks || []).forEach(t => {
      out.push({ task: t, account: a, state: CD.realState(t) });
    }));
    return out;
  }

  function tasksForAccountIds(ids) {
    return allTasks().filter(x => ids.indexOf(x.account.id) >= 0);
  }

  function priority(x) {
    const k = x.state.k;
    if (k === 'failed' || k === 'blocked') return 0;
    if (k === 'pending') return 1;
    if (k === 'scheduled') return 2;
    return 3;
  }

  function pickTask(list, types) {
    let pool = list.slice();
    if (types && types.length) {
      pool = pool.filter(x => types.indexOf(x.task.type) >= 0);
      if (!pool.length) pool = list.slice();
    }
    pool.sort((a, b) => priority(a) - priority(b));
    return pool[0] || null;
  }

  /* ---------- ٥) بناء الفريق ---------- */
  function buildTeam(rooms) {
    const agents = [];
    const roomOf = id => rooms.find(r => r.id === id);
    let n = 0;

    DEPTS.forEach(d => {
      const r = roomOf('dep-' + d.id);
      if (!r) return;
      const list = tasksForAccountIds(d.accounts);
      const head = { x: r.x + 1.2, y: r.y + 1.2 };
      agents.push(mk({
        id: 'm-' + d.id, name: d.manager, role: 'مدير القسم', dept: d.id, roomId: r.id,
        home: head, kind: 'human', shirt: '#C9A23F', manager: true,
        task: pickTask(list, null)
      }));
      d.roles.forEach((role, i) => {
        agents.push(mk({
          id: role.id + '-' + d.id, name: role.name, role: 'تنفيذي', dept: d.id, roomId: r.id,
          home: { x: r.x + 2.6 + i * 1.7, y: r.y + 1.4 }, kind: 'human', shirt: '#E4DED0',
          task: pickTask(list, role.id === 'sched' ? null : role.types)
        }));
      });
      /* ٣ مستشارين AI */
      [['ChatGPT', '#10A37F'], ['Claude', '#C08457'], ['Gemini', '#4A7DE0']].forEach((c, k) => {
        agents.push(mk({
          id: 'adv-' + d.id + '-' + k, name: c[0], role: 'مستشار', dept: d.id, roomId: r.id,
          home: { x: r.x + 1 + k * 0.9, y: r.y + 3.4 }, kind: 'robot', shirt: c[1], advisor: c[0]
        }));
      });
      /* مكاتب القسم */
      for (let i = 0; i < 4; i++) HQ.desks.push({ x: r.x + 2.6 + i * 1.7, y: r.y + 1.4, roomId: r.id });
    });

    /* النشر والتفاعل: مهام من كل الأقسام */
    const pub = roomOf('dep-pub');
    if (pub) {
      const all = allTasks();
      const schedList = all.filter(x => x.state.k === 'done' || x.state.k === 'scheduled');
      const engageList = all.filter(x => {
        const v = CD.viewsFor(x.task);
        return (v && v.views != null) || x.state.k === 'failed' || x.state.k === 'blocked';
      });
      const s = agents.find(a => a.id === 'sched-pub');
      const e = agents.find(a => a.id === 'engage-pub');
      if (s) s.task = pickTask(schedList, null);
      if (e) e.task = pickTask(engageList, null);
    }

    /* Flow: محاسب لكل حساب */
    const flowAcc = (S.flow && S.flow.accounts) || [];
    for (let i = 0; i < 8; i++) {
      const r = roomOf('flow-' + i);
      if (!r) continue;
      const acc = flowAcc[i] || null;
      agents.push(mk({
        id: 'flow-acc-' + i, name: acc ? u.alias(acc.email) : 'مكتب فاضي', role: 'محاسب أرصدة',
        roomId: r.id, home: { x: r.x + 1.6, y: r.y + 1.2 }, kind: 'human', shirt: '#8FB3D9', flow: acc
      }));
      HQ.desks.push({ x: r.x + 2.4, y: r.y + 1.2, roomId: r.id });
    }
    /* مكتب أرصدة Flow الكبير */
    const fb = roomOf('flowbal');
    if (fb) {
      agents.push(mk({ id: 'flow-mgr', name: 'مسؤول الأرصدة', role: 'مدير أرصدة Flow', roomId: fb.id, home: { x: fb.x + 1.4, y: fb.y + 1.4 }, kind: 'human', shirt: '#C9A23F' }));
      HQ.desks.push({ x: fb.x + 2.6, y: fb.y + 1.4, roomId: fb.id });
    }
    /* HR */
    const hr = roomOf('hr');
    if (hr) agents.push(mk({ id: 'hr-officer', name: 'مسؤول التوظيف', role: 'HR', roomId: hr.id, home: { x: hr.x + 1.4, y: hr.y + 1.4 }, kind: 'human', shirt: '#9BD1B4' }));
    /* تيك توك */
    const tt = roomOf('tiktok');
    if (tt) agents.push(mk({ id: 'tt-owner', name: '@pixelbrain12', role: 'مسؤول تيك توك', roomId: tt.id, home: { x: tt.x + 1.6, y: tt.y + 1.4 }, kind: 'human', shirt: '#D9A9A0' }));
    /* النشر */
    const pd = roomOf('pubdesk');
    if (pd) agents.push(mk({ id: 'pub-officer', name: 'مسؤول النشر', role: 'النشر', roomId: pd.id, home: { x: pd.x + 1.4, y: pd.y + 1.4 }, kind: 'human', shirt: '#D9A9A0' }));
    /* الاستقبال */
    const rc = roomOf('recep');
    if (rc) agents.push(mk({ id: 'recep', name: 'الاستقبال', role: 'استقبال', roomId: rc.id, home: { x: rc.x + 1.2, y: rc.y + 1.2 }, kind: 'human', shirt: '#BFC7D1' }));
    /* الاستراحة */
    const rest = roomOf('rest');
    if (rest) agents.push(mk({ id: 'rest-guy', name: 'موظف في استراحة', role: 'استراحة', roomId: rest.id, home: { x: rest.x + 2, y: rest.y + 2 }, kind: 'human', shirt: '#BFC7D1', wander: true }));
    /* المتعطلات */
    const blk = roomOf('blocked');
    if (blk) agents.push(mk({ id: 'blocked-officer', name: 'مسؤول المتعطلات', role: 'حل التعطيلات', roomId: blk.id, home: { x: blk.x + 1.4, y: blk.y + 1.4 }, kind: 'human', shirt: '#C98A8A' }));

    return agents;
  }

  function mk(o) {
    return Object.assign({
      x: o.home.x, y: o.home.y, tx: o.home.x, ty: o.home.y, path: null, pi: 0,
      speed: 2.2, moving: false, speech: '', speechUntil: 0, phase: Math.random() * 6.28
    }, o);
  }

  function step(dt) {
    HQ.agents.forEach(a => {
      if (!a.path || !a.path.length) {
        if (Math.abs(a.x - a.tx) > 0.05 || Math.abs(a.y - a.ty) > 0.05) {
          a.path = findPath(a.x, a.y, a.tx, a.ty);
          a.pi = 0;
        }
        a.moving = false;
        return;
      }
      const node = a.path[a.pi];
      if (!node) { a.path = null; a.moving = false; return; }
      const dx = node[0] - a.x, dy = node[1] - a.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.12) { a.pi++; if (a.pi >= a.path.length) { a.path = null; a.moving = false; } return; }
      const stepLen = Math.min(d, a.speed * dt);
      a.x += dx / d * stepLen; a.y += dy / d * stepLen;
      a.moving = true;
    });
    /* حارس: وكيل ساكن برة غرفته يرجع لمكانه */
    HQ.agents.forEach(a => {
      if (a.path || a.moving) return;
      const r = HQ.rooms.find(x => x.id === a.roomId);
      if (!r) return;
      if (a.inMeeting) return;
      if (a.x < r.x - 1.2 || a.x > r.x + r.w + 1.2 || a.y < r.y - 1.2 || a.y > r.y + r.h + 1.2) {
        a.x = a.home.x; a.y = a.home.y; a.tx = a.home.x; a.ty = a.home.y;
      }
    });
  }

  /* ---------- ٧) الحركة الجماعية والاجتماعات ---------- */
  function moveTo(a, x, y) { a.tx = x; a.ty = y; a.path = null; }
  function say(a, text, ms) { a.speech = text; a.speechUntil = performance.now() + (ms || 4500); }

  function meetingSpots(room) {
    const spots = [];
    const cx = room.x + room.w / 2, cy = room.y + room.h / 2;
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI * 2 / 10) * i;
      spots.push([cx + Math.cos(ang) * 2.4, cy + Math.sin(ang) * 1.5]);
    }
    return spots;
  }

  function startMeeting(deptId) {
    const meet = HQ.rooms.find(r => r.id === 'meet');
    if (!meet) return;
    const spots = meetingSpots(meet);
    const team = HQ.agents.filter(a => a.dept === deptId && !a.advisor);
    team.forEach((a, i) => {
      const sp = spots[i % spots.length];
      a.inMeeting = true;
      moveTo(a, sp[0], sp[1]);
      const t = a.task ? a.task.task.title : null;
      const line = a.manager
        ? 'بنراجع ' + (team.filter(x => x.task).length) + ' مهمة النهاردة'
        : (t ? 'شغال على: ' + t : 'مفيش مهمة مفتوحة عندي');
      setTimeout(() => say(a, line, 5200), 600 + i * 220);
    });
    const d = DEPTS.find(x => x.id === deptId);
    HQ.state.meeting = { dept: d ? d.name : '', until: Date.now() + 16000 };
    setTimeout(() => {
      team.forEach(a => { a.inMeeting = false; moveTo(a, a.home.x, a.home.y); });
      HQ.state.meeting = null;
    }, 16000);
  }

  function tickSchedules() {
    const now = Date.now();
    if (!HQ.state.lite) {
      if (!HQ.state.nextMeeting) HQ.state.nextMeeting = now + 35000;
      if (now > HQ.state.nextMeeting && !HQ.state.meeting) {
        HQ.state.nextMeeting = now + 35000;
        const d = DEPTS[Math.floor(Math.random() * DEPTS.length)];
        startMeeting(d.id);
      }
      if (!HQ.state.nextHire) HQ.state.nextHire = now + 78000;
      if (now > HQ.state.nextHire) {
        HQ.state.nextHire = now + 78000;
        hireInScene();
      }
    }
  }

  function hireInScene() {
    const cands = (HQ.state.hires || []).filter(h => h.status === 'candidate');
    if (!cands.length) return;
    const h = cands[Math.floor(Math.random() * cands.length)];
    const dept = DEPTS.find(d => d.name === h.department) || DEPTS[0];
    const room = HQ.rooms.find(r => r.id === 'dep-' + dept.id);
    const hr = HQ.rooms.find(r => r.id === 'hr');
    if (!room || !hr) return;
    const a = mk({
      id: 'hire-' + h.id, name: h.name, role: 'موظف جديد', dept: dept.id, roomId: room.id,
      home: { x: room.x + 1.2 + Math.random() * 3, y: room.y + 4.2 }, kind: 'human', shirt: '#9BD1B4'
    });
    a.x = hr.x + 1.4; a.y = hr.y + 3.2;
    HQ.agents.push(a);
    moveTo(a, a.home.x, a.home.y);
    say(a, 'استلمت مكتبي', 6000);
  }

  /* ---------- ٨) واجهة النموذج (من غير أي رسم) ---------- */
  /* الطبقة دي مسؤولة عن البيانات والحركة بس. كل رسم/كاميرا/لمس في
     طبقة عرض منفصلة (view2d.js / view3d.js) بتتركب من view-loader.js. */
  HQ.init = function () {
    HQ.rooms = buildRooms();
    HQ.grid = buildGrid(HQ.rooms);
    HQ.desks = [];
    HQ.agents = buildTeam(HQ.rooms);
    /* مؤقت واحد بس: init بيتنادى أكتر من مرة (تبديل نسخة/إعادة بناء) وكان بيضيف مؤقت كل مرة */
    if (!HQ._tick) HQ._tick = setInterval(tickSchedules, 1000);
    if (window.HQ_mountView) window.HQ_mountView();
  };

  HQ.rebuild = function () {
    HQ.desks = [];
    HQ.agents = buildTeam(HQ.rooms);
    if (HQ.activeView && HQ.activeView.rebuild) HQ.activeView.rebuild();
  };

  HQ.step = step;
  HQ.GW = GW;
  HQ.GH = GH;
  HQ.startMeeting = startMeeting;
  HQ.say = say;
  HQ.moveTo = moveTo;
  HQ.stageOf = stageOf;
  HQ.DEPTS = DEPTS;
  HQ.UNITS = UNITS;
  HQ.allTasks = allTasks;
  HQ.tasksForAccountIds = tasksForAccountIds;
  HQ.STAGE = STAGE;
  HQ.meetingSpots = meetingSpots;
  HQ.toggleLite = on => { HQ.state.lite = on; if (on) HQ.rebuild(); };
})(window);
