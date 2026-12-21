/* نواة الأبلكيشن: تحميل الداتا + رسم كل صفحة حسب body[data-page] */
const ar=n=>(n==null?'—':Number(n).toLocaleString('en-US'));
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stOf=t=>t.status||(t.done?'done':'pending');
const LBL={done:'تم',scheduled:'مجدول',blocked:'متعطّل',pending:'لم يتم'};
const COL={done:'#2E9E6B',scheduled:'#E3B02A',blocked:'#E0574F',pending:'#B7C1CE'};
const iso=s=>{if(!s)return null;s=String(s);return /[Zz]$|[+-]\d\d:?\d\d$/.test(s)?s:s+'Z';};
function safeUrl(u){try{const x=new URL(String(u||''),location.href);return /^https?:$/.test(x.protocol)?x.href:'#';}catch(e){return '#';}}
function withTimeout(p,ms){return Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms))]);}
const hm=d=>{const v=iso(d);if(!v)return '—';const t=new Date(v);
  return isNaN(t)?'—':t.toLocaleTimeString('ar-EG-u-nu-latn',{hour:'2-digit',minute:'2-digit'});};
function age(t){if(!t)return 'من غير وقت';const _ms=new Date(iso(t)).getTime();if(isNaN(_ms))return 'من غير وقت';
  const m=Math.max(0,Math.round((Date.now()-_ms)/60000));
  if(m<2)return 'أقل من دقيقتين';if(m<60)return 'من '+ar(m)+' دقيقة';
  const hh=Math.round(m/60);if(hh<24)return 'من '+ar(hh)+' ساعة';return 'من '+ar(Math.round(hh/24))+' يوم';}
