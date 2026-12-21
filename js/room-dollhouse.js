/* ==========================================================================
   room-dollhouse.js — غرفة مقطوعة (dollhouse) بالاتجاه المختار من المرجع:
   حوائط سميكة بخشب، خامات دافئة (خشب/قماش/نبات/سجاد)، أثاث بتفاصيل،
   وإضاءة سينمائية دافئة.
   بيقرا الغرفة والأشخاص من company-core (HQ) وما بيلمسش أي منطق.
   الاستخدام: buildRoom(room, agents) → THREE.Group
   ========================================================================== */
import * as THREE from '../vendor/three.module.min.js';

/* ---------- لوحة الألوان ---------- */
export const PAL = {
  cream: '#E8DCC4',      /* حوائط كريمي */
  creamHi: '#F2E9D6',
  olive: '#6E7554',      /* زيتي */
  oliveDark: '#565C41',
  sage: '#8C9A6E',
  wood: '#7A4E2B',       /* خشب */
  woodLight: '#946037',
  woodDark: '#4A2F1B',
  walnut: '#5A3A22',
  floor: '#8A5E3C',
  terracotta: '#B5623C',
  brass: '#C9A23F',
  ink: '#241F19',
  rugRed: '#8E3B32',
  rugCream: '#E4D6BA',
  fabric: '#8C9478',
  fabricDark: '#6B7358',
  leaf: '#4E6B3A',
  leaf2: '#5F7D45',
  pot: '#A85C3C',
  screen: '#DCE8F0',
  stone: '#D9CFBB',
  stoneDark: '#C4B8A0'
};

/* ---------- عشوائية ثابتة (عشان اللقطات تبقى متطابقة) ---------- */
function seeded(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* ---------- خامات مرسومة على كانفس (من غير أي ملفات خارجية) ---------- */
const _tex = {};
function tex(key, w, h, draw, repX, repY) {
  if (_tex[key]) return _tex[key];
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repX || 1, repY || 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  _tex[key] = t;
  return t;
}

function woodFloorTex() {
  return tex('floor', 512, 512, (c, w, h) => {
    const r = seeded(7);
    c.fillStyle = PAL.floor; c.fillRect(0, 0, w, h);
    const planks = 6, pw = w / planks;
    for (let i = 0; i < planks; i++) {
      const tone = 0.86 + r() * 0.3;
      c.fillStyle = 'rgb(' + Math.round(134 * tone) + ',' + Math.round(94 * tone) + ',' + Math.round(62 * tone) + ')';
      c.fillRect(i * pw, 0, pw - 2, h);
      /* عروق الخشب */
      for (let k = 0; k < 26; k++) {
        c.strokeStyle = 'rgba(60,34,16,' + (0.05 + r() * 0.10).toFixed(3) + ')';
        c.lineWidth = 0.6 + r() * 1.4;
        const x = i * pw + 4 + r() * (pw - 8);
        c.beginPath();
        c.moveTo(x, 0);
        for (let y = 0; y <= h; y += 32) c.lineTo(x + Math.sin((y + k * 40) * 0.02) * 2.4, y);
        c.stroke();
      }
      /* فواصل الألواح */
      c.fillStyle = 'rgba(42,24,12,.55)';
      c.fillRect(i * pw - 1, 0, 2, h);
    }
    /* وصلات عرضية */
    for (let i = 0; i < 4; i++) {
      c.fillStyle = 'rgba(42,24,12,.35)';
      c.fillRect(0, r() * h, w, 1.5);
    }
  }, 3.0, 2.6);
}

function rugTex(accent) {
  return tex('rug-' + accent, 512, 512, (c, w, h) => {
    const r = seeded(21);
    c.fillStyle = '#8C9478'; c.fillRect(0, 0, w, h);
    /* إطار */
    c.fillStyle = PAL.rugCream; c.fillRect(0, 0, w, 30); c.fillRect(0, h - 30, w, 30);
    c.fillRect(0, 0, 30, h); c.fillRect(w - 30, 0, 30, h);
    c.fillStyle = PAL.terracotta; c.fillRect(30, 30, w - 60, 8); c.fillRect(30, h - 38, w - 60, 8);
    c.fillRect(30, 30, 8, h - 60); c.fillRect(w - 38, 30, 8, h - 60);
    /* معين في النص */
    c.save();
    c.translate(w / 2, h / 2);
    for (let i = 0; i < 3; i++) {
      c.rotate(Math.PI / 4);
      c.strokeStyle = i === 0 ? PAL.rugCream : '#E8DFC6';
      c.lineWidth = 9;
      const s = 120 - i * 34;
      c.strokeRect(-s / 2, -s / 2, s, s);
    }
    c.restore();
    /* نويز قماش */
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = 'rgba(' + (r() > 0.5 ? '255,255,255,' : '80,60,40,') + (0.05 + r() * 0.08).toFixed(2) + ')';
      c.fillRect(r() * w, r() * h, 2, 2);
    }
  }, 1, 1);
}

function fabricTex() {
  return tex('fabric', 128, 128, (c, w, h) => {
    c.fillStyle = PAL.fabric; c.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 3) {
      c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(i, 0, 1, h);
      c.fillStyle = 'rgba(0,0,0,.05)'; c.fillRect(0, i, w, 1);
    }
  }, 3, 3);
}

function artTex(seed, base) {
  return tex('art' + seed + base, 256, 320, (c, w, h) => {
    const r = seeded(seed);
    c.fillStyle = '#F3EBD8'; c.fillRect(0, 0, w, h);
    c.fillStyle = base;
    c.beginPath(); c.arc(w * (0.3 + r() * 0.4), h * 0.42, 56 + r() * 26, 0, Math.PI * 2); c.fill();
    c.fillStyle = PAL.terracotta;
    c.beginPath(); c.moveTo(w * 0.18, h * 0.82); c.lineTo(w * 0.62, h * 0.52); c.lineTo(w * 0.86, h * 0.86); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(36,31,25,.55)'; c.lineWidth = 3;
    for (let i = 0; i < 5; i++) {
      const y = h * (0.2 + i * 0.14);
      c.beginPath(); c.moveTo(w * 0.12, y); c.lineTo(w * (0.4 + r() * 0.4), y); c.stroke();
    }
  }, 1, 1);
}

/* ---------- مواد ---------- */
const MATS = {};
function M(key, opts) {
  if (!MATS[key]) MATS[key] = new THREE.MeshStandardMaterial(opts);
  return MATS[key];
}
function std(color, rough, metal, extra) {
  return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough == null ? 0.85 : rough, metalness: metal || 0 }, extra || {}));
}

/* ---------- هندسة مشتركة ---------- */
const GEO = {};
function boxGeo(w, h, d) {
  const k = 'b' + w + '|' + h + '|' + d;
  if (!GEO[k]) GEO[k] = new THREE.BoxGeometry(w, h, d);
  return GEO[k];
}
function mesh(geo, material, cast, recv) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast !== false;
  m.receiveShadow = recv !== false;
  return m;
}
function put(parent, obj, x, y, z, ry) {
  obj.position.set(x, y, z);
  if (ry) obj.rotation.y = ry;
  parent.add(obj);
  return obj;
}
function box(parent, w, h, d, material, x, y, z, ry) {
  return put(parent, mesh(boxGeo(w, h, d), material), x, y, z, ry);
}

/* ظل تلامس ناعم تحت الأثاث */
let _shadowTex = null;
function shadowTex() {
  if (_shadowTex) return _shadowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  grd.addColorStop(0, 'rgba(40,26,14,0.55)');
  grd.addColorStop(0.55, 'rgba(40,26,14,0.22)');
  grd.addColorStop(1, 'rgba(40,26,14,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  _shadowTex = new THREE.CanvasTexture(c);
  _shadowTex.colorSpace = THREE.SRGBColorSpace;
  return _shadowTex;
}
function contactShadow(parent, w, d, x, z, opacity) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: shadowTex(), transparent: true, opacity: opacity == null ? 0.9 : opacity, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.012, z);
  m.renderOrder = 1;
  parent.add(m);
  return m;
}

