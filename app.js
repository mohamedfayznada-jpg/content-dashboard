/* نواة الأبلكيشن: تحميل الداتا + رسم كل صفحة حسب body[data-page] */
const ar=n=>(n==null?'—':Number(n).toLocaleString('ar-EG'));
const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stOf=t=>t.status||(t.done?'done':'pending');
const LBL={done:'تم',scheduled:'مجدول',blocked:'متعطّل',pending:'لم يتم'};
const COL={done:'#2E9E6B',scheduled:'#E3B02A',blocked:'#E0574F',pending:'#B7C1CE'};
const iso=s=>{if(!s)return null;s=String(s);return /[Zz]$|[+-]\d\d:?\d\d$/.test(s)?s:s+'Z';};
const hm=d=>new Date(iso(d)).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'});
function age(t){if(!t)return 'من غير وقت';const m=Math.max(0,Math.round((Date.now()-new Date(iso(t)))/60000));
  if(m<2)return 'أقل من دقيقتين';if(m<60)return 'قديمة من '+ar(m)+' دقيقة';
  const hh=Math.round(m/60);if(hh<24)return 'قديمة من '+ar(hh)+' ساعة';return 'قديمة من '+ar(Math.round(hh/24))+' يوم';}
function pubsToday(){return (D.m.published||[]).filter(p=>!p.date||p.date===D.m.date);}
function prevLine(){
  const pv=D.m.prev; if(!pv) return '';
  return '<div class="prevline">أمس: '+ar(pv.done)+' من '+ar(pv.total)+'</div>';
}
const NAV=[['home','الرئيسية','▦'],['content','المحتوى','▶'],['tasks','المهام','✓'],['accounts','الحسابات','◎'],['balances','الأرصدة','◍'],['company','الشركة','▤']];

let D={m:null,v:{items:{}},mt:{items:{}},c:[],f:{}};

function navHTML(cur){
  return '<nav class="nav">'+NAV.map(([k,l,i])=>{
    const href=k==='home'?'./home.html':k==='company'?'./company.html':'./'+k+'.html';
    return '<a href="'+href+'" class="'+(k===cur?'on':'')+'"><i>'+i+'</i>'+l+'</a>';
  }).join('')+'</nav>';
}
function topHTML(){
  return '<header class="top"><div class="me">'+
    '<span class="ava"><img src="./portrait.jpg" alt="محمد فايز"></span>'+
    '<div class="who"><h1>محمد فايز</h1><p>مدير إنتاج وصانع محتوى</p></div>'+
    '<span class="ico">⌕</span><span class="ico">◔</span></div>'+
    '<div class="datebar"><span class="dot"></span><span id="today">—</span></div>'+
    '<div class="updline">آخر تحديث للجدول: <b id="upd">—</b></div></header>';
}

function viewsFor(t){const k=t.content_id||t.id;return (D.mt.items&&D.mt.items[k])||(t.content_id&&D.v.items[t.content_id])||null;}
function viewLine(vv){return vv&&vv.views!=null?(ar(vv.views)+' مشاهدة · '+age(vv.fetched_at)):'مش متاح';}