const YT_ID=/^[A-Za-z0-9_-]{11}$/;
function ytThumb(t,vv){
  const u=String((t&&t.url)||(vv&&vv.url)||'');
  const m=u.match(/(?:shorts\/|watch\?v=|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  /* معرّف الفيديو جاي من الداتا — لازم يطابق شكل يوتيوب بالحرف قبل ما يتحط في src */
  const id=[vv&&vv.video_id,m&&m[1]].map(x=>String(x||'')).find(x=>YT_ID.test(x));
  return id?'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg':null;
}
function tmin(t){
  const s=String(t||'').replace(/[\u0660-\u0669]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const m=s.match(/(\d{1,2}):(\d{2})\s*(ص|م|AM|PM)?/i); if(!m) return 9999;
  let h=(+m[1])%12, mm=+m[2];
  const p=(m[3]||'').toLowerCase();
  if(p==='م'||p==='pm') h+=12;
  return h*60+mm;
}
/* وقت الخانة عدّى ولسه «مجدول» ومفيش دليل نشر؟ يبقى «محتاج تأكيد» مش «مجدول» */
function needsConfirm(it){
  if(!it||it.status!=='scheduled'||it.url) return false;
  const m=tmin(it.time); if(m==null||isNaN(m)||m>=9999) return false;
  const n=new Date();
  return (n.getHours()*60+n.getMinutes())>m+10;
}
function alias(email){return String(email||'').split('@')[0];}
function pubsToday(){return (D.m.published||[]).filter(p=>!p.date||p.date===D.m.date);}
function prevLine(){
  const pc=D.prevContent;
  if(pc&&pc.total) return '<div class="prevline">أمس: '+ar(pc.done)+' من '+ar(pc.total)+'</div>';
  const pv=D.m.prev; if(!pv) return '';
  return '<div class="prevline">أمس: '+ar(pv.done)+' من '+ar(pv.total)+'</div>';
}
const NAV=[['home','الرئيسية','▦'],['content','المحتوى','▶'],['tasks','المهام','✓'],['production','الإنتاج','◈'],['deliveries','التسليم','⤓'],['accounts','الحسابات','◎'],['balances','الأرصدة','◍'],['company','الشركة','▤']];

let D={m:null,v:{items:{}},mt:{items:{}},c:[],f:{},cellsReady:false};
/* بنود النهاردة لسه ما وصلتش؟ نعرض «بيحمّل» بدل أرقام من المصدر الاحتياطي (كانت بتوري ٠ من ٤١) */
function contentPending(){return !D.contentReady && !(D.content||[]).length && !D.contentErr;}
let __seq=0,__cellsSeq=0,__flowSeq=0;

function navHTML(cur){
  const links=NAV.map(([k,l,i])=>{
    const href=k==='home'?'./home.html':k==='company'?'./company.html':'./'+k+'.html';
    return '<a href="'+href+'" class="'+(k===cur?'on':'')+'"><i>'+i+'</i><span>'+l+'</span></a>';
  }).join('');
  return '<div class="ovl" id="dlOvl"></div><aside class="drawer" id="dlDrawer">'+
    '<div class="dhead"><b>محمد فايز</b><small>لوحة المهام</small></div>'+links+'</aside>';
}
function openDrawer(){const d=document.getElementById('dlDrawer'),o=document.getElementById('dlOvl');if(d)d.classList.add('open');if(o)o.classList.add('on');}
function closeDrawer(){const d=document.getElementById('dlDrawer'),o=document.getElementById('dlOvl');if(d)d.classList.remove('open');if(o)o.classList.remove('on');}
document.addEventListener('click',e=>{
  if(e.target.closest('#burger')){ e.preventDefault(); openDrawer(); }
  else if(e.target.closest('#dlOvl')||e.target.closest('#dlDrawer a')){ closeDrawer(); }
});
function topHTML(){
  return '<header class="top"><div class="me">'+
    '<span class="ava"><img src="../portrait.jpg" alt="محمد فايز"></span>'+
    '<div class="who"><h1>محمد فايز</h1><p>مدير إنتاج وصانع محتوى</p></div>'+
    '<button class="ico burger" id="burger" type="button" aria-label="القائمة">☰</button></div>'+
    '<div class="datebar"><span class="dot"></span><span id="today">—</span></div>'+
    '<div class="updline">آخر تحديث للجدول: <b id="upd">—</b></div></header>';
}

function viewsFor(t){const k=t.content_id||t.id;return (D.mt.items&&D.mt.items[k])||(t.content_id&&D.v.items[t.content_id])||null;}
function viewLine(vv){return vv&&vv.views!=null?(ar(vv.views)+' مشاهدة · '+(vv.frozen?'قراءة متوقفة':'')+(vv.frozen?' · ':'')+age(vv.fetched_at)):'مش متاح';}

async function boot(){
  document.body.insertAdjacentHTML('afterbegin','<div class="app">'+topHTML()+'<div id="page"></div></div>');
  document.body.insertAdjacentHTML('beforeend',navHTML(document.body.dataset.page));
  /* هيكل فوري: الصفحة مبقتش تفضل فاضية وهي مستنية الشبكة */
  $('#page').innerHTML='<div class="wrap"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div>';
  fetch('./company.html',{method:'GET'}).then(r=>{if(!r.ok)$$('#dlDrawer a[href="./company.html"]').forEach(a=>a.remove());}).catch(()=>{});
  const page=document.body.dataset.page;
  const __my=++__seq;
  try{
    const [m,v,mt,c]=await Promise.all([
      fetch('../matrix.json?x='+Date.now()).then(r=>r.json()).catch(()=>null),
      fetch('./views.json?x='+Date.now()).then(r=>r.json()).catch(()=>({items:{}})),
      fetch('../metrics.json?x='+Date.now()).then(r=>r.json()).catch(()=>({items:{}})),
      fetch('../comments.json?x='+Date.now()).then(r=>r.json()).catch(()=>({items:[]}))
    ]);
    const partial=!m;
    const mm=m||{date:new Date().toISOString().slice(0,10),accounts:[],updated_at:new Date().toISOString()};
    if(__my!==__seq) return;   /* رد قديم — فيه تحميل أحدث شغال */
    if(!Array.isArray(mm.accounts)) mm.accounts=[];
    D={m:mm,v:v||{items:{}},mt:mt||{items:{}},c:(c&&c.items)||[],f:{},partial:partial,
       cellsReady:false,cellsErr:false,contentReady:false,contentErr:false};
    /* حساب من غير tasks كان بيوقّع realState(undefined) ويخلي الصفحة على «بيحمّل…» */
    (D.m.accounts||[]).forEach(a=>{ if(!Array.isArray(a.tasks)) a.tasks=[]; });
    $('#today').textContent=new Date(D.m.date+'T00:00:00').toLocaleDateString('ar-EG-u-nu-latn',{weekday:'long',day:'numeric',month:'long'});
    $('#upd').textContent=hm(D.m.updated_at);
    /* أول رسم فورًا من الملفات المحلية */
    (window.__routes[page]||renderHome)();
    if(partial) flash('مصفوفة المهام مش محمّلة — الصفحة بتعرض اللي متاح');
    /* بعدين الشبكة — الثلاثة مع بعض، مش واحد ورا التاني */
    const res=await Promise.allSettled([withTimeout(loadFlow(),7000), withTimeout(loadViewsTable(),7000), withTimeout(loadCells(),7000), withTimeout(loadContent(),7000)]);
    /* loadCells لو رمت خطأ، D.cellsReady بيفضل false فتظهر «بيحمّل…» للأبد.
       الحل: نعلّمها خلصت (بفشل) ونعرض «غير معروفة» + بانر إن الداتا مش محدّثة. */
    if(!D.cellsReady){
      D.cellsReady=true; D.cellsErr=true;
      try{ flash('حالة المهام مش محمّلة — بترسم من آخر نسخة محفوظة'); }catch(_){}
    }
    if(!D.contentReady){ D.contentReady=true; D.contentErr=true; }
    /* إعادة الرسم للصفحات اللي أرقامها من الشبكة بس */
    if(['home','tasks','accounts','balances','content'].indexOf(page)>=0) (window.__routes[page]||renderHome)();
  }catch(e){
    /* منرميش الصفحة: لو فيه حاجة اترسمت نسيبها وننبّه، ولو مفيش نكتب رسالة واضحة */
    const pgEl=$('#page');
    if(pgEl&&(pgEl.querySelector('.skel')||!pgEl.innerText.trim()||/بيحمّل/.test(pgEl.innerText))){
      pgEl.innerHTML='<div class="wrap"><p class="hint" style="color:#E0574F">مش قادر أحمّل البيانات. جرّب تحديث الصفحة.</p></div>';
    }else{
      try{ flash('جزء من البيانات مش محمّل — الصفحة بتعرض اللي متاح'); }catch(_){}
    }
  }
}
async function loadViewsTable(){
  try{
    const rv=await fetch(SB_URL+'/rest/v1/views?select=task_id,platform,views,url,fetched_at&order=fetched_at.desc&limit=400',{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
    if(!rv.ok) return;
    const rows=await rv.json();
    if(!rows.length) return;
    D.mt=D.mt||{items:{}}; D.mt.items=D.mt.items||{};
    rows.forEach(x=>{const k=x.task_id,cur=D.mt.items[k];
      if(!cur||!cur.fetched_at||new Date(iso(x.fetched_at))>new Date(iso(cur.fetched_at)))
        D.mt.items[k]={views:x.views,fetched_at:x.fetched_at,url:x.url,source:x.platform};});
  }catch(e){}
}
async function loadFlow(){
  /* مصدر القراءة (مين قرأها وإمتى) — بيتكتب مع الأرصدة عشان يبان تحت الجدول */
  try{
    const rn=await fetch(SB_URL+'/rest/v1/app_settings?select=value&key=eq.flow_note',{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
    if(rn.ok){ const rr=await rn.json(); const v=rr.length?(rr[0].value||{}):{}; D.flowNote=(v.text||''); }
  }catch(e){}
  /* مواعيد تجديد الكريدت (من وكيل أرصدة Flow) — مفتاح مستقل في app_settings */
  try{
    const rr2=await fetch(SB_URL+'/rest/v1/app_settings?select=value&key=eq.flow_renewals',{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
    if(rr2.ok){ const j=await rr2.json(); const v=j.length?(j[0].value||{}):{}; D.renewals=(v.items||{}); }
  }catch(e){}
  const __fm=++__flowSeq;
  const r=await fetch(SB_URL+'/rest/v1/flow_public?select=alias,balance,read_at&order=alias',{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
  if(!r.ok){ D.flowErr='flow '+r.status; throw new Error('flow '+r.status); }
  const rows=await r.json();
  if(__fm!==__flowSeq) return D.f;   /* رد قديم — اترفض */
  D.flowErr=null;
  if(rows.length){
    /* الإجمالي من قراءات النهاردة بس — صف مقروء امبارح مايتحسبش كأنه رصيد حالي */
    const d0=new Date(); d0.setHours(0,0,0,0); const t0=d0.getTime();
    const ts=x=>{const v=iso(x.read_at); return v?new Date(v).getTime():0;};
    const isToday=x=>ts(x)>=t0;
    const fresh=rows.filter(isToday);
    /* الأساس: قراءات النهاردة لو فيه. لو مفيش، آخر يوم فيه قراءة — الرقم الكبير مايبقاش صفر كاذب */
    /* نفس اليوم مش نفس الثانية: الحسابات بتتقرا في أوقات مختلفة، فلو أخدنا الطابع الزمني بالظبط
       كان الإجمالي بيرجع صف واحد بس */
    const dayKey=x=>{const v=iso(x.read_at); if(!v) return ''; const d=new Date(v); return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();};
    const latestKey=rows.map(dayKey).filter(Boolean).sort().pop()||'';
    const basis=fresh.length?fresh:rows.filter(x=>dayKey(x)===latestKey);
    const basisAt=basis.map(x=>x.read_at).filter(Boolean).sort().pop()||null;
    D.f={note:D.flowNote||'',accounts:rows.map(x=>({email:x.alias,balance:x.balance,reading_at:x.read_at,stale:!isToday(x)})),
         total:basis.reduce((s,x)=>s+Number(x.balance||0),0),
         total_is_today:fresh.length>0,
         read_today:fresh.length, rows_total:rows.length,
         updated_at:basisAt,
         fetched_at:new Date().toISOString()};
    window.__flowFetchedAt=D.f.fetched_at;
  }
  return D.f;
}
const FLOW_STALE_MIN=60;
/* التاريخ بالعربي — عشان الرقم الكبير يبان جنبه يوم القراءة الفعلي */
function flowDayLabel(u){
  const v=iso(u); if(!v) return '';
  const d=new Date(v); if(isNaN(d)) return '';
  return d.toLocaleDateString('ar-EG-u-nu-latn',{day:'numeric',month:'long'});
}
function flowIsToday(){
  const u=D.f&&D.f.updated_at; if(!u) return false;
  const d=new Date(iso(u)), n=new Date();
  return d.getFullYear()===n.getFullYear()&&d.getMonth()===n.getMonth()&&d.getDate()===n.getDate();
}
/* سطر المصدر: بيتكوّن من آخر read_at في الجدول — مش نص ثابت بيكبر عليه الزمن */
function flowNoteLine(){
  const accs=(D.f&&D.f.accounts)||[];
  const u=D.f&&D.f.updated_at;
  if(!accs.length||!u) return (D.f&&D.f.note)||'';
  const head='قراءة مباشرة من شاشة Flow — '+(flowIsToday()?'النهاردة ':(flowDayLabel(u)+' '))+hm(u);
  const cnt=ar(D.f.read_today)+' من '+ar(D.f.rows_total||accs.length)+' حساب مقروء النهاردة';
  const olds=accs.filter(a=>a.stale||!a.reading_at)
    .map(a=>alias(a.email)+' آخر قراءة '+(flowDayLabel(a.reading_at)||'مش معروفة'));
  return head+' · '+cnt+(olds.length?' · '+olds.join(' · '):'');
}
function flowStamp(){
  const u=D.f&&D.f.updated_at;
  if(!u) return 'مفيش قراءة مسجلة';
  const head=flowIsToday()?'آخر قراءة النهاردة':'آخر قراءة '+flowDayLabel(u);
  return head+' '+hm(u)+' · '+age(u);
}
const SB_URL='https://vfxuclytapxjgxgbnprp.supabase.co';
const SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeHVjbHl0YXB4amd4Z2JucHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTc2MTksImV4cCI6MjExMjkzMzYxOX0.-SsH_4FMtJLxJyNelH_sb-aXKhT53pbk8PrWH3Ood5c';
function dayStr(d){const x=d||new Date();return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');}
async function setCell(taskId,status){
  const day=dayStr(), now=new Date().toISOString();
  const body=[{id:taskId+'@'+day,task_id:taskId,day:day,status:status,done_at:status==='done'?now:null,updated_at:now}];
  const r=await fetch(SB_URL+'/rest/v1/task_cells?on_conflict=id',{method:'POST',headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY,'Content-Type':'application/json',Prefer:'resolution=merge-duplicates,return=minimal'},body:JSON.stringify(body)});
  if(!r.ok) throw new Error('supabase '+r.status);
}
function flash(msg){
  let el=document.getElementById('flashBar');
  if(!el){ el=document.createElement('div'); el.id='flashBar'; el.className='flashbar'; document.body.appendChild(el); }
  el.textContent=msg; el.style.display='block';
  clearTimeout(flash._t); flash._t=setTimeout(()=>{ el.style.display='none'; },4000);
}
function rerender(){
  (window.__routes[document.body.dataset.page]||renderHome)();
}
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-task]');
  if(el) showTask(el.getAttribute('data-task'));
  const cl=e.target.closest('#taskSheet .close');
  if(cl) document.getElementById('taskSheet').remove();
});
function showTask(id){
  const t=(D.m.accounts||[]).flatMap(a=>a.tasks).find(x=>x.id===id); if(!t) return;
  const c=cellOf(t)||{}, r=realState(t), shot=(D.shots||{})[id];
  const old=document.getElementById('taskSheet'); if(old) old.remove();
  const rows=[
    ['الحالة', esc(r.label)],
    ['التفاصيل', esc(r.sub)],
    c.scheduled_at||c.scheduled_label?['ميعاد النشر', esc((c.scheduled_label||'')+' '+(c.scheduled_at?hm(c.scheduled_at):''))]:null,
    c.done_at?['اتنشرت', esc(hm(c.done_at)+' · '+age(c.done_at))]:null,
    c.blocker?['سبب الوقفة', esc(c.blocker)]:null,
    c.url?['اللينك','<a href="'+esc(safeUrl(c.url))+'" target="_blank" rel="noopener">افتح المحتوى</a>']:null,
    c.updated_at?['آخر تحديث للحالة', esc(hm(c.updated_at)+' · '+age(c.updated_at))]:null
  ].filter(Boolean).map(([k,v])=>'<div class="kv"><span>'+esc(k)+'</span><b>'+v+'</b></div>').join('');
  document.body.insertAdjacentHTML('beforeend','<div id="taskSheet" class="sheet"><div class="sheetc">'+
    '<div class="sh"><b>'+esc(t.title)+'</b><button class="close" type="button">×</button></div>'+
    rows+(shot?'<img class="shot" src="'+esc(shot)+'" alt="صورة من الأكونت">':'')+
    '</div></div>');
}
document.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const el=e.target.closest&&e.target.closest('[data-task]');if(el){e.preventDefault();showTask(el.getAttribute('data-task'));}}});
function contentCard(){
  const items=(D.content||[]).slice().sort((a,b)=>tmin(a.time)-tmin(b.time));
  if(!items.length) return '';
  const lbl={done:'نزلت',scheduled:'مجدولة',failed:'واقفة',pending:'لسه'};
  const col={done:'#2E9E6B',scheduled:'#E3B02A',failed:'#E0574F',pending:'#8A8A90'};
  return '<div class="sec"><h2>محتوى النهاردة</h2><span class="small">'+ar(items.length)+' عنصر · باللينك الحقيقي</span></div>'+
    '<div class="card">'+items.map(it=>{
      const st=it.status||'pending';
      return '<div class="citem"><span class="sd" style="background:'+(col[st]||'#B7C1CE')+'"></span>'+
        '<span class="ct"><b>'+esc(it.title||'')+'</b><small>'+esc((it.time||'')+' · '+(it.platform||'')+(st==='failed'&&it.reason?' · '+it.reason:''))+'</small></span>'+
        (it.url?'<a class="cl" href="'+esc(safeUrl(it.url))+'" target="_blank" rel="noopener">افتح</a>':'<span class="cl muted">'+esc(lbl[st]||'')+'</span>')+
        '</div>';
    }).join('')+'</div>';
}
function counts(){
  const all=D.m.accounts.flatMap(a=>a.tasks), c={done:0,scheduled:0,failed:0,pending:0,nodata:0};
  all.forEach(t=>{ const k=realState(t).k; c[k]=(c[k]||0)+1; });
  return {all,c,done:c.done,pct:all.length?Math.round(c.done/all.length*100):0};
}
/* مصدر واحد للنسبة: بنود محتوى النهاردة (من غير الملغي)، والخانات احتياطي */
function dayStats(){
  const items=D.content||[];
  if(items.length){
    const canceled=items.filter(x=>x.status==='canceled').length;
    const activeN=Math.max(0,items.length-canceled);
    const done=items.filter(x=>x.status==='done').length;
    const sch=items.filter(x=>x.status==='scheduled').length;
    const bad=items.filter(x=>x.status==='failed'||x.status==='blocked').length;
    return {items,done,activeN,canceled,sch,bad,pct:activeN?Math.round(done/activeN*100):0,src:'content'};
  }
  /* المحتوى فشل ومفيش نسخة عندنا: مانعرضش ٠٪ من خلايا ناقصة — بنقول مش معروف */
  if(D.contentErr) return {items:[],done:0,activeN:0,canceled:0,sch:0,bad:0,pct:null,src:'unknown'};
  const k=counts();
  return {items:[],done:k.done,activeN:k.all.length,canceled:0,sch:k.c.scheduled||0,bad:k.c.failed||0,pct:k.pct,src:'cells'};
}

/* ===== الرئيسية ===== */
window.__routes={home:()=>renderHome(),content:()=>renderContent(),tasks:()=>renderTasks(),accounts:()=>renderAccounts(),balances:()=>renderBalances(),production:()=>{window.renderProduction?window.renderProduction():renderHome();},deliveries:()=>renderDeliveries()};
function renderHome(){
  if(contentPending() || (!D.cellsReady && !(D.content||[]).length && !D.contentErr)){
    $('#page').innerHTML='<div class="wrap"><section class="card sum"><div class="k"><span>شغل النهاردة</span><b>بيحمّل…</b></div>'+
      '<div class="big"><b>—</b><span>بنجيب بيانات النهاردة</span></div><div class="bar"><i style="width:0%"></i></div></section>'+
      '<div class="wrap"><div class="skel"></div><div class="skel"></div></div></div>';
    return;
  }
  const {all,c}=counts();
  const todays=(D.content||[]);
  const st=dayStats();
  const cnt={done:st.done,scheduled:st.sch,failed:st.bad,pending:Math.max(0,st.activeN-st.done-st.sch-st.bad)};
  const total=st.activeN, doneN=st.done, pctN=st.pct;
  const waitRows=todays.length
    ? todays.filter(x=>x.status!=='done'&&x.status!=='canceled').sort((a,b)=>tmin(a.time)-tmin(b.time)).slice(0,4).map(x=>{
        const bad=(x.status==='failed'||x.status==='blocked');
        const LB={failed:'واقفة',blocked:'واقفة',scheduled:'مجدولة',in_progress:'قيد الإنتاج',pending:'مستنية'};
        return '<div class="task '+(bad?'blocked':'scheduled')+'"><span class="sd" style="background:'+(bad?'#E0574F':'#E3B02A')+'"></span>'+
          '<span class="tt">'+esc(x.title||'')+'<small>'+esc((x.time||'')+' · '+(x.platform||'')+(x.reason?' · '+x.reason:''))+'</small></span>'+
          '<span class="st">'+esc(LB[x.status||'pending']||'مستنية')+'</span></div>';
      }).join('')
    : all.filter(t=>realState(t).k!=='done').slice(0,4).map(t=>taskRow(t)).join('');
  const items=[];D.m.accounts.forEach(a=>a.tasks.forEach(t=>{const vv=viewsFor(t);if(vv&&vv.views!=null)items.push({a,t,vv});}));
  items.sort((x,y)=>y.vv.views-x.vv.views);
  const pubs=pubsToday();
  $('#page').innerHTML='<div class="wrap">'+
    '<section class="card sum"><div class="k"><span>'+(todays.length?'شغل النهاردة':'خطة النهاردة')+'</span><b>نسبة التحقيق '+ar(pctN)+'٪</b></div>'+prevLine()+
    '<div class="big"><b>'+ar(doneN)+'</b><span>من '+ar(total)+' '+(todays.length?'عنصر':'خانة')+'</span></div>'+
    '<div class="bar"><i style="width:'+(pctN||0)+'%"></i></div>'+
    (st.src==='unknown'?'<div class="flowwarn">بيانات محتوى النهاردة مش محمّلة — الرقم ده مش معروف. جرّب تحديث الصفحة.</div>':'')+
    '<div class="mini">'+[['d','تم',cnt.done],['s','مجدولة',cnt.scheduled],['b','واقفة',cnt.failed],['p','مستنية',cnt.pending]].map(([k,l,n])=>'<div class="'+k+'"><b>'+ar(n||0)+'</b><span>'+l+'</span></div>').join('')+'</div></section>'+
    '<div class="sec"><h2>أعلى مشاهدات</h2><a href="./content.html">كل المحتوى ›</a></div>'+
    '<div class="feed">'+items.slice(0,2).map(({a,t,vv})=>postCard(a,t,vv)).join('')+'</div>'+
    '<a class="card door" href="./company.html"><span class="dic">▤</span><span class="dtx"><b>مقر الشركة</b><small>الأقسام الستة · الموظفين · المستشارين — شاشة 3D</small></span><span class="dgo">›</span></a>'+
    '<div class="sec"><h2>مهام مستنية</h2><a href="./tasks.html">كل المهام ›</a></div>'+
    '<div class="card" style="padding:6px 13px">'+(waitRows||'<div class="empty">كل حاجة النهاردة خلصت</div>')+'</div>'+
    '<div class="sec"><h2>أرصدة Flow</h2><a href="./balances.html">التفاصيل ›</a></div>'+
    flowCard(3)+
    '<div class="sec"><h2>نزل النهاردة</h2><span class="small">'+ar(pubs.length)+' لينك</span></div>'+
    '<div class="card"><div class="today">'+(pubs.length?pubs.slice(0,4).map(todayRow).join(''):'<div class="empty">مفيش نشر النهاردة</div>')+'</div></div>'+
    '</div>';
}
function postCard(a,t,vv){
  const plat=a.platform||'', s=stOf(t);
  const cls=plat.includes('تيك')?'tt':plat.includes('فيسبوك')?'fb':'';
  return '<article class="card post"><div class="head"><span class="pav">'+(plat.includes('يوتيوب')?'▶':plat.includes('تيك')?'♪':'f')+'</span>'+
    '<div class="n"><b>'+esc(a.name)+'</b><span>'+esc(plat)+' · '+LBL[s]+'</span></div>'+
    '<span class="badge '+cls+'">'+esc(plat)+'</span></div>'+
    '<div class="thumb">'+(ytThumb(t,vv)?'<img src="'+esc(ytThumb(t,vv))+'" alt="" loading="lazy" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">':'')+'<span class="play">▶</span><span class="views">'+viewLine(vv)+'</span></div>'+
    '<div class="ttl">'+esc(t.title)+'</div>'+
    '<div class="meta"><span style="width:6px;height:6px;border-radius:50%;background:'+(vv&&vv.views!=null?'#2E9E6B':'#E0574F')+'"></span>'+
    (vv&&vv.fetched_at?(vv.frozen?'قراءة متوقفة · آخر قراءة ':'آخر قراءة ')+hm(vv.fetched_at)+' · '+age(vv.fetched_at):'مفيش قراءة — الرقم مش متاح')+'</div>'+
    '<div class="acts"><a class="pri" href="'+esc(safeUrl(t.url))+'" target="_blank" rel="noopener">افتح المحتوى ↗</a><a href="./tasks.html">المهمة</a></div></article>';
}
function cellOf(t){ return (D.cells||{})[t.id] || null; }
function realState(t){
  const c=cellOf(t);
  if(!c && !D.cellsReady) return {k:'loading', label:'بيحمّل…', sub:'بنجيب حالة المهام', color:'#B7C1CE'};
  if(!c && D.cellsErr) return {k:'nodata', label:'غير معروفة', sub:'حالة المهام مش محمّلة', color:'#B7C1CE'};
  if(!c) return {k:'pending', label:'لم يتم', sub:'مفيش حالة متسجلة — لسه ما اتنشرتش', color:'#8A8A90'};
  const st=String(c.status||'').toLowerCase();
  if(st==='done') return {k:'done', label:'تمت', sub:(c.done_at?hm(c.done_at)+' · ':'')+(c.url?'اللينك موجود':'من غير لينك'), color:'#2E9E6B'};
  if(st==='scheduled') return {k:'scheduled', label:'مجدولة', sub:'هتنزل '+(c.scheduled_label||hm(c.scheduled_at)), color:'#E3B02A'};
  if(st==='failed'||st==='blocked') return {k:'failed', label:'واقفة', sub:c.blocker||'السبب مش مكتوب', color:'#E0574F'};
  if(c.scheduled_at||c.scheduled_label||c.url||c.blocker) return {k:'pending', label:'لسه', sub:c.blocker||(c.scheduled_label?('معاد '+c.scheduled_label):'لسه ما اتنشرتش'), color:'#8A8A90'};
  return {k:'pending', label:'لسه', sub:'مسجّلة النهاردة — مفيش تفاصيل لسه', color:'#8A8A90'};
}
function taskRow(t){
  const r=realState(t);
  return '<div class="task '+r.k+' tap" data-task="'+esc(t.id)+'" role="button" tabindex="0"><span class="sd" style="background:'+r.color+'"></span>'+
    '<span class="tt">'+esc(t.title)+'<small>'+esc(r.sub)+'</small></span><span class="st">'+esc(r.label)+'</span></div>';
}
function flowCard(n){
  const accs=D.f.accounts||[];
  if(!accs.length&&D.flowErr) return '<div class="card"><div class="empty">مش قادر أقرأ أرصدة Flow دلوقتي — جرّب تحديث الصفحة</div></div>';
  if(!accs.length) return '<div class="card"><div class="empty">مفيش أرصدة مقروءة لسه</div></div>';
  return '<div class="card"><div class="flow">'+accs.slice(0,n).map(flowRow).join('')+
    (accs.length>n?'<div class="frow"><span class="e" style="direction:rtl">و'+ar(accs.length-n)+' حسابات تانية<em>آخر قراءة '+hm(D.f.updated_at)+' · '+age(D.f.updated_at)+'</em></span><span class="b">…</span></div>':'')+
    '</div><div class="total"><span>إجمالي أرصدة Flow · '+ar(D.f.read_today!=null?D.f.read_today:accs.length)+' من '+ar(D.f.rows_total||accs.length)+' حساب مقروء النهاردة · '+age(D.f.updated_at)+'</span><b>'+ar(D.f.total)+'</b></div></div>';
}
function flowRow(a){
  let lbl='',cls='';
  const mins=a.reading_at?Math.round((Date.now()-new Date(iso(a.reading_at)))/60000):null;
  const unknown=(a.balance==null);
  if(unknown){cls='zero';lbl='مش متاح — محتاج قراءة';}
  else if(a.stale){cls='zero';lbl='قراءة قديمة · '+age(a.reading_at)+' (مش محسوبة في الإجمالي)';}
  else if(!a.balance){cls='zero';lbl='مستني تجديد';}
  else if(mins!=null&&mins>FLOW_STALE_MIN){lbl='اتقرأت '+age(a.reading_at);}   /* محسوبة، بس مش لحظية */
  const nm=alias(a.email);
  const rn=(D.renewals||{})[nm];
  let renewTxt='مش معروف';
  if(rn&&rn.renews_at){
    const t=new Date(iso(rn.renews_at)); const ms=t.getTime()-Date.now();
    if(!isNaN(ms)){
      const hh=Math.floor(ms/3600000);
      const when=(hh<1?'بعد أقل من ساعة':hh<24?'بعد '+ar(hh)+' ساعة':hh<48?'بكرة':(hh<24*30?'بعد '+ar(Math.round(hh/24))+' يوم':hm(rn.renews_at)));
      renewTxt=when+' '+hm(rn.renews_at);
    }
  }else if(rn&&rn.note){ renewTxt=rn.note; }
  /* وقت آخر قراءة لكل حساب — دايمًا ظاهر جنب موعد التجديد */
  let readTxt='';
  if(a.reading_at){
    const rd=new Date(iso(a.reading_at)); const nn=new Date();
    const same=rd.getFullYear()===nn.getFullYear()&&rd.getMonth()===nn.getMonth()&&rd.getDate()===nn.getDate();
    readTxt=same?('اتقرأ '+hm(a.reading_at)):(flowDayLabel(a.reading_at)+' '+hm(a.reading_at));
  }
  return '<div class="frow"><span class="e"><bdi dir="ltr" class="ltr">'+esc(nm)+'</bdi><em class="'+cls+'">'+lbl+
    '</em><small class="rn">التجديد: '+esc(renewTxt)+(readTxt?' · '+esc(readTxt):'')+'</small></span><span class="b">'+(unknown?'<span class="muted">—</span>':ar(a.balance))+'</span></div>';
}
function todayRow(p){
  return '<a class="trow" href="'+esc(safeUrl(p.url))+'" target="_blank" rel="noopener"><span class="ic">▶</span>'+
    '<span class="tx"><b>'+esc(p.title)+'</b><span>'+esc(p.platform)+'</span></span><span class="go">↗</span></a>';
}

/* ===== المحتوى ===== */
function renderContent(){
  const items=[];D.m.accounts.forEach(a=>a.tasks.forEach(t=>{
    const vv=viewsFor(t); if(vv||t.url) items.push({a,t,vv});
  }));
  items.sort((x,y)=>((y.vv&&y.vv.views)||-1)-((x.vv&&x.vv.views)||-1));
  const pubs=pubsToday();
  $('#page').innerHTML='<div class="wrap">'+
    '<div class="ptitle"><h2>المحتوى</h2><span>'+ar(items.length)+' عنصر · '+ar(pubs.length)+' لينك نازل النهاردة</span></div>'+
    '<div class="feed">'+items.map(({a,t,vv})=>postCard(a,t,vv)).join('')+'</div>'+
    '<div class="sec"><h2>نزل النهاردة</h2><span class="small">آخر قراءة '+hm(D.m.updated_at)+'</span></div>'+
    '<div class="card"><div class="today">'+(pubs.length?pubs.map(todayRow).join(''):'<div class="empty">مفيش نشر النهاردة — اللينكات اللي بتنزل هتظهر هنا أول ما تتنشر</div>')+'</div></div></div>';
}

/* ===== المهام ===== */
function renderTasks(){
  const items=(D.content||[]);
  if(contentPending()){
    $('#page').innerHTML='<div class="wrap"><section class="card sum"><div class="k"><span>نسبة اللي خلص النهاردة</span><b>بيحمّل…</b></div>'+
      '<div class="big"><b>—</b><span>بنجيب بنود النهاردة</span></div><div class="bar"><i style="width:0%"></i></div></section>'+
      '<div class="wrap"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div></div>';
    return;
  }
  if(items.length) return renderToday(items);
  if(!D.cellsReady){
    $('#page').innerHTML='<div class="wrap"><section class="card sum"><div class="k"><span>نسبة اللي خلص النهاردة</span><b>بيحمّل…</b></div>'+
      '<div class="big"><b>—</b><span>بنجيب حالة المهام</span></div><div class="bar"><i style="width:0%"></i></div></section>'+
      '<div class="wrap"><div class="skel"></div><div class="skel"></div></div></div>';
    return;
  }
  const {all,c,done,pct}=counts();
  $('#page').innerHTML='<div class="wrap">'+
    '<section class="card sum"><div class="k"><span>نسبة اللي خلص النهاردة</span><b>'+ar(pct)+'٪</b></div>'+prevLine()+
    '<div class="big"><b>'+ar(done)+'</b><span>من '+ar(all.length)+'</span></div>'+
    '<div class="bar"><i style="width:'+pct+'%"></i></div>'+
    '<div class="mini">'+[['d','تم',c.done],['s','مجدولة',c.scheduled],['b','واقفة',c.failed],['p',D.cellsErr?'غير معروفة':'لم يتم',(D.cellsErr?c.nodata:c.pending)]].map(([k,l,n])=>'<div class="'+k+'"><b>'+ar(n||0)+'</b><span>'+l+'</span></div>').join('')+'</div></section>'+
    D.m.accounts.map(a=>{
      /* المصدر واحد: محتوى اليوم لو موجود، وإلا خلايا المهام */
      const mine=(D.content||[]).filter(x=>(x.platform||'').indexOf(a.name)>=0);
      const d=mine.length?mine.filter(x=>x.status==='done').length:a.tasks.filter(t=>realState(t).k==='done').length;
      const tot=mine.length||a.tasks.length, p=tot?Math.round(d/tot*100):0;
      return '<div class="card acc"><div class="ah"><span class="ring" style="--p:'+p+'%"><b>'+ar(p)+'</b></span>'+
        '<div class="t"><b>'+esc(a.name)+'</b><span>'+esc(a.platform)+' · نسبة التحقيق</span></div>'+
        '<span class="cnt" dir="ltr">'+ar(d)+'/'+ar(tot)+'</span></div>'+
        a.tasks.map(taskRow).join('')+'</div>';
    }).join('')+
    '<p class="hint">مفيش محتوى مسجل للنهاردة لسه · آخر قراءة '+hm(D.m.updated_at)+'</p></div>';
}
function renderToday(items){
  const done=items.filter(x=>x.status==='done').length;
  const nc=items.filter(needsConfirm).length;
  const sch=items.filter(x=>x.status==='scheduled').length-nc;
  const bad=items.filter(x=>x.status==='failed'||x.status==='blocked').length;
  const canceled=items.filter(x=>x.status==='canceled').length;
  const activeN=Math.max(0,items.length-canceled);
  const pct=activeN?Math.round(done/activeN*100):0;
  const groups={};
  items.forEach(it=>{ const g=(it.platform||'—').split('·')[0].trim(); (groups[g]=groups[g]||[]).push(it); });
  const order=['يوتيوب','تيك توك','فيسبوك','انستجرام'];
  const keys=Object.keys(groups).sort((a,b)=>{const ia=order.indexOf(a),ib=order.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib);});
  const col={done:'#2E9E6B',scheduled:'#E3B02A',failed:'#E0574F',blocked:'#E0574F',pending:'#8A8A90',canceled:'#8A8579',in_progress:'#C9A23F'};
  const lbl={done:'تمت',scheduled:'مجدولة',failed:'واقفة',blocked:'واقفة',pending:'مستنية',canceled:'ملغية',in_progress:'قيد الإنتاج'};
  $('#page').innerHTML='<div class="wrap">'+
    '<section class="card sum"><div class="k"><span>شغل النهاردة</span><b>'+ar(pct)+'٪</b></div>'+
    '<div class="big"><b>'+ar(done)+'</b><span>من '+ar(activeN)+' عنصر'+(canceled?' · '+ar(canceled)+' ملغية':'')+'</span></div>'+
    '<div class="bar"><i style="width:'+pct+'%"></i></div>'+
    (function(){const rest=Math.max(0,activeN-done-sch-bad-nc);
      return '<div class="mini"><div class="d"><b>'+ar(done)+'</b><span>تمت</span></div><div class="s"><b>'+ar(sch)+'</b><span>مجدولة</span></div>'+
        (nc?'<div class="s"><b style="color:#B98A0B">'+ar(nc)+'</b><span>محتاج تأكيد</span></div>':'')+
        (bad?'<div class="b"><b>'+ar(bad)+'</b><span>واقفة</span></div>':'')+
        (rest?'<div class="p"><b>'+ar(rest)+'</b><span>مستنية / قيد الإنتاج</span></div>':'')+'</div>';})()+
    '<div class="small" style="margin-top:6px">آخر قراءة '+hm((D.contentMeta||{}).updated_at||D.m.updated_at)+'</div></section>'+
    keys.map(g=>'<div class="sec"><h2>'+esc(g)+'</h2><span class="small">'+ar(groups[g].length)+' عنصر</span></div>'+
      '<div class="card">'+groups[g].sort((a,b)=>tmin(a.time)-tmin(b.time)).map(it=>{
        const st=it.status||'pending';
        const ncRow=needsConfirm(it);
        const lblRow=ncRow?'محتاج تأكيد':(lbl[st]||'');
        const colRow=ncRow?'#B98A0B':(col[st]||'#B7C1CE');
        return '<div class="citem tap" data-content="'+esc(it.url||it.title||'')+'"><span class="sd" style="background:'+colRow+'"></span>'+
          '<span class="ct"><b>'+esc(it.title||'')+'</b><small>'+esc((it.time||'')+' · '+lblRow+(it.method?' · '+it.method:'')+(it.reason?' · '+it.reason:''))+'</small></span>'+
          (it.url?'<a class="cl" href="'+esc(safeUrl(it.url))+'" target="_blank" rel="noopener">افتح</a>':'<span class="cl muted">'+lblRow+'</span>')+
          '</div>';
      }).join('')+'</div>').join('')+
    '<p class="hint">الحالات دي من اللي اتنشر فعلًا واللي مجدول · أي حاجة ملهاش دليل مش بتظهر هنا</p></div>';
}

/* ===== الحسابات ===== */
function renderAccounts(){
  if(contentPending()){
    $('#page').innerHTML='<div class="wrap">'+
      '<div class="ptitle"><h2>الحسابات</h2><span>'+ar(D.m.accounts.length)+' حساب · آخر تحديث '+hm(D.m.updated_at)+'</span></div>'+
      '<section class="card sum"><div class="k"><span>شغل النهاردة</span><b>بيحمّل…</b></div><div class="big"><b>—</b><span>بنجيب بنود النهاردة</span></div><div class="bar"><i style="width:0%"></i></div></section>'+
      '<div class="wrap"><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div></div></div>';
    return;
  }
  $('#page').innerHTML='<div class="wrap">'+
    '<div class="ptitle"><h2>الحسابات</h2><span>'+ar(D.m.accounts.length)+' حساب · آخر تحديث '+hm(D.m.updated_at)+'</span></div>'+
    (function(){const st=dayStats();
      const pctTxt=(st.pct==null)?'—':(ar(st.pct)+'٪');
      return '<div class="card sum"><div class="k"><span>شغل النهاردة</span><b>'+(st.pct==null?'مش معروفة':(ar(st.done)+' من '+ar(st.activeN)))+'</b></div><div class="big"><b>'+pctTxt+'</b><span>نسبة التحقيق — نفس رقم الرئيسية والمهام</span></div></div>';})()+
    D.m.accounts.map(a=>{
      /* المصدر واحد للصفحة كلها: لو فيه محتوى النهاردة نعدّ منه (من غير الملغي)، وإلا الخانات */
      const useC=(D.content||[]).length>0;
      const cit=useC?(D.content||[]).filter(x=>x.status!=='canceled'&&(x.accounts||[]).indexOf(a.id)>=0):[];
      const n=useC?cit.length:a.tasks.length;
      const d=useC?cit.filter(x=>x.status==='done').length:a.tasks.filter(t=>realState(t).k==='done').length;
      const p=n?Math.round(d/n*100):0;
      const vs=a.tasks.map(t=>viewsFor(t)).filter(v=>v&&v.views!=null);
      const total=vs.reduce((s,v)=>s+v.views,0);
      const last=vs.map(v=>v.fetched_at).sort().pop();
      return '<div class="card acc"><div class="ah"><span class="ring" style="--p:'+p+'%"><b>'+ar(p)+'</b></span>'+
        '<div class="t"><b>'+esc(a.name)+'</b><span>'+esc(a.platform)+' · '+ar(n)+(useC?' بند النهاردة':' مهمة')+'</span></div>'+
        '<span class="cnt" dir="ltr">'+ar(d)+'/'+ar(n)+'</span></div>'+
        '<div class="kv"><span>مشاهدات الحساب</span><b>'+(vs.length?ar(total)+' · '+age(last):'مش متاح')+'</b></div>'+
        '<div class="kv"><span>حالة المهام</span><b>'+ar(d)+' تم · '+ar(n-d)+' لسه</b></div>'+
        '</div>';
    }).join('')+'</div>';
}

/* ===== الأرصدة ===== */
function renderBalances(){
  const accs=D.f.accounts||[];
  const stale=(()=>{const u=D.f&&D.f.updated_at;if(!u)return true;return Math.round((Date.now()-new Date(iso(u)))/60000)>FLOW_STALE_MIN;})();
  const names=accs.map(a=>alias(a.email));
  const hasTwin=names.some(n=>n.replace(/[0-9]+$/,'')==='mohamedfayeznada'||n==='mohamedfayznada')&&names.includes('mohamedfayeznada')&&names.includes('mohamedfayznada');
  $('#page').innerHTML='<div class="wrap">'+
    '<div class="ptitle"><h2>الأرصدة</h2><button id="pRefFlow" class="btn-ghost pRefreshBtn">تحديث الأرصدة</button></div>'+
    (function(){const td=flowIsToday();const cnt=td?(' · '+ar(D.f.read_today)+' من '+ar(D.f.rows_total||accs.length)+' حساب مقروء النهاردة'):' · مفيش قراءة النهاردة';
      return '<section class="card sum"><div class="k"><span>إجمالي أرصدة Flow</span><b>'+age(D.f.updated_at)+'</b></div>'+
      '<div class="big"><b'+(td?'':' class="stalenum"')+'>'+ar(D.f.total)+'</b><span'+(td?'':' class="stalenum"')+'>'+(td?'كريدت متاح':'كريدت متاح · آخر قراءة '+flowDayLabel(D.f.updated_at))+'</span></div>'+
      '<div class="small" id="pFlowStamp" style="margin-top:6px">'+esc(flowStamp())+esc(cnt)+'</div>'+
      (td?'':('<div class="flowwarn">مفيش قراءة أرصدة النهاردة — الرقم فوق هو آخر رصيد معروف من '+flowDayLabel(D.f.updated_at)+' ('+age(D.f.updated_at)+'). دوس «تحديث الأرصدة» عشان تجيب قراءة جديدة.</div>'))+
      (td&&stale?('<div class="flowwarn">الأرقام دي مش لايف — آخر قراءة مسجلة '+hm(D.f.updated_at)+' ('+age(D.f.updated_at)+'). دوس «تحديث الأرصدة» عشان تجيب أحدث حاجة.</div>'):'')+
      '</section>';})()+
    '<div class="card" style="margin-top:12px"><div class="flow">'+accs.map(flowRow).join('')+'</div></div>'+
    '<p class="hint">'+esc(flowNoteLine())+' · تحديث تلقائي كل ٣٠ دقيقة</p>'+
    (hasTwin?'<p class="hint" style="margin-top:6px">فيه حسابين أسماءهم قريبة جدًا: <bdi dir="ltr" class="ltr">mohamedfayeznada</bdi> (بحرف e) و<bdi dir="ltr" class="ltr">mohamedfayznada</bdi> (من غير e) — دول حسابين مختلفين مش تكرار.</p>':'')+'</div>';
  const btn=$('#pRefFlow');
  if(btn) btn.addEventListener('click',async()=>{
    const old=btn.textContent; btn.disabled=true; btn.textContent='بيحدّث…';
    try{ await loadFlow(); renderBalances(); }   /* renderBalances بيكتب الـstamp الصح — مانكتبش فوقه */
    catch(e){ btn.disabled=false; btn.textContent=old; const s=$('#pFlowStamp'); if(s) s.textContent='مش قادر أجيب الأرصدة — جرّب تاني'; }
  });
}
let __cellsAt=0;
async function loadCells(){
  const day=dayStr();
  const __my=++__cellsSeq;
  __cellsAt=Date.now();
  const r=await fetch(SB_URL+'/rest/v1/task_cells?select=task_id,status,scheduled_at,scheduled_label,blocker,url,done_at,updated_at&day=eq.'+day,{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
  if(!r.ok) throw new Error('cells '+r.status);
  const rows=await r.json();
  if(__my!==__cellsSeq) return rows.length;   /* رد أقدم من آخر طلب — اترفض */
  D.cells={}; rows.forEach(x=>{D.cells[x.task_id]=x;});
  D.cellsReady=true;
  try{
    const rs=await fetch(SB_URL+'/rest/v1/app_settings?select=key,value&key=like.shot:*',{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
    if(rs.ok){ const rr=await rs.json(); D.shots={}; rr.forEach(x=>{D.shots[x.key.replace('shot:','')]=(x.value||{}).url||null;}); }
  }catch(e){}
  D.cellsErr=false;
  try{
    const y=new Date(Date.now()-86400000), yday=dayStr(y);
    const ry=await fetch(SB_URL+'/rest/v1/app_settings?select=value&key=eq.'+encodeURIComponent('content:'+yday),{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
    if(ry.ok){ const rr=await ry.json(); const its=(rr.length?(rr[0].value||{}).items:[])||[];
      D.prevContent={done:its.filter(x=>x.status==='done').length,total:its.length,day:yday}; }
  }catch(e){}
  return rows.length;
}
/* طلب المحتوى لوحده: مش تحت مهلة الخانات، ولو وصل متأخر بيعيد الرسم */
async function loadContent(){
  const day=dayStr();
  try{
    const rc=await fetch(SB_URL+'/rest/v1/app_settings?select=key,value&key=eq.'+encodeURIComponent('content:'+day),{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
    if(!rc.ok) throw new Error('content '+rc.status);
    const rr=await rc.json(); const v=rr.length?(rr[0].value||{}):{};
    D.content=v.items||[]; D.contentMeta={updated_at:v.updated_at}; D.contentErr=false;
  }catch(e){ D.contentErr=true; }   /* منمسحش المحتوى اللي عندنا بسبب غلطة شبكة */
  D.contentReady=true;
  const pg=document.body.dataset.page;
  if(['home','tasks','accounts','content'].indexOf(pg)>=0){ try{ (window.__routes[pg]||renderHome)(); }catch(e){} }
}
function startTasksLive(){
  if(window.__tasksLive) return;
  window.__tasksLive=setInterval(async()=>{
    if(document.body.dataset.page!=='tasks'||document.hidden) return;
    const y=window.scrollY;
    try{ await loadCells(); renderTasks(); window.scrollTo(0,y); }catch(e){}
  },30000);
}
document.addEventListener('visibilitychange',async()=>{
  if(document.hidden||document.body.dataset.page!=='tasks') return;
  if(Date.now()-__cellsAt<60000) return;   /* محمّلين من أقل من دقيقة — مفيش داعي لطلب تاني */
  const y=window.scrollY;
  try{ await loadCells(); renderTasks(); window.scrollTo(0,y); }catch(e){}
});

function autoRefreshFlow(){
  setInterval(async()=>{
    try{
      await loadFlow();
      if(document.body.dataset.page==='balances') renderBalances();
      else if(document.body.dataset.page==='home'&&window.__routes) window.__routes.home();
    }catch(e){}
  },30*60*1000);
}

document.addEventListener('DOMContentLoaded',async()=>{
  await boot();
  autoRefreshFlow();
  startTasksLive();
});

/* ===== تسليمات الحلقة ===== */
function dlSize(b){ if(!b) return ''; return b>=1048576 ? (b/1048576).toFixed(1)+' ميجا' : Math.round(b/1024)+' كيلو'; }
function dlDur(s){ if(!s) return ''; const m=Math.floor(s/60), ss=Math.round(s%60); return (m?ar(m)+' د ':'' )+ar(ss)+' ث'; }
function dlUrl(f){ return './'+String(f||'').replace(/^\.?\//,''); }
async function copyText(t){
  try{ await navigator.clipboard.writeText(t); return true; }catch(e){}
  try{
    const ta=document.createElement('textarea'); ta.value=t; ta.setAttribute('readonly','');
    ta.style.position='fixed'; ta.style.top='-1000px'; document.body.appendChild(ta);
    ta.select(); ta.setSelectionRange(0,t.length);
    const ok=document.execCommand('copy'); ta.remove(); return ok;
  }catch(e){ return false; }
}
function dlCard(e,cap){
  const v=e.video||{}, cv=e.cover||{}, cp=e.caption||{};
  const info=[dlDur(v.duration), (v.w&&v.h)?(v.w+'×'+v.h):'', dlSize(v.size)].filter(Boolean).join(' · ');
  const badge=e.published_at?('<span class="dlst">اتنشرت '+hm(e.published_at)+'</span>'):'<span class="dlst wait">جاهزة · مستنية النشر</span>';
  const head='<div class="dlrow"><span class="dlep">الحلقة '+ar(e.ep)+'</span>'+badge+'</div>'+
    '<div class="dlname">'+esc(e.title||e.series||'')+(e.series?'<small>'+esc(e.series)+'</small>':'')+'</div>';
  const vid=v.file?('<div class="dlsec">الفيديو النهائي</div>'+
    '<video class="dlvid" id="dlv-'+esc(e.id)+'" controls playsinline preload="metadata" poster="'+esc(dlUrl(cv.thumb||cv.file))+'">'+
    '<source src="'+esc(dlUrl(v.file))+'" type="'+esc(v.mime||'video/mp4')+'"></video>'+
    '<div class="dlmeta"><span>'+esc(info)+'</span><span id="dlvs-'+esc(e.id)+'">بيتحقق…</span></div>'+
    '<div class="dlbtns"><a class="dlbtn" href="'+esc(dlUrl(v.file))+'" download="'+esc(v.name||'final.mp4')+'" type="'+esc(v.mime||'video/mp4')+'">⤓ تحميل الفيديو</a></div>'):'';
  const cov=cv.file?('<div class="dlsec">الغلاف</div>'+
    '<div class="dlcover"><img id="dlc-'+esc(e.id)+'" src="'+esc(dlUrl(cv.thumb||cv.file))+'" alt="غلاف الحلقة '+esc(e.ep)+'" loading="lazy"></div>'+
    '<div class="dlmeta"><span>'+esc((cv.w&&cv.h?cv.w+'×'+cv.h:'')+(cv.size?' · '+dlSize(cv.size):''))+'</span><span id="dlcs-'+esc(e.id)+'">بيتحقق…</span></div>'+
    '<div class="dlbtns"><a class="dlbtn line" href="'+esc(dlUrl(cv.file))+'" download="'+esc(cv.name||'cover.png')+'" type="image/png">⤓ تحميل الغلاف</a></div>'):'';
  const caption=cp.file?('<div class="dlcap"><div class="dlcaph"><b>الكابشن</b>'+
    '<button class="dlbtn gold" type="button" data-copy="'+esc(e.id)+'"'+(cap?'':' disabled')+'>نسخ الكابشن</button></div>'+
    '<div class="dlcapb" dir="auto" id="cap-'+esc(e.id)+'">'+(cap?esc(cap):'بيحمّل الكابشن…')+'</div>'+
    '<div class="dlbtns" style="padding:0 10px 10px"><a class="dlbtn line" href="'+esc(dlUrl(cp.file))+'" download="caption-'+esc(e.ep)+'.txt">⤓ تحميل الكابشن كملف</a></div>'+
    '</div>'):'';
  const links=(e.links&&Object.keys(e.links).length)?('<div class="dlbtns">'+Object.keys(e.links).map(k=>'<a class="dlbtn line" href="'+esc(safeUrl(e.links[k]))+'" target="_blank" rel="noopener">'+esc(k)+' ↗</a>').join('')+'</div>'):'';
  return '<div class="dlcard" id="'+esc(e.id)+'">'+head+vid+cov+caption+links+'</div>';
}
function dlVerify(eps){
  eps.forEach(e=>{
    const vid=document.getElementById('dlv-'+e.id), vs=document.getElementById('dlvs-'+e.id);
    if(vid&&vs){
      const ok=()=>{vs.textContent='الفيديو اتقرأ ✓';vs.className='ok';};
      const bad=()=>{vs.textContent='مش قادر أقرا الفيديو';vs.className='bad';};
      if(vid.readyState>=2) ok(); else { vid.addEventListener('loadeddata',ok,{once:true}); vid.addEventListener('error',bad,{once:true}); }
    }
    const im=document.getElementById('dlc-'+e.id), cs=document.getElementById('dlcs-'+e.id);
    if(im&&cs){
      const ok=()=>{cs.textContent='الصورة ظاهرة ✓';cs.className='ok';};
      const bad=()=>{cs.textContent='الصورة مش بتتحمل';cs.className='bad';};
      if(im.complete&&im.naturalWidth>0) ok(); else { im.addEventListener('load',ok,{once:true}); im.addEventListener('error',bad,{once:true}); }
    }
  });
}
async function renderDeliveries(){
  const page=$('#page');
  page.innerHTML='<div class="wrap"><div class="ptitle" style="margin-bottom:0"><h2>تسليمات الحلقة</h2></div>'+
    '<div class="small" id="dlStamp" style="margin:2px 0 10px">بيحمّل…</div>'+
    '<div id="dlBody"><div class="card"><div class="empty">بيحمّل التسليمات…</div></div></div></div>';
  let man=null;
  try{ const r=await fetch('../deliveries/index.json?x='+Date.now(),{cache:'no-store'}); if(r.ok) man=await r.json(); }catch(e){}
  const eps=((man&&man.episodes)||[]).slice().sort((a,b)=>String(b.added_at||'').localeCompare(String(a.added_at||'')));
  if(!eps.length){
    $('#dlBody').innerHTML='<div class="card"><div class="empty">مفيش تسليمات منشورة لسه — أول حلقة تخلص وتتحط في مجلد التسليمات هتظهر هنا لوحدها</div></div>';
    $('#dlStamp').textContent='مفيش ملف'; return;
  }
  /* الكروت بتترسم فورًا — الكابشن بيوصل بعدها ويملا مكانه */
  $('#dlBody').innerHTML=eps.map(e=>dlCard(e,null)).join('');
  $('#dlStamp').textContent=ar(eps.length)+' حلقة · آخر إضافة '+age(eps[0].added_at);
  dlVerify(eps);
  const caps={}; window.__dlCaps=caps;
  eps.forEach(e=>{
    if(!e.caption||!e.caption.file) return;
    fetch(dlUrl(e.caption.file)+'?x='+Date.now(),{cache:'no-store'})
      .then(r=>r.ok?r.text():'')
      .then(t=>{
        const box=document.getElementById('cap-'+e.id);
        if(!t||!t.trim()){ if(box) box.textContent='مش متاح'; return; }
        caps[e.id]=t;
        if(box) box.textContent=t;
        const btn=document.querySelector('[data-copy="'+e.id+'"]'); if(btn){ btn.disabled=false; }
      }).catch(function(){ const box=document.getElementById('cap-'+e.id); if(box) box.textContent='مش متاح'; });
  });
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-copy]'); if(!b) return;
  const id=b.getAttribute('data-copy'); const t=(window.__dlCaps||{})[id]||'';
  if(!t) return;
  const ok=await copyText(t);
  const old=b.textContent;
  b.textContent=ok?'اتنسخ ✓':'مش قادر أنسخ';
  b.classList.toggle('done',ok);
  setTimeout(()=>{ b.textContent=old; b.classList.remove('done'); },1800);
});