/* ---------- قطع الأثاث ---------- */
function deskUnit(w, d, opts) {
  opts = opts || {};
  const g = new THREE.Group();
  const top = mesh(boxGeo(w, 0.07, d), M('deskTop', { map: woodFloorTex(), color: '#B98A5E', roughness: 0.55 }));
  top.position.y = 0.74; g.add(top);
  /* حرف أمامي أغمق */
  box(g, w, 0.03, 0.03, M('woodEdge', { color: PAL.woodDark, roughness: 0.6 }), 0, 0.70, d / 2 - 0.02);

  /* أرجل مخروطية */
  const legMat = M('leg', { color: PAL.walnut, roughness: 0.62 });
  const lx = w / 2 - 0.1, lz = d / 2 - 0.1;
  [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]].forEach(p => {
    const leg = mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.72, 8), legMat);
    leg.position.set(p[0], 0.36, p[1]); g.add(leg);
  });
  /* وحدة أدراج */
  if (opts.drawers !== false) {
    const dw = Math.min(0.52, w * 0.34);
    box(g, dw, 0.6, d * 0.78, M('drawer', { color: PAL.wood, roughness: 0.6 }), w / 2 - dw / 2 - 0.05, 0.33, 0);
    for (let i = 0; i < 2; i++) {
      box(g, dw - 0.06, 0.015, 0.01, M('drawerLine', { color: '#3B2614', roughness: 0.8 }), w / 2 - dw / 2 - 0.05, 0.25 + i * 0.22, d * 0.39);
      box(g, 0.12, 0.022, 0.022, M('brass', { color: PAL.brass, roughness: 0.35, metalness: 0.8 }), w / 2 - dw / 2 - 0.05, 0.3 + i * 0.22, d * 0.4);
    }
  }
  return g;
}


function screenTex() {
  return tex('screen', 256, 160, (c, w, h) => {
    c.fillStyle = '#0D1519'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#16262E'; c.fillRect(0, 0, w, 20);
    c.fillStyle = '#C9A23F'; c.fillRect(6, 6, 8, 8);
    c.fillStyle = '#2A3F4A'; c.fillRect(20, 8, 46, 5);
    c.fillStyle = '#132029'; c.fillRect(0, 20, 38, h - 20);
    for (let i = 0; i < 5; i++) { c.fillStyle = i === 0 ? '#2F5566' : '#1E313B'; c.fillRect(6, 30 + i * 22, 26, 14); }
    const bars = ['#3E7C6A', '#8A6A2A', '#3B5F86', '#8E3B32'];
    for (let i = 0; i < 4; i++) { c.fillStyle = bars[i]; c.fillRect(48, 32 + i * 26, 30 + i * 14, 9); }
    for (let i = 0; i < 4; i++) { c.fillStyle = '#24373F'; c.fillRect(48 + 34 + i * 14, 32 + i * 26, 60 - i * 10, 9); }
    c.fillStyle = '#1B2C34'; c.fillRect(48, 138, w - 56, 12);
    c.fillStyle = '#4E8C79'; c.fillRect(48, 138, 96, 12);
  }, 1, 1);
}

function monitorUnit(scale) {
  const s = scale || 1;
  const g = new THREE.Group();
  const frame = mesh(boxGeo(0.62 * s, 0.38 * s, 0.035), M('screenFrame', { color: '#20211F', roughness: 0.5, metalness: 0.2 }));
  frame.position.y = 0.32 * s; g.add(frame);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58 * s, 0.34 * s),
    new THREE.MeshStandardMaterial({ map: screenTex(), emissiveMap: screenTex(), emissive: '#FFFFFF', emissiveIntensity: 0.42, roughness: 0.42 })
  );
  face.position.set(0, 0.32 * s, 0.021 * s); g.add(face);
  const neck = mesh(boxGeo(0.05 * s, 0.14 * s, 0.05 * s), M('metalDark', { color: '#2E302E', roughness: 0.45, metalness: 0.6 }));
  neck.position.y = 0.09 * s; g.add(neck);
  const foot = mesh(boxGeo(0.24 * s, 0.02 * s, 0.14 * s), M('metalDark', { color: '#2E302E', roughness: 0.45, metalness: 0.6 }));
  foot.position.y = 0.012 * s; g.add(foot);
  return g;
}

function keyboardUnit() {
  const g = new THREE.Group();
  box(g, 0.42, 0.022, 0.15, M('kbd', { color: '#33352F', roughness: 0.7 }), 0, 0.011, 0);
  for (let i = 0; i < 12; i++) {
    box(g, 0.026, 0.004, 0.02, M('kbdKey', { color: '#4A4C45', roughness: 0.6 }), -0.175 + (i % 6) * 0.07, 0.024, i < 6 ? -0.035 : 0.035);
  }
  return g;
}

function mugUnit(color) {
  const g = new THREE.Group();
  const cup = mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.095, 12), M('mug' + color, { color: color || '#D8D2C2', roughness: 0.4 }));
  cup.position.y = 0.048; g.add(cup);
  const h = mesh(new THREE.TorusGeometry(0.032, 0.008, 6, 12), M('mug' + color, { color: color || '#D8D2C2', roughness: 0.4 }));
  h.position.set(0.055, 0.05, 0); h.rotation.y = Math.PI / 2; g.add(h);
  return g;
}

function papersUnit(n) {
  const g = new THREE.Group();
  const r = seeded(n || 3);
  for (let i = 0; i < (n || 3); i++) {
    const p = mesh(boxGeo(0.21, 0.004, 0.29), M('paper', { color: i === 0 ? '#F6F1E2' : '#EFE8D6', roughness: 0.95 }), true, false);
    p.position.set((r() - 0.5) * 0.04, 0.003 + i * 0.005, (r() - 0.5) * 0.04);
    p.rotation.y = (r() - 0.5) * 0.4;
    g.add(p);
  }
  return g;
}

function booksStack(n) {
  const g = new THREE.Group();
  const cols = ['#8E3B32', '#3F5A46', '#2F4A6B', '#B08A3E', '#6B4A6B'];
  for (let i = 0; i < (n || 3); i++) {
    const b = mesh(boxGeo(0.24 - i * 0.015, 0.035, 0.17), M('book' + i, { color: cols[i % cols.length], roughness: 0.8 }), true, false);
    b.position.set(0, 0.017 + i * 0.036, 0);
    b.rotation.y = (i % 2 ? 1 : -1) * 0.06 * i;
    g.add(b);
  }
  return g;
}

function chairUnit(color) {
  const g = new THREE.Group();
  const fab = M('chairFab' + color, { map: fabricTex(), color: color || PAL.fabric, roughness: 0.95 });
  const seat = mesh(boxGeo(0.44, 0.075, 0.44), fab);
  seat.position.y = 0.45; g.add(seat);
  const back = mesh(boxGeo(0.44, 0.44, 0.07), fab);
  back.position.set(0, 0.68, -0.19); back.rotation.x = -0.09; g.add(back);
  const pole = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.36, 8), M('metalDark', { color: '#2E302E', roughness: 0.45, metalness: 0.6 }));
  pole.position.y = 0.22; g.add(pole);
  for (let i = 0; i < 5; i++) {
    const leg = mesh(boxGeo(0.26, 0.03, 0.045), M('metalDark', { color: '#2E302E', roughness: 0.45, metalness: 0.6 }));
    leg.position.set(Math.cos(i * Math.PI * 2 / 5) * 0.13, 0.05, Math.sin(i * Math.PI * 2 / 5) * 0.13);
    leg.rotation.y = -i * Math.PI * 2 / 5;
    g.add(leg);
  }
  return g;
}

