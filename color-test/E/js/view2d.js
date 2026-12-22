/* ==========================================================================
   view2d.js — طبقة العرض (٢د). معزولة تماماً عن منطق الشركة:
   بتقرا HQ.rooms / HQ.agents / HQ.state وترسم، وبتنده HQ.step وHQ.onPick.
   مفيش أي بيانات أو ربط مهام هنا.
   ========================================================================== */
(function () {
  const HQ = window.HQ = window.HQ || {};
  const GW = HQ.GW, GH = HQ.GH;
  /* ---------- ٦) المحرّك ---------- */
  const TILE = 28;
  let cv, ctx, CW = 0, CH = 0, DPR = 1;
  const cam = { zoom: 1, panX: 0, panY: 0 };
  let hits = [];
  let plates = [];
  let running = false;
  let lastT = 0;

  /* الأسماء المختصرة: نفس دالة core، بدون ما نفترض إن u موجود جوه الملف ده */
  const aliasOf = e => (window.CD && CD.u && CD.u.alias) ? CD.u.alias(e) : String(e || '').split('@')[0];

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
        if (ag && ag.flow) label = aliasOf(ag.flow.email) + ' · ' + (ag.flow.balance == null ? '—' : ag.flow.balance);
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

  function frame(now) {
    if (!running) return;
    try { frameBody(now); } catch (e) { console.warn('view2d frame:', e && e.message); }
    requestAnimationFrame(frame);
  }
  function frameBody(now) {
    const dt = Math.min(0.06, (now - (lastT || now)) / 1000);
    lastT = now;
    if (!HQ.state.lite && HQ.step) HQ.step(dt);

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

  function bindInput(canvas) {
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
  }

  function rotate() { HQ.state.rot = ((HQ.state.rot || 0) + 1) % 4; fit(); }
  function zoomIn() { zoomAt(CW / 2, CH / 2, 1.22); }
  function zoomOut() { zoomAt(CW / 2, CH / 2, 1 / 1.22); }
  const camApi = { toScreen, zoomAt, fit, size: () => ({ CW: CW, CH: CH }), get zoom() { return cam.zoom; } };
  function selftest() {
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
  }
  function focusRoom(id) { const r = HQ.rooms.find(x => x.id === id); if (r) focus(r); }

  /* ---------- تركيب الطبقة ---------- */
  const api = {
    name: '2d',
    init(canvas) {
      cv = canvas; ctx = cv.getContext('2d');
      /* السحب والـpinch بتاع الكاميرا ما يسحبوش الصفحة معاهم على الموبايل */
      cv.style.touchAction = 'none';
      cv.style.webkitUserSelect = 'none';
      cv.style.userSelect = 'none';
      resize(); fit();
      running = true; lastT = 0;
      requestAnimationFrame(frame);
      window.addEventListener('resize', onResize);
      bindInput(cv);
    },
    dispose() { running = false; window.removeEventListener('resize', onResize); },
    rebuild() { resize(); fit(); },
    fit, focus, focusRoom, rotate, zoomIn, zoomOut, selftest,
    cam: camApi,
    get ready() { return running; }
  };
  function onResize() { resize(); }
  window.HQ_VIEWS = window.HQ_VIEWS || {};
  window.HQ_VIEWS['2d'] = api;
})();