async function boot(){
  document.body.insertAdjacentHTML('afterbegin','<div class="app">'+topHTML()+'<div id="page"></div></div>');
  document.body.insertAdjacentHTML('beforeend',navHTML(document.body.dataset.page));
  fetch('./company.html',{method:'GET'}).then(r=>{if(!r.ok)$$('.nav a[href="./company.html"]').forEach(a=>a.remove());}).catch(()=>{});
  try{
    const [m,v,mt,c,f]=await Promise.all([
      fetch('./matrix.json?x='+Date.now()).then(r=>r.json()),
      fetch('./views.json?x='+Date.now()).then(r=>r.json()).catch(()=>({items:{}})),
      fetch('./metrics.json?x='+Date.now()).then(r=>r.json()).catch(()=>({items:{}})),
      fetch('./comments.json?x='+Date.now()).then(r=>r.json()).catch(()=>({items:[]})),
      fetch('./flow.json?x='+Date.now()).then(r=>r.json()).catch(()=>({}))
    ]);
    D={m,v:v||{items:{}},mt:mt||{items:{}},c:(c&&c.items)||[],f:f||{}};
    $('#today').textContent=new Date(D.m.date+'T00:00:00').toLocaleDateString('ar-EG',{weekday:'long',day:'numeric',month:'long'});
    $('#upd').textContent=hm(D.m.updated_at);
    try{
      const r=await fetch(SB_URL+'/rest/v1/flow_balances?select=email,balance,next_renewal,read_at,reading_at,ai_units&order=email',{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
      if(r.ok){const rows=await r.json();
        if(rows.length)D.f={accounts:rows.map(x=>({email:x.email,balance:x.balance,next_renewal:x.next_renewal,reading_at:x.read_at||x.reading_at,ai_units:x.ai_units})),total:rows.reduce((s,x)=>s+Number(x.balance||0),0),updated_at:rows.map(x=>x.read_at||x.reading_at).filter(Boolean).sort().pop()};
      }
    }catch(e){}
    try{
      const rv=await fetch(SB_URL+'/rest/v1/views?select=task_id,platform,views,url,fetched_at&order=fetched_at.desc&limit=400',{headers:{apikey:SB_KEY,Authorization:'Bearer '+SB_KEY},cache:'no-store'});
      if(rv.ok){const rows=await rv.json();
        if(rows.length){D.mt=D.mt||{items:{}};D.mt.items=D.mt.items||{};
          rows.forEach(x=>{const k=x.task_id,cur=D.mt.items[k];
            if(!cur||!cur.fetched_at||new Date(iso(x.fetched_at))>new Date(iso(cur.fetched_at)))
              D.mt.items[k]={views:x.views,fetched_at:x.fetched_at,url:x.url,source:x.platform};});
        }}
    }catch(e){}
    ({home:renderHome,content:renderContent,tasks:renderTasks,accounts:renderAccounts,balances:renderBalances}[document.body.dataset.page]||renderHome)();
  }catch(e){
    $('#page').innerHTML='<div class="wrap"><p class="hint" style="color:#E0574F">مش قادر أحمّل البيانات. جرّب تحديث الصفحة.</p></div>';
  }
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
function rerender(){
  ({home:renderHome,content:renderContent,tasks:renderTasks,accounts:renderAccounts,balances:renderBalances}[document.body.dataset.page]||renderHome)();
}
async function toggleDaily(id){
  const t=(D.m.accounts||[]).flatMap(a=>a.tasks).find(x=>x.id===id); if(!t) return;
  const next=stOf(t)==='done'?'pending':'done';
  const prev=stOf(t);
  t.status=next; t.done=next==='done'; rerender();
  try{ await setCell(id,next); }
  catch(e){ t.status=prev; t.done=prev==='done'; rerender(); alert('مش قادر أحفظ الحالة — جرّب تاني'); }
}
document.addEventListener('click',e=>{const el=e.target.closest('[data-daily]');if(el)toggleDaily(el.getAttribute('data-daily'));});
document.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){const el=e.target.closest&&e.target.closest('[data-daily]');if(el){e.preventDefault();toggleDaily(el.getAttribute('data-daily'));}}});
function counts(){
  const all=D.m.accounts.flatMap(a=>a.tasks), c={done:0,scheduled:0,blocked:0,pending:0};
  all.forEach(t=>c[stOf(t)]++); return {all,c,done:c.done,pct:Math.round(c.done/all.length*100)};
}

