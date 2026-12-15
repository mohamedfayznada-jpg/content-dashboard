/* لوحة المهام اليومية — قراءة فقط من ملفات JSON في الريبو */
const state = { matrix:null, views:{items:{}}, comments:{items:[]}, config:{}, local:[] };

const $ = (s, r=document) => r.querySelector(s);
const mk = (tag, cls, html) => { const e=document.createElement(tag); if(cls) e.className=cls; if(html!=null) e.innerHTML=html; return e; };

function arNum(n){ return (n==null||n==='') ? '—' : Number(n).toLocaleString('ar-EG'); }
function shortNum(n){ if(n==null) return '—'; if(n<1000) return arNum(n); if(n<1e6) return (n/1000).toFixed(n<1e4?1:0).replace('.0','')+' ألف'; return (n/1e6).toFixed(1).replace('.0','')+' مليون'; }

async function getJSON(path){
  const res = await fetch(path + '?v=' + Date.now(), {cache:'no-store'});
  if(!res.ok) throw new Error(path);
  return res.json();
}

function fmtTime(iso){
  if(!iso) return '—';
  const d = new Date(iso);
  if(isNaN(d)) return '—';
  return d.toLocaleString('ar-EG',{hour:'2-digit',minute:'2-digit',day:'numeric',month:'long'});
}
function hoursSince(iso){ if(!iso) return null; const d=new Date(iso); if(isNaN(d)) return null; return (Date.now()-d.getTime())/36e5; }

function taskById(accId, taskId){
  const acc = state.matrix.accounts.find(a=>a.id===accId);
  if(!acc) return {};
  return { acc, task: acc.tasks.find(t=>t.id===taskId) };
}

function viewFor(task){ return task && task.content_id ? state.views.items[task.content_id] : null; }

function render(){
  const m = state.matrix;
  $('#today').textContent = new Date(m.date + 'T00:00:00').toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const all = m.accounts.flatMap(a=>a.tasks);
  const done = all.filter(t=>t.done).length;
  $('#doneCount').textContent = arNum(done);
  $('#totalCount').textContent = arNum(all.length);

  const h = hoursSince(state.views.updated_at);
  const dot = $('#freshDot'), txt = $('#freshText');
  if(h==null){ dot.className='dot stale'; txt.textContent='مفيش قراءة مشاهدات لسه'; }
  else if(h<=3){ dot.className='dot ok'; txt.textContent='المشاهدات محدَّثة — آخر قراءة ' + fmtTime(state.views.updated_at); }
  else { dot.className='dot stale'; txt.textContent='المشاهدات قديمة — آخر قراءة ' + fmtTime(state.views.updated_at); }
  $('#updated').textContent = 'آخر تحديث للجدول: ' + fmtTime(m.updated_at);

  renderFlow();
  renderPublished();
  renderAccounts();
  const wrap = $('#matrix'); wrap.innerHTML='';
  const sections = [...new Set(m.accounts.map(a=>a.section))];
  sections.forEach(sec=>{
    const accounts = m.accounts.filter(a=>a.section===sec);
    const slots = Math.max(...accounts.map(a=>a.tasks.length));
    const s = mk('section','section');
    s.appendChild(mk('h2','section-title', sec));
    if(m.notes && m.notes[sec]) s.appendChild(mk('p','section-note', m.notes[sec]));
    const sc = mk('div','scroller');
    accounts.forEach(acc=>{
      const row = mk('div','row'); row.style.setProperty('--slots', slots);
      const pct = Math.round(acc.tasks.filter(t=>t.done).length / acc.tasks.length * 100);
      const label = mk('button','acc');
      label.innerHTML = '<span class="acc-name">'+acc.name+'</span><span class="acc-plat">'+acc.platform+'</span>'+
        '<span class="acc-bar"><i style="width:'+pct+'%"></i></span><span class="acc-pct">'+pct+'٪</span>';
      if(acc.url){ label.onclick = ()=>window.open(acc.url,'_blank','noopener'); }
      else { label.disabled = true; }
      row.appendChild(label);
      for(let i=0;i<slots;i++){
        const t = acc.tasks[i];
        if(!t){ row.appendChild(mk('div','cell empty')); continue; }
        const v = viewFor(t);
        const st = t.status || (t.done ? 'done' : 'pending');
        const c = mk('button','cell '+st);
        let extra = '';
        if(v && v.views!=null) extra = '<span class="badge-views">'+shortNum(v.views)+' مشاهدة</span>';
        c.innerHTML = '<span class="cell-title">'+t.title+'</span>'+
          '<span class="cell-state">'+stateHtml(t, st)+'</span>'+extra;
        c.onclick = ()=>openTask(acc.id, t.id);
        row.appendChild(c);
      }
      sc.appendChild(row);
    });
    s.appendChild(sc);
    wrap.appendChild(s);
  });
}