function plantUnit(size, seed) {
  const s = size || 1;
  const r = seeded(seed || 5);
  const g = new THREE.Group();
  const pot = mesh(new THREE.CylinderGeometry(0.13 * s, 0.1 * s, 0.2 * s, 12), M('pot', { color: PAL.pot, roughness: 0.75 }));
  pot.position.y = 0.1 * s; g.add(pot);
  const soil = mesh(new THREE.CylinderGeometry(0.115 * s, 0.115 * s, 0.02 * s, 12), M('soil', { color: '#3B2A1C', roughness: 1 }), false, true);
  soil.position.y = 0.2 * s; g.add(soil);
  const leafMat = M('leaf', { color: PAL.leaf, roughness: 0.9 });
  const leafMat2 = M('leaf2', { color: PAL.leaf2, roughness: 0.9 });
  const n = 7 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const leaf = mesh(new THREE.SphereGeometry(0.11 * s, 8, 6), i % 3 === 0 ? leafMat2 : leafMat);
    const a = i * 2.4;
    leaf.position.set(Math.cos(a) * 0.1 * s, (0.28 + (i % 4) * 0.1) * s, Math.sin(a) * 0.1 * s);
    leaf.scale.set(1, 0.55, 1);
    leaf.rotation.z = Math.cos(a) * 0.5;
    g.add(leaf);
  }
  return g;
}

function bookcase(w, h, d, seed) {
  const g = new THREE.Group();
  const r = seeded(seed || 3);
  const wood = M('shelfWood', { color: PAL.wood, roughness: 0.62 });
  box(g, w, 0.05, d, wood, 0, h, 0);                       /* سقف */
  box(g, 0.05, h, d, wood, -w / 2 + 0.025, h / 2, 0);
  box(g, 0.05, h, d, wood, w / 2 - 0.025, h / 2, 0);
  box(g, w, h, 0.04, M('shelfBack', { color: PAL.woodDark, roughness: 0.8 }), 0, h / 2, -d / 2 + 0.02);
  const shelves = 4;
  const bookCols = ['#8E3B32', '#3F5A46', '#2F4A6B', '#B08A3E', '#6B4A6B', '#A8632F', '#3E6B6B'];
  for (let s = 0; s <= shelves; s++) {
    const y = (h / shelves) * s;
    box(g, w - 0.1, 0.035, d - 0.03, wood, 0, y, 0);
    if (s === shelves) continue;
    /* كتب على الرف */
    let x = -w / 2 + 0.1;
    while (x < w / 2 - 0.16) {
      const bw = 0.03 + r() * 0.03, bh = 0.2 + r() * 0.1;
      const b = mesh(boxGeo(bw, bh, d * 0.62), M('bk' + Math.floor(r() * bookCols.length), { color: bookCols[Math.floor(r() * bookCols.length)], roughness: 0.85 }), true, false);
      b.position.set(x + bw / 2, y + 0.02 + bh / 2, 0);
      g.add(b);
      x += bw + 0.008;
      if (r() > 0.82) x += 0.06;
    }
  }
  /* نبتة صغيرة على الرف العلوي */
  const p = plantUnit(0.7, 9); p.position.set(w / 2 - 0.22, h - 0.02, 0); g.add(p);
  return g;
}

function frameUnit(w, h, seed, accent) {
  const g = new THREE.Group();
  box(g, w, h, 0.04, M('frameWood', { color: PAL.walnut, roughness: 0.55 }), 0, 0, 0);
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.06, h - 0.06),
    new THREE.MeshStandardMaterial({ map: artTex(seed, accent || PAL.olive), roughness: 0.9 })
  );
  art.position.z = 0.023; g.add(art);
  return g;
}


function windowUnit(w, h) {
  const g = new THREE.Group();
  const frameMat = M('winFrame', { color: '#F3ECDB', roughness: 0.7 });
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.08, h - 0.08),
    new THREE.MeshStandardMaterial({ color: '#FFF4DC', emissive: '#FFE9BE', emissiveIntensity: 0.85, roughness: 0.35 })
  );
  glass.position.z = 0.02; g.add(glass);
  /* ضلف + عارض */
  box(g, w, 0.07, 0.09, frameMat, 0, h / 2, 0.03);
  box(g, w, 0.07, 0.09, frameMat, 0, -h / 2, 0.03);
  box(g, 0.07, h, 0.09, frameMat, -w / 2, 0, 0.03);
  box(g, 0.07, h, 0.09, frameMat, w / 2, 0, 0.03);
  box(g, 0.05, h, 0.06, frameMat, 0, 0, 0.03);
  box(g, w, 0.05, 0.06, frameMat, 0, h * 0.08, 0.03);
  /* حوضة */
  box(g, w + 0.18, 0.06, 0.2, M('winSill', { color: '#EFE6D2', roughness: 0.6 }), 0, -h / 2 - 0.03, 0.08);
  return g;
}

function clockUnit() {
  const g = new THREE.Group();
  const body = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.045, 20), M('clockBody', { color: PAL.walnut, roughness: 0.55 }));
  body.rotation.x = Math.PI / 2; g.add(body);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.145, 20), M('clockFace', { color: '#F4EEDD', roughness: 0.85 }));
  face.position.z = 0.024; g.add(face);
  const handMat = M('clockHand', { color: '#2B241C', roughness: 0.6 });
  const h1 = box(g, 0.012, 0.09, 0.008, handMat, 0, 0.04, 0.028); h1.rotation.z = 0.4;
  const h2 = box(g, 0.008, 0.115, 0.008, handMat, 0.03, 0.0, 0.028); h2.rotation.z = -1.1;
  return g;
}

function lampCeiling() {
  const g = new THREE.Group();
  const plate = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12), M('beam', { color: PAL.walnut, roughness: 0.6 }), false, false);
  plate.position.y = 0.16; g.add(plate);
  const cord = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 6), M('cord', { color: '#2A241E', roughness: 0.8 }), false, false);
  cord.position.y = 0.02; g.add(cord);
  const shade = mesh(new THREE.ConeGeometry(0.24, 0.2, 18, 1, true), M('shade', { color: PAL.oliveDark, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide }));
  shade.position.y = -0.1; shade.rotation.x = Math.PI; g.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: '#FFF3D4', emissive: '#FFD79A', emissiveIntensity: 2.4, roughness: 0.4 }));
  bulb.position.y = -0.13; g.add(bulb);
  return g;
}

function deskLamp() {
  const g = new THREE.Group();
  const base = mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.025, 12), M('brass', { color: PAL.brass, roughness: 0.4, metalness: 0.7 }));
  base.position.y = 0.012; g.add(base);
  const arm = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), M('brass', { color: PAL.brass, roughness: 0.4, metalness: 0.7 }));
  arm.position.set(0, 0.19, 0); arm.rotation.z = 0.28; g.add(arm);
  const shade = mesh(new THREE.ConeGeometry(0.09, 0.1, 14, 1, true), M('brassShade', { color: '#8E6B24', roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide }));
  shade.position.set(-0.06, 0.36, 0); shade.rotation.z = 0.5; g.add(shade);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.07, 12), new THREE.MeshStandardMaterial({ color: '#FFEFC8', emissive: '#FFC978', emissiveIntensity: 1.8, roughness: 0.5 }));
  glow.position.set(-0.06, 0.325, 0); glow.rotation.x = -Math.PI / 2; g.add(glow);
  return g;
}

