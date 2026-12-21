/* ==========================================================================
   view3d-house.js — مقر الشركة ٣د بالاتجاه الجديد (dollhouse دافئ).
   بيبني الـ٢٤ غرفة من نفس بيانات company-core (HQ.rooms / HQ.agents)
   على بلاطة واحدة، كل غرفة بأثاثها ولونها، بكاميرا بتلف وتزوّم على المؤشر.
   المنطق وربط المهام والبانلات ما بيتلمسوش: الطبقة دي عرض بس.
   ========================================================================== */
import * as THREE from '../vendor/three.module.min.js';
import { buildRoom, addRoomProps, buildStudio, frameObject, PAL } from './room-dollhouse.js?v=4';

const G = {
  ready: false, renderer: null, scene: null, camera: null, cv: null,
  stage: null, labelLayer: null, labels: [],
  pickers: [], rooms: [], bounds: null, center: new THREE.Vector3(),
  cam: { yaw: -Math.PI * 0.25, pitch: 0.92, dist: 70, tx: 0, tz: 0 },
  userYaw: false, drag: null, pointers: new Map(), pinch: null, raf: 0, t: 0
};

/* ---------- مساعدات ---------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const agentRoom = a => a.roomId;

function roomAgents(r) {
  return (window.HQ.agents || []).filter(a => agentRoom(a) === r.id);
}

/* ---------- الكاميرا ---------- */
function applyCamera() {
  const c = G.cam, cam = G.camera;
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  cam.position.set(
    G.center.x + c.tx + Math.sin(c.yaw) * cp * c.dist,
    sp * c.dist,
    G.center.z + c.tz + Math.cos(c.yaw) * cp * c.dist
  );
  cam.lookAt(G.center.x + c.tx, -2.2, G.center.z + c.tz);
  cam.updateMatrixWorld();
}

function fitView(animate) {
  const b = G.bounds || { size: new THREE.Vector3(44, 0, 32) };
  const span = Math.max(b.size.x, b.size.z);
  /* تأطير حقيقي على مجال الرؤية: بنحسب المسافة من عرض المخطط وارتفاعه
     ومن الـaspect، فالموبايل ما يقصّش المبنى من الجناب */
  const aspect = (G.cv && G.cv.clientWidth && G.cv.clientHeight) ? G.cv.clientWidth / G.cv.clientHeight : 1.4;
  const fovV = THREE.MathUtils.degToRad(G.camera.fov);
  const fovH = 2 * Math.atan(Math.tan(fovV / 2) * aspect);
  const k = aspect < 1.35 ? 0.94 : 0.88;   /* الشاشة الضيقة: هامش أقل = تفاصيل أكبر */
  const needV = (b.size.z * k) / Math.tan(fovV / 2);
  const needH = (b.size.x * k) / Math.tan(fovH / 2);
  const want = Math.max(needV, needH) * 1.02;
  /* على الشاشات الضيقة بنوسّع مجال الرؤية بدل ما نبعد الكاميرا أوي (البعد بيعمل ضباب ويصغّر التفاصيل) */
  if (want > 165) {
    const grow = Math.min(1.45, want / 165);
    G.camera.fov = Math.min(46, 30 * grow);
    G.camera.updateProjectionMatrix();
    G.cam.dist = clamp(want / grow, 26, 175);
  } else {
    if (G.camera.fov !== 30) { G.camera.fov = 30; G.camera.updateProjectionMatrix(); }
    G.cam.dist = clamp(want, 26, 175);
  }
  G.cam.tx = 0; G.cam.tz = 0;
  if (!G.userYaw) G.cam.yaw = -Math.PI * 0.25;
  G.cam.pitch = 0.92;
  applyCamera();
}

/* نقطة على مستوى الأرض تحت مؤشر الشاشة */
function floorPoint(px, py) {
  const rect = G.cv.getBoundingClientRect();
  const ndc = new THREE.Vector2(((px - rect.left) / rect.width) * 2 - 1, -((py - rect.top) / rect.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, G.camera);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  return ray.ray.intersectPlane(plane, hit) ? hit : null;
}

function projectPoint(p) {
  const rect = G.cv.getBoundingClientRect();
  const v = p.clone().project(G.camera);
  return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (-v.y + 1) / 2 * rect.height };
}