function fmtRenewal(v){
  if(!v) return '—';
  if(!/\d{4}-\d{2}-\d{2}T/.test(v)) return v;
  const d = new Date(v); if(isNaN(d)) return v;
  const dayOf = x => new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo'}).format(x);
  const t = new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',hour:'2-digit',minute:'2-digit'}).format(d);
  const now = new Date();
  if(dayOf(d)===dayOf(now)) return 'اليوم '+t;
  if(dayOf(d)===dayOf(new Date(now.getTime()+86400000))) return 'غدًا '+t;
  const day = new Intl.DateTimeFormat('ar-EG',{timeZone:'Africa/Cairo',day:'numeric',month:'long'}).format(d);
  return day+' '+t;
}


function renderAccounts(){
  const host = $('#accounts'); if(!host) return;
  const m = state.matrix; if(!m) return;
  host.innerHTML='';
  host.appendChild(mk('h2','section-title','الحسابات'));
  const list = mk('div','acc-list');
  m.accounts.forEach(acc=>{
    const total = acc.tasks.length;
    const done = acc.tasks.filter(t=>t.status==='done').length;
    const sched = acc.tasks.filter(t=>t.status==='scheduled').length;
    const blocked = acc.tasks.filter(t=>t.status==='blocked').length;
    const pending = total - done - sched - blocked;
    const pct = Math.round(done/total*100);
    const card = mk('a','acc-card');
    card.href = acc.url || '#';
    if(!acc.url){ card.removeAttribute('href'); card.style.cursor='default'; }
    card.innerHTML =
      '<div class="acc-top"><b>'+escapeHtml(acc.name)+'</b><span class="acc-plat">'+escapeHtml(acc.platform)+'</span></div>'+
      '<div class="acc-bar"><i style="width:'+pct+'%"></i></div>'+
      '<div class="acc-stats">'+
        '<span class="s-done">'+arNum(done)+' تم</span>'+
        '<span class="s-sched">'+arNum(sched)+' متجدول</span>'+
        '<span class="s-block">'+arNum(blocked)+' متعطّل</span>'+
        '<span class="s-pend">'+arNum(pending)+' لم يتم</span>'+
      '</div>'+
      '<div class="acc-pct2">'+pct+'٪ من '+arNum(total)+'</div>';
    list.appendChild(card);
  });
  host.appendChild(list);
}

function setView(name){
  const views = ['tasks','accounts','published','flow'];
  if(views.indexOf(name)<0) name='tasks';
  views.forEach(v=>{ const el = document.getElementById('view-'+v); if(el) el.hidden = (v!==name); });
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active', t.dataset.view===name));
  window.scrollTo(0,0);
}