function whiteboard(w) {
  const g = new THREE.Group();
  box(g, w + 0.06, 0.66, 0.03, M('wbFrame', { color: '#9AA0A6', roughness: 0.35, metalness: 0.6 }), 0, 0, 0);
  box(g, w, 0.6, 0.02, M('wbFace', { color: '#F7F5EE', roughness: 0.55 }), 0, 0, 0.02);
  /* شخبطة */
  const inkCols = ['#8E3B32', '#2F4A6B', '#3F5A46'];
  for (let i = 0; i < 5; i++) {
    const l = box(g, w * (0.2 + (i % 3) * 0.12), 0.012, 0.004, M('ink' + (i % 3), { color: inkCols[i % 3], roughness: 0.8 }), -w * 0.22 + (i % 2) * 0.1, 0.18 - i * 0.09, 0.032);
    l.castShadow = false;
  }
  /* حامل أقلام */
  box(g, w * 0.3, 0.03, 0.06, M('wbFrame', { color: '#9AA0A6', roughness: 0.35, metalness: 0.6 }), 0, -0.34, 0.04);
  return g;
}

function stickyBoard(w, h, notes, accent) {
  const g = new THREE.Group();
  box(g, w, h, 0.03, M('cork', { color: '#B98A5E', roughness: 0.95 }), 0, 0, 0);
  box(g, w + 0.05, 0.04, 0.04, M('frameWood', { color: PAL.walnut, roughness: 0.55 }), 0, h / 2, 0);
  box(g, w + 0.05, 0.04, 0.04, M('frameWood', { color: PAL.walnut, roughness: 0.55 }), 0, -h / 2, 0);
  const cols = ['#F2C63C', '#E07B54', '#7FB48A', '#8FB2DE', '#EFE0A8'];
  for (let i = 0; i < notes; i++) {
    const nx = -w / 2 + 0.18 + (i % 3) * ((w - 0.36) / 3);
    const ny = h / 2 - 0.19 - Math.floor(i / 3) * 0.28;
    const n = mesh(boxGeo(0.19, 0.19, 0.006), M('note' + (i % cols.length), { color: cols[i % cols.length], roughness: 0.95 }), false, false);
    n.position.set(nx, ny, 0.02);
    n.rotation.z = (i % 2 ? 1 : -1) * 0.05;
    g.add(n);
    for (let k = 0; k < 3; k++) {
      box(g, 0.12 - k * 0.02, 0.008, 0.004, M('noteInk', { color: 'rgba(60,50,40,1)', roughness: 0.9 }), nx, ny + 0.04 - k * 0.035, 0.025).castShadow = false;
    }
  }
  return g;
}

