/* إنتاج Flow: تحليل رسالة جيميناي + شيكات إجبارية قبل التوليد + عدّاد كريدت.
   الأبلكيشن مابيولّدش ومابيستهلكش كريدت — هو بيمنع الغلط بس. */

(function(){
'use strict';
const P_SB_URL = 'https://vfxuclytapxjgxgbnprp.supabase.co';
const P_SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeHVjbHl0YXB4amd4Z2JucHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTc2MTksImV4cCI6MjExMjkzMzYxOX0.-SsH_4FMtJLxJyNelH_sb-aXKhT53pbk8PrWH3Ood5c';

const P = { series: null, ep: 1, parsed: null, story: {}, scenes: [], accounts: [], spent: {}, active: null, sheet: null, sheetBroken: false };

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
    series: P.series, ep: P.ep, parsed: P.parsed,
    raw_message: (P.parsed && P.parsed.raw) || '',
    story: { charOk: !!P.story.charOk },
    scenes: P.scenes.map(s => ({ n: s.n, prompt: s.prompt || '', checked: s.checked || null, account: s.account || null, done: !!s.done })),
    saved_at: new Date().toISOString()
  };
  try { await pPut([{ key: epKey(), value: payload }]); return true; } catch (e) { return false; }
}

async function loadEpisode() {
  try {
    const rows = await pGet('app_settings?select=key,value&key=eq.' + encodeURIComponent(epKey()));
    if (rows.length) {
      const v = rows[0].value || {};
      P.parsed = v.parsed || null;
      P.story = { charOk: !!(v.story || {}).charOk };
      P.scenes = (v.scenes || []).map(s => ({ n: s.n, prompt: s.prompt || '', checked: s.checked || null, account: s.account || null, done: !!s.done, imgs: {} }));
    }
  } catch (e) { }
}