function renderFlow(){
  const host = $('#flow'); if(!host) return;
  const f = state.flow || {};
  host.innerHTML='';
  host.appendChild(mk('h2','section-title','أرصدة Google Flow'));
  const accs = f.accounts || [];
  if(!accs.length){
    host.appendChild(mk('p','empty-note','الأرصدة لسه ما اتقرتش'));
    return;
  }
  const head = mk('div','flow-head');
  head.innerHTML = '<span class="flow-total">'+shortNum(f.total)+' رصيد</span>'+
    '<span class="flow-time">آخر قراءة: '+fmtTime(f.updated_at)+'</span>';
  host.appendChild(head);
  const tbl = mk('div','flow-table');
  accs.forEach(a=>{
    const row = mk('div','flow-row');
    const bal = (a.balance==null) ? '—' : a.balance;
    row.innerHTML = '<span class="flow-acc">'+escapeHtml(a.email)+'</span>'+
      '<span class="flow-bal'+(a.balance>0?'':' zero')+'">'+bal+'</span>'+
      '<span class="flow-ren">'+escapeHtml(fmtRenewal(a.next_renewal))+'</span>';
    tbl.appendChild(row);
  });
  const lbl = mk('div','flow-row flow-lbl');
  lbl.innerHTML = '<span class="flow-acc">الحساب</span><span class="flow-bal">الرصيد</span><span class="flow-ren">التجديد القادم</span>';
  host.appendChild(lbl);
  host.appendChild(tbl);
  if(f.note) host.appendChild(mk('p','flow-note', escapeHtml(f.note)));
}

function renderPublished(){
  const host = $('#published'); if(!host) return;
  const list = (state.matrix.published||[]);
  host.innerHTML='';
  if(!list.length) return;
  host.appendChild(mk('h2','section-title','نزل النهاردة'));
  const box = mk('div','pub-list');
  list.forEach(item=>{
    const v = item.content_id ? state.views.items[item.content_id] : null;
    const a = mk('a','pub');
    a.href = item.url; a.target='_blank'; a.rel='noopener';
    a.innerHTML = '<span class="pub-main"><b>'+escapeHtml(item.title)+'</b><small>'+escapeHtml(item.platform)+'</small></span>'+
      '<span class="pub-side">'+(v&&v.views!=null?shortNum(v.views)+' مشاهدة':'')+'<i>↗</i></span>';
    box.appendChild(a);
  });
  host.appendChild(box);
}


function stateHtml(t, st){
  if(st==='done') return '<span class="tick">✓</span>تم';
  if(st==='scheduled') return '<span class="ic">◷</span>متجدول'+(t.scheduled_at?' '+t.scheduled_at:'');
  if(st==='blocked') return '<span class="ic">⊘</span>متعطّل';
  return '<span class="ring"></span>لم يتم';
}
function statusLabel(t){
  const st = t.status || (t.done ? 'done' : 'pending');
  return st==='done'?'تم':st==='scheduled'?'متجدول':st==='blocked'?'متعطّل':'لم يتم';
}