/* ---------- الأشخاص ---------- */
function personUnit(a, opts) {
  const g = new THREE.Group();
  const shirt = a.shirt || '#BFC7D1';
  const bodyMat = new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.92 });
  const skinMat = M('skin', { color: '#D9B08C', roughness: 0.85 });
  const hairMat = M('hair', { color: '#2A2118', roughness: 0.95 });

  if (a.kind === 'robot') {
    const body = mesh(boxGeo(0.3, 0.36, 0.24), new THREE.MeshStandardMaterial({ color: shirt, roughness: 0.35, metalness: 0.55 }));
    body.position.y = 0.52; g.add(body);
    const head = mesh(boxGeo(0.24, 0.2, 0.2), M('metalLight', { color: '#D6D9D2', roughness: 0.3, metalness: 0.6 }));
    head.position.y = 0.82; g.add(head);
    const eye = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.035), new THREE.MeshStandardMaterial({ color: '#8FE3FF', emissive: '#54C4EA', emissiveIntensity: 2.2 }));
    eye.position.set(0, 0.83, 0.101); g.add(eye);
    const pole = mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.34, 10), M('metalDark', { color: '#2E302E', roughness: 0.45, metalness: 0.6 }));
    pole.position.y = 0.17; g.add(pole);
    const base = mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.04, 14), M('metalDark', { color: '#2E302E', roughness: 0.45, metalness: 0.6 }));
    base.position.y = 0.02; g.add(base);
    const ant = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.1, 6), M('metalDark', { color: '#2E302E', roughness: 0.45, metalness: 0.6 }));
    ant.position.y = 0.95; g.add(ant);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), new THREE.MeshStandardMaterial({ color: '#FFD79A', emissive: '#FFB65C', emissiveIntensity: 1.6 }));
    tip.position.y = 1.0; g.add(tip);
    return g;
  }

  /* جسم + رأس + شعر + دراعين — قاعد على الكرسي */
  const pants = M('pants', { color: '#3B3F49', roughness: 0.9 });
  const sit = opts === undefined ? true : opts;
  const hipY = sit ? 0.52 : 0.62;

  const torso = mesh(new THREE.CapsuleGeometry(0.13, 0.3, 4, 10), bodyMat);
  torso.position.y = hipY + 0.19; g.add(torso);
  const shoulders = mesh(new THREE.CapsuleGeometry(0.105, 0.16, 4, 10), bodyMat);
  shoulders.position.y = hipY + 0.33; shoulders.rotation.z = Math.PI / 2; shoulders.scale.set(1, 1, 0.86); g.add(shoulders);
  const neck = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.06, 8), skinMat);
  neck.position.y = hipY + 0.40; g.add(neck);
  const head = mesh(new THREE.SphereGeometry(0.115, 14, 12), skinMat);
  head.position.y = hipY + 0.50; g.add(head);
  const hair = mesh(new THREE.SphereGeometry(0.118, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hair.position.y = hipY + 0.515; g.add(hair);
  [-0.042, 0.042].forEach(dx => {
    const eye = mesh(new THREE.SphereGeometry(0.014, 6, 6), M('eyeDark', { color: '#241C16', roughness: 0.4 }), false, false);
    eye.position.set(dx, hipY + 0.505, -0.104); g.add(eye);
  });

  if (sit) {
    /* فخد وساق قدامه */
    [-0.075, 0.075].forEach(dx => {
      const thigh = mesh(boxGeo(0.105, 0.1, 0.34), pants);
      thigh.position.set(dx, hipY - 0.02, -0.16); g.add(thigh);
      const shin = mesh(boxGeo(0.095, 0.36, 0.1), pants);
      shin.position.set(dx, hipY - 0.22, -0.31); g.add(shin);
      const shoe = mesh(boxGeo(0.1, 0.05, 0.16), M('shoe', { color: '#2A2622', roughness: 0.7 }));
      shoe.position.set(dx, hipY - 0.41, -0.34); g.add(shoe);
    });
    const armL = mesh(new THREE.CapsuleGeometry(0.038, 0.24, 3, 8), bodyMat);
    armL.position.set(-0.165, hipY + 0.16, -0.07); armL.rotation.x = -0.55; armL.rotation.z = 0.12; g.add(armL);
    const armR = mesh(new THREE.CapsuleGeometry(0.038, 0.24, 3, 8), bodyMat);
    armR.position.set(0.165, hipY + 0.16, -0.07); armR.rotation.x = -0.55; armR.rotation.z = -0.12; g.add(armR);
  } else {
    const armL = mesh(new THREE.CapsuleGeometry(0.04, 0.26, 3, 8), bodyMat);
    armL.position.set(-0.17, 0.6, 0.02); armL.rotation.z = 0.22; g.add(armL);
    const armR = mesh(new THREE.CapsuleGeometry(0.04, 0.26, 3, 8), bodyMat);
    armR.position.set(0.17, 0.6, 0.02); armR.rotation.z = -0.22; g.add(armR);
  }

  if (a.manager) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.018, 6, 18), new THREE.MeshStandardMaterial({ color: '#E8C766', emissive: '#8A6A16', emissiveIntensity: 0.6, metalness: 0.7, roughness: 0.3 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.04; g.add(ring);
  }
  return g;
}

/* ==========================================================================
   بناء الغرفة
   ========================================================================== */
export function buildRoom(room, agents, opts) {
  opts = opts || {};
  const W = room.w, H = room.h;
  const accent = opts.accent || room.color || PAL.terracotta;
  const g = new THREE.Group();
  g.name = 'room-' + room.id;
  const spots = [];

  const WALL_H = opts.wallH || 2.4;
  const WALL_T = 0.26;

  /* ---------- القاعدة (بيت مقطوع على ستاند) ----------
     opts.plinth === false لما الغرفة تتركّب جوّه مبنى كامل على بلاطة واحدة. */
  if (opts.plinth !== false) {
    const plinth1 = mesh(boxGeo(W + 0.7, 0.24, H + 0.7), M('stone', { color: PAL.stone, roughness: 0.9 }));
    plinth1.position.y = -0.24; g.add(plinth1);
    const plinth2 = mesh(boxGeo(W + 1.15, 0.16, H + 1.15), M('stone2', { color: PAL.stoneDark, roughness: 0.92 }));
    plinth2.position.y = -0.44; g.add(plinth2);
  }

  /* ---------- الأرضية ---------- */
  const floorMat = new THREE.MeshStandardMaterial({ map: woodFloorTex(), color: '#AC9680', roughness: 0.68 });
  const floor = mesh(boxGeo(W, 0.12, H), floorMat);
  floor.position.y = -0.06; g.add(floor);
  /* حواف الأرضية خشب */
  box(g, W + 0.06, 0.1, 0.06, M('floorEdge', { color: PAL.woodDark, roughness: 0.6 }), 0, -0.06, H / 2);
  box(g, 0.06, 0.1, H + 0.06, M('floorEdge', { color: PAL.woodDark, roughness: 0.6 }), -W / 2, -0.06, 0);

  /* ---------- الحوائط (الضلعان البعيدان بس) ---------- */
  const wallBody = M('wall', { color: PAL.cream, roughness: 0.96 });
  const wallOlive = M('wallOlive', { color: PAL.olive, roughness: 0.94 });
  const woodTrim = M('woodTrim', { color: PAL.walnut, roughness: 0.58 });

  function wall(len, isX, pos) {
    const wg = new THREE.Group();
    const t = WALL_T;
    /* جسم الحائط */
    const body = mesh(isX ? boxGeo(len, WALL_H, t) : boxGeo(t, WALL_H, len), wallBody);
    body.position.y = WALL_H / 2; wg.add(body);
    /* وزنك زيتي أسفل */
    const wz = 0.85;
    const wain = mesh(isX ? boxGeo(len, wz, t + 0.02) : boxGeo(t + 0.02, wz, len), wallOlive);
    wain.position.y = wz / 2; wg.add(wain);
    /* حرف خشب فوق الوزنك + تحت */
    const rail = mesh(isX ? boxGeo(len, 0.05, t + 0.05) : boxGeo(t + 0.05, 0.05, len), woodTrim);
    rail.position.y = wz; wg.add(rail);
    const skirt = mesh(isX ? boxGeo(len, 0.09, t + 0.04) : boxGeo(t + 0.04, 0.09, len), woodTrim);
    skirt.position.y = 0.045; wg.add(skirt);
    /* كاب خشب فوق الحائط */
    const cap = mesh(isX ? boxGeo(len + 0.1, 0.12, t + 0.1) : boxGeo(t + 0.1, 0.12, len + 0.1), woodTrim);
    cap.position.y = WALL_H + 0.06; wg.add(cap);
    wg.position.copy(pos);
    g.add(wg);
    return wg;
  }
  /* الحائط الخلفي (z سالب) والجانبي (x سالب) */
  wall(W + WALL_T, true, new THREE.Vector3(0, 0, -H / 2 - WALL_T / 2));
  wall(H, false, new THREE.Vector3(-W / 2 - WALL_T / 2, 0, 0));
  /* عمود خشب في الركن */
  const post = mesh(boxGeo(0.34, WALL_H + 0.12, 0.34), woodTrim);
  post.position.set(-W / 2 - WALL_T / 2, (WALL_H + 0.12) / 2, -H / 2 - WALL_T / 2);
  g.add(post);


  /* ---------- السجاد ---------- */
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(W * 0.58, H * 0.48),
    new THREE.MeshStandardMaterial({ map: rugTex(accent), roughness: 0.98 })
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.35, 0.008, 0.45);
  rug.receiveShadow = true;
  g.add(rug);

  /* ---------- أثاث القسم ---------- */
  const zBack = -H / 2;
  const xLeft = -W / 2;

  /* مكتب المدير في الركن البعيد */
  const mgr = deskUnit(1.85, 0.9, {});
  mgr.position.set(1.55, 0, zBack + 1.15);
  g.add(mgr);
  contactShadow(g, 2.6, 1.5, 1.55, zBack + 1.15, 0.85);
  put(mgr, monitorUnit(1), -0.35, 0.775, -0.1);
  put(mgr, keyboardUnit(), -0.35, 0.775, 0.22);
  put(mgr, papersUnit(4), 0.5, 0.775, 0.1);
  put(mgr, mugUnit('#B5623C'), 0.78, 0.775, -0.18);
  put(mgr, booksStack(2), -0.78, 0.775, 0.16);
  const dl = deskLamp(); dl.position.set(0.72, 0.775, -0.3); mgr.add(dl);
  const mgrChair = chairUnit(PAL.fabricDark);
  mgrChair.position.set(1.55, 0, zBack + 1.95); mgrChair.rotation.y = Math.PI;
  g.add(mgrChair);

  /* ٣ مكاتب موظفين — صف قدام بعض */
  const deskSpots = [
    { x: -1.75, z: -0.55 },
    { x: 0.15, z: -0.55 },
    { x: -1.75, z: 1.35 }
  ];
  deskSpots.forEach((sp, i) => {
    const d = deskUnit(1.5, 0.82, {});
    d.position.set(sp.x, 0, sp.z);
    g.add(d);
    contactShadow(g, 2.1, 1.35, sp.x, sp.z, 0.8);
    put(d, monitorUnit(0.95), -0.12, 0.775, -0.12);
    put(d, keyboardUnit(), -0.12, 0.775, 0.2);
    if (i === 0) { put(d, papersUnit(3), 0.42, 0.775, 0.05); put(d, mugUnit('#D8D2C2'), 0.6, 0.775, -0.22); }
    if (i === 1) { put(d, booksStack(3), 0.45, 0.775, 0.02); }
    if (i === 2) { put(d, papersUnit(2), 0.4, 0.775, -0.1); const p = plantUnit(0.5, 11); p.position.set(0.6, 0.775, 0.22); d.add(p); }
    const ch = chairUnit(PAL.fabric);
    ch.position.set(sp.x + 0.05, 0, sp.z + 0.78);
    ch.rotation.y = Math.PI;
    g.add(ch);
  });

  /* مكتبة على الحائط الخلفي */
  const bc = bookcase(1.7, 1.9, 0.42, 4);
  bc.position.set(-2.35, 0, zBack + 0.3);
  g.add(bc);
  contactShadow(g, 2.2, 0.9, -2.35, zBack + 0.3, 0.7);

  /* لوحة تخطيط (ستيكي نوتس) على الحائط الخلفي */
  const notes = Math.max(3, Math.min(9, opts.notes || 5));
  const board = stickyBoard(1.0, 0.72, notes, accent);
  board.position.set(-0.3, 1.52, zBack + 0.035);
  g.add(board);

  /* لوحات على الحائط */
  const f1 = frameUnit(0.62, 0.78, 3, accent); f1.position.set(1.15, 1.62, zBack + 0.03); g.add(f1);
  const f2 = frameUnit(0.5, 0.62, 8, PAL.olive); f2.position.set(2.05, 1.72, zBack + 0.03); g.add(f2);
  const clk = clockUnit(); clk.position.set(2.62, 1.5, zBack + 0.03); g.add(clk);

  /* شباك على الحائط الجانبي + ضوء نهار */
  const win = windowUnit(1.75, 1.15);
  win.position.set(xLeft + 0.02, 1.62, 0.35);
  win.rotation.y = Math.PI / 2;
  g.add(win);
  const dayLight = new THREE.PointLight('#FFEFD6', 7, 7.5, 2);
  dayLight.position.set(xLeft + 0.85, 1.75, 0.35);
  g.add(dayLight);
  /* نبتة على حوضة الشباك */
  const sillPlant = plantUnit(0.75, 23);
  sillPlant.position.set(xLeft + 0.12, 1.06, -0.35);
  g.add(sillPlant);

  /* وايتبورد على الحائط الخلفي */
  const wb = whiteboard(1.5);
  wb.position.set(xLeft + 0.15, 1.5, 2.0);
  wb.rotation.y = Math.PI / 2;
  g.add(wb);

  /* سايدبورد على الحائط الخلفي: كنكة وكوبايات */
  const side = new THREE.Group();
  box(side, 1.9, 0.6, 0.42, M('cabinet', { color: PAL.wood, roughness: 0.62 }), 0, 0.3, 0);
  box(side, 1.96, 0.05, 0.46, M('cabTop', { color: PAL.woodLight, roughness: 0.5 }), 0, 0.625, 0);
  [-0.48, 0.48].forEach(dx => {
    box(side, 0.88, 0.48, 0.02, M('cabDoor', { color: '#6B4423', roughness: 0.66 }), dx, 0.31, 0.215);
    box(side, 0.12, 0.02, 0.03, M('brass', { color: PAL.brass, roughness: 0.35, metalness: 0.8 }), dx, 0.36, 0.235);
  });
  const kettle = mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 12), M('kettle', { color: '#3B4A44', roughness: 0.35, metalness: 0.5 }));
  kettle.position.set(-0.55, 0.73, 0); side.add(kettle);
  const spout = mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.12, 8), M('kettle', { color: '#3B4A44', roughness: 0.35, metalness: 0.5 }));
  spout.position.set(-0.42, 0.76, 0); spout.rotation.z = 0.9; side.add(spout);
  for (let i = 0; i < 3; i++) { const c = mugUnit(i === 1 ? '#B5623C' : '#D8D2C2'); c.position.set(-0.1 + i * 0.13, 0.65, 0.02 + (i % 2) * 0.08); side.add(c); }
  put(side, booksStack(3), 0.6, 0.65, 0);
  const sp = plantUnit(0.8, 17); sp.position.set(0.82, 0.65, -0.06); side.add(sp);
  side.position.set(-0.05, 0, zBack + 0.24);
  g.add(side);
  contactShadow(g, 2.3, 0.9, -0.05, zBack + 0.24, 0.65);

  /* أباجورة أرضية */
  const fl = new THREE.Group();
  const flBase = mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.04, 14), M('brass', { color: PAL.brass, roughness: 0.4, metalness: 0.7 }));
  flBase.position.y = 0.02; fl.add(flBase);
  const flPole = mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 8), M('brass', { color: PAL.brass, roughness: 0.4, metalness: 0.7 }));
  flPole.position.y = 0.77; fl.add(flPole);
  const flShade = mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.22, 16, 1, true), M('shade2', { color: '#D8C69E', roughness: 0.9, side: THREE.DoubleSide, emissive: '#FFC978', emissiveIntensity: 0.22 }));
  flShade.position.y = 1.62; fl.add(flShade);
  const flGlow = new THREE.PointLight('#FFD9A6', 2.2, 3.6, 2);
  flGlow.position.y = 1.55; fl.add(flGlow);
  fl.position.set(0.62, 0, H / 2 - 0.62);
  g.add(fl);
  contactShadow(g, 0.9, 0.9, 0.62, H / 2 - 0.62, 0.55);

  /* كراتين على الأرض */
  const bx1 = box(g, 0.4, 0.32, 0.34, M('carton', { color: '#B4864F', roughness: 0.95 }), -2.9, 0.16, H / 2 - 0.6, 0.2);
  box(g, 0.41, 0.02, 0.1, M('tape', { color: '#D9C9A4', roughness: 0.9 }), -2.9, 0.33, H / 2 - 0.6, 0.2);
  const bx2 = box(g, 0.34, 0.26, 0.3, M('carton', { color: '#B4864F', roughness: 0.95 }), -2.55, 0.13, H / 2 - 0.35, -0.35);

  /* دولاب ملفات + طابعة على اليمين */
  const cab = new THREE.Group();
  box(cab, 0.62, 0.92, 0.5, M('filing', { color: '#6E6353', roughness: 0.7 }), 0, 0.46, 0);
  for (let i = 0; i < 3; i++) {
    box(cab, 0.56, 0.26, 0.02, M('filingDoor', { color: '#7C7161', roughness: 0.7 }), 0, 0.2 + i * 0.29, 0.255);
    box(cab, 0.16, 0.025, 0.03, M('brass', { color: PAL.brass, roughness: 0.35, metalness: 0.8 }), 0, 0.2 + i * 0.29, 0.275);
  }
  const printer = mesh(boxGeo(0.46, 0.22, 0.36), M('printer', { color: '#E9E4D6', roughness: 0.6 }), true, true);
  printer.position.set(0, 1.03, 0); cab.add(printer);
  box(cab, 0.4, 0.02, 0.28, M('printerTray', { color: '#CFC8B6', roughness: 0.7 }), 0, 1.15, 0.02);
  put(cab, papersUnit(3), 0.0, 0.93, 0.02);
  cab.position.set(W / 2 - 0.45, 0, 0.35);
  cab.rotation.y = -0.35;
  g.add(cab);
  contactShadow(g, 1.0, 0.9, W / 2 - 0.45, 0.35, 0.6);

  /* سلة مهملات تحت مكتب */
  const bin = mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.28, 12), M('bin', { color: '#5A5147', roughness: 0.8 }));
  bin.position.set(0.85, 0.14, 0.2); g.add(bin);

  /* رف على الحائط فوق السايدبورد */
  const shelf = new THREE.Group();
  box(shelf, 1.9, 0.05, 0.26, M('shelfWood2', { color: PAL.wood, roughness: 0.62 }), 0, 0, 0);
  box(shelf, 0.04, 0.16, 0.04, M('shelfWood2', { color: PAL.wood, roughness: 0.62 }), -0.8, -0.1, 0.02);
  box(shelf, 0.04, 0.16, 0.04, M('shelfWood2', { color: PAL.wood, roughness: 0.62 }), 0.8, -0.1, 0.02);
  const sp1 = plantUnit(0.6, 31); sp1.position.set(-0.7, 0.03, 0); shelf.add(sp1);
  const sp2 = plantUnit(0.5, 37); sp2.position.set(0.72, 0.03, 0); shelf.add(sp2);
  for (let i = 0; i < 4; i++) {
    box(shelf, 0.05, 0.26 - (i % 2) * 0.03, 0.19, M('binder' + i, { color: ['#8E3B32', '#2F4A6B', '#3F5A46', '#B08A3E'][i], roughness: 0.8 }), -0.24 + i * 0.075, 0.13, 0);
  }
  shelf.position.set(-0.05, 2.08, zBack + 0.16);
  g.add(shelf);

  /* ترابيزة صغيرة جنب كرسي الاسترخاء */
  const side2 = new THREE.Group();
  const top2 = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 18), M('deskTop', { map: woodFloorTex(), color: '#B98A5E', roughness: 0.55 }));
  top2.position.y = 0.46; side2.add(top2);
  const leg2 = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.46, 8), M('metalDark', { color: '#2E302E', roughness: 0.45, metalness: 0.6 }));
  leg2.position.y = 0.23; side2.add(leg2);
  const foot2 = mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.03, 14), M('metalDark', { color: '#2E302E', roughness: 0.45, metalness: 0.6 }));
  foot2.position.y = 0.015; side2.add(foot2);
  const mag = mesh(boxGeo(0.2, 0.012, 0.27), M('mag', { color: '#EFE6D0', roughness: 0.9 }), false, false);
  mag.position.set(0.02, 0.49, 0.02); mag.rotation.y = 0.4; side2.add(mag);
  const cup2 = mugUnit('#B5623C'); cup2.position.set(-0.14, 0.485, -0.1); side2.add(cup2);
  side2.position.set(1.95, 0, H / 2 - 1.5);
  g.add(side2);
  contactShadow(g, 0.85, 0.85, 1.95, H / 2 - 1.5, 0.5);

  /* نباتات */
  const p1 = plantUnit(1.5, 3); p1.position.set(xLeft + 0.45, 0, zBack + 0.5); g.add(p1);
  contactShadow(g, 1.1, 1.1, xLeft + 0.45, zBack + 0.5, 0.6);
  const p2 = plantUnit(1.9, 7); p2.position.set(W / 2 - 0.5, 0, H / 2 - 0.55); g.add(p2);
  contactShadow(g, 1.3, 1.3, W / 2 - 0.5, H / 2 - 0.55, 0.6);
  const p3 = plantUnit(1.1, 13); p3.position.set(-0.9, 0, H / 2 - 0.45); g.add(p3);

  /* كرسي استرخاء صغير في الركن */
  const lounge = chairUnit('#A8734E');
  lounge.position.set(2.75, 0, H / 2 - 1.35);
  lounge.rotation.y = -2.2;
  g.add(lounge);
  contactShadow(g, 1.1, 1.1, 2.75, H / 2 - 1.35, 0.6);

  /* ---------- الإضاءة ---------- */
  const lamp = lampCeiling();
  lamp.position.set(-0.2, 2.0, 0.2);
  g.add(lamp);
  const roomLight = new THREE.PointLight('#FFD9A6', 14, 9.5, 2);
  roomLight.position.set(-0.2, 1.9, 0.2);
  roomLight.castShadow = false;
  g.add(roomLight);
  const deskGlow = new THREE.PointLight('#FFC98A', 2.4, 3.2, 2);
  deskGlow.position.set(0.72, 1.15, zBack + 0.85);
  g.add(deskGlow);

  /* ---------- الأشخاص ---------- */
  const people = (agents || []).filter(a => a && a.roomId === room.id);
  const humans = people.filter(a => a.kind !== 'robot');
  const robots = people.filter(a => a.kind === 'robot');

  const seatSpots = [
    { x: deskSpots[0].x + 0.05, z: deskSpots[0].z + 0.78, ry: Math.PI },
    { x: deskSpots[1].x + 0.05, z: deskSpots[1].z + 0.78, ry: Math.PI },
    { x: deskSpots[2].x + 0.05, z: deskSpots[2].z + 0.78, ry: Math.PI },
    { x: 2.75, z: H / 2 - 1.35, ry: -2.2 }
  ];

  humans.forEach((a, i) => {
    const isMgr = a.manager || a.id === 'm-' + (room.dept || '');
    const u = personUnit(a);
    let x, z, ry;
    if (isMgr) { x = 1.55; z = zBack + 1.95; ry = Math.PI; }
    else { const s = seatSpots[i % seatSpots.length]; x = s.x; z = s.z; ry = s.ry; }
    u.position.set(x, 0, z);
    u.rotation.y = ry || 0;
    u.scale.setScalar(1.1);
    u.userData.agent = a;
    g.add(u);
    spots.push({ kind: 'person', data: a, x, y: 1.22, z });
  });

  robots.forEach((a, i) => {
    const u = personUnit(a);
    const pos = [
      { x: -0.55, z: 0.9 },
      { x: 1.05, z: 0.35 },
      { x: 2.2, z: 0.9 }
    ][i % 3];
    u.position.set(pos.x, 0, pos.z);
    u.rotation.y = -0.6 + i * 0.5;
    u.userData.agent = a;
    g.add(u);
    spots.push({ kind: 'person', data: a, x: pos.x, y: 1.02, z: pos.z });
  });

  /* نقطة اختيار الغرفة */
  const picker = mesh(boxGeo(W, 0.14, H), new THREE.MeshBasicMaterial({ visible: false }), false, false);
  picker.position.y = 0.02;
  picker.userData.room = room;
  g.add(picker);

  g.userData = { room, spots, picker, W, H, wallH: WALL_H };
  return g;
}


