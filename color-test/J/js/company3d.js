/* مقر الشركة — عرض ثلاثي الأبعاد (three.js)
   بيقرا نفس بيانات company-core (الغرف + الموظفين) ويرسمها مشهد حقيقي:
   إضاءة وظلال، خامات، مكاتب بتفاصيل، وكاميرا بتلف وتزوّم. */
import * as THREE from '../vendor/three.module.min.js';

const G = {
  ready: false, renderer: null, scene: null, camera: null, cv: null,
  labelLayer: null, labels: new Map(), avatars: new Map(), pick: [],
  cam: { yaw: Math.PI * 0.25, pitch: 0.60, dist: 46, tx: 0, tz: 0, tdist: 46 },
  mobile: false, lite: false, clock: null, prev: new Map(), t: 0
};

const MAT = {};
function mat(name, opts) {
  if (!MAT[name]) MAT[name] = new THREE.MeshStandardMaterial(opts);
  return MAT[name];
}
const GEO = {};
function box(w, h, d) {
  const k = 'b' + w + '_' + h + '_' + d;
  if (!GEO[k]) GEO[k] = new THREE.BoxGeometry(w, h, d);
  return GEO[k];
}
function mesh(geo, material, cast, receive) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast !== false;
  m.receiveShadow = receive !== false;
  return m;
}

/* ---------- خامات ---------- */
function materials() {
  mat('floorA', { color: '#2A2B33', roughness: 0.92, metalness: 0.02 });
  mat('ground', { color: '#14151A', roughness: 1, metalness: 0 });
  mat('wall', { color: '#4B4F5C', roughness: 0.82, metalness: 0.06 });
  mat('wallDark', { color: '#2B2E37', roughness: 0.75, metalness: 0.15 });
  mat('glass', { color: '#9FC4D8', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.22 });
  mat('desk', { color: '#6B4A2F', roughness: 0.6, metalness: 0.05 });
  mat('deskTop', { color: '#8A6440', roughness: 0.5, metalness: 0.04 });
  mat('metal', { color: '#4A4E58', roughness: 0.4, metalness: 0.7 });
  mat('screen', { color: '#0B1018', roughness: 0.25, metalness: 0.2, emissive: '#16324A', emissiveIntensity: 0.9 });
  mat('chair', { color: '#2C2F38', roughness: 0.75 });
  mat('wood', { color: '#7A5636', roughness: 0.65 });
  mat('plant', { color: '#2F6B45', roughness: 0.9 });
  mat('pot', { color: '#4A3B32', roughness: 0.9 });
  mat('sofa', { color: '#3B4A63', roughness: 0.95 });
  mat('paper', { color: '#E8E2D2', roughness: 0.9 });
  mat('red', { color: '#8C2F2A', roughness: 0.7, emissive: '#5A1612', emissiveIntensity: 0.4 });
  mat('warm', { color: '#C9A23F', roughness: 0.5, metalness: 0.4 });
}

/* ---------- قطع الأثاث ---------- */
function deskUnit(w, d, opts) {
  const g = new THREE.Group();
  const top = mesh(box(w, 0.07, d), MAT.deskTop);
  top.position.y = 0.62; g.add(top);
  const legX = w / 2 - 0.08, legZ = d / 2 - 0.08;
  [[-legX, -legZ], [legX, -legZ], [-legX, legZ], [legX, legZ]].forEach(p => {
    const l = mesh(box(0.06, 0.6, 0.06), MAT.metal);
    l.position.set(p[0], 0.3, p[1]); g.add(l);
  });
  if (opts !== false) {
    const n = opts && opts.screens ? opts.screens : 1;
    for (let i = 0; i < n; i++) {
      const mon = mesh(box(0.5, 0.32, 0.04), MAT.screen);
      mon.position.set(n === 1 ? 0 : (i ? 0.32 : -0.32), 0.86, -d / 2 + 0.16);
      mon.rotation.x = -0.08; g.add(mon);
      const stand = mesh(box(0.06, 0.16, 0.06), MAT.metal);
      stand.position.set(mon.position.x, 0.7, mon.position.z); g.add(stand);
    }
    const kb = mesh(box(0.34, 0.02, 0.12), MAT.metal);
    kb.position.set(0, 0.67, 0.04); g.add(kb);
  }
  return g;
}