function openTask(accId, taskId){
  const {acc, task} = taskById(accId, taskId);
  if(!acc||!task) return;
  const v = viewFor(task);
  const target = (state.matrix.targets||{})[task.type] || 0;
  const views = v ? v.views : null;
  const pct = (views!=null && target) ? Math.min(100, Math.round(views/target*100)) : null;
  const cm = state.comments.items.filter(c=>c.task_id===taskId);
  const localCm = state.local.filter(c=>c.task_id===taskId);

  const body = $('#sheetBody'); body.innerHTML='';
  body.appendChild(mk('h3','', task.title));
  const st = task.status || (task.done ? 'done' : 'pending');
  body.appendChild(mk('p','sub', acc.name + ' <span class="chip">'+acc.platform+'</span> <span class="chip st-'+st+'">'+statusLabel(task)+(task.scheduled_at?' '+task.scheduled_at:'')+'</span>'));
  if(task.blocker) body.appendChild(mk('p','blocker','السبب: '+escapeHtml(task.blocker)));

  const link = mk(task.url?'a':'button','btn'+(task.url?'':' ghost'));
  link.textContent = task.url ? 'افتح المحتوى ↗' : 'اللينك لسه';
  if(task.url){ link.href=task.url; link.target='_blank'; link.rel='noopener'; } else { link.disabled=true; }
  body.appendChild(link);

  const stats = mk('div','stats');
  stats.innerHTML =
    '<div class="stat"><b>'+shortNum(views)+'</b><span>مشاهدة</span></div>'+
    '<div class="stat"><b>'+shortNum(v?v.likes:null)+'</b><span>لايك</span></div>'+
    '<div class="stat"><b>'+shortNum(v?v.comments:null)+'</b><span>تعليق</span></div>';
  body.appendChild(stats);

  if(target){
    const ach = mk('div','ach');
    ach.innerHTML = '<div class="ach-head"><span>نسبة التحقيق</span><span>'+(pct==null?'—':pct+'٪')+' — الهدف '+shortNum(target)+'</span></div>'+
      '<div class="ach-bar"><i style="width:'+(pct||0)+'%"></i></div>';
    body.appendChild(ach);
  }
  body.appendChild(mk('p','sub','آخر قراءة للمشاهدات: '+fmtTime(v?v.fetched_at:null)+(v&&v.source?' — المصدر: '+v.source:'')));

  const list = mk('div','cm-list');
  if(!cm.length && !localCm.length) list.appendChild(mk('p','hint','مفيش تعليقات على المهمة دي'));
  cm.forEach(c=>{
    const d = mk('div','cm');
    d.innerHTML = '<p>'+escapeHtml(c.text)+'</p><div class="meta"><span>'+fmtTime(c.at)+'</span><span class="st">'+(c.status==='done'?'اتنفذ':c.status==='read'?'اتقرأ':'وصل')+'</span></div>';
    if(c.reply) d.innerHTML += '<p style="margin-top:8px;color:#cfc08a">رد: '+escapeHtml(c.reply)+'</p>';
    list.appendChild(d);
  });
  localCm.forEach(c=>{
    const d = mk('div','cm');
    d.innerHTML = '<p>'+escapeHtml(c.text)+'</p><div class="meta"><span>'+fmtTime(c.at)+'</span><span class="st">'+(c.sent?'اتبعت':'لسه')+'</span></div>';
    list.appendChild(d);
  });
  body.appendChild(mk('p','sub','التعليقات'));
  body.appendChild(list);

  if(state.dbMode && SB.session){
    const row = mk('div','btn-row');
    ['done','pending'].forEach(st2=>{
      const b = mk('button','btn'+(st==='done'&&st2==='done'?'':' ghost'));
      b.textContent = st2==='done' ? '✓ علّم تم' : 'لم يتم';
      b.onclick = async ()=>{
        b.disabled = true;
        try{
          await sbSetCell(task.id, state.matrix.date, {status: st2, done_at: st2==='done'?new Date().toISOString():null});
          task.status = st2; task.done = (st2==='done');
          closeSheet(); render();
        }catch(e){ b.disabled=false; alert('مش عارف أحفظ التغيير دلوقتي'); }
      };
      row.appendChild(b);
    });
    body.appendChild(row);
  }

  const ta = mk('textarea'); ta.placeholder='اكتب تعليق أو تعليمات على المهمة دي…';
  body.appendChild(ta);
  const send = mk('button','btn','ابعت التعليق'); send.style.marginTop='10px';
  const msg = mk('p','hint','');
  send.onclick = async ()=>{
    const text = ta.value.trim();
    if(!text){ msg.className='hint err'; msg.textContent='اكتب حاجة الأول'; return; }
    send.disabled = true; msg.className='hint'; msg.textContent='بيتبعت…';
    const rec = {task_id:task.id, text, at:new Date().toISOString(), sent:false};
    state.local.push(rec);
    let ok = await sendComment(acc, task, text);
    if(state.dbMode && SB.session){
      try{
        await sbAddComment({task_id:task.id, task_title:task.title, body:text, author:'محمد فايز'});
        state.comments.items.unshift({task_id:task.id, text, at:new Date().toISOString(), status:'read'});
        ok = true;
      }catch(e){ console.warn('db comment failed', e); }
    }
    rec.sent = ok;
    if(ok){ ta.value=''; msg.className='hint ok'; msg.textContent='وصل — هيظهر هنا بعد ما أقرأه وأكتب حالته'; }
    else { msg.className='hint err'; msg.textContent='مش عارف أبعت دلوقتي. جرّب تاني أو ابعت التعليق في الشات.'; }
    send.disabled = false;
  };
  body.appendChild(send); body.appendChild(msg);

  $('#backdrop').hidden=false; $('#sheet').hidden=false;
  document.body.style.overflow='hidden';
}