/* ==========================================================================
   أثاث حسب نوع الغرفة — بيتركّب فوق الطقم الأساسي في buildRoom.
   كل نوع غرفة بياخد قطعة أو اتنين بتخليها تتعرّف من بعيد:
   طربيزة اجتماعات، كاونتر استقبال، دواليب ملفات، رينج لايت، أرائك…
   ========================================================================== */
export function addRoomProps(g, room, opts) {
  opts = opts || {};
  const W = room.w, H = room.h;
  const zBack = -H / 2, xBack = -W / 2;
  const t = room.type;

  const longTable = (w, d, x, z, seats) => {
    const tb = deskUnit(w, d, {});
    tb.position.set(x, 0, z);
    g.add(tb);
    const n = seats || Math.max(2, Math.round(w / 0.85));
    for (let i = 0; i < n; i++) {
      const px = x - w / 2 + 0.45 + i * (w - 0.9) / Math.max(1, n - 1);
      const a = chairUnit(PAL.fabric); a.position.set(px, 0, z + d / 2 + 0.26); a.rotation.y = Math.PI; g.add(a);
      const b = chairUnit(PAL.fabric); b.position.set(px, 0, z - d / 2 - 0.26); g.add(b);
    }
  };

  const counter = (w, x, z) => {
    const c = new THREE.Group();
    box(c, w, 1.02, 0.52, M('counter', { color: PAL.wood, roughness: 0.55 }), 0, 0.51, 0);
    box(c, w + 0.08, 0.06, 0.6, M('counterTop', { color: '#E9E2D2', roughness: 0.4 }), 0, 1.05, 0);
    const m = monitorUnit(0.75); m.position.set(-w * 0.2, 1.08, 0.02); c.add(m);
    const m2 = monitorUnit(0.7); m2.position.set(w * 0.2, 1.08, 0.02); c.add(m2);
    c.position.set(x, 0, z); g.add(c);
  };

  const sofa = (w, x, z, ry) => {
    const s2 = new THREE.Group();
    const fab = M('sofaFab', { map: fabricTex(), color: PAL.sage, roughness: 0.96 });
    box(s2, w, 0.34, 0.82, fab, 0, 0.22, 0);
    box(s2, w, 0.42, 0.16, fab, 0, 0.52, -0.32);
    box(s2, 0.16, 0.4, 0.82, fab, -w / 2 + 0.08, 0.4, 0);
    box(s2, 0.16, 0.4, 0.82, fab, w / 2 - 0.08, 0.4, 0);
    s2.position.set(x, 0, z); s2.rotation.y = ry || 0; g.add(s2);
  };

  const cabinet = (x, z, h) => {
    const c = new THREE.Group();
    box(c, 0.9, h || 1.5, 0.45, M('cabinet2', { color: '#8E9098', roughness: 0.6, metalness: 0.25 }), 0, (h || 1.5) / 2, 0);
    for (let i = 0; i < 4; i++) box(c, 0.78, 0.02, 0.02, M('cabLine', { color: '#5E6167', roughness: 0.7 }), 0, 0.3 + i * 0.32, 0.23);
    c.position.set(x, 0, z); g.add(c);
  };

  const ringLight = (x, z) => {
    const r = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.045, 8, 26),
      new THREE.MeshStandardMaterial({ color: '#FFF6E2', emissive: '#FFE9BE', emissiveIntensity: 1.1, roughness: 0.4 }));
    ring.position.y = 1.5; r.add(ring);
    const pole = mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.5, 8), M('stand', { color: '#2A2A2E', roughness: 0.5, metalness: 0.6 }));
    pole.position.y = 0.75; r.add(pole);
    const base = mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.05, 12), M('stand', { color: '#2A2A2E', roughness: 0.5, metalness: 0.6 }));
    base.position.y = 0.03; r.add(base);
    const phone = mesh(boxGeo(0.1, 0.18, 0.02), M('phone', { color: '#1E1E22', roughness: 0.4 }));
    phone.position.set(0, 1.5, 0.06); r.add(phone);
    r.position.set(x, 0, z); g.add(r);
  };

  const wallScreen = (w, x, y, z) => {
    const s3 = new THREE.Group();
    box(s3, w, w * 0.56, 0.06, M('screenBig', { color: '#22262B', roughness: 0.4 }), 0, 0, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.08, w * 0.56 - 0.08),
      new THREE.MeshStandardMaterial({ map: screenTex(), roughness: 0.35, emissive: '#243040', emissiveIntensity: 0.25 }));
    face.position.z = 0.04; s3.add(face);
    s3.position.set(x, y, z); g.add(s3);
  };

  if (t === 'meet') {
    longTable(Math.min(3.4, W - 1.6), 1.25, 0.1, 0.4, 4);
    wallScreen(Math.min(2.2, W - 2), 0.2, 1.65, zBack + 0.08);
    const p = plantUnit(0.85, 31); p.position.set(W / 2 - 0.6, 0, H / 2 - 0.7); g.add(p);
  } else if (t === 'recep') {
    counter(Math.min(2.4, W - 1.4), 0, H / 2 - 1.0);
    sofa(1.5, xBack + 1.1, H / 2 - 1.2, Math.PI / 2);
    const p = plantUnit(1.0, 5); p.position.set(W / 2 - 0.7, 0, zBack + 0.8); g.add(p);
  } else if (t === 'hr') {
    cabinet(xBack + 0.9, zBack + 0.45, 1.6);
    cabinet(xBack + 1.9, zBack + 0.45, 1.6);
    const d2 = deskUnit(1.4, 0.8, {}); d2.position.set(0.6, 0, 0.5); g.add(d2);
    const c1 = chairUnit(PAL.fabric); c1.position.set(0.6, 0, 1.15); c1.rotation.y = Math.PI; g.add(c1);
  } else if (t === 'tiktok') {
    ringLight(0.4, H / 2 - 1.1);
    const d3 = deskUnit(1.5, 0.8, {}); d3.position.set(-0.6, 0, H / 2 - 2.0); g.add(d3);
    const c2 = chairUnit(PAL.fabric); c2.position.set(-0.6, 0, H / 2 - 1.35); g.add(c2);
    const m3 = monitorUnit(0.9); m3.position.set(-0.6, 0.79, H / 2 - 2.05); g.add(m3);
  } else if (t === 'rest') {
    sofa(1.9, -0.5, 0.9, 0);
    sofa(1.4, 1.5, 0.2, Math.PI / 2);
    const ct = deskUnit(1.0, 0.6, {}); ct.position.set(0.5, 0, 0.9); g.add(ct);
    const p2 = plantUnit(1.1, 41); p2.position.set(W / 2 - 0.7, 0, H / 2 - 0.8); g.add(p2);
  } else if (t === 'montage') {
    const d4 = deskUnit(1.9, 0.9, {}); d4.position.set(0, 0, 0.4); g.add(d4);
    const m4 = monitorUnit(1.0); m4.position.set(-0.35, 0.79, 0.2); g.add(m4);
    const m5 = monitorUnit(0.85); m5.position.set(0.45, 0.79, 0.25); g.add(m5);
    const c3 = chairUnit(PAL.fabric); c3.position.set(0, 0, 1.1); c3.rotation.y = Math.PI; g.add(c3);
  } else if (t === 'pubdesk') {
    const wb = whiteboard(Math.min(1.8, W - 1)); wb.position.set(0, 1.55, zBack + 0.07); g.add(wb);
    const d5 = deskUnit(1.6, 0.8, {}); d5.position.set(0, 0, 0.5); g.add(d5);
    const m6 = monitorUnit(0.9); m6.position.set(0, 0.79, 0.5); g.add(m6);
  } else if (t === 'flowbal') {
    counter(Math.min(2.2, W - 1.6), -0.3, 0.4);
    const safe = new THREE.Group();
    box(safe, 0.7, 0.8, 0.7, M('safe', { color: '#3A3E44', roughness: 0.5, metalness: 0.4 }), 0, 0.4, 0);
    safe.position.set(W / 2 - 0.9, 0, zBack + 0.7); g.add(safe);
  } else if (t === 'blocked') {
    const wb2 = whiteboard(Math.min(1.6, W - 1.2)); wb2.position.set(-0.4, 1.5, zBack + 0.07); g.add(wb2);
    longTable(1.6, 0.85, 0.1, 0.6, 2);
  } else if (t === 'reports') {
    wallScreen(Math.min(2.4, W - 2), 0, 1.7, zBack + 0.08);
    longTable(Math.min(2.6, W - 2), 1.0, 0, 0.6, 3);
  } else if (t === 'flow') {
    const d6 = deskUnit(1.4, 0.7, {}); d6.position.set(0, 0, 0.25); g.add(d6);
    const m7 = monitorUnit(0.8); m7.position.set(-0.25, 0.79, 0.2); g.add(m7);
    const c4 = chairUnit(PAL.fabric); c4.position.set(0.15, 0, 0.85); c4.rotation.y = Math.PI; g.add(c4);
  }
  return g;
}