function chairUnit() {
  const g = new THREE.Group();
  const seat = mesh(box(0.34, 0.06, 0.34), MAT.chair); seat.position.y = 0.42; g.add(seat);
  const back = mesh(box(0.34, 0.34, 0.05), MAT.chair); back.position.set(0, 0.6, -0.16); g.add(back);
  const pole = mesh(box(0.05, 0.36, 0.05), MAT.metal); pole.position.y = 0.22; g.add(pole);
  const base = mesh(box(0.3, 0.04, 0.3), MAT.metal); base.position.y = 0.04; g.add(base);
  return g;
}

function plantUnit() {
  const g = new THREE.Group();
  const pot = mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.2, 10), MAT.pot);
  pot.position.y = 0.1; g.add(pot);
  for (let i = 0; i < 5; i++) {
    const leaf = mesh(new THREE.SphereGeometry(0.14, 8, 6), MAT.plant);
    leaf.position.set(Math.cos(i * 1.3) * 0.1, 0.3 + (i % 3) * 0.09, Math.sin(i * 1.3) * 0.1);
    leaf.scale.set(1, 0.7, 1); g.add(leaf);
  }
  return g;
}

function whiteboard(w) {
  const g = new THREE.Group();
  const b = mesh(box(w, 0.5, 0.04), mat('wb', { color: '#E7E4DA', roughness: 0.4 }));
  b.position.y = 0.75; g.add(b);
  const frame = mesh(box(w + 0.04, 0.56, 0.02), MAT.metal);
  frame.position.set(0, 0.75, -0.03); g.add(frame);
  return g;
}

function lightFixture() {
  const g = new THREE.Group();
  const p = mesh(box(1.1, 0.05, 0.22), mat('lamp', { color: '#FFF6E2', emissive: '#FFE9BE', emissiveIntensity: 1.6, roughness: 0.6 }), false, false);
  p.position.y = 2.05; g.add(p);
  return g;
}

/* ---------- الغرف ---------- */
function buildRoom(r) {
  const g = new THREE.Group();
  const cx = r.x + r.w / 2, cz = r.y + r.h / 2;
  g.position.set(cx, 0, cz);

  const base = mesh(box(r.w - 0.06, 0.14, r.h - 0.06), mat('rf-' + r.id, {
    color: new THREE.Color(r.color || '#2A2B33').lerp(new THREE.Color('#C9C0AC'), 0.40).getStyle(),
    roughness: 0.9, metalness: 0.02
  }));
  base.position.y = 0.07; base.receiveShadow = true;
  base.userData.room = r;
  g.add(base);
  G.pick.push(base);

  const wallH = 0.95, t = 0.12;
  const addWall = (w, d, x, z) => {
    const wl = mesh(box(w, wallH, d), MAT.wall);
    wl.position.set(x, wallH / 2 + 0.14, z); g.add(wl);
    const cap = mesh(box(w + 0.02, 0.05, d + 0.02), MAT.wallDark);
    cap.position.set(x, wallH + 0.16, z); g.add(cap);
  };
  /* جدران منخفضة على ٤ جوانب — تقرأ كغرفة وتسمح بالرؤية جوه */
  const skip = r.type === 'flow' ? 0.55 : 0.42;   /* فتحة الباب في الحائط الجنوبي */
  addWall(r.w, t, 0, -r.h / 2 + t / 2);
  addWall(t, r.h, -r.w / 2 + t / 2, 0);
  addWall(t, r.h, r.w / 2 - t / 2, 0);
  const segW = (r.w - skip) / 2;
  addWall(segW, t, -r.w / 2 + segW / 2, r.h / 2 - t / 2);
  addWall(segW, t, r.w / 2 - segW / 2, r.h / 2 - t / 2);

  const furn = furnitureFor(r, g);
  if (furn) g.add(furn);
  const light = lightFixture(); g.add(light);
  return g;
}