/* الزوم مثبّت على المؤشر: بنصوّر النقطة اللي تحت المؤشر قبل وبعد وبنصحّح الهدف */
function zoomAt(px, py, factor) {
  const before = floorPoint(px, py);
  G.cam.dist = clamp(G.cam.dist * factor, 10, 150);
  applyCamera();
  if (!before) return;
  for (let i = 0; i < 3; i++) {
    const after = projectPoint(before);
    const dx = px - after.x, dy = py - after.y;
    if (Math.abs(dx) < 0.6 && Math.abs(dy) < 0.6) break;
    const scale = G.cam.dist / Math.max(240, G.cv.clientHeight) * 2.6;
    const right = new THREE.Vector3().setFromMatrixColumn(G.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(G.camera.matrixWorld, 1);
    G.cam.tx -= (right.x * dx - up.x * dy) * scale;
    G.cam.tz -= (right.z * dx - up.z * dy) * scale;
    applyCamera();
  }
}

/* ---------- اللافتات ---------- */
function makeLabel(text, cls, onClick) {
  const el = document.createElement('div');
  el.className = 'hq-label ' + (cls || '');
  el.textContent = text;
  el.addEventListener('click', ev => { ev.stopPropagation(); if (onClick) onClick(); });
  G.labelLayer.appendChild(el);
  return el;
}

function placeLabels() {
  const rect = G.cv.getBoundingClientRect();
  const mobile = rect.width < 560;
  G.labels.forEach(L => {
    if (mobile && L.room.type !== 'dept' && L.room.type !== 'recep') { L.el.style.display = 'none'; return; }
    const p = projectPoint(new THREE.Vector3(L.pos.x, 2.9, L.pos.z));
    const onScreen = p.x > rect.left - 40 && p.x < rect.right + 40 && p.y > rect.top - 20 && p.y < rect.bottom + 20;
    L.el.style.display = onScreen ? 'block' : 'none';
    L.el.style.transform = 'translate(-50%,-50%) translate(' + (p.x - rect.left) + 'px,' + (p.y - rect.top) + 'px)';
  });
}

/* ---------- البناء ---------- */
function build() {
  const cv = document.getElementById('cv');
  if (!cv) return false;
  G.cv = cv;
  G.stage = cv.parentElement;

  /* WebGL مش متاح (موبايل قديم أو متصفح جوّه تطبيق) → نرمي خطأ مفهوم عشان الـloader يرجع للـ٢د */
  let st;
  try {
    st = buildStudio(cv, { background: '#D3CABA', ground: '#D3CABA' });
  } catch (e) {
    throw new Error('webgl-unavailable: ' + ((e && e.message) || e));
  }
  G._onLost = ev => { ev.preventDefault(); G.ready = false; };
  cv.addEventListener('webglcontextlost', G._onLost, false);
  G.renderer = st.renderer; G.scene = st.scene; G.camera = st.camera;
  /* إضاءة أدفأ وأقل تعريض من الاستوديو الافتراضي عشان الدفء بتاع العينة */
  G.renderer.toneMappingExposure = 1.02;
  if (st.key) { st.key.intensity = 3.5; st.key.color.set('#FFE3B8'); }
  if (st.scene) {   /* هيميسفير أهدى = تباين أوضح بدل الغسيل الرملي */
    st.scene.traverse(o => { if (o.isHemisphereLight) o.intensity = 0.62; });
    /* أرضية الاستوديو كانت بتاخد ظل البلاطة كله فيطلع مثلث غامق عريض
       ويخلّي المشهد «رملي». بنشيل استقبال الظل وبنلوّنها زي الخلفية بالظبط
       فتبان استوديو متصل، والظلال تفضل جوّه الغرف وعلى البلاطة بس. */
    st.scene.traverse(o => {
      if (o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.material && o.material.color) {
        /* خلفية موحّدة بدل أرضية الاستوديو: الأرضية كانت بتبان معيّن أغمق
           من الخلفية فالمشهد يتقري «رملي». البلاطة نفسها هي اللي بتحمل الظلال */
        o.visible = false;
      }
    });
  }
  if (window.innerWidth < 700 && st.key && st.key.shadow) { st.key.shadow.mapSize.set(1024, 1024); }
  G.scene.fog = new THREE.Fog('#DCCFB8', 320, 760);

  /* لافتات HTML فوق الكانفاس */
  G.labelLayer = document.createElement('div');
  G.labelLayer.className = 'hq-labels';
  G.labelLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden';
  if (G.stage) { G.stage.style.position = G.stage.style.position || 'relative'; G.stage.appendChild(G.labelLayer); }

  const rooms = window.HQ.rooms || [];
  /* المركز والأبعاد من مخطط الشركة */
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  rooms.forEach(r => { minX = Math.min(minX, r.x); maxX = Math.max(maxX, r.x + r.w); minZ = Math.min(minZ, r.y); maxZ = Math.max(maxZ, r.y + r.h); });
  const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
  G.center.set(0, 0, 0);
  G.bounds = { size: new THREE.Vector3(maxX - minX, 0, maxZ - minZ) };

  /* ظل الضوء الأساسي لازم يغطي المبنى كله: الكاميرا الافتراضية ±11 وحدات بس،
     فالأجزاء البعيدة كانت بتطلع بلا ظل ومفلطحة = إحساس الضباب الرملي */
  if (st.key && st.key.shadow) {
    const span = Math.max(G.bounds.size.x, G.bounds.size.z);
    const half = span * 0.60 + 5;
    const sc = st.key.shadow.camera;
    sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
    sc.near = 1; sc.far = span * 3.2;
    sc.updateProjectionMatrix();
    const sm = window.innerWidth < 700 ? 2048 : 3072;
    st.key.shadow.mapSize.set(sm, sm);
    st.key.position.copy(st.key.position.clone().normalize().multiplyScalar(span * 0.62 + 26));
    st.key.target.position.set(0, 0, 0);
    st.scene.add(st.key.target);
    st.key.shadow.needsUpdate = true;
  }

  /* بلاطة واحدة تحت المبنى كله */
  const slabW = (maxX - minX) + 2.2, slabD = (maxZ - minZ) + 2.2;
  const slab = new THREE.Mesh(
    new THREE.BoxGeometry(slabW, 0.34, slabD),
    new THREE.MeshStandardMaterial({ color: PAL.stoneDark, roughness: 0.95 })
  );
  slab.position.set(0, -0.2, 0);
  slab.receiveShadow = true;
  G.scene.add(slab);
  const slabTop = new THREE.Mesh(
    new THREE.BoxGeometry(slabW - 0.5, 0.1, slabD - 0.5),
    new THREE.MeshStandardMaterial({ color: PAL.stone, roughness: 0.9 })
  );
  slabTop.position.set(0, -0.02, 0);
  slabTop.receiveShadow = true;
  G.scene.add(slabTop);

  /* الغرف */
  rooms.forEach(r => {
    const g = buildRoom(r, roomAgents(r), {
      plinth: false,
      accent: r.color,
      notes: r.type === 'flow' ? 2 : (r.type === 'dept' ? 6 : 4),
      wallH: r.type === 'flow' ? 2.0 : 2.4
    });
    addRoomProps(g, r, {});
    g.position.set(r.x + r.w / 2 - cx, 0, r.y + r.h / 2 - cz);
    G.scene.add(g);
    G.rooms.push({ room: r, group: g });
    if (g.userData.picker) { g.userData.picker.userData.room = r; G.pickers.push(g.userData.picker); }

    const L = makeLabel(r.name, 'room' + (r.type === 'dept' ? ' dept' : ''), () => window.HQ.onPick && window.HQ.onPick({ kind: 'room', ref: r }));
    G.labels.push({ el: L, room: r, pos: { x: g.position.x, z: g.position.z } });
  });

  fitView(false);
  bindInput();

  /* هوك للمعاينة والاختبار: ?room=<id> يقرّب على غرفة معيّنة */
  const qs = new URLSearchParams(location.search);
  const want = qs.get('room');
  if (want) setTimeout(() => api.focusRoom(want), 60);
  G.ready = true;
  G.dbg = qs.get('dbg') === '1';
  G.t = performance.now();
  G.raf = requestAnimationFrame(frame);
  return true;
}

/* ---------- الإدخال ---------- */
function pick(px, py) {
  const rect = G.cv.getBoundingClientRect();
  const ndc = new THREE.Vector2(((px - rect.left) / rect.width) * 2 - 1, -((py - rect.top) / rect.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, G.camera);
  const hits = ray.intersectObjects(G.pickers, false);
  if (hits.length) {
    const r = hits[0].object.userData.room;
    if (r && window.HQ.onPick) window.HQ.onPick({ kind: 'room', ref: r });
  }
}

function bindInput() {
  const cv = G.cv;
  cv.style.touchAction = 'none';
  cv.style.cursor = 'grab';

  G._onDown = e => {
    cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
    G.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (G.pointers.size === 2) {
      const [a, b] = [...G.pointers.values()];
      G.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 };
      G.drag = null;
    } else {
      G.drag = { x: e.clientX, y: e.clientY, moved: 0 };
      cv.style.cursor = 'grabbing';
    }
  };
  cv.addEventListener('pointerdown', G._onDown);

  G._onMove = e => {
    if (G.pointers.has(e.pointerId)) G.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (G.pointers.size === 2 && G.pinch) {
      const [a, b] = [...G.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      if (G.pinch.d > 4) zoomAt(cx, cy, clamp(G.pinch.d / Math.max(4, d), 0.8, 1.25));
      G.pinch = { d, cx, cy };
      return;
    }
    if (!G.drag) return;
    const dx = e.clientX - G.drag.x, dy = e.clientY - G.drag.y;
    G.drag.x = e.clientX; G.drag.y = e.clientY;
    G.drag.moved += Math.abs(dx) + Math.abs(dy);
    G.cam.yaw -= dx * 0.006;
    G.cam.pitch = clamp(G.cam.pitch + dy * 0.004, 0.35, 1.42);
    G.userYaw = true;
    applyCamera();
  };
  cv.addEventListener('pointermove', G._onMove);

  G._onUp = e => {
    G.pointers.delete(e.pointerId);
    if (G.pointers.size < 2) G.pinch = null;
    if (G.drag && G.drag.moved < 6) pick(e.clientX, e.clientY);
    G.drag = null;
    if (!G.pointers.size) cv.style.cursor = 'grab';
  };
  cv.addEventListener('pointerup', G._onUp);
  cv.addEventListener('pointercancel', G._onUp);

  G._onWheel = e => {
    e.preventDefault();
    zoomAt(e.clientX, e.clientY, e.deltaY > 0 ? 1.12 : 0.89);
  };
  cv.addEventListener('wheel', G._onWheel, { passive: false });

  G._onResize = () => { resize(); };
  window.addEventListener('resize', G._onResize);
}

/* نسبة البكسل الفعلية للشاشة.
   مشكلة معروفة: متصفحات موبايل كتير (Data Saver، WebView جوّه تطبيق،
   وضع توفير الطاقة، أو صفحات متظبطة على نسبة ١) بترجّع devicePixelRatio = 1
   بينما الشاشة الحقيقية ٢ أو ٣، فالبفر بيترسم أصغر من المقاس المعروض
   والكانفاس بيطلع مموّه مهما عملنا في الإضاءة أو الضباب.
   الحل: نستنتج النسبة من screen.width / innerWidth، ونفرض حد أدنى ٣ على
   الشاشات الصغيرة، وبعدها نعمل سقف للمساحة عشان الذاكرة ما تتعبّاش. */
function effectiveDpr() {
  let d = window.devicePixelRatio || 1;
  const sw = (window.screen && window.screen.width) || 0;
  const iw = window.innerWidth || 0;
  if (d < 2 && sw && iw && sw / iw >= 2) d = sw / iw;
  const small = Math.min(iw || 9999, window.innerHeight || 9999) < 900;
  if (small && d < 3) d = 3;
  return Math.round(clamp(d, 1, 3) * 100) / 100;
}

function resize() {
  if (!G.renderer || !G.cv) return;
  /* مقاس الحاوية الفعلي (مش innerWidth)، والكانفاس مالوش أي transform في الـCSS.
     setSize مش رخيص، فبنعيده بس لما المقاس أو النسبة يتغيّروا فعلًا —
     الدالة دي بتتنادى كل فريم. */
  const w = G.cv.clientWidth || 1, h = G.cv.clientHeight || 1;
  let wantDpr = effectiveDpr();
  const cap = Math.sqrt(4.6e6 / Math.max(1, w * h));   /* سقف ~٤.٦ ميجابكسل في البفر */
  if (wantDpr > cap) wantDpr = Math.max(1, Math.round(cap * 100) / 100);
  const same = (G.dpr === wantDpr && G.w === w && G.h === h);
  if (!same) {
    G.dpr = wantDpr; G.w = w; G.h = h;
    G.renderer.setPixelRatio(wantDpr);
    G.renderer.setSize(w, h, false);
    G.camera.aspect = w / h;
    G.camera.updateProjectionMatrix();
    applyCamera();
  }
}

function frame(now) {
  if (!G.ready) return;
  resize();
  G.renderer.render(G.scene, G.camera);
  placeLabels();
  if (G.dbg) {
    const el = document.getElementById('hint');
    if (el) el.textContent = 'dpr=' + (window.devicePixelRatio || 1) + ' eff=' + effectiveDpr() + ' buf=' + G.cv.width + 'x' + G.cv.height +
      ' css=' + G.cv.clientWidth + 'x' + G.cv.clientHeight + ' dist=' + Math.round(G.cam.dist) + ' fov=' + Math.round(G.camera.fov) +
      ' pr=' + G.renderer.getPixelRatio();
  }
  G.raf = requestAnimationFrame(frame);
}

/* ---------- واجهة الطبقة (نفس عقد company3d) ---------- */
const api = {
  name: '3d',
  init() { return build(); },
  dispose() {
    G.ready = false;
    if (G.raf) cancelAnimationFrame(G.raf);
    G.raf = 0;
    /* المستمعين: كانت بتفضل مربوطة بالـwindow/الكانفاس بعد التبديل */
    try {
      if (G._onResize) window.removeEventListener('resize', G._onResize);
      if (G._onLost && G.cv) G.cv.removeEventListener('webglcontextlost', G._onLost);
      if (G._onWheel && G.cv) G.cv.removeEventListener('wheel', G._onWheel);
      if (G._onDown && G.cv) {
        G.cv.removeEventListener('pointerdown', G._onDown);
        window.removeEventListener('pointermove', G._onMove);
        window.removeEventListener('pointerup', G._onUp);
        window.removeEventListener('pointercancel', G._onUp);
      }
    } catch (e) { }
    /* موارد الـGPU: هندسات ومواد وتكستشرات — من غيرها كل init بيسرّب ذاكرة */
    try {
      if (G.scene) {
        G.scene.traverse(o => {
          if (o.geometry && o.geometry.dispose) { try { o.geometry.dispose(); } catch (e) { } }
          const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
          mats.forEach(m => {
            Object.keys(m).forEach(k => { const v = m[k]; if (v && v.isTexture && v.dispose) { try { v.dispose(); } catch (e) { } } });
            if (m.dispose) { try { m.dispose(); } catch (e) { } }
          });
        });
        G.scene.clear && G.scene.clear();
      }
      if (G.renderer) { G.renderer.dispose(); if (G.renderer.forceContextLoss) G.renderer.forceContextLoss(); }
    } catch (e) { }
    if (G.labelLayer && G.labelLayer.parentNode) G.labelLayer.parentNode.removeChild(G.labelLayer);
    G.labels = []; G.pickers = []; G.rooms = []; G.scene = null; G.renderer = null;
    G.dpr = 0; G.w = 0; G.h = 0;
  },
  rebuild() { fitView(false); },
  zoomIn: () => zoomAt(G.cv.clientWidth / 2 + G.cv.getBoundingClientRect().left, G.cv.clientHeight / 2 + G.cv.getBoundingClientRect().top, 0.82),
  zoomOut: () => zoomAt(G.cv.clientWidth / 2 + G.cv.getBoundingClientRect().left, G.cv.clientHeight / 2 + G.cv.getBoundingClientRect().top, 1.22),
  fit: () => fitView(true),
  rotate: () => { G.userYaw = true; G.cam.yaw += Math.PI / 4; applyCamera(); },
  focusRoom: id => {
    const r = (window.HQ.rooms || []).find(x => x.id === id);
    if (!r) return;
    const cx = G.bounds ? 0 : 0;
    const c = (G.rooms.find(x => x.room.id === id) || {}).group;
    if (!c) return;
    G.cam.tx = c.position.x; G.cam.tz = c.position.z;
    G.cam.dist = clamp(Math.max(r.w, r.h) * 4.2, 9, 30);
    applyCamera();
  },
  selftest: () => {
    const rect = G.cv.getBoundingClientRect();
    const px = rect.left + rect.width / 2, py = rect.top + rect.height / 2;
    const before = floorPoint(px, py);
    const p0 = before ? projectPoint(before) : null;
    zoomAt(px, py, 1.6);
    const after = floorPoint(px, py);
    const p1 = after ? projectPoint(after) : null;
    return 'anchor_drift=' + (p0 && p1 ? Math.hypot(p1.x - p0.x, p1.y - p0.y).toFixed(2) : 'n/a') + 'px';
  },
  cam: { get: () => G.cam }
};

window.HQ_VIEWS = window.HQ_VIEWS || {};
window.HQ_VIEWS['3d'] = api;

export function init() { return build(); }
export const three = THREE;