/* ---------- الرسم ---------- */
function seriesOptions() {
  const list = (window.D && D.m && D.m.accounts) ? D.m.accounts.filter(a => (a.platform || '').match(/يوتيوب|تيك|فيسبوك/)) : [];
  const base = list.length ? list : [{ id: 'yt-datum', name: 'Datum' }, { id: 'yt-athar', name: 'أثر باقي' }, { id: 'yt-lise', name: 'Lise world' }];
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

function activeBar() {
  if (!P.accounts.length) return '<div class="paccbar"><div><span class="plabel">الأكونت النشط</span><b>مفيش أكونت متاح</b></div></div>';
  const cur = P.accounts.find(a => a.alias === P.active);
  const left = cur ? cur.balance - (P.spent[cur.alias] || 0) : null;
  const opts = P.accounts.map(a => '<option value="' + esc(a.alias) + '"' + (a.alias === P.active ? ' selected' : '') + '>' + esc(a.alias) + ' — ' + (a.balance - (P.spent[a.alias] || 0)) + '</option>').join('');
  return '<div class="paccbar">' +
    '<div class="pact"><span class="plabel">الأكونت النشط دلوقتي</span>' +
    (cur ? '<b>' + esc(cur.alias) + '</b><span class="pbal ' + (left >= 10 ? 'ok' : 'bad') + '">فاضل ' + left + ' كريدت</span>' : '<b>مفيش أكونت مفتوح</b>') +
    '</div>' +
    '<select id="pActive" class="pactsel"><option value="">— اختار أكونت —</option>' + opts + '</select>' +
    '</div>';
}

function nextLocked(n) {
  if (n <= 1) return null;
  const prev = P.scenes.find(x => x.n === n - 1);
  if (!prev || !prev.done) return 'لسه المشهد ' + (n - 1) + ' ما اتأكدش — متقفول لحد ما تدوس «أكّد التوليد» عليه.';
  return null;
}

function creditLine() {
  const rows = P.accounts.map(a => {
    const spent = P.spent[a.alias] || 0;
    const left = a.balance - spent;
    const cls = left >= 50 ? 'ok' : left > 0 ? 'mid' : 'bad';
    return '<div class="frow"><span class="e">' + esc(a.alias) + '<em>' + (left >= 50 ? '٥٠ كاملة — جاهز' : left > 0 ? 'فاضل ' + left : 'خلص') + '</em></span><span class="b">' + left + '</span></div>';
  }).join('');
  return rows || '<div class="empty">مفيش أرصدة متاحة</div>';
}

function checksHTML(list) {
  return '<div class="chk">' + list.map(c => '<div class="' + (c.ok ? 'c-ok' : 'c-bad') + '">' + (c.ok ? '✓' : '✕') + ' ' + esc(c.label) + (c.hint ? ' <small>' + esc(c.hint) + '</small>' : '') + '</div>').join('') + '</div>';
}

function sceneChecks(s) {
  const expected = s.expected || '';
  const got = flat(s.prompt || '');
  const match = expected && got && flat(expected) === got;
  const charImg = !!(s.imgs && s.imgs.char);
  const storyImg = !!(s.imgs && s.imgs.story);
  return [
    { ok: match, label: 'البرومت مطابق للمشهد ' + s.n, hint: match ? '' : (got ? 'النص مختلف عن المستخرج' : 'لسه مفيش برومت') },
    { ok: storyImg, label: 'صورة الستوري بورد مرفوعة' },
    { ok: sheetOk(), label: 'الكاركتر الشيت الثابت موجود' },
    { ok: s.quality === '360', label: 'الجودة 360', hint: s.quality && s.quality !== '360' ? 'مختار ' + s.quality : '' },
    { ok: s.aspect === 'vertical', label: 'رأسي' },
    { ok: String(s.shots) === '1', label: 'مشهد واحد' }
  ];
}

function renderProduction() {
  const page = document.getElementById('page');
  if (!page) return;
  const parsed = P.parsed;
  const scenes = (parsed && parsed.scenes) || [];

  let html = '<div class="wrap pwrap">' +
    '<div class="ptitle"><h2>إنتاج Flow</h2><span class="small">' + (parsed ? esc(P.series || '') + ' · حلقة ' + P.ep : 'لسه مفيش رسالة') + '</span></div>' +
    activeBar() +
    '<div class="sec"><h2>الكاركتر الشيت الثابت</h2><span class="small">' + (sheetOk() ? 'بيتحط تلقائي في الستوري بورد وكل مشهد' : (P.sheetBroken ? 'الرابط مكسور' : 'لسه مفيش شيت')) + '</span></div>' +
    '<div class="card" style="padding:12px">' +
    (sheetOk() ? '<img id="pSheetImg" class="psheet" src="' + esc(sheetSrc()) + '" alt="الكاركتر شيت">' : '<div class="pbad2">' + (P.sheetBroken ? 'رابط الكاركتر شيت مكسور — ارفعه من «تغيير»' : 'مفيش كاركتر شيت محفوظ') + '</div>') +
    '<div style="display:flex;gap:8px;margin-top:9px"><label class="btn-ghost" style="flex:1;text-align:center;cursor:pointer;padding:11px;border-radius:11px">' + (sheetOk() ? 'تغيير الشيت' : 'ارفع الكاركتر شيت') + '<input type="file" id="pSheetFile" accept="image/*" style="display:none"></label></div>' +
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
    html += '<div class="sec"><h2>اللي اتقسم من الرسالة</h2><span class="small">' + (parsed.found && parsed.found.length ? 'لقيت: ' + esc(parsed.found.join(' · ')) : 'مفيش حاجة اتقسمت') + '</span></div><div class="card" style="padding:12px">' +
      parts.map(p => '<div class="ppart ' + (p.ok ? 'pok' : 'pbad') + '">' +
        '<div class="phead">' + (p.ok ? '✓' : '✕') + ' ' + esc(p.label) + ' <small>' + esc(p.note) + '</small></div>' +
        '<div class="pprev">' + esc(p.preview || '—') + '</div>' +
        (p.ok && p.text && p.text.length > (p.preview || '').length ? '<details><summary class="pshow">النص كامل</summary><pre>' + esc(p.text) + '</pre></details>' : '') +
        '</div>').join('') +
      (parsed.warnings && parsed.warnings.length ? '<div class="warn">' + parsed.warnings.map(esc).join('<br>') + '</div>' : '') +
      '</div>';

    /* ٣) ستوري بورد */
    const charOk = sheetOk();
    html += '<div class="sec"><h2>١) توليد الستوري بورد</h2></div><div class="card acc" style="padding:14px">' +
      '<div class="hint2">الشيت الثابت بيتحط تلقائي كـreference — مش محتاج ترفع حاجة هنا.</div>' +
      checksHTML([{ ok: charOk, label: 'الكاركتر الشيت الثابت موجود' }]) +
      '<div style="display:flex;gap:8px;margin-top:10px">' +
      '<button class="btn-ghost" id="pCopyStory">انسخ برومت الستوري بورد</button>' +
      '<button class="btn-main" id="pStoryDone" ' + (charOk ? '' : 'disabled') + '>تم توليد الستوري بورد</button></div>' +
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
      const allOk = chk.every(c => c.ok);
      scenesHTML += '<div class="card acc" style="padding:14px">' +
        '<div class="ah"><span class="ring"><b>' + s.n + '</b></span><div class="t"><b>المشهد ' + s.n + '</b><span>' + esc(s.head || flat(s.text).slice(0, 60)) + '</span></div>' +
        '<span class="cnt">' + (allOk ? 'جاهز' : 'مقفول') + '</span></div>' +
        (s.spoken ? '<div class="spoken">🗣 ' + esc(s.spoken) + '</div>' : '') +
        '<label class="fl">البرومت اللي هتلصقه في Flow<textarea rows="6" data-scene="' + s.n + '" class="pPrompt">' + esc(st.prompt || '') + '</textarea></label>' +
        '<button class="btn-ghost pCopy" data-scene="' + s.n + '" style="margin-bottom:8px">انسخ البرومت</button>' +
        '<div class="row2"><label class="fl">ستوري بورد<input type="file" accept="image/*" class="pImg" data-scene="' + s.n + '" data-kind="story"></label>' +
        '<label class="fl">كاركتر شيت<input type="file" accept="image/*" class="pImg" data-scene="' + s.n + '" data-kind="char"></label></div>' +
        '<div class="row3"><label class="fl">الجودة<select class="pQ" data-scene="' + s.n + '"><option value="">—</option><option value="360">360</option><option value="720">720</option></select></label>' +
        '<label class="fl">الاتجاه<select class="pA" data-scene="' + s.n + '"><option value="">—</option><option value="vertical">رأسي</option><option value="horizontal">أفقي</option></select></label>' +
        '<label class="fl">عدد المشاهد<select class="pS" data-scene="' + s.n + '"><option value="">—</option><option value="1">1</option><option value="2">2</option></select></label></div>' +
        checksHTML(chk) +
        (st.done
          ? '<div class="pdone">✓ المشهد ده اتولّد على ' + esc(st.account || P.active || '') + ' — اتخصم ١٠ كريدت</div>'
          : '<button class="btn-main pGen" data-scene="' + s.n + '" ' + (allOk ? '' : 'disabled') + '>أكّد التوليد — خصم 10 كريدت</button>') +
        '</div>';
    });
    html += scenesHTML + '</div>';

    /* ٥) الأرصدة */
    const stamp = P.readAt ? 'آخر تحديث: ' + hhmm(P.readAt) : 'لسه محصلش تحديث';
    html += '<div class="sec"><h2>أرصدة الأكونتات</h2><span class="small">' + esc(stamp) + '</span>' +
      '<button id="pRefresh" class="btn-ghost pRefresh">تحديث</button></div>' +
      '<div class="card" style="padding:6px 13px">' + creditLine() + '</div>';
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
    await loadEpisode(); renderProduction();
  });
  $('#pEp') && $('#pEp').addEventListener('change', async e => {
    P.ep = Number(e.target.value) || 1; P.parsed = null; P.scenes = []; P.story = {};
    await loadEpisode(); renderProduction();
  });

  $('#pParse') && $('#pParse').addEventListener('click', async () => {
    const raw = ($('#pRaw') || {}).value || '';
    if (!flat(raw)) { showToast('الصق رسالة جيميناي الأول', 'bad'); return; }
    P.parsed = parseGemini(raw);
    P.parsed.raw = raw;
    P.scenes = (P.parsed.scenes || []).map(s => ({ n: s.n, prompt: s.text || '', imgs: {} }));
    P.story = {};
    await saveEpisode();
    renderProduction();
  });

  const sheetImg = $('#pSheetImg');
  if (sheetImg) {
    sheetImg.onerror = () => { if (!P.sheetBroken) { P.sheetBroken = true; renderProduction(); showToast('رابط الكاركتر شيت مكسور — ارفعه من «تغيير»', 'bad'); } };
    sheetImg.onload = () => { P.sheetBroken = false; };
  }

  $('#pSheetFile') && $('#pSheetFile').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = async () => {
      P.sheet = { data: String(rd.result || ''), name: f.name, updated_at: new Date().toISOString() };
      P.sheetBroken = false;
      renderProduction();
      try { await pPut([{ key: 'character_sheet', value: P.sheet }]); showToast('اتحفظ الكاركتر الشيت — هيستخدم في كل المشاهد', 'ok'); }
      catch (err) { showToast('الشيت اتحفظ في الصفحة بس مش في الداتابيز — جرّب تاني', 'bad'); }
    };
    rd.readAsDataURL(f);
  });

  $('#pRefresh') && $('#pRefresh').addEventListener('click', async () => {
    const btn = $('#pRefresh');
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
  });

  $('#pActive') && $('#pActive').addEventListener('change', async e => {
    const next = e.target.value || null;
    const prev = P.active;
    if (!next) { e.target.value = prev || ''; return; }
    const apply = async () => {
      P.active = next;
      try { await pPut([{ key: 'production:active', value: { alias: next } }]); } catch (err) { }
      renderProduction();
      showToast('الأكونت النشط بقى ' + next, 'ok');
    };
    if (prev && prev !== next) {
      e.target.value = prev;
      askInline('الأكونت ' + prev + ' لسه شغال — تقفله وتفتح ' + next + '؟', 'أكّد التبديل', apply);
      return;
    }
    apply();
  });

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
  $$('.pImg').forEach(i => i.addEventListener('change', () => {
    const n = Number(i.dataset.scene), kind = i.dataset.kind;
    const s = P.scenes.find(x => x.n === n); if (!s) return;
    s.imgs = s.imgs || {};
    const f = i.files && i.files[0];
    s.imgs[kind] = f ? f.name : null;
    refreshScene(n);
  }));
  [['.pQ', 'quality'], ['.pA', 'aspect'], ['.pS', 'shots']].forEach(([sel, field]) => {
    $$(sel).forEach(el => el.addEventListener('change', () => {
      const n = Number(el.dataset.scene);
      const s = P.scenes.find(x => x.n === n); if (!s) return;
      s[field] = el.value;
      refreshScene(n);
    }));
  });

  $$('.pCopy').forEach(b => b.addEventListener('click', async () => {
    const n = Number(b.dataset.scene);
    const ta = document.querySelector('.pPrompt[data-scene="' + n + '"]');
    if (!ta) return;
    try { await navigator.clipboard.writeText(ta.value); b.textContent = 'اتنسخ ✓'; setTimeout(() => { b.textContent = 'انسخ البرومت'; }, 1600); }
    catch (e) { ta.select(); }
  }));

  $$('.pGen').forEach(b => b.addEventListener('click', async () => {
    const n = Number(b.dataset.scene);
    const s = P.scenes.find(x => x.n === n); if (!s) return;
    if (!P.active) { showToast('مفيش أكونت مفتوح — اختار الأكونت اللي شغال عليه الأول', 'bad'); return; }
    const acc = P.accounts.find(a => a.alias === P.active);
    if (!acc) { showToast('الأكونت النشط مش موجود في الأرصدة — اختار أكونت تاني', 'bad'); return; }
    const left = acc.balance - (P.spent[acc.alias] || 0);
    if (left < 10) { showToast('الأكونت ' + acc.alias + ' خلص كريدت — اقفل الأكونت وافتح واحد تاني', 'bad'); return; }
    askInline('خصم ١٠ كريدت من ' + acc.alias + ' للمشهد ' + n + ' — هيبقى فاضل ' + (left - 10) + ' كريدت.', 'أكّد الخصم', async () => {
      P.spent[acc.alias] = (P.spent[acc.alias] || 0) + 10;
      s.account = acc.alias; s.done = true;
      try { await pPut([{ key: creditKey(acc.alias), value: { spent: P.spent[acc.alias] } }]); } catch (e) { }
      await saveEpisode();
      renderProduction();
      showToast('اتخصم ١٠ كريدت من ' + acc.alias + ' — فاضل ' + (acc.balance - P.spent[acc.alias]) + '. المشهد ' + (n + 1) + ' اتفتح.', 'ok');
    });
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
  const ok = chk.every(c => c.ok);
  if (btn) btn.disabled = !ok;
  const cnt = box.querySelector('.cnt');
  if (cnt) cnt.textContent = ok ? 'جاهز' : 'مقفول';
}

/* ---------- التشغيل ---------- */
(async function productionBoot() {
  await loadAccounts();
  await loadSheet();
  if (!P.series && window.D && D.m && D.m.accounts) P.series = D.m.accounts[0] && D.m.accounts[0].id;
  await loadEpisode();
  renderProduction();
})();

window.renderProduction = renderProduction;
window.parseGemini = parseGemini;

})();