function furnitureFor(r, g) {
  const W = r.w, H = r.h;
  const put = (obj, x, z, ry) => { obj.position.set(x, 0.14, z); if (ry) obj.rotation.y = ry; g.add(obj); return obj; };
  const y = 0.14;

  if (r.type === 'dept') {
    /* ٣ مكاتب + شاشة + كراسي + لوحة + نبتة */
    const rows = [1.2, 3.4];
    for (let i = 0; i < 2; i++) {
      const dk = deskUnit(1.5, 0.8, { screens: 2 });
      put(dk, -1.1 + i * 2.2, -H / 2 + rows[0] + 0.3);
      const ch = chairUnit(); put(ch, -1.1 + i * 2.2, -H / 2 + rows[0] + 1.0);
    }
    const mgr = deskUnit(1.7, 0.9, { screens: 2 });
    put(mgr, 0, H / 2 - 1.4, Math.PI);
    const ch2 = chairUnit(); put(ch2, 0, H / 2 - 2.1, Math.PI);
    const wb = whiteboard(W * 0.55); put(wb, 0, -H / 2 + 0.09);
    put(plantUnit(), W / 2 - 0.5, H / 2 - 0.5);
    put(plantUnit(), -W / 2 + 0.5, -H / 2 + 0.5);
    return null;
  }
  if (r.type === 'meet') {
    const table = mesh(box(W * 0.52, 0.1, H * 0.3), MAT.deskTop);
    put(table, 0, 0);
    const pole = mesh(box(0.16, 0.62, 0.16), MAT.metal); put(pole, 0, 0);
    for (let i = 0; i < 4; i++) {
      const ch = chairUnit();
      put(ch, -W * 0.2 + i * (W * 0.4 / 3), -H * 0.22, 0);
      const ch2 = chairUnit();
      put(ch2, -W * 0.2 + i * (W * 0.4 / 3), H * 0.22, Math.PI);
    }
    const scr = mesh(box(W * 0.5, 0.62, 0.05), MAT.screen);
    put(scr, 0, -H / 2 + 0.12); scr.position.y = 0.85;
    put(plantUnit(), W / 2 - 0.6, -H / 2 + 0.6);
    return null;
  }
  if (r.type === 'reports') {
    const scr = mesh(box(W * 0.62, 0.9, 0.06), MAT.screen);
    put(scr, 0, -H / 2 + 0.14); scr.position.y = 1.0;
    const dk = deskUnit(1.9, 0.8, { screens: 2 }); put(dk, 0, 1.0);
    const ch = chairUnit(); put(ch, 0, 1.8);
    return null;
  }
  if (r.type === 'hr' || r.type === 'pubdesk' || r.type === 'montage' || r.type === 'flowbal') {
    const dk = deskUnit(1.6, 0.85, { screens: r.type === 'montage' ? 2 : 1 });
    put(dk, 0, -H / 2 + 1.5);
    const ch = chairUnit(); put(ch, 0, -H / 2 + 2.3);
    put(plantUnit(), W / 2 - 0.5, -H / 2 + 0.5);
    return null;
  }
  if (r.type === 'recep') {
    const counter = mesh(box(W * 0.6, 0.62, 0.5), MAT.wood);
    put(counter, 0, -H / 2 + 1.6); counter.position.y = 0.14 + 0.31;
    const logo = mesh(box(W * 0.42, 0.5, 0.05), mat('logo', { color: '#C9A23F', emissive: '#7A5E1E', emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.6 }));
    put(logo, 0, -H / 2 + 0.1); logo.position.y = 1.05;
    put(plantUnit(), W / 2 - 0.6, -H / 2 + 0.6);
    put(plantUnit(), -W / 2 + 0.6, H / 2 - 0.6);
    return null;
  }
  if (r.type === 'rest') {
    const sofa = mesh(box(1.7, 0.42, 0.6), MAT.sofa); put(sofa, 0, -H / 2 + 1.0);
    const back = mesh(box(1.7, 0.3, 0.14), MAT.sofa); put(back, 0, -H / 2 + 0.75); back.position.y = 0.7;
    const tbl = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14), MAT.wood);
    put(tbl, 0, 0.2); tbl.position.y = 0.55;
    put(plantUnit(), W / 2 - 0.5, H / 2 - 0.5);
    return null;
  }
  if (r.type === 'tiktok') {
    const dk = deskUnit(1.4, 0.8, { screens: 1 }); put(dk, 0, -H / 2 + 1.4);
    const ring = mesh(new THREE.TorusGeometry(0.28, 0.03, 8, 24), mat('ring', { color: '#FFFFFF', emissive: '#FFF3D0', emissiveIntensity: 1.4, roughness: 0.5 }));
    put(ring, 0.9, -H / 2 + 1.4); ring.position.y = 1.0;
    const tripod = mesh(box(0.04, 1.0, 0.04), MAT.metal); put(tripod, 0.9, -H / 2 + 1.4); tripod.position.y = 0.64;
    return null;
  }
  if (r.type === 'blocked') {
    const alarm = mesh(new THREE.SphereGeometry(0.09, 10, 8), MAT.red);
    put(alarm, 0, -H / 2 + 0.2); alarm.position.y = 1.5;
    return null;
  }
  if (r.type === 'flow') {
    const dk = deskUnit(1.2, 0.7, { screens: 1 }); put(dk, 0, 0);
    const ch = chairUnit(); put(ch, 0, 0.85);
    return null;
  }
  return null;
}