function escapeHtml(s){ return String(s).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

async function sendComment(acc, task, text){
  const cfg = state.config || {};
  if(!cfg.comment_endpoint || !cfg.access_key){
    if(cfg.form_url){ window.open(cfg.form_url,'_blank','noopener'); return true; }
    return false;
  }
  try{
    const res = await fetch(cfg.comment_endpoint, {
      method:'POST',
      headers:{'Content-Type':'application/json','Accept':'application/json'},
      body: JSON.stringify({
        access_key: cfg.access_key,
        subject: 'تعليق مهمة — ' + acc.name + ' / ' + task.title,
        from_name: cfg.owner || 'محمد فايز',
        message: text,
        task_id: task.id,
        task_title: task.title,
        account: acc.name,
        platform: acc.platform,
        day: state.matrix.date
      })
    });
    const data = await res.json().catch(()=>({}));
    return res.ok && data.success !== false;
  }catch(e){ return false; }
}

function closeSheet(){
  $('#sheet').hidden=true; $('#backdrop').hidden=true; document.body.style.overflow='';
}
$('#backdrop').addEventListener('click', closeSheet);
document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeSheet(); });


window.addEventListener('hashchange', ()=> setView((location.hash||'#tasks').slice(1)));
if('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{ navigator.serviceWorker.register('./sw.js').catch(()=>{}); });
}

/* ===== وضع قاعدة البيانات ===== */
const useDB = new URLSearchParams(location.search).get('db') === '1';
state.dbMode = useDB;

function showLogin(msg){
  const box = $('#login');
  box.hidden = false;
  $('#loginErr').textContent = msg || '';
  const form = $('#loginForm');
  form.onsubmit = async (e)=>{
    e.preventDefault();
    const btn = $('#loginBtn');
    btn.disabled = true; btn.textContent = 'بيدخل…';
    try{
      await sbLogin($('#loginEmail').value.trim(), $('#loginPass').value);
      box.hidden = true;
      await loadAll(true);
    }catch(err){
      $('#loginErr').textContent = 'الباسورد أو الإيميل مش مظبوط';
      btn.disabled = false; btn.textContent = 'دخول';
    }
  };
}

async function loadAll(fromDB){
  const [matrix, views, comments, config, flow] = await Promise.all([
    getJSON('./matrix.json'),
    getJSON('./views.json').catch(()=>({items:{}})),
    getJSON('./comments.json').catch(()=>({items:[]})),
    getJSON('./config.json').catch(()=>({})),
    getJSON('./flow.json').catch(()=>({}))
  ]);
  state.matrix = matrix; state.views = views || {items:{}}; state.comments = comments || {items:[]};
  state.config = config || {}; state.flow = flow || {};
  if(fromDB && SB.session){
    try{
      const snap = await sbSnapshot(matrix.date);
      if(snap.accounts && snap.accounts.length){
        state.matrix.accounts = snap.accounts;
        if(snap.views.items) state.views.items = Object.assign({}, state.views.items, snap.views.items);
        if(snap.comments.items && snap.comments.items.length) state.comments = snap.comments;
        if(snap.flow && snap.flow.accounts && snap.flow.accounts.length) state.flow = snap.flow;
        state.fromDB = true;
      }
    }catch(e){ console.warn('db snapshot failed', e); }
  }
  render();
}

(async function init(){
  if(useDB){
    SB.session = sbLoadSession();
    if(!SB.session){ showLogin(''); return; }
  }
  try{
    await loadAll(useDB);
  }catch(err){
    $('#matrix').innerHTML = '<p style="color:#e0574f">مش قادر أحمّل بيانات الجدول. جرّب تحديث الصفحة.</p>';
    console.error(err);
  }
})();