/* ---------- إضاءة الاستوديو ---------- */
export function buildStudio(canvas, opts) {
  opts = opts || {};
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(opts.background || '#E6DCCB');

  const camera = new THREE.PerspectiveCamera(opts.fov || 30, 1, 0.1, 200);

  /* إضاءة دافئة من فوق + تعبئة باردة */
  const hemi = new THREE.HemisphereLight('#FFF2DC', '#6B5844', 0.85);
  scene.add(hemi);

  const key = new THREE.DirectionalLight('#FFE7C4', 2.5);
  key.position.set(9, 13, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -11; sc.right = 11; sc.top = 11; sc.bottom = -11; sc.near = 1; sc.far = 45;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  const fill = new THREE.DirectionalLight('#C8D8EC', 0.55);
  fill.position.set(-10, 7, -6);
  scene.add(fill);

  const rim = new THREE.DirectionalLight('#FFD9A8', 0.7);
  rim.position.set(2, 5, -12);
  scene.add(rim);

  /* أرضية ستوديو ناعمة تحت الموديل */
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.MeshStandardMaterial({ color: opts.ground || '#DCD1BD', roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.52;
  ground.receiveShadow = true;
  scene.add(ground);

  return { renderer, scene, camera, key };
}

/* ---------- تأطير الكاميرا على الغرفة ---------- */
export function frameObject(camera, object, opts) {
  opts = opts || {};
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const fov = THREE.MathUtils.degToRad(camera.fov);
  const fitH = (Math.max(size.x, size.z) / 2) / Math.tan(fov / 2) / Math.max(0.5, camera.aspect);
  const fitV = (size.y / 2 + Math.max(size.x, size.z) * 0.18) / Math.tan(fov / 2);
  const dist = Math.max(fitH, fitV) * (opts.margin || 1.02);
  return { center, dist, size };
}

export const three = THREE;