/* ---------- الأشخاص ---------- */
function buildAgent(a) {
  const g = new THREE.Group();
  const shirt = new THREE.Color(a.shirt || '#BFC7D1');
  const bodyMat = mat('sh-' + a.shirt, { color: shirt, roughness: 0.85 });
  const skin = mat('skin', { color: '#D9B08C', roughness: 0.85 });

  if (a.kind === 'robot') {
    const b = mesh(box(0.26, 0.34, 0.2), mat('bot', { color: shirt, roughness: 0.4, metalness: 0.6 }));
    b.position.y = 0.62; g.add(b);
    const head = mesh(box(0.2, 0.18, 0.18), MAT.metal);
    head.position.y = 0.94; g.add(head);
    const eye = mesh(box(0.12, 0.03, 0.02), mat('eye', { color: '#7FD8FF', emissive: '#4FB6E8', emissiveIntensity: 1.4 }), false, false);
    eye.position.set(0, 0.95, 0.1); g.add(eye);
  } else {
    const body = mesh(new THREE.CapsuleGeometry(0.17, 0.4, 4, 10), bodyMat);
    body.position.y = 0.62; g.add(body);
    const head = mesh(new THREE.SphereGeometry(0.155, 14, 12), skin);
    head.position.y = 1.12; g.add(head);
    const hair = mesh(new THREE.SphereGeometry(0.158, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat('hair', { color: '#2A2118', roughness: 0.9 }));
    hair.position.y = 1.14; g.add(hair);
  }
  if (a.manager) {
    const ring = mesh(new THREE.TorusGeometry(0.19, 0.02, 6, 18), mat('mgrRing', { color: '#E8C766', emissive: '#8A6A16', emissiveIntensity: 0.7, metalness: 0.7, roughness: 0.3 }), false, false);
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; g.add(ring);
  }
  g.userData.agent = a;
  return g;
}

/* ---------- التسميات (HTML فوق الكانفس) ---------- */
function makeLabel(text, cls, onClick) {
  const el = document.createElement('div');
  el.className = 'l3d ' + (cls || '');
  el.textContent = text;
  if (onClick) { el.style.pointerEvents = 'auto'; el.addEventListener('click', onClick); }
  G.labelLayer.appendChild(el);
  return el;
}

function project(v3) {
  const v = v3.clone().project(G.camera);
  return { x: (v.x * 0.5 + 0.5) * G.cv.clientWidth, y: (-v.y * 0.5 + 0.5) * G.cv.clientHeight, z: v.z };
}

/* ---------- الكاميرا ---------- */
function applyCamera() {
  const c = G.cam;
  const d = c.dist;
  G.camera.position.set(
    c.tx + d * Math.cos(c.pitch) * Math.sin(c.yaw),
    d * Math.sin(c.pitch),
    c.tz + d * Math.cos(c.pitch) * Math.cos(c.yaw)
  );
  G.camera.lookAt(c.tx, 0.8, c.tz);
}

function fitView(animate) {
  const rooms = window.HQ.rooms || [];
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9;
  rooms.forEach(r => { minX = Math.min(minX, r.x); maxX = Math.max(maxX, r.x + r.w); minZ = Math.min(minZ, r.y); maxZ = Math.max(maxZ, r.y + r.h); });
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  const W = Math.max(320, G.cv ? G.cv.clientWidth : 800), H = Math.max(220, G.cv ? G.cv.clientHeight : 500);
  if (!G.userYaw) G.cam.yaw = (W / H > 1.35) ? Math.PI * 0.11 : Math.PI * 0.25;
  G.cam.tx = cx; G.cam.tz = cz;
  G.cam.dist = 60; applyCamera();

  /* نحسب المسافة اللي تدخل المشهد كله، بالاعتماد على محاور الكاميرا نفسها */
  const pts = [];
  [[minX, minZ], [maxX, minZ], [minX, maxZ], [maxX, maxZ]].forEach(c => {
    pts.push(new THREE.Vector3(c[0], 0.05, c[1]));
    pts.push(new THREE.Vector3(c[0], 2.1, c[1]));
  });
  const D0 = G.cam.dist;
  G.camera.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(G.camera.matrixWorld).invert();
  const fh = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(G.camera.fov / 2)) * (W / H));
  const tv = Math.tan(THREE.MathUtils.degToRad(G.camera.fov / 2)) * 1.08, th = Math.tan(fh / 2) * 1.08;
  let need = 0;
  pts.forEach(p => {
    const v = p.clone().applyMatrix4(inv);          /* إحداثيات الكاميرا على بعد D0 */
    need = Math.max(need, Math.abs(v.x) / th + v.z + D0, Math.abs(v.y) / tv + v.z + D0);
  });
  const d = Math.max(12, Math.min(200, need * 0.98));
  G.cam.tdist = d; G.fitDist = d; G.cam.dist = d;
  applyCamera();
}