/* ===== الرئيسية ===== */
function renderHome(){
  const {all,c,done,pct}=counts();
  const items=[];D.m.accounts.forEach(a=>a.tasks.forEach(t=>{const vv=viewsFor(t);if(vv&&vv.views!=null)items.push({a,t,vv});}));
  items.sort((x,y)=>y.vv.views-x.vv.views);
  const pubs=pubsToday();
  $('#page').innerHTML='<div class="wrap">'+
    '<section class="card sum"><div class="k"><span>خطة النهاردة</span><b>نسبة التحقيق '+ar(pct)+'٪</b></div>'+prevLine()+
    '<div class="big"><b>'+ar(done)+'</b><span>من '+ar(all.length)+' خانة</span></div>'+
    '<div class="bar"><i style="width:'+pct+'%"></i></div>'+
    '<div class="mini">'+[['d','تم',c.done],['s','مجدول',c.scheduled],['b','متعطّل',c.blocked],['p','لم يتم',c.pending]].map(([k,l,n])=>'<div class="'+k+'"><b>'+ar(n)+'</b><span>'+l+'</span></div>').join('')+'</div></section>'+
    '<div class="sec"><h2>أعلى مشاهدات</h2><a href="./content.html">كل المحتوى ›</a></div>'+
    '<div class="feed">'+items.slice(0,2).map(({a,t,vv})=>postCard(a,t,vv)).join('')+'</div>'+
    '<a class="card door" href="./company.html"><span class="dic">▤</span><span class="dtx"><b>مقر الشركة</b><small>الأقسام الستة · الموظفين · المستشارين — شاشة 3D</small></span><span class="dgo">›</span></a>'+
    '<div class="sec"><h2>مهام مستنية</h2><a href="./tasks.html">كل المهام ›</a></div>'+
    '<div class="card" style="padding:6px 13px">'+all.filter(t=>stOf(t)!=='done').slice(0,4).map(t=>taskRow(t)).join('')+'</div>'+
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
    '<div class="thumb"><span class="play">▶</span><span class="views">'+viewLine(vv)+'</span></div>'+
    '<div class="ttl">'+esc(t.title)+'</div>'+
    '<div class="meta"><span style="width:6px;height:6px;border-radius:50%;background:'+(vv&&vv.views!=null?'#2E9E6B':'#E0574F')+'"></span>'+
    (vv&&vv.fetched_at?'آخر قراءة '+hm(vv.fetched_at)+' · '+age(vv.fetched_at):'مفيش قراءة — الرقم مش متاح')+'</div>'+
    '<div class="acts"><a class="pri" href="'+esc(t.url||'#')+'" target="_blank" rel="noopener">افتح المحتوى ↗</a><a href="./tasks.html">المهمة</a></div></article>';
}
function taskRow(t){
  const s=stOf(t), daily=t.type==='daily';
  const sub=s==='blocked'?('السبب: '+(t.blocker||'—')):s==='scheduled'?('مجدول '+(t.scheduled_at||'')):(daily&&s!=='done'&&t.scheduled_at?('ميعاد '+(t.scheduled_at)+' · دوس عشان تعلّم خلص'):'');
  return '<div class="task '+s+(daily?' tap':'')+'"'+(daily?' data-daily="'+esc(t.id)+'" role="button" tabindex="0"':'')+'><span class="sd" style="background:'+COL[s]+'"></span><span class="tt">'+esc(t.title)+(sub?'<small>'+esc(sub)+'</small>':'')+'</span><span class="st">'+LBL[s]+'</span></div>';
}
function flowCard(n){
  const accs=D.f.accounts||[];
  return '<div class="card"><div class="flow">'+accs.slice(0,n).map(flowRow).join('')+
    (accs.length>n?'<div class="frow"><span class="e" style="direction:rtl">و'+ar(accs.length-n)+' حسابات تانية<em>آخر قراءة '+hm(D.f.updated_at)+' · '+age(D.f.updated_at)+'</em></span><span class="b">…</span></div>':'')+
    '</div><div class="total"><span>إجمالي أرصدة Flow · '+ar(accs.length)+' حسابات · '+age(D.f.updated_at)+'</span><b>'+ar(D.f.total)+'</b></div></div>';
}
function flowRow(a){
  const t=a.next_renewal?new Date(a.next_renewal):null;let lbl='',cls='';
  if(t){const mins=Math.round((t-Date.now())/60000);const tom=new Date(Date.now()+864e5).toDateString()===t.toDateString();
    lbl='بيتجدد '+(tom?'بكرة ':t.toLocaleDateString('ar-EG',{day:'numeric',month:'short'}))+' '+hm(t);
    if(mins>=0&&mins<60){lbl+=' · فاضل '+ar(mins)+' دقيقة';cls='warn';}
    if(mins<0){lbl='مستني تجديد — فات '+ar(Math.abs(mins))+' دقيقة';cls='zero';}}
  if(!a.balance){cls='zero';if(!lbl)lbl='مستني تجديد';}
  return '<div class="frow"><span class="e">'+esc(a.email)+'<em class="'+cls+'">'+lbl+'</em></span><span class="b">'+ar(a.balance)+'</span></div>';
}
function todayRow(p){
  return '<a class="trow" href="'+esc(p.url)+'" target="_blank" rel="noopener"><span class="ic">▶</span>'+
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
  const {all,c,done,pct}=counts();
  $('#page').innerHTML='<div class="wrap">'+
    '<section class="card sum"><div class="k"><span>كل مهام النهاردة</span><b>'+ar(pct)+'٪</b></div>'+prevLine()+
    '<div class="big"><b>'+ar(done)+'</b><span>من '+ar(all.length)+'</span></div>'+
    '<div class="bar"><i style="width:'+pct+'%"></i></div>'+
    '<div class="mini">'+[['d','تم',c.done],['s','مجدول',c.scheduled],['b','متعطّل',c.blocked],['p','لم يتم',c.pending]].map(([k,l,n])=>'<div class="'+k+'"><b>'+ar(n)+'</b><span>'+l+'</span></div>').join('')+'</div></section>'+
    D.m.accounts.map(a=>{
      const d=a.tasks.filter(t=>stOf(t)==='done').length,p=Math.round(d/a.tasks.length*100);
      return '<div class="card acc"><div class="ah"><span class="ring" style="--p:'+p+'%"><b>'+ar(p)+'</b></span>'+
        '<div class="t"><b>'+esc(a.name)+'</b><span>'+esc(a.platform)+' · نسبة التحقيق</span></div>'+
        '<span class="cnt">'+ar(d)+' / '+ar(a.tasks.length)+'</span></div>'+
        a.tasks.map(taskRow).join('')+'</div>';
    }).join('')+
    '<p class="hint">أي خانة غير معلّمة معناها «لم يتم» · آخر تحديث للجدول '+hm(D.m.updated_at)+'</p></div>';
}

