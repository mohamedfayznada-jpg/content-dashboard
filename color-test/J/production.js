/* إنتاج Flow: تحليل رسالة جيميناي + شيكات إجبارية قبل التوليد + عدّاد كريدت.
   الأبلكيشن مابيولّدش ومابيستهلكش كريدت — هو بيمنع الغلط بس. */

(function(){
'use strict';
const P_SB_URL = 'https://vfxuclytapxjgxgbnprp.supabase.co';
const P_SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeHVjbHl0YXB4amd4Z2JucHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTc2MTksImV4cCI6MjExMjkzMzYxOX0.-SsH_4FMtJLxJyNelH_sb-aXKhT53pbk8PrWH3Ood5c';

const P = { series: null, ep: 1, parsed: null, story: {}, scenes: [], accounts: [], spent: {}, active: null, sheet: null, sheetBroken: false, media: { storyboard: null, scenes: {}, final: null }, loaded: {}, loadErr: {} };

/* ---------- أدوات ---------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
const flat = s => norm(s).replace(/\s+/g, ' ').trim();
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

async function pGet(path) {
  const r = await fetch(P_SB_URL + '/rest/v1/' + path, { headers: { apikey: P_SB_KEY, Authorization: 'Bearer ' + P_SB_KEY }, cache: 'no-store' });
  if (!r.ok) throw new Error('sb ' + r.status);
  return r.json();
}
async function pPut(rows) {
  const r = await fetch(P_SB_URL + '/rest/v1/app_settings?on_conflict=key', {
    method: 'POST',
    headers: { apikey: P_SB_KEY, Authorization: 'Bearer ' + P_SB_KEY, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify(rows)
  });
  if (!r.ok) throw new Error('save ' + r.status);
  return true;
}

/* ---------- المحلّل: رسالة جيميناي → ٥ حتت ---------- */
const RE_STORY = /(ستوري\s*بورد|ستوريبورد|story\s*board|storyboard|لوحة\s*القصة|لوحة\s*المشاهد)/i;
const RE_DOC = /(وثيقة\s*الإخراج|وثيقه\s*الاخراج|وثيقة\s*الاخراج|وثيقة\s*إنتاج|وثيقة\s*الانتاج|production\s*(doc|document|sheet)|خطة\s*الإخراج|مستند\s*الإنتاج|المونتاج|البرومبت\s*الموحّد|البرومبت\s*الموحد)/i;
const RE_COVER = /(برومت\s*الغلاف|برومبت\s*الغلاف|برومبت\s*الكوفر|صورة\s*الغلاف|الغلاف|غلاف|كوفر|cover)/i;
const RE_CAPTION = /(كابشن|caption|وصف\s*المنشور|نص\s*المنشور|social\s*(caption|copy)|هاشتاج|النشر)/i;
const ORD = { 'الأول':1,'الاول':1,'أول':1,'اول':1,'one':1,'الثاني':2,'التاني':2,'ثاني':2,'two':2,'الثالث':3,'تالت':3,'ثالث':3,'three':3,'الرابع':4,'رابع':4,'four':4,'الخامس':5,'خامس':5,'five':5,'السادس':6,'سادس':6,'six':6,'السابع':7,'سابع':7,'seven':7,'الثامن':8,'ثامن':8,'eight':8,'التاسع':9,'تاسع':9,'nine':9,'العاشر':10,'عاشر':10,'ten':10 };
const NUMW = Object.keys(ORD).join('|');
const RE_SCENE_HEAD = new RegExp('(?:(?:^|[\\n\\r])[ \\t]*[-•*]?[ \\t]*|[.!?؟]\\s|\\|\\s|•\\s|»\\s)' + '(?:المشهد|مشهد|scene)\\s*(?:رقم\\s*)?[#:\\-]?\\s*(\\d{1,2}|' + NUMW + ')', 'gi');
const RE_SCENE_NUM = /(?:^|\n)[ \t]*[-•*]?[ \t]*(\d{1,2})\s*[\)\.\-:]\s+/g;

/* توحيد النص: أرقام عربية → لاتينية، شيل الماركداون، شرطات موحّدة */
function cleanForParse(raw) {
  return String(raw || '')
    .replace(/\r/g, '')
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 1632))
    .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 1776))
    .replace(/\*\*/g, '')
    .replace(/`/g, '')
    .replace(/^#{1,6}[ \t]*/gm, '')
    .replace(/[\u2013\u2014\u2015]/g, '-');
}
function arDigits(s) { return cleanForParse(s); }

/* ---------- ١) الأقسام المرقّمة في أول السطر ---------- */
function classifySection(rest, num) {
  if (RE_CAPTION.test(rest)) return 'caption';
  if (RE_COVER.test(rest)) return 'cover';
  if (/المشاهد|مشاهد|scenes/i.test(rest)) return 'scenes';
  if (RE_STORY.test(rest)) return 'storyboard';
  if (RE_DOC.test(rest)) return 'doc';
  if (Number(num) === 0 || /سكريبت|script/i.test(rest)) return 'script';
  return null;
}
function scanSections(text) {
  const lines = text.split('\n');
  const res = [];
  const seen = {};
  let pos = 0;
  lines.forEach(line => {
    const m = line.match(/^[ \t]*(\d{1,2})\s*[\.\)][ \t]*(.*)$/);
    if (m) {
      const type = classifySection(m[2] || '', m[1]);
      if (type && !seen[type]) { seen[type] = 1; res.push({ type: type, start: pos, end: pos + line.length }); }
    }
    pos += line.length + 1;
  });
  return res;
}

/* ---------- ٢) بلوك JSON كامل (مع احترام النصوص) ---------- */
function extractJsonBlock(block) {
  const i = block.indexOf('{');
  if (i < 0) return null;
  let depth = 0, inStr = false, esc2 = false, end = -1;
  for (let k = i; k < block.length; k++) {
    const c = block[k];
    if (inStr) {
      if (esc2) esc2 = false;
      else if (c === '\\') esc2 = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) { end = k; break; } }
  }
  if (end < 0) return { text: block.slice(i).trim(), json: null };
  const txt = block.slice(i, end + 1);
  try { return { text: txt, json: JSON.parse(txt) }; } catch (e) { return { text: txt, json: null }; }
}

/* ---------- ٣) المشاهد جوه قسم المشاهد ---------- */
function parseSceneSection(body) {
  const lines = body.split('\n');
  const heads = [];
  let pos = 0;
  const RE = new RegExp('^[ \\t]*(?:[-•*][ \\t]*)?(?:المشهد|مشهد|scene)\\s*(?:رقم\\s*)?[#:\\-]?\\s*(\\d{1,2}|' + NUMW + ')\\b(.*)$', 'i');
  lines.forEach(line => {
    const m = line.match(RE);
    if (m) {
      const num = ORD[String(m[1]).toLowerCase()] || Number(m[1]) || null;
      if (num) heads.push({ n: num, start: pos, headEnd: pos + line.length, tail: m[2] || '' });
    }
    pos += line.length + 1;
  });
  const out = [];
  heads.forEach((h, i) => {
    const stop = i + 1 < heads.length ? heads[i + 1].start : body.length;
    const block = body.slice(h.headEnd, stop);
    const jb = extractJsonBlock(block);
    const meta = (jb && jb.json) || null;
    const sm = (meta && meta.shot_meta) || {};
    const dv = (meta && meta.dialogue_and_voice_lock) || {};
    out.push({
      n: h.n,
      head: cleanSceneText(h.tail),
      text: jb ? jb.text : norm(block),
      json_ok: !!(jb && jb.json),
      scene_ref: sm.scene != null ? sm.scene : null,
      duration: sm.duration_seconds != null ? sm.duration_seconds : null,
      spoken: dv.spoken_arabic_only || ''
    });
  });
  return out;
}

/* ---------- ٤) السكريبت: «> [المشهد N | ...]» + سطر الحوار بعده ---------- */
function parseScript(body) {
  const lines = body.split('\n');
  const map = {};
  let cur = null;
  lines.forEach(line => {
    const t = line.replace(/^[ \t]*>+[ \t]*/, '').trim();
    const m = t.match(/^\[?\s*المشهد\s*(\d{1,2})\s*\|/);
    if (m) { cur = Number(m[1]); map[cur] = map[cur] || ''; return; }
    if (cur && t && !/^\[/.test(t)) { map[cur] = map[cur] ? map[cur] + ' ' + t : t; cur = null; }
  });
  return map;
}

/* ---------- ٥) خطة احتياطية: عناوين بكلمات مفتاحية (لو مفيش أقسام مرقّمة) ---------- */
function scanSceneHits(text) {
  const hits = [];
  let m;
  RE_SCENE_HEAD.lastIndex = 0;
  while ((m = RE_SCENE_HEAD.exec(text))) {
    const kw = m[0].search(/(?:المشهد|مشهد|scene)/i);
    const start = m.index + (kw < 0 ? 0 : kw);
    const num = ORD[String(m[1] || '').toLowerCase()] || Number(m[1]) || null;
    if (num) hits.push({ start: start, end: m.index + m[0].length, n: num });
    RE_SCENE_HEAD.lastIndex = Math.max(RE_SCENE_HEAD.lastIndex, start + 2);
  }
  RE_SCENE_NUM.lastIndex = 0;
  while ((m = RE_SCENE_NUM.exec(text))) {
    const start = m.index + m[0].indexOf(m[1]);
    hits.push({ start: start, end: m.index + m[0].length, n: Number(m[1]) });
  }
  hits.sort((a, b) => a.start - b.start);
  const out = [];
  hits.forEach(h => { const l = out[out.length - 1]; if (l && h.start - l.start < 2) return; out.push(h); });
  return out;
}
function findFrom(text, re, from) {
  const s = text.slice(from);
  const i = s.search(re);
  if (i < 0) return null;
  const m = s.slice(i).match(re);
  return { start: from + i, end: from + i + (m ? m[0].length : 0) };
}
function cleanSceneText(t) {
  let s = norm(t);
  for (let k = 0; k < 3; k++) {
    s = s.replace(/^[\s:،,\-]+/, '');
    s = s.replace(/^[\(\[][^\)\]]{0,40}[\)\]]\s*/, '');
  }
  return s.trim();
}
function parseByHeadings(text, out) {
  const hits = scanSceneHits(text);
  const firstScene = hits.length ? hits[0].start : text.length;
  const lastScene = hits.length ? hits[hits.length - 1].start : 0;
  let storyHit = null;
  const si = text.search(RE_STORY);
  if (si >= 0 && si <= firstScene) { const m = text.slice(si).match(RE_STORY); storyHit = { start: si, end: si + (m ? m[0].length : 0) }; }
  const docHit = findFrom(text, RE_DOC, hits.length ? lastScene + 1 : 0);
  const afterDoc = docHit ? docHit.end : (hits.length ? lastScene + 1 : 0);
  const coverHit = findFrom(text, RE_COVER, afterDoc);
  const afterCover = coverHit ? coverHit.end : afterDoc;
  const capHit = findFrom(text, RE_CAPTION, afterCover);

  const bounds = [];
  if (storyHit) bounds.push({ pos: storyHit.start, end: storyHit.end, type: 'storyboard' });
  hits.forEach(h => bounds.push({ pos: h.start, end: h.end, type: 'scene', n: h.n }));
  if (docHit) bounds.push({ pos: docHit.start, end: docHit.end, type: 'doc' });
  if (coverHit) bounds.push({ pos: coverHit.start, end: coverHit.end, type: 'cover' });
  if (capHit) bounds.push({ pos: capHit.start, end: capHit.end, type: 'caption' });
  bounds.sort((a, b) => a.pos - b.pos);
  const seen = [];
  bounds.forEach(b => { const l = seen[seen.length - 1]; if (l && b.pos - l.pos < 2) return; seen.push(b); });

  const scenes = {};
  seen.forEach((b, i) => {
    const stop = i + 1 < seen.length ? seen[i + 1].pos : text.length;
    const body = text.slice(b.end, stop);
    if (b.type === 'storyboard') out.storyboard = norm(body);
    else if (b.type === 'doc') out.doc = norm(body);
    else if (b.type === 'cover') out.cover = norm(body);
    else if (b.type === 'caption') out.caption = norm(body);
    else if (b.type === 'scene') {
      const jb = extractJsonBlock(body);
      const t = jb ? jb.text : cleanSceneText(body);
      if (!t) return;
      if (!scenes[b.n] || t.length > scenes[b.n].length) scenes[b.n] = t;
    }
  });
  out.scenes = Object.keys(scenes).map(Number).sort((a, b) => a - b).map(n => ({ n: n, text: norm(scenes[n]) }));
}

/* ---------- ٦) المحلّل ---------- */
function parseGemini(raw) {
  const text = cleanForParse(raw);
  const out = { raw: String(raw || ''), storyboard: '', scenes: [], doc: '', cover: '', caption: '', script: {}, warnings: [], parts: [], found: [], mode: 'sections' };

  const secs = scanSections(text);
  if (secs.length >= 3) {
    secs.forEach((s, i) => {
      const stop = i + 1 < secs.length ? secs[i + 1].start : text.length;
      const body = text.slice(s.end, stop);
      if (s.type === 'storyboard') out.storyboard = norm(body);
      else if (s.type === 'scenes') out.scenes = parseSceneSection(body).map(x => ({ n: x.n, text: x.text, head: x.head, json_ok: x.json_ok, scene_ref: x.scene_ref, duration: x.duration, spoken: x.spoken }));
      else if (s.type === 'doc') out.doc = norm(body);
      else if (s.type === 'cover') out.cover = norm(body);
      else if (s.type === 'caption') out.caption = norm(body);
      else if (s.type === 'script') { out.scriptText = norm(body).split('\n').map(l => l.replace(/^[ \t]*>+[ \t]*/, '')).join('\n'); out.script = parseScript(body); }
    });
  } else {
    out.mode = 'headings';
    parseByHeadings(text, out);
  }

  /* اربط الجملة المنطوقة من السكريبت لو مش موجودة في JSON */
  out.scenes = (out.scenes || []).map(s => {
    if (!s.spoken && out.script && out.script[s.n]) s.spoken = out.script[s.n];
    return s;
  });

  if (out.storyboard) out.found.push('ستوري بورد'); else out.warnings.push('مفيش ستوري بورد — لازم قسم فيه «ستوري بورد».');
  if (out.scenes.length) out.found.push(out.scenes.length + ' مشاهد');
  else out.warnings.push('مفيش ولا مشهد اتعرّف — لازم «المشهد 1» أو «Scene 1» أو سطر يبدأ بـ«1)».');
  if (out.scenes.length && out.scenes.length !== 5) out.warnings.push('عدد المشاهد اللي لقيتها ' + out.scenes.length + ' مش ٥.');
  if (out.doc) out.found.push('وثيقة الإخراج'); else out.warnings.push('مفيش وثيقة إخراج — لازم قسم «وثيقة الإخراج» أو «البرومبت الموحّد للمونتاج».');
  if (out.cover) out.found.push('الغلاف'); else out.warnings.push('مفيش برومت غلاف — لازم قسم «برومبت صورة الغلاف».');
  if (out.caption) out.found.push('الكابشن'); else out.warnings.push('مفيش كابشن — لازم قسم «كابشن النشر».');
  const badJson = out.scenes.filter(s => s.json_ok === false);
  if (badJson.length) out.warnings.push('المشاهد ' + badJson.map(s => s.n).join('، ') + ': بلوك JSON مش سليم — خدت النص زي ما هو.');

  const cnt = t => (t ? t.split('\n').filter(Boolean).length : 0);
  const prev = t => { const f = flat(t || ''); return f.length > 220 ? f.slice(0, 220) + '…' : f; };
  out.parts = [
    { key: 'storyboard', label: 'ستوري بورد', ok: !!out.storyboard, note: out.storyboard ? cnt(out.storyboard) + ' سطر' : 'مش لاقيه', preview: prev(out.storyboard), text: out.storyboard },
    { key: 'scenes', label: 'المشاهد', ok: out.scenes.length > 0, note: out.scenes.length ? out.scenes.length + ' مشهد' : 'مش لاقي ولا مشهد', preview: prev(out.scenes.map(s => 'المشهد ' + s.n + ' — ' + (s.head || '') + ' :: ' + (s.spoken || '')).join('  ·  ')), text: out.scenes.map(s => 'المشهد ' + s.n + ':\n' + s.text).join('\n\n') },
    { key: 'doc', label: 'وثيقة الإخراج', ok: !!out.doc, note: out.doc ? cnt(out.doc) + ' سطر' : 'مش لاقيها', preview: prev(out.doc), text: out.doc },
    { key: 'cover', label: 'برومت الغلاف', ok: !!out.cover, note: out.cover ? cnt(out.cover) + ' سطر' : 'مش لاقيه', preview: prev(out.cover), text: out.cover },
    { key: 'caption', label: 'الكابشن', ok: !!out.caption, note: out.caption ? cnt(out.caption) + ' سطر' : 'مش لاقيه', preview: prev(out.caption), text: out.caption }
  ];
  if (out.scriptText) out.parts.push({ key: 'script', label: 'سكريبت الحلقة (مرجع)', ok: true, note: cnt(out.scriptText) + ' سطر', preview: prev(out.scriptText), text: out.scriptText, ref: true });
  return out;
}

/* ---------- التخزين ---------- */
function epKey() { return 'production:' + (P.series || 'x') + '-' + P.ep; }
function creditKey(alias) { return 'credit:' + alias + ':' + today(); }

async function loadAccounts() {
  try {
    const rows = await pGet('flow_public?select=alias,balance,read_at&order=alias');
    P.accounts = rows.map(r => ({ alias: r.alias, balance: Number(r.balance || 0), read_at: r.read_at }));
    P.readAt = rows.reduce((m, r) => (!m || (r.read_at || '') > m) ? (r.read_at || '') : m, '');
  } catch (e) { P.accounts = []; }
  try {
    const sp = await pGet('app_settings?select=key,value&key=like.credit:*' + today());
    P.spent = {};
    sp.forEach(r => { const a = r.key.split(':')[1]; P.spent[a] = Number((r.value || {}).spent || 0); });
  } catch (e) { P.spent = {}; }
  try {
    const ar = await pGet('app_settings?select=key,value&key=eq.' + encodeURIComponent('production:active'));
    if (ar.length) P.active = (ar[0].value || {}).alias || null;
  } catch (e) { }
  if (P.active && !P.accounts.some(a => a.alias === P.active)) P.active = null;
}

async function registerContentItem() {
  const day = today();
  let items = [];
  try {
    const r = await pGet('app_settings?select=key,value&key=eq.' + encodeURIComponent('content:' + day));
    if (r.length) items = ((r[0].value || {}).items) || [];
  } catch (e) { }
  const title = 'Flow · ' + seriesLabel(P.series) + ' حلقة ' + P.ep;
  if (items.some(x => x.key === 'flow-' + P.series + '-' + P.ep)) return;
  items.push({
    key: 'flow-' + (P.series || 'x') + '-' + P.ep,
    time: new Date().toLocaleTimeString('ar-EG-u-nu-latn', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: true }).replace('AM', 'ص').replace('PM', 'م'),
    title: title,
    platform: 'إنتاج Flow',
    method: 'Flow',
    status: 'pending',
    link: 'production.html'
  });
  await pPut([{ key: 'content:' + day, value: { items: items, updated_at: new Date().toISOString() } }]);
}

async function latestEpWithMedia(series) {
  try {
    const r = await pGet('app_settings?select=key&key=like.media:' + encodeURIComponent(series + '-') + '*');
    const eps = r.map(x => Number(String(x.key).split('-').pop())).filter(n => n > 0);
    return eps.length ? Math.max.apply(null, eps) : null;
  } catch (e) { return null; }
}

async function loadMedia() {
  P.media = { storyboard: null, scenes: {}, final: null };
  try {
    const r = await pGet('app_settings?select=key,value&key=eq.' + encodeURIComponent('media:' + (P.series || 'x') + '-' + P.ep));
    if (r.length) P.media = Object.assign(P.media, r[0].value || {});
  } catch (e) { }
  /* مسار تلقائي للمشاهد: scene-<series>-<ep>-<n>.mp4 */
  const SB_ASSETS = 'https://vfxuclytapxjgxgbnprp.supabase.co/storage/v1/object/public/assets/';
  P.media.scenes = P.media.scenes || {};
  for (let i = 1; i <= 5; i++) {
    if (P.media.scenes[i] && P.media.scenes[i].url) continue;
    const u = SB_ASSETS + 'scene-' + (P.series || 'x') + '-' + P.ep + '-' + i + '.mp4';
    try {
      const h = await fetch(u, { method: 'HEAD', cache: 'no-store' });
      if (h.ok) P.media.scenes[i] = { url: u + '?v=' + Date.now(), auto: true };
    } catch (e) { }
  }

  /* مسار تلقائي للغلاف */
  if (!(P.media.cover && P.media.cover.url)) {
    const cu = 'https://vfxuclytapxjgxgbnprp.supabase.co/storage/v1/object/public/assets/cover-' + (P.series || 'x') + '-' + P.ep + '.jpg';
    try { const h = await fetch(cu, { method: 'HEAD', cache: 'no-store' }); if (h.ok) P.media.cover = { url: cu + '?v=' + Date.now(), auto: true }; } catch (e) { }
  }
  /* مسار تلقائي للمونتاج النهائي */
  if (!(P.media.final && P.media.final.url)) {
    const fu = 'https://vfxuclytapxjgxgbnprp.supabase.co/storage/v1/object/public/assets/final-' + (P.series || 'x') + '-' + P.ep + '.mp4';
    try { const h = await fetch(fu, { method: 'HEAD', cache: 'no-store' }); if (h.ok) P.media.final = { url: fu + '?v=' + Date.now(), auto: true }; } catch (e) { }
  }

  /* مسار تلقائي: لو مفيش رابط مسجل، دور على صورة بالاسم الثابت في Storage */
  if (!(P.media.storyboard && P.media.storyboard.url)) {
    const auto = 'https://vfxuclytapxjgxgbnprp.supabase.co/storage/v1/object/public/assets/storyboard-' + (P.series || 'x') + '-' + P.ep + '.jpg';
    try {
      const h = await fetch(auto, { method: 'HEAD', cache: 'no-store' });
      if (h.ok) P.media.storyboard = { url: auto + '?v=' + Date.now(), auto: true };
    } catch (e) { }
  }
  /* تسليمات الحلقة: هل الحلقة دي اتسلمت وظهرت في صفحة التسليمات؟ */
  P.delivery = null;
  try {
    const dm = await fetch('../deliveries/index.json?x=' + Date.now(), { cache: 'no-store' }).then(r => r.ok ? r.json() : null);
    const want = (P.series || '') + '-' + P.ep;
    P.delivery = ((dm && dm.episodes) || []).find(function (e) { return e.id === want; }) || null;
  } catch (e) { }
}

async function loadJob() {
  P.job = null;
  try {
    const k = 'flowjob:' + (P.series || 'x') + '-' + P.ep;
    const r = await pGet('app_settings?select=key,value&key=eq.' + encodeURIComponent(k));
    if (r.length) P.job = r[0].value || null;
  } catch (e) { }
}
function jobFor(stage) {
  const j = P.job || null;
  if (!j) return null;
  if (j.stage && stage && j.stage !== stage) return null;   /* الحالة المسجلة لمرحلة تانية → دي لسه ما بدأتش */
  return j;
}
function stageText(stage) {
  const j = jobFor(stage);
  if (!j) return { txt: 'في الطابور', sub: 'الوكيل هيبدأ لوحده' };
  const m = j.updated_at ? Math.round((Date.now() - new Date(j.updated_at)) / 60000) : null;
  if (j.state === 'working') return { txt: 'شغال عليها الوكيل', sub: m != null ? 'آخر تحديث ' + ageText(m) : '' };
  if (j.state === 'stopped') return { txt: 'واقفة', sub: 'السبب: ' + (j.reason || 'مش مكتوب') };
  if (j.state === 'done') return { txt: 'خلصت', sub: '' };
  return { txt: 'في الطابور', sub: 'الوكيل هيبدأ لوحده' };
}

async function loadSheet() {
  try {
    const r = await pGet('app_settings?select=key,value&key=eq.character_sheet');
    P.sheet = r.length ? (r[0].value || null) : null;
  } catch (e) { P.sheet = null; }
}
function sheetSrc() { return (P.sheet && (P.sheet.data || P.sheet.url)) || ''; }
function sheetOk() { return !!sheetSrc() && !P.sheetBroken; }

async function saveEpisode() {
  const payload = {
    series: P.series, ep: P.ep, parsed: P.parsed, detected: P.detected || null,
    raw_message: (P.parsed && P.parsed.raw) || '',
    story: { charOk: !!P.story.charOk },
    scenes: P.scenes.map(s => ({ n: s.n, prompt: s.prompt || '', checked: s.checked || null, account: s.account || null, done: !!s.done })),
    saved_at: new Date().toISOString()
  };
  try { await pPut([{ key: epKey(), value: payload }]); return true; } catch (e) { return false; }
}

async function loadEpisode() {
  /* تصفير الحالة الأول: لو الحلقة الجديدة فاضية أو الطلب وقع، متفضلش شايفة مشاهد الحلقة اللي قبلها */
  P.parsed = null; P.story = {}; P.scenes = []; P.cover = {}; P.loaded = {}; P.loadErr = {};
  try {
    const rows = await pGet('app_settings?select=key,value&key=eq.' + encodeURIComponent(epKey()));
    if (rows.length) {
      const v = rows[0].value || {};
      P.parsed = v.parsed || null;
      P.detected = v.detected || (v.parsed && v.parsed.raw ? detectFromMessage(v.parsed.raw) : null);
      P.story = { charOk: !!(v.story || {}).charOk };
      P.scenes = (v.scenes || []).map(s => ({ n: s.n, prompt: s.prompt || '', checked: s.checked || null, account: s.account || null, done: !!s.done, imgs: {} }));
    }
  } catch (e) { }
}

/* ---------- الرسم ---------- */
const EXTRA_SERIES = [{ id: 'mcoach', name: 'الكوتشينج' }];
const SERIES_LABEL = { mcoach: 'الكوتشينج', 'yt-datum': 'Datum', 'yt-athar': 'أثر باقي', 'yt-lise': 'Lise world', 'yt-horror': 'رعب مصري' };
function seriesLabel(id) { return SERIES_LABEL[id] || id || '—'; }
function arNum(x) { return String(x).replace(/[0-9]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
function detectFromMessage(raw) {
  /* السلسلة والحلقة من نص الرسالة نفسها — مفيش تخمين: لو الرقم مش موجود بيرجع ep=null */
  const t = String(raw || '');
  let series = null, ep = null, ev = '';
  let m = t.match(/project_episode["']?\s*[:=]\s*["']?([A-Za-z]{2,10})[_-]?EP[_-]?(\d{1,3})/i);
  if (m) { series = m[1].toLowerCase(); ep = Number(m[2]); ev = 'project_episode: ' + m[0].replace(/["'\s]/g, '').slice(0, 40); }
  if (!series) {
    m = t.match(/\b([A-Za-z]{2,10})[_-]EP[_-]?(\d{1,3})\b/);
    if (m) { series = m[1].toLowerCase(); ep = Number(m[2]); ev = m[0]; }
  }
  if (ep == null) {
    m = t.match(/الحلقة\s*([0-9٠-٩]{1,3})\s*من\s*سلسلة\s*[«"']?([^»"'\n]{2,40})/);
    if (m) {
      ep = Number(String(m[1]).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }));
      ev = 'الحلقة ' + m[1] + ' من سلسلة ' + m[2].trim();
      if (!series) {
        if (/كوتشينج|coach/i.test(m[2])) series = 'mcoach';
        else if (/datum/i.test(m[2])) series = 'yt-datum';
        else if (/أثر/i.test(m[2])) series = 'yt-athar';
        else if (/lise/i.test(m[2])) series = 'yt-lise';
      }
    }
  }
  return { series: series, ep: ep, ev: ev };
}

function seriesOptions() {
  const list = (window.D && D.m && D.m.accounts) ? D.m.accounts.filter(a => (a.platform || '').match(/يوتيوب|تيك|فيسبوك/)) : [];
  const base = list.length ? list.slice() : [{ id: 'yt-datum', name: 'Datum' }, { id: 'yt-athar', name: 'أثر باقي' }, { id: 'yt-lise', name: 'Lise world' }];
  EXTRA_SERIES.forEach(function (x) { if (!base.some(function (a) { return a.id === x.id; })) base.push(x); });
  return base.map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>').join('');
}


/* ---------- شريط رسايل وتأكيد جوه الصفحة (بدل alert/confirm) ---------- */
let pToast = null, pAsk = null;
function showToast(msg, kind) { pToast = { msg: msg, kind: kind || 'ok' }; paintBars(); }
function askInline(msg, label, onYes) { pAsk = { msg: msg, label: label || 'أكّد', onYes: onYes }; paintBars(); }
function paintBars() {
  const wrap = document.querySelector('.wrap.pwrap');
  if (!wrap) return;
  const anchor = wrap.querySelector('.paccbar');
  const place = el => { if (anchor && anchor.parentNode === wrap) wrap.insertBefore(el, anchor.nextSibling); else wrap.insertBefore(el, wrap.firstChild); };

  let t = document.getElementById('pToast');
  if (pToast) {
    if (!t) { t = document.createElement('div'); t.id = 'pToast'; }
    t.className = 'ptoast ' + pToast.kind;
    t.innerHTML = '<span class="ptmsg">' + esc(pToast.msg) + '</span><button class="ptx" type="button">×</button>';
    t.querySelector('.ptx').onclick = () => { pToast = null; t.remove(); };
    place(t);
    clearTimeout(paintBars._tm);
    paintBars._tm = setTimeout(() => { const e = document.getElementById('pToast'); if (e) e.remove(); pToast = null; }, 5000);
  } else if (t) t.remove();

  let a = document.getElementById('pAsk');
  if (pAsk) {
    if (!a) { a = document.createElement('div'); a.id = 'pAsk'; }
    a.className = 'pask';
    a.innerHTML = '<div class="pamsg">' + esc(pAsk.msg) + '</div><div class="pabtns">' +
      '<button class="btn-main pay" type="button">' + esc(pAsk.label) + '</button>' +
      '<button class="btn-ghost pno" type="button">إلغاء</button></div>';
    a.querySelector('.pay').onclick = () => { const f = pAsk && pAsk.onYes; pAsk = null; a.remove(); if (f) f(); };
    a.querySelector('.pno').onclick = () => { pAsk = null; a.remove(); };
    place(a);
  } else if (a) a.remove();
}

function hhmm(iso) {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  } catch (e) { return ''; }
}

const FRESH_MIN = 60;
function ageMin(a) {
  if (!a || !a.read_at) return Infinity;
  const d = new Date(a.read_at).getTime();
  if (isNaN(d)) return Infinity;
  return Math.max(0, Math.round((Date.now() - d) / 60000));
}
function ageText(m) {
  if (!isFinite(m)) return 'من غير تاريخ';
  if (m < 60) return 'من ' + m + ' دقيقة';
  if (m < 1440) return 'من ' + Math.round(m / 60) + ' ساعة';
  return 'من ' + Math.round(m / 1440) + ' يوم';
}
function isFresh(a) { return ageMin(a) <= FRESH_MIN; }
const LAST_KEY = 'mf_prod_last';
function saveLast() {
  const v = { series: P.series, ep: P.ep, at: new Date().toISOString() };
  try { localStorage.setItem(LAST_KEY, JSON.stringify(v)); } catch (e) { }
  try { pPut([{ key: 'production:last', value: v }]).catch(function () { }); } catch (e) { }
}
function readLastLocal() {
  try { const v = JSON.parse(localStorage.getItem(LAST_KEY) || 'null'); return (v && v.series) ? v : null; } catch (e) { return null; }
}
function leftOf(a) { return a.balance - (P.spent[a.alias] || 0); }
function activeBar() {
  const a = bestAccount();
  if (!a) return '<div class="paccbar"><div class="pact"><b>الأكونت: — مفيش أرصدة متاحة</b></div></div>';
  const stale = !isFresh(a);
  return '<div class="paccbar"><div class="pact"><b>الأكونت: ' + esc(a.alias) + ' — ' + leftOf(a) + ' كريدت</b>' +
    '<small class="' + (stale ? 'pold' : '') + '">' + (stale ? 'قراءة قديمة · ' : 'مقروء ') + ageText(ageMin(a)) + '</small>' +
    '<button id="pRefresh2" class="btn-ghost pRefresh">تحديث</button></div></div>';
}

function pipelineStages() {
  const sb = mediaUrl('storyboard'), cv = mediaUrl('cover'), fn = mediaUrl('final');
  const vids = [1,2,3,4,5].filter(n => loaded(mediaUrl('video', n))).length;
  return [
    { k: 'msg', label: 'استقبال رسالة الحلقة', ok: !!(P.parsed && P.parsed.raw), part: '' },
    { k: 'parse', label: 'تحليل وتقسيم البرومبتات', ok: !!(P.parsed && (P.parsed.scenes || []).length === 5), part: P.parsed ? ((P.parsed.scenes || []).length + '/5') : '' },
    { k: 'acc', label: 'أكونت عليه رصيد', ok: creditState().ok, part: creditState().acc ? creditState().acc.alias : '' },
    { k: 'story', label: 'صورة الستوري بورد', ok: loaded(sb), part: '', who: 'agent' },
    { k: 'scenes', label: 'المشاهد ١→٥', ok: vids === 5 || loaded(fn), part: vids === 5 ? '5/5' : (loaded(fn) ? 'خلصت' : vids + '/5'), who: 'agent' },
    { k: 'edit', label: 'المونتاج', ok: loaded(fn), part: '', who: 'agent' },
    { k: 'cover', label: 'الغلاف', ok: loaded(cv), part: '', who: 'agent' },
    { k: 'ready', label: 'جاهز للتحميل', ok: loaded(fn) && loaded(cv), part: '', who: 'agent' }
  ];
}
function pipelineBar() {
  const st = pipelineStages();
  const cur = st.find(s => !s.ok);
  const html = st.map((s, i) => {
    const state = s.ok ? 'ok' : (cur && cur.k === s.k ? 'now' : 'wait');
    const icon = s.ok ? '✓' : (state === 'now' ? '●' : '○');
    let txt;
    if (s.ok) txt = 'خلصت';
    else if (state === 'now') { const st = stageText(s.k); txt = st.txt + (st.sub ? ' · ' + st.sub : ''); }
    else txt = 'في الطابور';
    return '<div class="pstg ' + state + '"><span class="pi">' + icon + '</span><span class="pl">' + esc(s.label) + (s.part ? ' <small>(' + esc(s.part) + ')</small>' : '') + '</span><span class="ps">' + txt + '</span></div>';
  }).join('');
  let head = 'كل المراحل خلصت';
  if (cur) {
    const st = stageText(cur.k);
    head = (st.txt === 'واقفة' ? 'واقفة — ' + esc(st.sub.replace(/^السبب: /, 'السبب: ')) : st.txt + (st.sub ? ' · ' + esc(st.sub) : '')) + ' — ' + esc(cur.label);
  }
  return '<div class="sec"><h2>خط الإنتاج</h2><span class="small">' + head + '</span></div><div class="card ppipe">' + html + '</div>';
}

function nextLocked(n) {
  if (n <= 1) return null;
  const prev = P.scenes.find(x => x.n === n - 1);
  const prevVideo = loaded(mediaUrl('video', n - 1));
  if (prevVideo || (prev && prev.done)) return null;
  return 'لسه المشهد ' + (n - 1) + ' ما اتأكدش — مستني فيديوه أو تأكيد التوليد.';
}

function creditLine() {
  const rows = P.accounts.map(a => {
    const spent = P.spent[a.alias] || 0;
    const left = a.balance - spent;
    const m = ageMin(a);
    const stale = m > FRESH_MIN;
    const cls = stale ? 'bad' : (left >= 50 ? 'ok' : left > 0 ? 'mid' : 'bad');
    const note = (left >= 50 ? '٥٠ كاملة — جاهز' : left > 0 ? 'فاضل ' + left : 'خلص') + ' · مقروء ' + ageText(m) + (stale ? ' · قديم' : '');
    return '<div class="frow"><span class="e">' + esc(a.alias) + '<em class="' + (stale ? 'stale' : '') + '">' + esc(note) + '</em></span><span class="b ' + cls + '">' + left + '</span></div>';
  }).join('');
  return rows || '<div class="empty">مفيش أرصدة متاحة</div>';
}

function checksHTML(list) {
  return '<div class="chk">' + list.map(c => {
    const st = c.state || (c.ok ? 'ok' : 'bad');
    const icon = st === 'ok' ? '✓' : st === 'bad' ? '✕' : '…';
    const cls = st === 'ok' ? 'c-ok' : st === 'bad' ? 'c-bad' : 'c-wait';
    return '<div class="' + cls + '">' + icon + ' ' + esc(c.label) + (c.hint ? ' <small>' + esc(c.hint) + '</small>' : '') + '</div>';
  }).join('') + '</div>';
}
function pbar(pct, label) {
  const v = Math.max(0, Math.min(100, Math.round(pct)));
  return '<div class="pbar"><div class="pbar-t"><span>' + esc(label || '') + '</span><b>' + v + '%</b></div>' +
    '<div class="pbar-b"><i style="width:' + v + '%"></i></div></div>';
}
function mediaUrl(kind, n) {
  const m = P.media || {};
  if (kind === 'storyboard') return (m.storyboard && m.storyboard.url) || '';
  if (kind === 'final') return (m.final && m.final.url) || '';
  if (kind === 'cover') return (m.cover && m.cover.url) || '';
  const s = (m.scenes || {})[n];
  return (s && s.url) || '';
}
function loaded(u) { return !!(u && P.loaded && P.loaded[u] === true); }

function bestAccount() {
  let best = null;
  P.accounts.forEach(a => { const l = leftOf(a); if (!best || l > leftOf(best)) best = a; });
  return best;
}
function creditState() {
  const a = bestAccount();
  if (!a) return { ok: false, why: 'مفيش أرصدة متاحة — دوس «تحديث»', acc: null };
  if (leftOf(a) < 10) return { ok: false, why: 'أعلى رصيد ' + a.alias + ' = ' + leftOf(a) + ' كريدت — أقل من ١٠، ممنوع التوليد', acc: a };
  return { ok: true, why: 'أعلى رصيد ' + a.alias + ' = ' + leftOf(a) + ' كريدت (مقروء ' + ageText(ageMin(a)) + ')', acc: a };
}
function pkgText(n) {
  const s = (P.parsed.scenes || []).find(x => x.n === n) || {};
  const st = P.scenes.find(x => x.n === n) || {};
  return [
    'المراجع: 1) صورة الستوري بورد (storyboard) · 2) كاركتر الشيت الثابت',
    'الإعدادات: 360p · رأسي 9:16 · مشهد واحد · مدة ~10 ثواني',
    'المشهد ' + n + (s.head ? ' — ' + s.head : ''),
    '',
    st.prompt || s.text || ''
  ].join('\n');
}

function sceneChecks(s) {
  const expected = s.expected || '';
  const got = flat(s.prompt || '');
  const match = !!(expected && got && flat(expected) === got);
  const sh = sheetSrc();
  const sb = mediaUrl('storyboard');
  const vd = mediaUrl('video', s.n);
  return [
    { state: match ? 'ok' : 'bad', label: 'البرومت مطابق نصًا للمشهد ' + s.n, hint: match ? 'اتقارن حرف بحرف' : 'النص اللي في الصندوق مختلف عن المستخرج' },
    { state: loaded(sh) ? 'ok' : (sh ? 'wait' : 'bad'), label: 'كاركتر الشيت محمّل فعلًا', hint: loaded(sh) ? '' : (sh ? 'بيتحقق…' : 'مفيش شيت') },
    { state: loaded(sb) ? 'ok' : 'bad', label: 'صورة الستوري بورد متحمّلة', hint: loaded(sb) ? '' : (sb ? ((P.loadErr && P.loadErr[sb]) || 'بتتحمّل…') : 'مفيش صورة مسجلة للحلقة دي') },
    { state: loaded(vd) ? 'ok' : 'wait', gate: false, label: 'فيديو المشهد اتعرض', hint: loaded(vd) ? '' : (vd ? 'بيتحقق…' : stageText('scenes').txt + (stageText('scenes').sub ? ' · ' + stageText('scenes').sub : '')) },
    { state: creditState().ok ? 'ok' : 'bad', label: 'الرصيد يكفي (١٠ كريدت)', hint: creditState().why }
  ];
}
function scenePct(s) {
  const c = sceneChecks(s);
  const pts = [30, 15, 15, 25, 15];
  let v = 0;
  c.forEach((x, i) => { if (x.state === 'ok') v += pts[i]; else if (x.state === 'wait' && i > 0) v += 0; });
  return v;
}

function renderProduction() {
  const page = document.getElementById('page');
  if (!page) return;
  const parsed = P.parsed;
  const scenes = (parsed && parsed.scenes) || [];

  let html = '<div class="wrap pwrap">' +
    '<div class="ptitle"><h2>إنتاج Flow</h2><button id="pNewProj" class="btn-ghost pNew">+ مشروع جديد</button><span class="small">' + (parsed ? esc(seriesLabel(P.series)) + ' · حلقة ' + arNum(P.ep) : 'لسه مفيش رسالة') + '</span></div>' +
    activeBar() +
    pipelineBar() +
    '<div class="sec"><h2>الكاركتر الشيت الثابت</h2><span class="small">' + (sheetOk() ? 'بيتحط تلقائي في الستوري بورد وكل مشهد' : (P.sheetBroken ? 'الرابط مكسور' : 'لسه مفيش شيت')) + '</span></div>' +
    '<div class="card" style="padding:12px">' +
    (sheetOk() ? '<img id="pSheetImg" class="psheet" src="' + esc(sheetSrc()) + '" alt="الكاركتر شيت">' : '<div class="pbad2">' + (P.sheetBroken ? 'رابط الكاركتر شيت مكسور — ارفعه من «تغيير»' : 'مفيش كاركتر شيت محفوظ') + '</div>') +
    '</div>';

  /* ١) اللصق والتحليل */
  html += '<div class="card" style="padding:14px">' +
    '<div class="row2"><label class="fl">السلسلة<select id="pSeries">' + seriesOptions() + '</select></label>' +
    '<label class="fl">الحلقة<input id="pEp" type="number" min="1" value="' + P.ep + '"></label></div>' +
    '<label class="fl">رسالة جيميناي<textarea id="pRaw" rows="6" placeholder="الصق الرسالة كاملة زي ما جيميناي باعتها">' + esc((parsed && parsed.raw) || '') + '</textarea></label>' +
    '<button id="pParse" class="btn-main">حلّل الرسالة</button></div>';

  /* ٢) نتيجة التحليل */
  if (parsed) {
    const parts = parsed.parts || [];
    const det = P.detected || null;
    html += '<div class="pdetect ' + (det && det.ep != null ? 'okd' : 'badd') + '">' +
      (det && det.ep != null
        ? 'السلسلة والحلقة من الرسالة نفسها: <b>' + esc(seriesLabel(P.series)) + ' · حلقة ' + arNum(P.ep) + '</b>' + (det.ev ? ' <small>(' + esc(det.ev) + ')</small>' : '')
        : 'مش لاقي رقم الحلقة في الرسالة — سيبتها زي ما هي (' + esc(seriesLabel(P.series)) + ' · حلقة ' + arNum(P.ep) + ')') +
      '</div>';
    html += '<div class="sec"><h2>اللي اتقسم من الرسالة</h2><span class="small">' + (parsed.found && parsed.found.length ? 'لقيت: ' + esc(parsed.found.join(' · ')) : 'مفيش حاجة اتقسمت') + '</span></div><div class="card" style="padding:12px">' +
      parts.map(p => '<div class="ppart ' + (p.ok ? 'pok' : 'pbad') + '">' +
        '<div class="phead">' + (p.ok ? '✓' : '✕') + ' ' + esc(p.label) + ' <small>' + esc(p.note) + '</small></div>' +
        '<div class="pprev">' + esc(p.preview || '—') + '</div>' +
        (p.ok && p.text && p.text.length > (p.preview || '').length ? '<details><summary class="pshow">النص كامل</summary><pre>' + esc(p.text) + '</pre></details>' : '') +
        '</div>').join('') +
      (parsed.warnings && parsed.warnings.length ? '<div class="warn">' + parsed.warnings.map(esc).join('<br>') + '</div>' : '') +
      '</div>';

    /* ٣) ستوري بورد */
    const shUrl = sheetSrc(), sbUrl = mediaUrl('storyboard');
    const sbPct = (parsed.storyboard ? 30 : 0) + (loaded(shUrl) ? 20 : 0) + (loaded(sbUrl) ? 50 : 0);
    html += '<div class="sec"><h2>١) الستوري بورد</h2></div><div class="card acc" style="padding:14px">' +
      pbar(sbPct, 'تقدّم الستوري بورد') +
      checksHTML([
        { state: parsed.storyboard ? 'ok' : 'bad', label: 'برومت الستوري بورد مستخرج', hint: parsed.storyboard ? '' : 'مفيش قسم ستوري بورد' },
        { state: loaded(shUrl) ? 'ok' : (shUrl ? 'wait' : 'bad'), label: 'كاركتر الشيت محمّل فعلًا', hint: loaded(shUrl) ? '' : 'بيتحقق…' },
        { state: loaded(sbUrl) ? 'ok' : 'bad', label: 'صورة الستوري بورد ظاهرة', hint: loaded(sbUrl) ? '' : (sbUrl ? ((P.loadErr && P.loadErr[sbUrl]) || 'بتتحمّل…') : 'مفيش صورة مسجلة للحلقة دي — لازم حد يحط رابطها') }
      ]) +
      (sbUrl ? '' : (function () {
        const st = stageText('story');
        const cls = st.txt === 'واقفة' ? 'pneed bad' : (st.txt === 'شغال عليها الوكيل' ? 'pneed work' : 'pneed');
        return '<div class="' + cls + '">' + esc(st.txt) + (st.sub ? ' — ' + esc(st.sub) : '') +
          '<br><small>صورة الستوري بورد بتتعمل في Flow ومش محتاجة منك حاجة. لو حبيت تحطها بإيدك: <bdi dir="ltr">storyboard-' + esc((P.series || 'x') + '-' + P.ep) + '.jpg</bdi> في التخزين، أو الصق رابطها تحت.</small></div>';
      })()) +
      (sbUrl ? '<img class="pmedia pStoryImg" src="' + esc(sbUrl) + '" alt="ستوري بورد">' : '') +
      '<details class="pop"><summary>للمشرف: رابط صورة الستوري بورد</summary>' +
      '<input id="pSbUrl" class="popin" dir="ltr" placeholder="https://.../storyboard.jpg" value="' + esc(sbUrl) + '">' +
      '<button class="btn-ghost" id="pSbSave">حفظ الرابط</button></details>' +
      '<div style="display:flex;gap:8px;margin-top:10px">' +
      '<button class="btn-ghost" id="pCopyStory">انسخ برومت الستوري بورد</button>' +
      '<button class="btn-ghost" id="pCoverBtn" disabled>الغلاف — ' + (parsed.cover ? 'الوكيل هيعمله' : 'مفيش قسم ستايل الغلاف في الرسالة') + '</button></div>' +
      '</div>';

    /* ٤) المشاهد */
    html += '<div class="sec"><h2>٢) المشاهد الخمسة</h2><span class="small">١٠ كريدت للمشهد · ٥٠ للأكونت</span></div><div id="pScenes">';
    let scenesHTML = '';
    scenes.forEach(s => {
      const st = P.scenes.find(x => x.n === s.n) || { n: s.n, prompt: '', quality: '', aspect: '', shots: '', imgs: {} };
      const lockWhy = nextLocked(s.n);
      if (lockWhy) {
        scenesHTML += '<div class="card acc plocked" style="padding:14px">' +
          '<div class="ah"><span class="ring"><b>' + s.n + '</b></span><div class="t"><b>المشهد ' + s.n + '</b><span>' + esc(s.head || '') + '</span></div>' +
          '<span class="cnt">مقفول</span></div>' +
          '<div class="plockwhy">🔒 ' + esc(lockWhy) + '</div>' +
          '</div>';
        return;
      }
      const chk = sceneChecks(Object.assign({ expected: s.text }, st));
      const allOk = chk.filter(c => c.gate !== false).every(c => c.state === 'ok');
      const pct = scenePct(Object.assign({ expected: s.text }, st));
      const vUrl = mediaUrl('video', s.n);
      scenesHTML += '<div class="card acc" style="padding:14px">' +
        '<div class="ah"><span class="ring"><b>' + s.n + '</b></span><div class="t"><b>المشهد ' + s.n + '</b><span>' + esc(s.head || flat(s.text).slice(0, 60)) + '</span></div>' +
        '<span class="cnt">' + (loaded(vUrl) ? 'خلص' : 'لسه') + '</span></div>' +
        pbar(pct, 'تقدّم المشهد ' + s.n) +
        (s.spoken ? '<div class="spoken">🗣 ' + esc(s.spoken) + '</div>' : '') +
        '<label class="fl">البرومت اللي هتلصقه في Flow<textarea rows="6" data-scene="' + s.n + '" class="pPrompt">' + esc(st.prompt || '') + '</textarea></label>' +
        '<label class="fl">الباكدج كامل (مراجع + إعدادات + البرومت)<textarea rows="4" class="pPkg" data-scene="' + s.n + '">' + esc(pkgText(s.n)) + '</textarea></label>' +
        '<button class="btn-ghost pCopyPkg" data-scene="' + s.n + '" style="margin-bottom:8px">انسخ الباكدج</button>' +
        checksHTML(chk) +
        (vUrl ? '<video class="pmedia pVid" data-scene="' + s.n + '" src="' + esc(vUrl) + '" controls playsinline preload="metadata"></video>' +
          '<div class="prow"><a class="btn-ghost" href="' + esc(vUrl) + '" download>تحميل الفيديو</a>' +
          '<button class="btn-ghost pShare" data-url="' + esc(vUrl) + '">مشاركة</button></div>'
          : '<button class="btn-main pGen" data-scene="' + s.n + '" ' + (allOk ? '' : 'disabled') + '>ولّد المشهد ' + s.n + '</button>') +
        '</div>';
    });
    html += scenesHTML + '</div>';

    /* ٤أ) الغلاف */
    const cvUrl = (P.media.cover && P.media.cover.url) || '';
    const cvText = ['الحلقة ' + P.ep, (P.cover && P.cover.title) || '<العنوان>', (P.cover && P.cover.en) || '', (P.cover && P.cover.sub) || '<العنوان الفرعي>', '(' + ((P.cover && P.cover.detail) || '<السطر التفصيلي>') + ')', 'ENG. MOHAMED FAYEZ PRODUCTION :من إنتاج', 'ناس أفضل .. مصانع أقوى .. مستقبل أجمل'].filter(Boolean).join('\n');
    const cvBox = 'Render this exact Arabic text on the image, right-aligned at the top, gold (#4300C9) for the episode number and title, white for the subtitle and the parenthetical line, and the production credit centered at the bottom. Do not translate, do not reorder, do not add any other text.\n\n' + cvText + '\n\n' + (parsed.cover || '');
    html += '<div class="sec"><h2>٣) صورة الغلاف</h2><span class="small">' + (cvUrl ? 'جاهزة' : 'بيتولّد في Flow') + '</span></div>' +
      '<div class="card acc" style="padding:14px">' +
      '<div class="row2"><label class="fl">العنوان<input id="pCvTitle" value="' + esc((P.cover && P.cover.title) || '') + '" placeholder="زي: الصيانة الذاتية"></label>' +
      '<label class="fl">الاسم الإنجليزي (اختياري)<input id="pCvEn" value="' + esc((P.cover && P.cover.en) || '') + '" placeholder="Jishu Hozen"></label></div>' +
      '<label class="fl">العنوان الفرعي<input id="pCvSub" value="' + esc((P.cover && P.cover.sub) || '') + '"></label>' +
      '<label class="fl">السطر التفصيلي بين قوسين<input id="pCvDetail" value="' + esc((P.cover && P.cover.detail) || '') + '"></label>' +
      '<label class="fl">المربع اللي هيتلصق في Flow<textarea id="pCvBox" rows="8">' + esc(cvBox) + '</textarea></label>' +
      '<button class="btn-ghost" id="pCvCopy">انسخ المربع كامل</button>' +
      (cvUrl ? '<img class="pmedia" src="' + esc(cvUrl) + '" alt="غلاف">' + '<div class="prow"><a class="btn-ghost" href="' + esc(cvUrl) + '" download>تحميل الغلاف</a></div>'
        : '<button class="btn-main" disabled>الغلاف — ' + esc(stageText('cover').txt) + '</button>') +
      '</div>';

    /* ٤ب) المونتاج */
    const fUrl = mediaUrl('final');
    const allVids = scenes.every(s => loaded(mediaUrl('video', s.n)));
    const fPct = (allVids ? 40 : 0) + (loaded(fUrl) ? 60 : 0);
    html += '<div class="sec"><h2>٤) المونتاج النهائي</h2><span class="small">' + (allVids ? 'الخمس مشاهد جاهزة' : 'مستني فيديوهات المشاهد') + '</span></div>' +
      '<div class="card acc" style="padding:14px">' +
      pbar(fPct, 'تقدّم المونتاج') +
      checksHTML([
        { state: allVids ? 'ok' : 'wait', label: 'الخمس فيديوهات اتعرضوا', hint: allVids ? '' : 'لسه ناقص' },
        { state: loaded(fUrl) ? 'ok' : 'wait', label: 'الفيديو النهائي اتعرض', hint: loaded(fUrl) ? '' : 'مستني المونتاج' }
      ]) +
      '<label class="fl">الجودة<select id="pQFinal"><option value="1080x1920">1080×1920</option><option value="720x1080">720×1080</option><option value="360">360</option></select></label>' +
      (fUrl ? '<video class="pmedia" src="' + esc(fUrl) + '" controls playsinline preload="metadata"></video>' +
        '<div class="prow"><a class="btn-ghost" href="' + esc(fUrl) + '" download>تحميل</a>' +
        '<button class="btn-ghost pShare" data-url="' + esc(fUrl) + '">مشاركة</button></div>'
        : '<button class="btn-main" disabled>المونتاج — ' + esc(stageText('edit').txt) + '</button>') +
      '</div>';

    /* ٤ج) التسليم — بينتقل لوحده لصفحة التسليمات وللمهام */
    if (fUrl || P.delivery) {
      html += '<div class="sec"><h2>٥) التسليم</h2><span class="small">بيمشي لوحده</span></div>' +
        '<div class="card acc" style="padding:14px">' +
        '<p class="hint">الفيديو والغلاف والكابشن في مكان واحد على صفحة التسليمات بزرار تحميل ونسخ، والتسليم ظاهر في مهام النهاردة بلينكه — مفيش حاجة تتنقل بإيدك.</p>' +
        '<div class="prow"><a class="btn-main" href="./deliveries.html#' + esc((P.series || '') + '-' + P.ep) + '">افتح تسليمات الحلقة</a></div>' +
        '</div>';
    }


  }
  html += '</div>';
  page.innerHTML = html;
  bindProduction();
  paintBars();
}

function bindProduction() {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  if ($('#pSeries')) {
    $('#pSeries').value = P.series || $('#pSeries').value;
    if (!P.series) {
      P.series = $('#pSeries').value;
      loadEpisode().then(renderProduction);
    }
  }
  $('#pSeries') && $('#pSeries').addEventListener('change', async e => {
    P.series = e.target.value; P.parsed = null; P.scenes = []; P.story = {};
    await loadEpisode(); await loadMedia(); await loadJob(); saveLast(); renderProduction();
  });
  $('#pEp') && $('#pEp').addEventListener('change', async e => {
    P.ep = Number(e.target.value) || 1; P.parsed = null; P.scenes = []; P.story = {};
    await loadEpisode(); await loadMedia(); await loadJob(); saveLast(); renderProduction();
  });

  $('#pNewProj') && $('#pNewProj').addEventListener('click', async () => {
    P.parsed = null; P.scenes = []; P.story = {}; P.cover = {}; P.loaded = {}; P.loadErr = {};
    P.ep = (Number(P.ep) || 1) + 1;
    try { await saveEpisode(); } catch (e) { }
    await loadMedia();
    saveLast();
    renderProduction();
    const raw = $('#pRaw'); if (raw) { raw.value = ''; raw.focus(); raw.scrollIntoView({ block: 'center' }); }
    showToast('مشروع جديد — حلقة ' + P.ep + '. الصق رسالة الحلقة وابدأ', 'ok');
  });

  $('#pParse') && $('#pParse').addEventListener('click', async () => {
    const raw = ($('#pRaw') || {}).value || '';
    if (!flat(raw)) { showToast('الصق رسالة جيميناي الأول', 'bad'); return; }
    P.parsed = parseGemini(raw);
    P.parsed.raw = raw;
    const det = detectFromMessage(raw);
    P.detected = det;
    if (det.ep != null) {
      if (det.series) P.series = det.series;
      P.ep = det.ep;
      P.parsed.raw = raw;
    }
    P.scenes = (P.parsed.scenes || []).map(s => ({ n: s.n, prompt: s.text || '', imgs: {} }));
    P.story = {};
    await saveEpisode();
    saveLast();
    try { await registerContentItem(); } catch (e) { }
    renderProduction();
  });

  $$('.pmedia, #pSheetImg').forEach(el => {
    const u = el.getAttribute('src');
    if (!u) return;
    const done = () => { if (P.loaded[u] !== true) { P.loaded[u] = true; renderProduction(); } };
    if (el.tagName === 'IMG') {
      if (el.complete && el.naturalWidth) { done(); }
      else el.addEventListener('load', done);
      el.addEventListener('error', async () => {
        P.loaded[u] = 'err';
        try {
          const r = await fetch(u, { method: 'HEAD', cache: 'no-store' });
          P.loadErr = P.loadErr || {};
          P.loadErr[u] = 'الرابط رجع ' + r.status + ' — الصورة مش بتحمّل';
        } catch (e) { P.loadErr = P.loadErr || {}; P.loadErr[u] = 'الصورة مش بتحمّل (شبكة أو رابط غلط)'; }
        if (el.id === 'pSheetImg') P.sheetBroken = true;
        renderProduction();
      });
    } else {
      if (el.readyState >= 1) done();
      el.addEventListener('loadeddata', done);
      el.addEventListener('error', () => { P.loaded[u] = 'err'; });
    }
  });

  $$('#pRefresh,#pRefresh2').forEach(rb => rb.addEventListener('click', async () => {
    const btn = rb;
    const y = window.scrollY;
    if (btn) { btn.disabled = true; btn.textContent = 'بيحدّث…'; }
    try {
      const rows = await pGet('flow_public?select=alias,balance,read_at&order=alias');
      P.accounts = rows.map(r => ({ alias: r.alias, balance: Number(r.balance || 0), read_at: r.read_at }));
      P.readAt = rows.reduce((m, r) => (!m || (r.read_at || '') > m) ? (r.read_at || '') : m, '');
      if (P.active && !P.accounts.some(a => a.alias === P.active)) P.active = null;
      renderProduction();
      window.scrollTo(0, y);
    } catch (err) {
      showToast('مش قادر أجيب الأرصدة — جرّب تاني', 'bad');
      if (btn) { btn.disabled = false; btn.textContent = 'تحديث'; }
    }
  }));

  $('#pChar') && $('#pChar').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    P.story.charOk = !!f;
    P.story.name = f ? f.name : null;
    await saveEpisode(); renderProduction();
  });

  $('#pCopyStory') && $('#pCopyStory').addEventListener('click', async () => {
    const t = (P.parsed && P.parsed.storyboard) || '';
    try { await navigator.clipboard.writeText(t); showToast('اتنسخ — ' + t.length + ' حرف', 'ok'); } catch (e) { showToast('النسخ مش متاح من المتصفح — علّم النص وانسخه بإيدك', 'bad'); }
  });

  $('#pStoryDone') && $('#pStoryDone').addEventListener('click', async () => {
    if (!P.story.charOk) return;
    P.story.done = true; await saveEpisode(); renderProduction(); showToast('تمام — ارفع صورة الستوري بورد مع صورة الشخصية على أكونت Flow وابدأ المشاهد.', 'ok');
  });

  $$('.pPrompt').forEach(t => t.addEventListener('input', () => {
    const n = Number(t.dataset.scene);
    const s = P.scenes.find(x => x.n === n); if (!s) return;
    s.prompt = t.value;
    refreshScene(n);
  }));
  $$('.pCopy').forEach(b => b.addEventListener('click', async () => {
    const n = Number(b.dataset.scene);
    const ta = document.querySelector('.pPrompt[data-scene="' + n + '"]');
    if (!ta) return;
    try { await navigator.clipboard.writeText(ta.value); b.textContent = 'اتنسخ ✓'; setTimeout(() => { b.textContent = 'انسخ البرومت'; }, 1600); }
    catch (e) { ta.select(); }
  }));

  [['#pCvTitle', 'title'], ['#pCvEn', 'en'], ['#pCvSub', 'sub'], ['#pCvDetail', 'detail']].forEach(([sel, k]) => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener('input', () => {
      P.cover = P.cover || {};
      P.cover[k] = el.value;
      const box = $('#pCvBox');
      if (!box) return;
      const txt = ['الحلقة ' + P.ep, P.cover.title || '<العنوان>', P.cover.en || '', P.cover.sub || '<العنوان الفرعي>', '(' + (P.cover.detail || '<السطر التفصيلي>') + ')', 'ENG. MOHAMED FAYEZ PRODUCTION :من إنتاج', 'ناس أفضل .. مصانع أقوى .. مستقبل أجمل'].filter(Boolean).join('\n');
      box.value = 'Render this exact Arabic text on the image, right-aligned at the top, gold (#4300C9) for the episode number and title, white for the subtitle and the parenthetical line, and the production credit centered at the bottom. Do not translate, do not reorder, do not add any other text.\n\n' + txt + '\n\n' + ((P.parsed && P.parsed.cover) || '');
    });
  });
  $('#pSbSave') && $('#pSbSave').addEventListener('click', async () => {
    const u = ($('#pSbUrl') || {}).value || '';
    P.media = P.media || { storyboard: null, scenes: {}, final: null };
    P.media.storyboard = u.trim() ? { url: u.trim() } : null;
    if (u.trim()) { delete P.loaded[u.trim()]; if (P.loadErr) delete P.loadErr[u.trim()]; }
    try {
      await pPut([{ key: 'media:' + (P.series || 'x') + '-' + P.ep, value: P.media }]);
      renderProduction();
      showToast(u.trim() ? 'الرابط اتحفظ — بيتحقق منه دلوقتي' : 'الرابط اتشال', 'ok');
    } catch (e) { showToast('مش قادر أحفظ الرابط', 'bad'); }
  });

  $('#pCvCopy') && $('#pCvCopy').addEventListener('click', async () => {
    const box = $('#pCvBox');
    if (!box) return;
    try { await navigator.clipboard.writeText(box.value); showToast('المربع اتنسخ — الصقه في Flow مع الستوري بورد والشيت', 'ok'); }
    catch (e) { box.select(); showToast('النسخ مش متاح — علّم النص وانسخه', 'bad'); }
  });

  $$('.pCopyPkg').forEach(b => b.addEventListener('click', async () => {
    const n = Number(b.dataset.scene);
    const ta = document.querySelector('.pPkg[data-scene="' + n + '"]');
    if (!ta) return;
    try { await navigator.clipboard.writeText(ta.value); b.textContent = 'اتنسخ ✓'; setTimeout(() => { b.textContent = 'انسخ الباكدج'; }, 1600); }
    catch (e) { ta.select(); }
  }));

  $$('.pShare').forEach(b => b.addEventListener('click', async () => {
    const url = b.dataset.url;
    try {
      if (navigator.share) await navigator.share({ url: url });
      else { await navigator.clipboard.writeText(url); showToast('لينك الفيديو اتنسخ', 'ok'); }
    } catch (e) { }
  }));

  $$('.pGen').forEach(b => b.addEventListener('click', async () => {
    const n = Number(b.dataset.scene);
    const s = P.scenes.find(x => x.n === n); if (!s) return;
    const before = creditState();
    if (!before.ok) { showToast(before.why, 'bad'); return; }
    try {
      const rows = await pGet('flow_public?select=alias,balance,read_at&order=alias');
      P.accounts = rows.map(r => ({ alias: r.alias, balance: Number(r.balance || 0), read_at: r.read_at }));
      P.readAt = rows.reduce((m, r) => (!m || (r.read_at || '') > m) ? (r.read_at || '') : m, '');
    } catch (e) { }
    const nowState = creditState();
    if (!nowState.ok) { renderProduction(); showToast(nowState.why, 'bad'); return; }
    if (nowState.acc) P.spent[nowState.acc.alias] = (P.spent[nowState.acc.alias] || 0) + 10;
    s.done = true; s.done_at = new Date().toISOString(); s.account = nowState.acc ? nowState.acc.alias : null;
    await saveEpisode();
    renderProduction();
    showToast('المشهد ' + n + ' خلص — المشهد ' + (n + 1) + ' اتفتح · اتخصم ١٠ من ' + ((nowState.acc && nowState.acc.alias) || '—'), 'ok');
  }));

}

function refreshScene(n) {
  const s = P.scenes.find(x => x.n === n); if (!s) return;
  const parsedScene = (P.parsed.scenes || []).find(x => x.n === n) || {};
  const chk = sceneChecks(Object.assign({ expected: parsedScene.text }, s));
  const card = document.querySelector('.pPrompt[data-scene="' + n + '"]');
  if (!card) return;
  const box = card.closest('.card');
  const chkBox = box.querySelector('.chk');
  if (chkBox) chkBox.outerHTML = checksHTML(chk);
  const btn = box.querySelector('.pGen');
  const ok = chk.filter(c => c.gate !== false).every(c => c.state === 'ok');
  if (btn) btn.disabled = !ok;
  const cnt = box.querySelector('.cnt');
  if (cnt) cnt.textContent = ok ? 'جاهز' : 'مقفول';
}

/* ---------- التشغيل ---------- */
(async function productionBoot() {
  await loadAccounts();
  await loadSheet();
  let restored = readLastLocal();
  if (!restored) {
    try {
      const r = await pGet('app_settings?select=key,value&key=eq.' + encodeURIComponent('production:last'));
      if (r.length) { const v = r[0].value || {}; if (v.series) restored = { series: v.series, ep: v.ep || 1 }; }
    } catch (e) { }
  }
  if (restored) { P.series = restored.series; P.ep = Number(restored.ep) || 1; }
  if (!P.series && window.D && D.m && D.m.accounts) P.series = D.m.accounts[0] && D.m.accounts[0].id;
  await loadMedia();
  await loadEpisode();
  await loadJob();
  if (!restored) {
    const latest = await latestEpWithMedia(P.series || 'x');
    if (latest && (!P.ep || P.ep === 1)) { P.ep = latest; await loadEpisode(); await loadMedia(); }
  }
  renderProduction();
  /* المشروع المفتوح لازم يبان في مهام النهاردة — البند بيتكرر مرة واحدة بس بمفتاحه */
  try { await registerContentItem(); } catch (e) { }
  /* الأرصدة: تحديث تلقائي كل ٣٠ دقيقة على صفحة الإنتاج كمان */
  setInterval(async function () {
    if (document.body.dataset.page !== 'production' || document.hidden) return;
    try { await loadAccounts(); renderProduction(); } catch (e) { }
  }, 30 * 60 * 1000);
})();

window.renderProduction = renderProduction;
window.parseGemini = parseGemini;

})();