function zoomAt(sx, sy, factor) {
  /* الزوم مثبّت على النقطة اللي تحت الإصبع: نحرّك الهدف ناحية نفس النقطة */
  const c = G.cam;
  const p = pickFloor(sx, sy);
  const nd = Math.max(8, Math.min(120, c.dist * factor));
  const k = nd / c.dist;
  if (p) {
    c.tx = p.x + (c.tx - p.x) * k;
    c.tz = p.z + (c.tz - p.z) * k;
  }
  c.dist = nd; c.tdist = nd;
  applyCamera();
}

function pickFloor(sx, sy) {
  const rc = new THREE.Raycaster();
  const ndc = new THREE.Vector2((sx / G.cv.clientWidth) * 2 - 1, -(sy / G.cv.clientHeight) * 2 + 1);
  rc.setFromCamera(ndc, G.camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  return rc.ray.intersectPlane(plane, hit) ? hit : null;
}

/* ---------- الإدخال ---------- */
function bindInput() {
  const cv = G.cv;
  let drag = null, pinch = null;
  const pts = new Map();
  const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const pinchState = () => {
    const a = [...pts.values()];
    if (a.length < 2) return null;
    const [p, q] = a;
    return { cx: (p.x + q.x) / 2, cy: (p.y + q.y) / 2, d: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)) };
  };
  const panBy = (dx, dy) => {
    /* سحب بمعدل يتناسب مع مسافة الكاميرا */
    const k = G.cam.dist * 0.0016;
    const rightX = Math.cos(G.cam.yaw), rightZ = -Math.sin(G.cam.yaw);
    const fwdX = -Math.sin(G.cam.yaw), fwdZ = -Math.cos(G.cam.yaw);
    G.cam.tx -= (dx * rightX + dy * fwdX) * k;
    G.cam.tz -= (dx * rightZ + dy * fwdZ) * k;
    applyCamera();
  };
  cv.addEventListener('pointerdown', e => {
    const p = local(e); pts.set(e.pointerId, p);
    try { cv.setPointerCapture(e.pointerId); } catch (_) { }
    if (pts.size === 1) drag = { x: p.x, y: p.y, moved: 0 };
    else if (pts.size === 2) { drag = null; pinch = pinchState(); }
  });
  cv.addEventListener('pointermove', e => {
    if (pts.has(e.pointerId)) pts.set(e.pointerId, local(e));
    if (pts.size >= 2 && pinch) {
      const st = pinchState(); if (!st) return;
      panBy(st.cx - pinch.cx, st.cy - pinch.cy);
      zoomAt(st.cx, st.cy, pinch.d / st.d);
      pinch = st;
      return;
    }
    if (!drag) return;
    const p = local(e);
    const dx = p.x - drag.x, dy = p.y - drag.y;
    drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
    drag.x = p.x; drag.y = p.y;
    panBy(dx, dy);
  });
  const end = e => {
    const wasDrag = drag && drag.moved > 8;
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (pts.size === 1) { drag = { x: [...pts.values()][0].x, y: [...pts.values()][0].y, moved: 99 }; return; }
    if (pts.size > 1) return;
    drag = null;
    if (wasDrag || e.type !== 'pointerup') return;
    const p = local(e);
    const rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2((p.x / cv.clientWidth) * 2 - 1, -(p.y / cv.clientHeight) * 2 + 1), G.camera);
    const avatars = [...G.avatars.values()];
    const hitA = rc.intersectObjects(avatars, true);
    if (hitA.length) {
      let o = hitA[0].object;
      while (o && !o.userData.agent) o = o.parent;
      if (o && o.userData.agent && window.HQ.onPick) return window.HQ.onPick({ kind: 'agent', ref: o.userData.agent });
    }
    const hitR = rc.intersectObjects(G.pick, false);
    if (hitR.length && hitR[0].object.userData.room && window.HQ.onPick) {
      return window.HQ.onPick({ kind: 'room', ref: hitR[0].object.userData.room });
    }
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    const p = local(e);
    zoomAt(p.x, p.y, e.deltaY > 0 ? 0.92 : 1.08);
  }, { passive: false });
}

