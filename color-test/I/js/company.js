/* ==========================================================================
   company.js — مقر الشركة (نسخة ٢)
   محرّك أيزومتري واحد مبني من الأول، وكل حاجة فيه متولّدة من بيانات النهاردة:
   أقسام = حسابات، مكاتب = مهام، طابق Flow = الحسابات الثمانية، وغرفة اجتماعات
   المدراء بتجتمع كل ساعة بالظبط. مفيش رقم مكتوب بالإيد.
   ========================================================================== */
(function (global) {
  'use strict';
  const CD = global.CD, u = CD.u, S = CD.S;

  const TILE = 34;
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const stage = document.getElementById('stage');

  let CW = 0, CH = 0, DPR = 1;
  const cam = { zoom: 1, panX: 0, panY: 0 };
  const WORLD = { w: 27, h: 20 };

  const ST = {
    done: '#1F7A54', scheduled: '#C08A12', failed: '#B3261E', blocked: '#B3261E',
    pending: '#6F6A60', in_progress: '#C08A12', canceled: '#8A8579'
  };
  const STL = { done: 'تم', scheduled: 'مجدول', failed: 'واقف', blocked: 'واقف', pending: 'مستني', in_progress: 'قيد الإنتاج', canceled: 'ملغي' };

  let zones = [];
  let actors = [];
  let furniture = [];
  let hits = [];
  let desks = [];

  /* ---------- إسقاط ---------- */
  function px(x, y) { return (x - y) * (TILE / 2); }
  function py(x, y) { return (x + y) * (TILE / 4); }
  function toScreen(x, y) {
    return {
      x: px(x, y) * cam.zoom + CW / 2 + cam.panX,
      y: py(x, y) * cam.zoom + CH * 0.44 + cam.panY
    };
  }

  /* ---------- بناء المقر من البيانات ---------- */
  function build() {
    const accounts = (S.matrix && S.matrix.accounts) || [];
    const flow = (S.flow && S.flow.accounts) || [];
    zones = []; actors = []; furniture = []; desks = [];

    /* غرفة الاجتماعات */
    zones.push({ id: 'meet', label: 'اجتماعات المدراء', type: 'meet', x: 1, y: 1, w: 8, h: 4.2, color: '#2A2A34' });
    /* طابق Flow */
    zones.push({ id: 'flow', label: 'طابق Flow', type: 'flow', x: 11, y: 1, w: 8, h: 4.2, color: '#20303F' });
    /* الموارد البشرية */
    zones.push({ id: 'hr', label: 'الموارد البشرية', type: 'hr', x: 21, y: 1, w: 5.6, h: 2.8, color: '#33302A' });
    /* النشر */
    zones.push({ id: 'pub', label: 'مكتب النشر', type: 'pub', x: 21, y: 4.4, w: 5.6, h: 2.8, color: '#3A2E28' });
    /* الاستراحة */
    zones.push({ id: 'rest', label: 'الاستراحة', type: 'rest', x: 21, y: 7.8, w: 5.6, h: 3.4, color: '#26332B' });

    /* الأقسام: قسم لكل حساب، ٤ في العمود الشمال و٤ في اليمين */
    const perCol = 4;
    accounts.slice(0, 8).forEach((a, i) => {
      const col = i < perCol ? 0 : 1;
      const row = i % perCol;
      const x = col === 0 ? 1 : 11;
      const y = 5.8 + row * 3.1;
      const z = { id: 'dep-' + a.id, label: a.name, type: 'dep', x, y, w: 8, h: 2.9, color: '#2B2B36', account: a };
      zones.push(z);
    });

    /* كراسي المدراء في غرفة الاجتماعات */
    const meet = zones.find(z => z.id === 'meet');
    const seats = [];
    for (let i = 0; i < 8; i++) {
      const ang = (Math.PI * 2 / 8) * i;
      seats.push({ x: meet.x + 4 + Math.cos(ang) * 1.7, y: meet.y + 2.2 + Math.sin(ang) * 1.1 });
    }
    meet.seats = seats;
    furniture.push({ kind: 'bigtable', x: meet.x + 4, y: meet.y + 2.2, zone: meet });

    /* طابق Flow: مكتب لكل حساب */
    flow.slice(0, 8).forEach((acc, i) => {
      const ox = 11.9 + (i % 4) * 1.85;
      const oy = 1.8 + Math.floor(i / 4) * 1.95;
      const f = { kind: 'flowdesk', x: ox, y: oy, acc, zone: zones.find(z => z.id === 'flow') };
      furniture.push(f);
      actors.push(mkActor({
        x: ox, y: oy + 0.9, kind: 'human', shirt: '#8FB3D9', role: 'محاسب أرصدة',
        label: u.alias(acc.email), zone: 'flow', seat: { x: ox, y: oy + 0.9 }, data: { flow: acc }
      }));
    });

    /* أقسام المحتوى */
    accounts.slice(0, 8).forEach((a, i) => {
      const z = zones.find(z => z.id === 'dep-' + a.id);
      if (!z) return;
      const tasks = (a.tasks || []).slice(0, 5);
      /* مدير القسم */
      const mgr = mkActor({
        x: z.x + 1, y: z.y + 0.9, kind: 'human', shirt: '#C9A23F', role: 'مدير القسم',
        label: 'مدير ' + a.name, zone: z.id, seat: { x: z.x + 1, y: z.y + 0.9 }, data: { account: a }, manager: true
      });
      actors.push(mgr);
      /* مستشارين AI */
      [['ChatGPT', '#10A37F'], ['Claude', '#C08457'], ['Gemini', '#4A7DE0']].forEach((c, k) => {
        actors.push(mkActor({
          x: z.x + 0.7 + k * 0.55, y: z.y + 2.1, kind: 'robot', shirt: c[1], role: 'مستشار',
          label: c[0], zone: z.id, seat: { x: z.x + 0.7 + k * 0.55, y: z.y + 2.1 }, data: { account: a }, hover: true
        }));
      });
      /* مكتب لكل مهمة */
      tasks.forEach((t, j) => {
        const dx = z.x + 2.4 + j * 1.1;
        const dy = z.y + 1.4;
        const st = CD.realState(t);
        const d = { kind: 'desk', x: dx, y: dy, task: t, account: a, status: st.k, zone: z.id };
        desks.push(d); furniture.push(d);
        actors.push(mkActor({
          x: dx, y: dy + 0.55, kind: 'human', shirt: '#E4DED0', role: 'منفّذ محتوى',
          label: t.title, zone: z.id, seat: { x: dx, y: dy + 0.55 }, data: { task: t, account: a, status: st.k }
        }));
      });
    });

    /* HR + النشر + الاستراحة */
    const hr = zones.find(z => z.id === 'hr');
    actors.push(mkActor({ x: hr.x + 2, y: hr.y + 1.6, kind: 'human', shirt: '#9BD1B4', role: 'موارد بشرية', label: 'HR', zone: 'hr', seat: { x: hr.x + 2, y: hr.y + 1.6 }, data: {} }));
    const pub = zones.find(z => z.id === 'pub');
    furniture.push({ kind: 'pubdesk', x: pub.x + 2.6, y: pub.y + 1.5, zone: pub });
    actors.push(mkActor({ x: pub.x + 2.6, y: pub.y + 2.2, kind: 'human', shirt: '#D9A9A0', role: 'مسؤول النشر', label: 'النشر', zone: 'pub', seat: { x: pub.x + 2.6, y: pub.y + 2.2 }, data: {} }));
    const rest = zones.find(z => z.id === 'rest');
    furniture.push({ kind: 'couch', x: rest.x + 1.6, y: rest.y + 1.6, zone: rest });
    furniture.push({ kind: 'plant', x: rest.x + 4.6, y: rest.y + 1.2, zone: rest });
    furniture.push({ kind: 'plant', x: rest.x + 5, y: rest.y + 3.4, zone: rest });
    /* قهوة */
    actors.push(mkActor({ x: rest.x + 3.4, y: rest.y + 3.2, kind: 'human', shirt: '#BFC7D1', role: 'استراحة', label: 'موظف في استراحة', zone: 'rest', seat: { x: rest.x + 3.4, y: rest.y + 3.2 }, data: {}, wander: true }));

    /* مبعوث بين الأقسام ومكتب النشر — الحركة اللي بتوضّح إن الشغل ماشي */
    actors.push(mkActor({ x: pub.x + 2.6, y: pub.y + 3, kind: 'human', shirt: '#C9A23F', role: 'منسّق التسليم', label: 'منسّق التسليم', zone: 'pub', seat: { x: pub.x + 2.6, y: pub.y + 3 }, data: {}, courier: true }));

    actors.forEach(a => { a.x = a.seat.x; a.y = a.seat.y; a.tx = a.seat.x; a.ty = a.seat.y; });
  }

  function mkActor(o) {
    return Object.assign({
      kind: 'human', shirt: '#E4DED0', role: '', label: '', zone: '', seat: null,
      x: 0, y: 0, tx: 0, ty: 0, speed: 1.5 + Math.random() * 0.6,
      next: 0, phase: Math.random() * 6.28, bob: Math.random() * 2
    }, o);
  }

  /* ---------- الرسم ---------- */
  function poly(pts, fill, stroke) {
    ctx.beginPath();
    pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1; ctx.stroke(); }
  }

  function isoRect(x, y, w, h) {
    return [ { x: px(x, y), y: py(x, y) }, { x: px(x + w, y), y: py(x + w, y) },
             { x: px(x + w, y + h), y: py(x + w, y + h) }, { x: px(x, y + h), y: py(x, y + h) } ];
  }

  function box(x, y, w, d, hgt, top, left, right) {
    const t = isoRect(x, y, w, d).map(p => ({ x: p.x, y: p.y - hgt }));
    const b = isoRect(x, y, w, d);
    poly([b[1], b[2], t[2], t[1]], right || shade(left || top, -18), null);
    poly([b[2], b[3], t[3], t[2]], left || top, null);
    poly(t, top, 'rgba(0,0,0,.12)');
    return t;
  }

  function shade(hex, amt) {
    const c = String(hex).replace('#', '');
    const n = parseInt(c.length === 3 ? c.split('').map(x => x + x).join('') : c, 16);
    let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
    r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  }

  function drawFloor() {
    /* أرضية عامة */
    poly(isoRect(-0.6, -0.6, WORLD.w + 1.2, WORLD.h + 1.2), '#16161C', null);
    zones.forEach(z => {
      poly(isoRect(z.x, z.y, z.w, z.h), shade(z.color, 26), 'rgba(255,255,255,.07)');
      /* خطوط الأرضية */
      ctx.strokeStyle = 'rgba(255,255,255,.035)';
      for (let i = 0; i <= z.w; i++) {
        const a = { x: px(z.x + i, z.y), y: py(z.x + i, z.y) };
        const b = { x: px(z.x + i, z.y + z.h), y: py(z.x + i, z.y + z.h) };
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (let j = 0; j <= z.h; j++) {
        const a = { x: px(z.x, z.y + j), y: py(z.x, z.y + j) };
        const b = { x: px(z.x + z.w, z.y + j), y: py(z.x + z.w, z.y + j) };
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    });
  }

  function drawFurniture(f) {
    if (f.kind === 'desk') {
      const col = ST[f.status] || ST.pending;
      box(f.x, f.y, 0.9, 0.55, 22, '#4A4A55', '#3C3C46');
      /* شاشة */
      box(f.x + 0.15, f.y + 0.08, 0.55, 0.12, 34, col, shade(col, -30));
      /* مؤشر حالة */
      const c = toScreen(f.x + 0.45, f.y + 0.9);
      ctx.beginPath(); ctx.arc(c.x, c.y, 3.4, 0, 6.29); ctx.fillStyle = col; ctx.fill();
      hits.push({ x: c.x, y: c.y - 10, r: 16, kind: 'desk', ref: f });
    } else if (f.kind === 'flowdesk') {
      box(f.x, f.y, 0.85, 0.5, 20, '#4A4A55', '#3C3C46');
      const col = f.acc.stale ? '#B3261E' : '#1F7A54';
      box(f.x + 0.2, f.y + 0.08, 0.45, 0.1, 32, col, shade(col, -30));
      const c = toScreen(f.x + 0.4, f.y + 0.85);
      hits.push({ x: c.x, y: c.y - 8, r: 16, kind: 'flowdesk', ref: f });
    } else if (f.kind === 'bigtable') {
      box(f.x - 1.1, f.y - 0.7, 2.2, 1.4, 18, '#5A4632', '#463523');
      /* كراسي */
      (f.zone.seats || []).forEach(s => {
        box(s.x - 0.16, s.y - 0.16, 0.32, 0.32, 12, '#3E3E48', '#32323A');
      });
    } else if (f.kind === 'pubdesk') {
      box(f.x - 0.5, f.y - 0.35, 1, 0.7, 20, '#4A4A55', '#3C3C46');
      const c = toScreen(f.x, f.y + 0.5);
      hits.push({ x: c.x, y: c.y - 8, r: 18, kind: 'pubdesk', ref: f });
    } else if (f.kind === 'couch') {
      box(f.x, f.y, 1.3, 0.6, 14, '#3C4A40', '#324038');
    } else if (f.kind === 'plant') {
      const c = toScreen(f.x, f.y);
      ctx.beginPath(); ctx.ellipse(c.x, c.y, 7, 4, 0, 0, 6.29); ctx.fillStyle = '#2F4034'; ctx.fill();
      ctx.beginPath(); ctx.arc(c.x, c.y - 10, 7, 0, 6.29); ctx.fillStyle = '#3C5B45'; ctx.fill();
    }
  }

  function drawActor(a) {
    const s = toScreen(a.x, a.y);
    const t = performance.now() / 1000;
    const walk = a.moving ? Math.sin(t * 9 + a.phase) * 1.6 : 0;
    const bob = a.kind === 'robot' ? Math.sin(t * 2.2 + a.bob) * 2.5 : 0;
    const y = s.y + walk - bob;

    /* ظل */
    ctx.beginPath(); ctx.ellipse(s.x, s.y + 4, 9, 4.2, 0, 0, 6.29);
    ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.fill();

    if (a.kind === 'robot') {
      ctx.fillStyle = shade(a.shirt, -12);
      roundRect(s.x - 7, y - 27, 14, 19, 5); ctx.fill();
      ctx.beginPath(); ctx.arc(s.x, y - 32, 6, 0, 6.29); ctx.fillStyle = a.shirt; ctx.fill();
      /* لمبة */
      ctx.beginPath(); ctx.arc(s.x, y - 39, 2, 0, 6.29); ctx.fillStyle = '#F7F4EC'; ctx.fill();
      /* هالة */
      ctx.beginPath(); ctx.arc(s.x, y - 21, 14, 0, 6.29);
      ctx.strokeStyle = 'rgba(255,255,255,.10)'; ctx.lineWidth = 1; ctx.stroke();
    } else {
      /* جسم */
      ctx.fillStyle = a.shirt;
      roundRect(s.x - 6.5, y - 27, 13, 19, 5); ctx.fill();
      /* رأس */
      ctx.beginPath(); ctx.arc(s.x, y - 32, 6, 0, 6.29);
      ctx.fillStyle = '#E9D6BE'; ctx.fill();
      /* قبعة المدير */
      if (a.manager) { ctx.beginPath(); ctx.arc(s.x, y - 34, 6.4, Math.PI, 0); ctx.fillStyle = '#C9A23F'; ctx.fill(); }
    }
    /* اسم صغير */
    if (cam.zoom > 0.8 && a.role === 'مدير القسم') {
      ctx.font = '9px "Noto Kufi", sans-serif';
      ctx.fillStyle = 'rgba(247,244,236,.85)';
      ctx.textAlign = 'center';
      ctx.fillText(a.label.slice(0, 16), s.x, y - 42);
    }
    hits.push({ x: s.x, y: y - 16, r: 16, kind: 'actor', ref: a });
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

  function drawLabels() {
    zones.forEach(z => {
      const c = toScreen(z.x + z.w / 2, z.y + 0.12);
      ctx.font = '600 10px "Noto Kufi", sans-serif';
      const txt = z.label.slice(0, 22);
      const w = ctx.measureText(txt).width + 12;
      ctx.fillStyle = 'rgba(20,20,26,.72)';
      roundRect(c.x - w / 2, c.y - 26, w, 16, 8); ctx.fill();
      ctx.fillStyle = 'rgba(247,244,236,.9)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, c.x, c.y - 18);
      ctx.textBaseline = 'alphabetic';
      hits.push({ x: c.x, y: c.y - 18, r: Math.min(w / 2, 40), kind: 'zone', ref: z });
    });
  }

  /* ---------- الحركة ---------- */
  function meetingTime() {
    const m = new Date().getMinutes();
    return m < 10;
  }

  function step(dt) {
    const meet = zones.find(z => z.id === 'meet');
    const meeting = meetingTime();
    actors.forEach(a => {
      /* المدراء: اجتماع كل ساعة */
      if (a.manager && meet) {
        const idx = actors.filter(x => x.manager).indexOf(a);
        const seat = meet.seats[idx % meet.seats.length];
        if (meeting && (Math.abs(a.tx - seat.x) > 0.05 || Math.abs(a.ty - seat.y) > 0.05)) {
          a.tx = seat.x; a.ty = seat.y; a.inMeeting = true;
        } else if (!meeting && a.inMeeting) {
          a.tx = a.seat.x; a.ty = a.seat.y; a.inMeeting = false;
        }
      }
      /* المبعوث: بيلف بين الأقسام ومكتب النشر */
      if (a.courier) {
        a.next -= dt;
        if (a.next <= 0) {
          const pub = zones.find(z => z.id === 'pub');
          if (Math.random() < 0.5 && desks.length) {
            const d = desks[Math.floor(Math.random() * desks.length)];
            a.tx = d.x; a.ty = d.y + 0.9;
          } else {
            a.tx = pub.x + 2.6; a.ty = pub.y + 2.6;
          }
          a.next = 6 + Math.random() * 8;
        }
      }
      /* حركة حرة بسيطة للباقي */
      if (a.wander) {
        a.next -= dt;
        if (a.next <= 0) {
          const z = zones.find(x => x.id === a.zone);
          if (z) { a.tx = z.x + 0.6 + Math.random() * (z.w - 1.2); a.ty = z.y + 0.6 + Math.random() * (z.h - 1.2); }
          a.next = 5 + Math.random() * 7;
        }
      }

      const dx = a.tx - a.x, dy = a.ty - a.y;
      const dist = Math.hypot(dx, dy);
      a.moving = dist > 0.04;
      if (a.moving) {
        const stepLen = Math.min(dist, a.speed * dt);
        a.x += dx / dist * stepLen;
        a.y += dy / dist * stepLen;
      }
    });
  }

  /* ---------- الرسم الكامل ---------- */
  function frame(now) {
    const dt = Math.min(0.05, (now - (frame.last || now)) / 1000);
    frame.last = now;
    step(dt);

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, CW, CH);
    const g = ctx.createLinearGradient(0, 0, 0, CH);
    g.addColorStop(0, '#1E1E26'); g.addColorStop(1, '#101016');
    ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH);

    ctx.save();
    ctx.translate(CW / 2 + cam.panX, CH * 0.44 + cam.panY);
    ctx.scale(cam.zoom, cam.zoom);

    hits = [];
    drawFloor();

    /* ترتيب العمق */
    const items = [];
    furniture.forEach(f => items.push({ d: f.x + f.y, fn: () => drawFurniture(f) }));
    actors.forEach(a => items.push({ d: a.x + a.y + 0.2, fn: () => drawActor(a) }));
    items.sort((a, b) => a.d - b.d);
    items.forEach(i => i.fn());

    ctx.restore();

    /* التسميات في إحداثيات الشاشة عشان تفضل مقروءة */
    hits = hits.filter(h => h.kind !== 'zone');
    drawLabelsScreen();
    requestAnimationFrame(frame);
  }

  function drawLabelsScreen() {
    zones.forEach((z, i) => {
      const c = toScreen(z.x + z.w / 2, z.y + 0.12);
      const off = (i % 2) ? 10 : 0;
      ctx.font = '600 9.5px "Noto Kufi", sans-serif';
      const txt = z.label.slice(0, 17);
      const w = ctx.measureText(txt).width + 12;
      ctx.fillStyle = 'rgba(20,20,26,.74)';
      roundRect(c.x - w / 2, c.y - 24 - off, w, 16, 8); ctx.fill();
      ctx.fillStyle = 'rgba(247,244,236,.92)';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, c.x, c.y - 16 - off);
      ctx.textBaseline = 'alphabetic';
      hits.push({ x: c.x, y: c.y - 16 - off, r: Math.min(w / 2, 44), kind: 'zone', ref: z });
    });
  }

  /* ---------- كاميرا ---------- */
  function fit() {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    zones.forEach(z => {
      [ [z.x, z.y], [z.x + z.w, z.y], [z.x, z.y + z.h], [z.x + z.w, z.y + z.h] ].forEach(c => {
        const X = px(c[0], c[1]), Y = py(c[0], c[1]);
        minX = Math.min(minX, X); maxX = Math.max(maxX, X);
        minY = Math.min(minY, Y); maxY = Math.max(maxY, Y);
      });
    });
    const w = (maxX - minX) || 1, h = (maxY - minY) || 1;
    cam.zoom = Math.max(0.45, Math.min(1.4, Math.min((CW - 16) / w, (CH * 0.9) / h)));
    cam.panX = -((minX + maxX) / 2) * cam.zoom;
    cam.panY = -((minY + maxY) / 2) * cam.zoom;
  }

  function focus(z, zoom) {
    const cx = px(z.x + z.w / 2, z.y + z.h / 2);
    const cy = py(z.x + z.w / 2, z.y + z.h / 2);
    cam.zoom = zoom || Math.min(CW / (z.w * TILE), (CH * 0.8) / (z.h * TILE)) * 0.8;
    cam.panX = -cx * cam.zoom;
    cam.panY = -cy * cam.zoom;
  }

  /* ---------- تفاعل ---------- */
  let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, px: cam.panX, py: cam.panY, moved: 0 }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
    cam.panX = drag.px + dx; cam.panY = drag.py + dy;
  });
  cv.addEventListener('pointerup', e => {
    const wasDrag = drag && drag.moved > 8;
    drag = null;
    if (wasDrag) return;
    const rect = cv.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    let best = null, bestD = 1e9;
    hits.forEach(h => {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < h.r && d < bestD) { best = h; bestD = d; }
    });
    if (best) openSheet(best);
  });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    cam.zoom = Math.max(0.35, Math.min(3.2, cam.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
  }, { passive: false });

  document.getElementById('zin').addEventListener('click', () => { cam.zoom = Math.min(3.2, cam.zoom * 1.2); });
  document.getElementById('zout').addEventListener('click', () => { cam.zoom = Math.max(0.35, cam.zoom / 1.2); });
  document.getElementById('zfit').addEventListener('click', fit);

  /* ---------- شيت ---------- */
  function pill(k) { return '<span class="pill ' + k + '">' + (STL[k] || '—') + '</span>'; }

  function openSheet(hit) {
    const host = document.getElementById('sheetHost');
    const title = document.getElementById('shTitle');
    const body = document.getElementById('shBody');
    const z = hit.ref;
    if (hit.kind === 'desk') {
      const t = z.task, st = z.status;
      title.textContent = t.title;
      body.innerHTML = '<div class="row"><span class="dot" style="background:' + (ST[st] || '#888') + '"></span>' +
        '<span class="tx"><b>' + u.esc(z.account.name) + '</b><small>' + u.esc(z.account.platform) + '</small></span>' + pill(st) + '</div>' +
        '<div class="row"><span class="tx"><b>التفاصيل</b><small>' + u.esc(CD.realState(t).sub) + '</small></span></div>' +
        (t.url ? '<div class="row"><a href="' + u.esc(u.safeUrl(t.url)) + '" target="_blank" rel="noopener">افتح المحتوى ↗</a></div>' : '') +
        '<p style="font-size:10.5px;color:#6F6A60;margin-top:8px">المكتب ده مربوط بالمهمة نفسها اللي في صفحة المهام — أي تعديل هناك بيظهر هنا فورًا.</p>';
    } else if (hit.kind === 'flowdesk') {
      const a = z.acc;
      title.textContent = u.alias(a.email);
      body.innerHTML = '<div class="row"><span class="dot" style="background:' + (a.stale ? '#B3261E' : '#1F7A54') + '"></span>' +
        '<span class="tx"><b>' + (a.balance == null ? '—' : u.ar(a.balance)) + ' كريدت</b><small>آخر قراءة ' + u.hm(a.reading_at) + ' · ' + u.age(a.reading_at) + '</small></span></div>' +
        '<p style="font-size:10.5px;color:#6F6A60">الحساب ده من طابق Flow — الأرقام من صفحة الأرصدة مباشرة.</p>';
    } else if (hit.kind === 'pubdesk') {
      const st = CD.dayStats();
      title.textContent = 'مكتب النشر';
      body.innerHTML = '<div class="row"><span class="tx"><b>' + u.ar(st.done) + ' نزل النهاردة</b><small>من ' + u.ar(st.activeN) + ' بند</small></span></div>' +
        '<div class="row"><span class="tx"><b>المجدول</b><small>' + u.ar(st.sch) + ' بند مستني ميعاده</small></span></div>' +
        '<div class="row"><span class="tx"><b>الواقف</b><small>' + u.ar(st.bad) + ' بند محتاج تدخّل</small></span></div>';
    } else if (hit.kind === 'actor') {
      const a = z;
      title.textContent = a.label || a.role;
      if (a.data && a.data.task) {
        const t = a.data.task;
        body.innerHTML = '<div class="row"><span class="dot" style="background:' + (ST[a.data.status] || '#888') + '"></span>' +
          '<span class="tx"><b>' + u.esc(t.title) + '</b><small>' + u.esc(a.data.account.name) + ' · ' + a.role + '</small></span>' + pill(a.data.status) + '</div>' +
          '<div class="row"><span class="tx"><b>اللي عليه دلوقتي</b><small>' + u.esc(CD.realState(t).sub) + '</small></span></div>';
      } else if (a.data && a.data.flow) {
        const f = a.data.flow;
        body.innerHTML = '<div class="row"><span class="tx"><b>' + u.alias(f.email) + '</b><small>' + a.role + '</small></span></div>' +
          '<div class="row"><span class="tx"><b>' + (f.balance == null ? '—' : u.ar(f.balance)) + ' كريدت</b><small>آخر قراءة ' + u.age(f.reading_at) + '</small></span></div>';
      } else if (a.data && a.data.account) {
        const acc = a.data.account, tasks = acc.tasks || [];
        body.innerHTML = '<div class="row"><span class="tx"><b>' + u.esc(acc.name) + '</b><small>' + u.esc(acc.platform) + ' · ' + u.ar(tasks.length) + ' مهمة</small></span></div>' +
          tasks.map(t => { const s = CD.realState(t).k; return '<div class="row"><span class="dot" style="background:' + (ST[s] || '#888') + '"></span><span class="tx"><b>' + u.esc(t.title) + '</b><small>' + u.esc(CD.realState(t).sub) + '</small></span>' + pill(s) + '</div>'; }).join('');
      } else {
        body.innerHTML = '<div class="row"><span class="tx"><b>' + u.esc(a.role) + '</b><small>موظف في المقر</small></span></div>';
      }
    } else {
      const zz = z;
      const dept = zz.account;
      title.textContent = zz.label;
      if (dept) {
        const tasks = dept.tasks || [];
        body.innerHTML = tasks.map(t => { const s = CD.realState(t).k; return '<div class="row"><span class="dot" style="background:' + (ST[s] || '#888') + '"></span><span class="tx"><b>' + u.esc(t.title) + '</b><small>' + u.esc(CD.realState(t).sub) + '</small></span>' + pill(s) + '</div>'; }).join('') ||
          '<div class="row"><span class="tx"><b>مفيش مهام مسجلة</b></span></div>';
      } else if (zz.type === 'flow') {
        body.innerHTML = ((S.flow && S.flow.accounts) || []).map(a => '<div class="row"><span class="dot" style="background:' + (a.stale ? '#B3261E' : '#1F7A54') + '"></span><span class="tx"><b>' + u.esc(u.alias(a.email)) + '</b><small>آخر قراءة ' + u.age(a.reading_at) + '</small></span><span class="pill">' + (a.balance == null ? '—' : u.ar(a.balance)) + '</span></div>').join('');
      } else if (zz.type === 'meet') {
        body.innerHTML = '<div class="row"><span class="tx"><b>اجتماع المدراء</b><small>' + (meetingTime() ? 'شغّال دلوقتي — المدراء في الغرفة' : 'بيبدأ أول ١٠ دقايق من كل ساعة') + '</small></span></div>' +
          ((S.matrix && S.matrix.accounts) || []).slice(0, 8).map(a => {
            const tasks = a.tasks || [];
            const d = tasks.filter(t => CD.realState(t).k === 'done').length;
            return '<div class="row"><span class="tx"><b>' + u.esc(a.name) + '</b><small>' + u.ar(d) + ' من ' + u.ar(tasks.length) + ' خلص</small></span></div>';
          }).join('');
      } else {
        body.innerHTML = '<div class="row"><span class="tx"><b>' + u.esc(zz.label) + '</b></span></div>';
      }
    }
    host.classList.add('on');
  }
  document.getElementById('sheetHost').addEventListener('click', e => {
    if (e.target.closest('[data-close]')) document.getElementById('sheetHost').classList.remove('on');
  });

  /* ---------- الهيدر والأزرار ---------- */
  function paintKpis() {
    const st = CD.dayStats();
    const f = S.flow || {};
    const k = document.querySelectorAll('#kpis .kpi');
    const vals = [u.ar(st.activeN), u.ar(st.done), u.ar(st.bad), u.ar(st.sch), u.ar(f.total)];
    k.forEach((el, i) => { el.querySelector('b').textContent = vals[i]; });
    const sub = document.getElementById('hsub');
    if (sub) sub.textContent = 'شركة محمد فايز للمحتوى · ' + u.ar((S.matrix && S.matrix.accounts ? S.matrix.accounts.length : 0)) + ' قسم · ' + u.ar(actors.length) + ' موظف · ' + (meetingTime() ? 'اجتماع مدراء شغّال' : 'الشغل ماشي');
  }

  function paintZones() {    const box = document.getElementById('zones');
    box.innerHTML = '<button data-z="all" class="on" type="button">المقر كله</button>' +
      zones.map(z => '<button data-z="' + z.id + '" type="button">' + u.esc(z.label) + '</button>').join('');
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-z]'); if (!b) return;
      box.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
      const id = b.getAttribute('data-z');
      if (id === 'all') fit();
      else { const z = zones.find(x => x.id === id); if (z) focus(z); }
    });
  }

  /* ---------- نبض الشركة (تحت المسرح) ---------- */
  function paintPulse() {
    const st = CD.dayStats();
    const f = S.flow || {};
    const accounts = (S.matrix && S.matrix.accounts) || [];

    const chain = document.getElementById('chain');
    if (chain) chain.innerHTML =
      '<div class="nd"><b>' + u.ar(f.rows_total || 0) + '</b><span>حساب Flow</span><em>' + u.ar(f.total) + ' كريدت</em></div>' +
      '<div class="nd"><b>' + u.ar(st.pending || 0) + '</b><span>مستني تحرير</span><em>' + u.ar(st.bad) + ' واقف</em></div>' +
      '<div class="nd"><b>' + u.ar(st.done) + '</b><span>نزل النهاردة</span><em>' + u.ar(st.sch) + ' مجدول</em></div>';

    const deps = document.getElementById('deps');
    if (deps) deps.innerHTML = accounts.map(a => {
      const tasks = a.tasks || [];
      const d = tasks.filter(t => CD.realState(t).k === 'done').length;
      const p = tasks.length ? Math.round(d / tasks.length * 100) : 0;
      return '<div class="dep"><span class="tx"><b>' + u.esc(a.name) + '</b><small>' + u.esc(a.platform) + ' · ' + u.ar(d) + ' من ' + u.ar(tasks.length) + '</small></span><span class="pg"><i style="width:' + p + '%"></i></span></div>';
    }).join('');

    const ds = document.getElementById('depSub');
    if (ds) ds.textContent = u.ar(accounts.length) + ' قسم · ' + u.ar(actors.length) + ' موظف ومستشار';

    const ms = document.getElementById('meetSub');
    const meeting = meetingTime();
    if (ms) ms.textContent = meeting ? 'شغّال دلوقتي في غرفة الاجتماعات' : 'بيبدأ أول ١٠ دقايق من كل ساعة';

    const mc = document.getElementById('meetCard');
    if (mc) mc.innerHTML = accounts.slice(0, 8).map(a => {
      const tasks = a.tasks || [];
      const d = tasks.filter(t => CD.realState(t).k === 'done').length;
      const bad = tasks.filter(t => ['failed', 'blocked'].indexOf(CD.realState(t).k) >= 0).length;
      return '<div class="mgr"><span class="dot" style="background:' + (bad ? '#B3261E' : d === tasks.length && tasks.length ? '#1F7A54' : '#C9A23F') + '"></span>' +
        '<span class="tx"><b>' + u.esc(a.name) + '</b><small>' + u.ar(d) + ' من ' + u.ar(tasks.length) + (bad ? ' · ' + u.ar(bad) + ' واقف' : '') + '</small></span></div>';
    }).join('') || '<div class="mgr"><span class="tx"><b>مفيش أقسام محمّلة</b></span></div>';
  }

  /* ---------- تشغيل ---------- */
  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    CW = stage.clientWidth; CH = stage.clientHeight;
    cv.width = Math.round(CW * DPR); cv.height = Math.round(CH * DPR);
    cv.style.width = CW + 'px'; cv.style.height = CH + 'px';
  }

  async function boot() {
    document.getElementById('btnApp').addEventListener('click', () => { location.href = './index.html#/home'; });
    resize();
    window.addEventListener('resize', () => { resize(); fit(); });
    try { await CD.loadAll({ force: true }); } catch (e) { }
    build();
    paintKpis();
    paintZones();
    paintPulse();
    fit();
    document.getElementById('loading').style.display = 'none';
    requestAnimationFrame(frame);
    setInterval(() => { paintKpis(); paintPulse(); }, 60000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
