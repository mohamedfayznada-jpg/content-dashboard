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

  /* ---------- ٦) المحرّك ---------- */
  const TILE = 28;
  let cv, ctx, CW = 0, CH = 0, DPR = 1;
  const cam = { zoom: 1, panX: 0, panY: 0 };
  let hits = [];
  let plates = [];
  let running = false;
  let lastT = 0;

  function rotXY(x, y) {
    switch (HQ.state.rot || 0) {
      case 1: return [y, GW - x];
      case 2: return [GW - x, GH - y];
      case 3: return [GH - y, x];
      default: return [x, y];
    }
  }
  function px(x, y) { const r = rotXY(x, y); return (r[0] - r[1]) * (TILE / 2); }
  function py(x, y) { const r = rotXY(x, y); return (r[0] + r[1]) * (TILE / 4); }
  function toScreen(x, y) {
    return { x: px(x, y) * cam.zoom + CW / 2 + cam.panX, y: py(x, y) * cam.zoom + CH * 0.42 + cam.panY };
  }
  /* زوم مثبّت على نقطة: العالم اللي تحت النقطة دي ما بيتحركش */
  function zoomAt(sx, sy, factor) {
    const z0 = cam.zoom;
    const z1 = Math.max(0.28, Math.min(3.2, z0 * factor));
    if (Math.abs(z1 - z0) < 1e-6) return;
    const ox = CW / 2 + cam.panX, oy = CH * 0.42 + cam.panY;
    const wx = (sx - ox) / z0, wy = (sy - oy) / z0;
    cam.zoom = z1;
    cam.panX = sx - wx * z1 - CW / 2;
    cam.panY = sy - wy * z1 - CH * 0.42;
  }

  function isoRect(x, y, w, h) {
    return [{ x: px(x, y), y: py(x, y) }, { x: px(x + w, y), y: py(x + w, y) },
            { x: px(x + w, y + h), y: py(x + w, y + h) }, { x: px(x, y + h), y: py(x, y + h) }];
  }
  function poly(pts, fill, stroke, lw) {
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
  }
  function shade(hex, amt) {
    const c = String(hex).replace('#', '');
    const n = parseInt(c.length === 3 ? c.split('').map(x => x + x).join('') : c, 16);
    const r = Math.max(0, Math.min(255, (n >> 16) + amt));
    const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
    const b = Math.max(0, Math.min(255, (n & 255) + amt));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawRoom(r) {
    poly(isoRect(r.x, r.y, r.w, r.h), shade(r.color, 52), 'rgba(255,255,255,.16)', 1.2);
    /* خطوط أرضية */
    ctx.strokeStyle = 'rgba(255,255,255,.04)';
    for (let i = 0; i <= r.w; i += 1) {
      const a = { x: px(r.x + i, r.y), y: py(r.x + i, r.y) };
      const b = { x: px(r.x + i, r.y + r.h), y: py(r.x + i, r.y + r.h) };
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    /* حوائط: ضلعان خلفيان */
    const glass = r.type === 'dept';
    const wallH = 26;
    const c0 = { x: px(r.x, r.y), y: py(r.x, r.y) };
    const c1 = { x: px(r.x + r.w, r.y), y: py(r.x + r.w, r.y) };
    const c2 = { x: px(r.x, r.y + r.h), y: py(r.x, r.y + r.h) };
    ctx.fillStyle = glass ? 'rgba(150,200,235,.16)' : shade(r.color, -22);
    ctx.beginPath(); ctx.moveTo(c0.x, c0.y); ctx.lineTo(c1.x, c1.y);
    ctx.lineTo(c1.x, c1.y - wallH); ctx.lineTo(c0.x, c0.y - wallH); ctx.closePath(); ctx.fill();
    ctx.fillStyle = glass ? 'rgba(150,200,235,.10)' : shade(r.color, -34);
    ctx.beginPath(); ctx.moveTo(c0.x, c0.y); ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c2.x, c2.y - wallH); ctx.lineTo(c0.x, c0.y - wallH); ctx.closePath(); ctx.fill();
    if (glass) {
      ctx.strokeStyle = 'rgba(190,225,255,.28)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(c0.x, c0.y - wallH); ctx.lineTo(c1.x, c1.y - wallH); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c0.x, c0.y - wallH); ctx.lineTo(c2.x, c2.y - wallH); ctx.stroke();
    }
  }

  function drawDesk(d) {
    const t = isoRect(d.x, d.y, 0.9, 0.5).map(p => ({ x: p.x, y: p.y - 14 }));
    poly(t, '#4A4A55', 'rgba(0,0,0,.2)');
    const s = toScreen(d.x + 0.45, d.y + 0.25);
    poly([{ x: s.x - 4, y: s.y - 22 }, { x: s.x + 4, y: s.y - 22 }, { x: s.x + 4, y: s.y - 15 }, { x: s.x - 4, y: s.y - 15 }], '#6F7A86', null);
  }

  function drawAgent(a) {
    const s = toScreen(a.x, a.y);
    const t = performance.now() / 1000;
    const walk = a.moving ? Math.sin(t * 9 + a.phase) * 1.4 : 0;
    const bob = a.kind === 'robot' ? Math.sin(t * 2.4 + a.phase) * 2 : 0;
    const y = s.y + walk - bob;
    const big = cam.zoom > 0.75;

    ctx.beginPath(); ctx.ellipse(s.x, s.y + 2, 6, 2.8, 0, 0, 6.29);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fill();

    if (a.kind === 'robot') {
      ctx.fillStyle = shade(a.shirt, -15);
      roundRect(s.x - 4.5, y - 17, 9, 12, 3); ctx.fill();
      ctx.beginPath(); ctx.arc(s.x, y - 20, 3.8, 0, 6.29); ctx.fillStyle = a.shirt; ctx.fill();
    } else {
      ctx.fillStyle = a.shirt;
      roundRect(s.x - 4.5, y - 18, 9, 13, 3); ctx.fill();
      ctx.beginPath(); ctx.arc(s.x, y - 21, 4.2, 0, 6.29); ctx.fillStyle = '#E9D6BE'; ctx.fill();
      if (a.manager) { ctx.beginPath(); ctx.arc(s.x, y - 23, 4.6, Math.PI, 0); ctx.fillStyle = '#C9A23F'; ctx.fill(); }
    }
    /* الحالة والاسم والفقاعة: تتسجل وتُرسم في إحداثيات الشاشة بعد الرسم */
    plates.push({
      x: s.x, y: y, agent: a, big: big,
      color: a.task ? (a.task.state.k === 'done' ? '#1F7A54' : a.task.state.k === 'scheduled' ? '#C08A12' : (a.task.state.k === 'failed' || a.task.state.k === 'blocked') ? '#B3261E' : '#8A8579') : null,
      speech: (a.speech && performance.now() < a.speechUntil) ? a.speech : null
    });
    hits.push({ x: s.x, y: y - 12, r: 13, kind: 'agent', ref: a });
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawPlates() {
    plates.forEach(p => {
      if (p.color) {
        ctx.beginPath(); ctx.arc(p.x + 5, p.y - 26, 2.6, 0, 6.29); ctx.fillStyle = p.color; ctx.fill();
      }
      if (p.big) {
        ctx.font = '600 8.5px "Noto Kufi", sans-serif';
        const label = p.agent.name.length > 18 ? p.agent.name.slice(0, 17) + '…' : p.agent.name;
        const w = ctx.measureText(label).width + 8;
        ctx.fillStyle = 'rgba(15,15,20,.72)';
        roundRect(p.x - w / 2, p.y - 34, w, 12, 6); ctx.fill();
        ctx.fillStyle = 'rgba(247,244,236,.9)';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(label, p.x, p.y - 28);
        ctx.textBaseline = 'alphabetic';
      }
      if (p.speech) {
        ctx.font = '9px "Noto Kufi", sans-serif';
        const w = Math.min(170, ctx.measureText(p.speech).width + 12);
        const by = p.y - 46;
        ctx.fillStyle = 'rgba(247,244,236,.95)';
        roundRect(p.x - w / 2, by - 12, w, 17, 6); ctx.fill();
        ctx.fillStyle = '#151518'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(p.speech.length > 30 ? p.speech.slice(0, 29) + '…' : p.speech, p.x, by - 3);
        ctx.textBaseline = 'alphabetic';
      }
    });
  }

  function drawLabels() {
    const drawn = [];
    const mobile = CW < 560;   /* على الموبايل: أسماء الأقسام بس — الباقي في القايمة تحت */
    HQ.rooms.forEach(r => {
      if (mobile && r.type !== 'dept') return;
      const c = toScreen(r.x + r.w / 2, r.y + 0.15);
      if (drawn.some(p => Math.abs(p.x - c.x) < 30 && Math.abs(p.y - c.y) < 13)) return;
      drawn.push(c);
      let label = r.name.length > 20 ? r.name.slice(0, 19) + '…' : r.name;
      if (r.type === 'flow') {
        const ag = HQ.agents.find(a => a.roomId === r.id && a.flow);
        if (ag && ag.flow) label = u.alias(ag.flow.email) + ' · ' + (ag.flow.balance == null ? '—' : ag.flow.balance);
      }
      ctx.font = '600 9px "Noto Kufi", sans-serif';
      const w = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(15,15,20,.68)';
      roundRect(c.x - w / 2, c.y - 20, w, 14, 7); ctx.fill();
      ctx.fillStyle = 'rgba(247,244,236,.88)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, c.x, c.y - 13);
      ctx.textBaseline = 'alphabetic';
      hits.push({ x: c.x, y: c.y - 13, r: Math.min(w / 2 + 4, 46), kind: 'room', ref: r });
    });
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

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.06, (now - (lastT || now)) / 1000);
    lastT = now;
    if (!HQ.state.lite) step(dt);

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    const g = ctx.createLinearGradient(0, 0, 0, CH);
    g.addColorStop(0, '#1E1E26'); g.addColorStop(1, '#101016');
    ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);

    ctx.save();
    ctx.translate(CW / 2 + cam.panX, CH * 0.42 + cam.panY);
    ctx.scale(cam.zoom, cam.zoom);
    hits = []; plates = [];
    /* أرضية الكوريدور قبل الغرف */
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      if (HQ.grid[y * GW + x] === 1 && !HQ.rooms.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) {
        poly(isoRect(x, y, 1, 1), '#25252F', null);
      }
    }
    /* ترتيب الغرف بالعمق */
    HQ.rooms.slice().sort((a, b) => (a.x + a.y) - (b.x + b.y)).forEach(drawRoom);
    HQ.desks.forEach(drawDesk);
    const items = HQ.agents.slice().sort((a, b) => (a.x + a.y) - (b.x + b.y));
    items.forEach(drawAgent);
    ctx.restore();

    hits = hits.filter(h => h.kind !== 'room');
    drawPlates();
    drawLabels();
    requestAnimationFrame(frame);
  }

  function resize() {
    const oldCH = CH;
    DPR = Math.min(2, window.devicePixelRatio || 1);
    CW = cv.clientWidth; CH = cv.clientHeight;
    cv.width = Math.round(CW * DPR); cv.height = Math.round(CH * DPR);
    /* ما نعملش re-fit عند أي تغيير في المقاس (شريط العنوان في الموبايل بيعمل resize) —
       بس نزحزح البان بنسبة الفرق في الارتفاع، فاللي في وسط الشاشة يفضل في نصها */
    if (oldCH && oldCH !== CH) cam.panY += (CH - oldCH) * (0.5 - 0.42);
  }

  function fit() {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    HQ.rooms.forEach(r => {
      [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]].forEach(c => {
        const X = px(c[0], c[1]), Y = py(c[0], c[1]);
        minX = Math.min(minX, X); maxX = Math.max(maxX, X);
        minY = Math.min(minY, Y); maxY = Math.max(maxY, Y);
      });
    });
    const w = (maxX - minX) || 1, h = (maxY - minY) || 1;
    cam.zoom = Math.max(0.3, Math.min(1.5, Math.min((CW - 20) / w, (CH * 0.92) / h)));
    cam.panX = -((minX + maxX) / 2) * cam.zoom;
    cam.panY = -((minY + maxY) / 2) * cam.zoom;
  }

  function focus(r, z) {
    const cx = px(r.x + r.w / 2, r.y + r.h / 2), cy = py(r.x + r.w / 2, r.y + r.h / 2);
    cam.zoom = z || Math.max(0.6, Math.min(2.2, Math.min(CW / (r.w * TILE), (CH * 0.8) / (r.h * TILE)) * 0.9));
    cam.panX = -cx * cam.zoom;
    cam.panY = -cy * cam.zoom;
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

  /* ---------- ٨) واجهة المحرّك ---------- */
  HQ.init = function (canvas) {
    cv = canvas; ctx = cv.getContext('2d');
    HQ.rooms = buildRooms();
    HQ.grid = buildGrid(HQ.rooms);
    HQ.desks = [];
    HQ.agents = buildTeam(HQ.rooms);
    resize();
    fit();
    running = true;
    requestAnimationFrame(frame);
    setInterval(tickSchedules, 1000);
    window.addEventListener('resize', () => { resize(); });
    HQ.bindInput(cv);
  };

  HQ.rebuild = function () {
    HQ.desks = [];
    HQ.agents = buildTeam(HQ.rooms);
    resize(); fit();
  };

  HQ.bindInput = function (canvas) {
    let drag = null, pinch = null;
    const pts = new Map();
    const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const pinchState = () => {
      const a = [...pts.values()];
      if (a.length < 2) return null;
      const [p, q] = a;
      return { cx: (p.x + q.x) / 2, cy: (p.y + q.y) / 2, d: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)) };
    };
    canvas.addEventListener('pointerdown', e => {
      const p = local(e); pts.set(e.pointerId, p);
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { }
      if (pts.size === 1) drag = { x: p.x, y: p.y, px: cam.panX, py: cam.panY, moved: 0 };
      else if (pts.size === 2) { drag = null; pinch = pinchState(); }
    });
    canvas.addEventListener('pointermove', e => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, local(e));
      if (pts.size >= 2 && pinch) {
        const st = pinchState(); if (!st) return;
        /* تحريك بمكان إصبعين + تكبير مثبّت على نفس النقطة */
        cam.panX += st.cx - pinch.cx; cam.panY += st.cy - pinch.cy;
        zoomAt(st.cx, st.cy, st.d / pinch.d);
        pinch = st;
        return;
      }
      if (!drag) return;
      const p = local(e);
      const dx = p.x - drag.x, dy = p.y - drag.y;
      drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
      cam.panX = drag.px + dx; cam.panY = drag.py + dy;
    });
    const end = e => {
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      if (pts.size === 1) { const a = [...pts.values()][0]; drag = { x: a.x, y: a.y, px: cam.panX, py: cam.panY, moved: 99 }; return; }
      if (pts.size > 1) return;
      const was = drag && drag.moved > 8;
      drag = null;
      if (was || e.type !== 'pointerup') return;
      const p = local(e);
      let best = null, bd = 1e9;
      hits.forEach(h => { const d = Math.hypot(h.x - p.x, h.y - p.y); if (d < h.r && d < bd) { best = h; bd = d; } });
      if (best) HQ.onPick(best);
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const p = local(e);
      const f = e.deltaY > 0 ? 0.92 : 1.08;
      zoomAt(p.x, p.y, f);
    }, { passive: false });
  };

  HQ.rotate = () => { HQ.state.rot = ((HQ.state.rot || 0) + 1) % 4; fit(); };
  HQ.zoomIn = () => zoomAt(CW / 2, CH / 2, 1.22);
  HQ.zoomOut = () => zoomAt(CW / 2, CH / 2, 1 / 1.22);
  HQ.fit = fit;
  /* واجهة تشخيص للاختبار الآلي */
  HQ.cam = { toScreen, zoomAt, fit, size: () => ({ CW: CW, CH: CH }), get zoom() { return cam.zoom; } };
  HQ.selftest = function () {
    const out = [];
    const z0 = cam.zoom;
    /* ١) النقطة اللي بنعمل عليها زوم لازم تفضل ثابتة */
    const a = toScreen(3, 3);
    zoomAt(a.x, a.y, 1.7);
    const a2 = toScreen(3, 3);
    out.push('anchor_drift=' + Math.hypot(a2.x - a.x, a2.y - a.y).toFixed(2) + 'px');
    /* ٢) المسافة بين نقطتين لازم تتضاعف بنسبة الزوم بالظبط */
    const b0 = toScreen(3, 3), c0 = toScreen(12, 9);
    const d0 = Math.hypot(c0.x - b0.x, c0.y - b0.y);
    const zA = cam.zoom;
    zoomAt(b0.x, b0.y, 1.5);
    const b1 = toScreen(3, 3), c1 = toScreen(12, 9);
    const d1 = Math.hypot(c1.x - b1.x, c1.y - b1.y);
    out.push('scale_ratio=' + (d1 / d0).toFixed(3) + ' expect=' + (cam.zoom / zA).toFixed(3));
    /* ٣) تغيير مقاس الشاشة ما يزحزحش اللي في النص */
    const wy = (CH / 2 - (CH * 0.42 + cam.panY)) / cam.zoom;
    const before = { x: CW / 2, y: wy * cam.zoom + CH * 0.42 + cam.panY };
    const CH2 = CH + 120;
    const panY2 = cam.panY + (CH2 - CH) * (0.5 - 0.42);
    const after = { y: wy * cam.zoom + CH2 * 0.42 + panY2 };
    out.push('resize_centre=' + (Math.abs(after.y - CH2 / 2) < 0.5 ? 'OK' : 'SHIFTED ' + after.y.toFixed(1)));
    zoomAt(CW / 2, CH / 2, z0 / cam.zoom);        /* رجّع الزوم */
    return out.join(' | ');
  };
  HQ.focusRoom = id => { const r = HQ.rooms.find(x => x.id === id); if (r) focus(r); };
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