/* ---------- الحلقة ---------- */
function frame(now) {
  if (!G.ready) return;
  const dt = Math.min(0.06, (now - (G.t || now)) / 1000);
  G.t = now;
  if (window.HQ && HQ.step && !(HQ.state && HQ.state.lite)) HQ.step(dt);

  /* حركة الأشخاص */
  const agents = (window.HQ && HQ.agents) || [];
  agents.forEach(a => {
    let obj = G.avatars.get(a.id);
    if (!obj) {
      obj = buildAgent(a); G.scene.add(obj); G.avatars.set(a.id, obj);
      if (!G.mobile && !G.labels.get('ag-' + a.id)) {
        const el = makeLabel(a.name, 'person', () => HQ.onPick && HQ.onPick({ kind: 'agent', ref: a }));
        el._item = { x: a.x, y: 1.5, z: a.y };
        G.labels.set('ag-' + a.id, el);
      }
    }
    const prev = G.prev.get(a.id) || { x: a.x, y: a.y };
    const dx = a.x - prev.x, dz = a.y - prev.y;
    if (Math.abs(dx) + Math.abs(dz) > 1e-4) obj.rotation.y = Math.atan2(dx, dz);
    G.prev.set(a.id, { x: a.x, y: a.y });
    const bob = a.moving ? Math.sin(now / 90) * 0.02 : 0;
    obj.position.set(a.x, 0.14 + bob, a.y);
    obj.visible = true;
    const el = G.labels.get('ag-' + a.id);
    if (el) el._item = { x: a.x, y: 1.5, z: a.y };
    /* فقاعة الكلام */
    if (!G.mobile) {
      let sp = G.labels.get('sp-' + a.id);
      const talking = a.speech && a.speechUntil > now;
      if (talking) {
        if (!sp) { sp = makeLabel(a.speech, 'speech'); G.labels.set('sp-' + a.id, sp); }
        sp.textContent = a.speech;
        sp.style.display = '';
        sp._item = { x: a.x, y: 1.95, z: a.y };
      } else if (sp && sp.style.display !== 'none') { sp.style.display = 'none'; }
    }
  });

  /* الكاميرا بتقرب لنقطتها بهدوء */
  if (Math.abs(G.cam.dist - G.cam.tdist) > 0.2) {
    G.cam.dist += (G.cam.tdist - G.cam.dist) * Math.min(1, dt * 6);
    applyCamera();
  }

  /* التسميات */
  const showPeople = G.cam.dist < 34;
  const showRooms = !G.mobile || G.cam.dist < (G.fitDist || 0) * 0.82;
  G.labels.forEach((el, key) => {
    if (el.classList.contains('person')) el.style.opacity = showPeople ? '' : '0';
    if (G.mobile && el.classList.contains('room')) el.style.opacity = showRooms ? '' : '0';
    const item = el._item;
    if (!item) return;
    const v = new THREE.Vector3(item.x, item.y, item.z).project(G.camera);
    const on = v.z < 1;
    el.style.display = on ? '' : 'none';
    if (!on) return;
    el.style.transform = 'translate(-50%,-50%) translate(' + ((v.x * 0.5 + 0.5) * G.cv.clientWidth).toFixed(1) + 'px,' + ((-v.y * 0.5 + 0.5) * G.cv.clientHeight).toFixed(1) + 'px)';
  });

  G.renderer.render(G.scene, G.camera);
  requestAnimationFrame(frame);
}

