/* إنتاج Flow: تحليل رسالة جيميناي + شيكات إجبارية قبل التوليد + عدّاد كريدت.
   الأبلكيشن مابيولّدش ومابيستهلكش كريدت — هو بيمنع الغلط بس. */

(function(){
'use strict';
const P_SB_URL = 'https://vfxuclytapxjgxgbnprp.supabase.co';
const P_SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeHVjbHl0YXB4amd4Z2JucHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTc2MTksImV4cCI6MjExMjkzMzYxOX0.-SsH_4FMtJLxJyNelH_sb-aXKhT53pbk8PrWH3Ood5c';

const P = { series: null, ep: 1, parsed: null, story: {}, scenes: [], accounts: [], spent: {} };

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
const RE_STORY = /(ستوري\s*بورد|ستوريبورد|story\s*board|storyboard)/i;
const RE_DOC = /(وثيقة\s*الإخراج|وثيقه\s*الاخراج|وثيقة\s*الاخراج|production\s*(doc|document|sheet)|وثيقة\s*إنتاج|خطة\s*الإخراج)/i;
const RE_COVER = /(غلاف|كوفر|cover)/i;
const RE_CAPTION = /(كابشن|caption|وصف\s*المنشور|نص\s*المنشور|social\s*(caption|copy))/i;
const ORD = { 'الأول':1,'الاول':1,'أول':1,'اول':1,'one':1,'الثاني':2,'التاني':2,'ثاني':2,'two':2,'الثالث':3,'تالت':3,'ثالث':3,'three':3,'الرابع':4,'رابع':4,'four':4,'الخامس':5,'خامس':5,'five':5,'السادس':6,'six':6 };
const RE_SCENE = /(?:^|\n)[^\n]{0,14}?(?:المشهد|مشهد|scene)\s*[#:：\-\u2013]?\s*(?:رقم\s*)?([0-9٠-٩]{1,2}|الأول|الاول|أول|اول|الثاني|التاني|ثاني|الثالث|تالت|ثالث|الرابع|رابع|الخامس|خامس|السادس|one|two|three|four|five|six)/i;

function arDigits(s) {
  return String(s || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
}

function parseGemini(raw) {
  const text = String(raw || '').replace(/\r/g, '');
  const lines = text.split('\n');
  const out = { storyboard: '', scenes: [], doc: '', cover: '', caption: '', warnings: [] };
  let mode = null, buf = [], sceneNo = null;

  const flush = () => {
    const body = buf.join('\n').trim();
    if (mode === 'storyboard') out.storyboard = body;
    else if (mode === 'doc') out.doc = body;
    else if (mode === 'cover') out.cover = body;
    else if (mode === 'caption') out.caption = body;
    else if (mode === 'scene' && sceneNo != null && body) out.scenes.push({ n: sceneNo, text: body });
    buf = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const bare = line.replace(/[*#_`]/g, '').trim();
    const sceneM = bare.match(RE_SCENE);
    // عنوان = سطر قصير، يا بينتهي بنقطتين يا من غير نقطة آخر الجملة (عشان سطر المحتوى اللي فيه الكلمة مايتحسبش عنوان)
    const endsColon = /[:：]\s*$/.test(bare);
    const words = bare.split(/\s+/).filter(Boolean).length;
    const looksHeading = bare.length <= 90 && words <= 8 && (endsColon || !/[.!؟?،,]\s*$/.test(bare));
    const isSceneLine = sceneM && looksHeading;
    let next = null;
    if (isSceneLine) next = 'scene';
    else if (looksHeading && RE_STORY.test(bare) && !RE_DOC.test(bare)) next = 'storyboard';
    else if (looksHeading && RE_DOC.test(bare)) next = 'doc';
    else if (looksHeading && RE_COVER.test(bare) && !RE_CAPTION.test(bare)) next = 'cover';
    else if (looksHeading && RE_CAPTION.test(bare)) next = 'caption';

    if (next) {
      flush();
      mode = next;
      if (next === 'scene') { const raw = String(sceneM[1] || '').toLowerCase(); sceneNo = ORD[raw] || Number(arDigits(raw)) || null; }
      const rest = line.split(/[:：]/).slice(1).join(':').trim();
      if (rest) buf.push(rest);
    } else if (mode) {
      buf.push(line);
    }
  }
  flush();

  out.storyboard = norm(out.storyboard);
  out.doc = norm(out.doc);
  out.cover = norm(out.cover);
  out.caption = norm(out.caption);
  out.scenes = out.scenes.map(s => ({ n: s.n, text: norm(s.text) })).filter(s => s.text);

  if (!out.storyboard) out.warnings.push('مفيش برومت ستوري بورد واضح — دور على عنوان فيه «ستوري بورد».');
  if (!out.scenes.length) out.warnings.push('مفيش مشاهد متعرّفة — لازم عنوان لكل مشهد («المشهد ١» أو «Scene 1»).');
  if (out.scenes.length && out.scenes.length !== 5) out.warnings.push('عدد المشاهد ' + out.scenes.length + ' مش ٥ — راجع الرسالة.');
  if (!out.doc) out.warnings.push('مفيش وثيقة إخراج.');
  if (!out.cover) out.warnings.push('مفيش برومت غلاف.');
  if (!out.caption) out.warnings.push('مفيش كابشن.');
  return out;
}

/* ---------- التخزين ---------- */
function epKey() { return 'production:' + (P.series || 'x') + '-' + P.ep; }
function creditKey(alias) { return 'credit:' + alias + ':' + today(); }

async function loadAccounts() {
  try {
    const rows = await pGet('flow_public?select=alias,balance,read_at&order=alias');
    P.accounts = rows.map(r => ({ alias: r.alias, balance: Number(r.balance || 0), read_at: r.read_at }));
  } catch (e) { P.accounts = []; }
  try {
    const sp = await pGet('app_settings?select=key,value&key=like.credit:*' + today());
    P.spent = {};
    sp.forEach(r => { const a = r.key.split(':')[1]; P.spent[a] = Number((r.value || {}).spent || 0); });
  } catch (e) { P.spent = {}; }
}

async function saveEpisode() {
  const payload = {
    series: P.series, ep: P.ep, parsed: P.parsed,
    story: { charOk: !!P.story.charOk },
    scenes: P.scenes.map(s => ({ n: s.n, prompt: s.prompt || '', checked: s.checked || null, account: s.account || null })),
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
      P.scenes = (v.scenes || []).map(s => ({ n: s.n, prompt: s.prompt || '', checked: s.checked || null, account: s.account || null, imgs: {} }));
    }
  } catch (e) { }
}

/* ---------- الرسم ---------- */
function seriesOptions() {
  const list = (window.D && D.m && D.m.accounts) ? D.m.accounts.filter(a => (a.platform || '').match(/يوتيوب|تيك|فيسبوك/)) : [];
  const base = list.length ? list : [{ id: 'yt-datum', name: 'Datum' }, { id: 'yt-athar', name: 'أثر باقي' }, { id: 'yt-lise', name: 'Lise world' }];
  return base.map(a => '<option value="' + esc(a.id) + '">' + esc(a.name) + '</option>').join('');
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
    { ok: charImg, label: 'صورة الشخصية مرفوعة' },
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
    '<div class="ptitle"><h2>إنتاج Flow</h2><span class="small">' + (parsed ? esc(P.series || '') + ' · حلقة ' + P.ep : 'لسه مفيش رسالة') + '</span></div>';

  /* ١) اللصق والتحليل */
  html += '<div class="card" style="padding:14px">' +
    '<div class="row2"><label class="fl">السلسلة<select id="pSeries">' + seriesOptions() + '</select></label>' +
    '<label class="fl">الحلقة<input id="pEp" type="number" min="1" value="' + P.ep + '"></label></div>' +
    '<label class="fl">رسالة جيميناي<textarea id="pRaw" rows="6" placeholder="الصق الرسالة كاملة زي ما جيميناي باعتها">' + esc((parsed && parsed.raw) || '') + '</textarea></label>' +
    '<button id="pParse" class="btn-main">حلّل الرسالة</button></div>';

  /* ٢) نتيجة التحليل */
  if (parsed) {
    const parts = [
      ['ستوري بورد', parsed.storyboard ? 'جاهز' : 'ناقص', !!parsed.storyboard],
      ['المشاهد', scenes.length + ' مشهد', scenes.length > 0],
      ['وثيقة الإخراج', parsed.doc ? 'جاهزة' : 'ناقصة', !!parsed.doc],
      ['الغلاف', parsed.cover ? 'جاهز' : 'ناقص', !!parsed.cover],
      ['الكابشن', parsed.caption ? 'جاهز' : 'ناقص', !!parsed.caption]
    ];
    html += '<div class="sec"><h2>اللي اتقسم من الرسالة</h2></div><div class="card" style="padding:12px">' +
      '<div class="chk">' + parts.map(p => '<div class="' + (p[2] ? 'c-ok' : 'c-bad') + '">' + (p[2] ? '✓' : '✕') + ' ' + p[0] + ' <small>' + p[1] + '</small></div>').join('') + '</div>' +
      (parsed.warnings && parsed.warnings.length ? '<div class="warn">' + parsed.warnings.map(esc).join('<br>') + '</div>' : '') +
      '</div>';

    /* ٣) ستوري بورد */
    const charOk = !!P.story.charOk;
    html += '<div class="sec"><h2>١) توليد الستوري بورد</h2></div><div class="card acc" style="padding:14px">' +
      '<div class="hint2">صورة الشخصية لازم تكون مرفقة كـreference قبل ما تدوس توليد.</div>' +
      checksHTML([{ ok: charOk, label: 'صورة الشخصية مرفقة' }]) +
      '<label class="fl">ارفع صورة الشخصية<input type="file" accept="image/*" id="pChar"></label>' +
      '<div style="display:flex;gap:8px;margin-top:10px">' +
      '<button class="btn-ghost" id="pCopyStory">انسخ برومت الستوري بورد</button>' +
      '<button class="btn-main" id="pStoryDone" ' + (charOk ? '' : 'disabled') + '>تم توليد الستوري بورد</button></div>' +
      '</div>';

    /* ٤) المشاهد */
    html += '<div class="sec"><h2>٢) المشاهد الخمسة</h2><span class="small">١٠ كريدت للمشهد · ٥٠ للأكونت</span></div><div id="pScenes">';
    let scenesHTML = '';
    scenes.forEach(s => {
      const st = P.scenes.find(x => x.n === s.n) || { n: s.n, prompt: '', quality: '', aspect: '', shots: '', imgs: {} };
      const chk = sceneChecks(Object.assign({ expected: s.text }, st));
      const allOk = chk.every(c => c.ok);
      scenesHTML += '<div class="card acc" style="padding:14px">' +
        '<div class="ah"><span class="ring"><b>' + s.n + '</b></span><div class="t"><b>المشهد ' + s.n + '</b><span>' + esc(flat(s.text).slice(0, 60)) + '…</span></div>' +
        '<span class="cnt">' + (allOk ? 'جاهز' : 'مقفول') + '</span></div>' +
        '<label class="fl">البرومت اللي هتلصقه في Flow<textarea rows="3" data-scene="' + s.n + '" class="pPrompt">' + esc(st.prompt || '') + '</textarea></label>' +
        '<div class="row2"><label class="fl">ستوري بورد<input type="file" accept="image/*" class="pImg" data-scene="' + s.n + '" data-kind="story"></label>' +
        '<label class="fl">كاركتر شيت<input type="file" accept="image/*" class="pImg" data-scene="' + s.n + '" data-kind="char"></label></div>' +
        '<div class="row3"><label class="fl">الجودة<select class="pQ" data-scene="' + s.n + '"><option value="">—</option><option value="360">360</option><option value="720">720</option></select></label>' +
        '<label class="fl">الاتجاه<select class="pA" data-scene="' + s.n + '"><option value="">—</option><option value="vertical">رأسي</option><option value="horizontal">أفقي</option></select></label>' +
        '<label class="fl">عدد المشاهد<select class="pS" data-scene="' + s.n + '"><option value="">—</option><option value="1">1</option><option value="2">2</option></select></label></div>' +
        checksHTML(chk) +
        '<button class="btn-main pGen" data-scene="' + s.n + '" ' + (allOk ? '' : 'disabled') + '>أكّد التوليد — خصم 10 كريدت</button>' +
        '</div>';
    });
    html += scenesHTML + '</div>';

    /* ٥) الأرصدة */
    html += '<div class="sec"><h2>أرصدة الأكونتات</h2><span class="small">بعد الخصم النهاردة</span></div><div class="card" style="padding:6px 13px">' + creditLine() + '</div>';
  }
  html += '</div>';
  page.innerHTML = html;
  bindProduction();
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
    if (!flat(raw)) { alert('الصق رسالة جيميناي الأول'); return; }
    P.parsed = parseGemini(raw);
    P.parsed.raw = raw;
    P.scenes = (P.parsed.scenes || []).map(s => ({ n: s.n, prompt: '', imgs: {} }));
    P.story = {};
    await saveEpisode();
    renderProduction();
  });

  $('#pChar') && $('#pChar').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    P.story.charOk = !!f;
    P.story.name = f ? f.name : null;
    await saveEpisode(); renderProduction();
  });

  $('#pCopyStory') && $('#pCopyStory').addEventListener('click', async () => {
    const t = (P.parsed && P.parsed.storyboard) || '';
    try { await navigator.clipboard.writeText(t); alert('اتنسخ — ' + t.length + ' حرف'); } catch (e) { alert('النسخ مش متاح، انسخه من هنا:\n\n' + t); }
  });

  $('#pStoryDone') && $('#pStoryDone').addEventListener('click', async () => {
    if (!P.story.charOk) return;
    P.story.done = true; await saveEpisode(); alert('تمام — ارفع صورة الستوري بورد مع صورة الشخصية على أكونت Flow وابدأ المشاهد.');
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

  $$('.pGen').forEach(b => b.addEventListener('click', async () => {
    const n = Number(b.dataset.scene);
    const s = P.scenes.find(x => x.n === n); if (!s) return;
    const acc = P.accounts.find(a => (a.balance - (P.spent[a.alias] || 0)) >= 10);
    if (!acc) { alert('مفيش أكونت فيه ١٠ كريدت متاحين'); return; }
    P.spent[acc.alias] = (P.spent[acc.alias] || 0) + 10;
    s.account = acc.alias; s.done = true;
    await pPut([{ key: creditKey(acc.alias), value: { spent: P.spent[acc.alias] } }]);
    await saveEpisode();
    renderProduction();
    alert('اتخصم ١٠ كريدت من ' + acc.alias + ' — فاضل ' + (acc.balance - P.spent[acc.alias]));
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
  if (!P.series && window.D && D.m && D.m.accounts) P.series = D.m.accounts[0] && D.m.accounts[0].id;
  await loadEpisode();
  renderProduction();
})();

window.renderProduction = renderProduction;
window.parseGemini = parseGemini;

})();