/* ===== الحسابات ===== */
function renderAccounts(){
  $('#page').innerHTML='<div class="wrap">'+
    '<div class="ptitle"><h2>الحسابات</h2><span>'+ar(D.m.accounts.length)+' حساب · آخر تحديث '+hm(D.m.updated_at)+'</span></div>'+
    D.m.accounts.map(a=>{
      const d=a.tasks.filter(t=>stOf(t)==='done').length,p=Math.round(d/a.tasks.length*100);
      const vs=a.tasks.map(t=>viewsFor(t)).filter(v=>v&&v.views!=null);
      const total=vs.reduce((s,v)=>s+v.views,0);
      const last=vs.map(v=>v.fetched_at).sort().pop();
      return '<div class="card acc"><div class="ah"><span class="ring" style="--p:'+p+'%"><b>'+ar(p)+'</b></span>'+
        '<div class="t"><b>'+esc(a.name)+'</b><span>'+esc(a.platform)+' · '+ar(a.tasks.length)+' مهمة</span></div>'+
        '<span class="cnt">'+ar(d)+' / '+ar(a.tasks.length)+'</span></div>'+
        '<div class="kv"><span>مشاهدات الحساب</span><b>'+(vs.length?ar(total)+' · '+age(last):'مش متاح')+'</b></div>'+
        '<div class="kv"><span>حالة المهام</span><b>'+ar(d)+' تم · '+ar(a.tasks.length-d)+' لسه</b></div>'+
        '</div>';
    }).join('')+'</div>';
}

/* ===== الأرصدة ===== */
function renderBalances(){
  const accs=D.f.accounts||[];
  $('#page').innerHTML='<div class="wrap">'+
    '<section class="card sum"><div class="k"><span>إجمالي أرصدة Flow</span><b>'+age(D.f.updated_at)+'</b></div>'+
    '<div class="big"><b>'+ar(D.f.total)+'</b><span>كريدت متاح</span></div>'+
    '<div class="small" style="margin-top:6px">آخر قراءة '+hm(D.f.updated_at)+' · '+ar(accs.length)+' حساب</div></section>'+
    '<div class="card" style="margin-top:12px"><div class="flow">'+accs.map(flowRow).join('')+'</div></div>'+
    '<p class="hint">'+esc(D.f.note||'')+'</p></div>';
}

document.addEventListener('DOMContentLoaded',boot);