/* ---------- التهيئة ---------- */
function build() {
  if (!window.HQ || !HQ.rooms || !HQ.rooms.length) return false;
  const stage = document.getElementById('stage');
  const old = document.getElementById('cv');
  if (!stage) return false;

  G.mobile = window.innerWidth < 560;
  if (old) old.style.display = 'none';

  const cv = document.createElement('canvas');
  cv.id = 'cv3d';
  cv.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  stage.appendChild(cv);
  G.cv = cv;

  const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: !G.mobile, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(G.mobile ? 1.6 : 2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  G.renderer = renderer;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#0C0D11');
  scene.fog = new THREE.Fog('#0C0D11', 48, 96);
  G.scene = scene;

  const camera = new THREE.PerspectiveCamera(34, 1, 0.5, 400);
  G.camera = camera;

  materials();

  /* إضاءة */
  scene.add(new THREE.HemisphereLight('#DCE6FF', '#26282F', 1.45));
  const sun = new THREE.DirectionalLight('#FFF0D6', 3.4);
  sun.position.set(26, 34, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(G.mobile ? 1024 : 2048, G.mobile ? 1024 : 2048);
  const sc = sun.shadow.camera;
  sc.left = -34; sc.right = 34; sc.top = 30; sc.bottom = -30; sc.near = 1; sc.far = 110;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  const fill = new THREE.DirectionalLight('#AFC4FF', 0.75);
  fill.position.set(-22, 18, -20);
  scene.add(fill);
  const rim = new THREE.DirectionalLight('#FFD9A8', 0.5);
  rim.position.set(6, 8, -30);
  scene.add(rim);

  /* أرضية عامة + شبكة */
  const ground = mesh(new THREE.PlaneGeometry(220, 220), mat('ground2', { color: '#171921', roughness: 1 }), false, true);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.03;
  scene.add(ground);
  const grid = new THREE.GridHelper(120, 60, '#2A2E3A', '#20232C');
  grid.position.y = -0.015;
  grid.material.transparent = true; grid.material.opacity = 0.55;
  scene.add(grid);

  /* الغرف */
  HQ.rooms.forEach(r => { const g = buildRoom(r); scene.add(g); });

  /* إضاءة داخل أهم الغرف */
  ['meet', 'reports', 'recep', 'dep-eng', 'dep-kids', 'flowbal'].forEach(id => {
    const r = HQ.rooms.find(x => x.id === id);
    if (!r) return;
    const pl = new THREE.PointLight('#FFE9C4', 9, 12, 2);
    pl.position.set(r.x + r.w / 2, 2.0, r.y + r.h / 2);
    scene.add(pl);
  });

  /* تسميات الغرف */
  const layer = document.createElement('div');
  layer.id = 'l3d';
  stage.appendChild(layer);
  G.labelLayer = layer;
  HQ.rooms.forEach(r => {
    if (G.mobile && r.type !== 'dept') return;
    let text = r.name;
    if (r.type === 'flow') {
      const ag = HQ.agents.find(a => a.roomId === r.id && a.flow);
      if (ag && ag.flow) text = String(ag.flow.email).split('@')[0] + ' · ' + (ag.flow.balance == null ? '—' : ag.flow.balance);
    }
    const el = makeLabel(text, 'room' + (r.type === 'dept' ? ' dept' : ''), () => HQ.onPick && HQ.onPick({ kind: 'room', ref: r }));
    el._item = { x: r.x + r.w / 2, y: 1.35, z: r.y + r.h / 2 };
    G.labels.set('room-' + r.id, el);
  });

  /* تسميات الأشخاص (ديسكتوب بس) */
  if (!G.mobile) {
    HQ.agents.forEach(a => {
      const el = makeLabel(a.name, 'person' + (a.manager ? ' mgr' : ''), () => HQ.onPick && HQ.onPick({ kind: 'agent', ref: a }));
      el._item = { x: a.x, y: 1.5, z: a.y };
      el._agent = a;
      G.labels.set('ag-' + a.id, el);
    });
  }

  const resize = () => {
    const w = cv.clientWidth || stage.clientWidth, h = cv.clientHeight || stage.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    applyCamera();
  };
  window.addEventListener('resize', resize);

  resize();
  fitView(false);
  applyCamera();
  bindInput();

  G.ready = true;
  requestAnimationFrame(frame);
  return true;
}

export const three = THREE;

/* ---------- تسجيل الطبقة ---------- */
  /* واجهة الطبقة */
  const api = {
    name: '3d',
    init() { return build(); },
    dispose() { G.ready = false; },
    rebuild() { fitView(false); },
    zoomIn: () => zoomAt(G.cv.clientWidth / 2, G.cv.clientHeight / 2, 0.82),
    zoomOut: () => zoomAt(G.cv.clientWidth / 2, G.cv.clientHeight / 2, 1.22),
    fit: () => fitView(true),
    rotate: () => { G.userYaw = true; G.cam.yaw += Math.PI / 4; applyCamera(); },
    focusRoom: id => {
      const r = window.HQ.rooms.find(x => x.id === id);
      if (!r) return;
      G.cam.tx = r.x + r.w / 2; G.cam.tz = r.y + r.h / 2;
      G.cam.tdist = Math.max(9, Math.min(22, Math.max(r.w, r.h) * 2.4));
      applyCamera();
    },
    selftest: () => {
      const p = pickFloor(G.cv.clientWidth / 2, G.cv.clientHeight / 2);
      const before = p ? project(p.clone()) : null;
      zoomAt(G.cv.clientWidth / 2, G.cv.clientHeight / 2, 1.6);
      const p2 = pickFloor(G.cv.clientWidth / 2, G.cv.clientHeight / 2);
      const after = p2 ? project(p2.clone()) : null;
      return 'anchor_drift=' + (before && after ? Math.hypot(after.x - before.x, after.y - before.y).toFixed(2) : 'n/a') + 'px';
    },
    cam: { get: () => G.cam }
  };
  window.HQ_VIEWS = window.HQ_VIEWS || {};
  window.HQ_VIEWS['3d'] = api;


export function init() { return build(); }
