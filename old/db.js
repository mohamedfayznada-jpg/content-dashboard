/* طبقة قاعدة البيانات: تسجيل دخول + قراءة/كتابة على Supabase
   المفتاح العام (anon) آمن في المتصفح لأن RLS مفعّل على كل الجداول. */
const SB = {
  url: 'https://vfxuclytapxjgxgbnprp.supabase.co',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeHVjbHl0YXB4amd4Z2JucHJwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTc2MTksImV4cCI6MjExMjkzMzYxOX0.-SsH_4FMtJLxJyNelH_sb-aXKhT53pbk8PrWH3Ood5c',
  session: null,
};

const SESSION_KEY = 'mf_session_v1';

function sbLoadSession(){
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if(!raw) return null;
    const s = JSON.parse(raw);
    if(!s.access_token) return null;
    /* الجلسة المنتهية بتتجدد بالـrefresh token بدل ما تترمي */
    if(s.expires_at && Date.now() > s.expires_at - 60000){
      SB.session = s;
      sbRefreshSession().catch(function(){});
      return s;
    }
    SB.session = s;
    return s;
  } catch(e){ return null; }
}

async function sbRefreshSession(){
  const s = SB.session;
  if(!s || !s.refresh_token) return null;
  const res = await fetch(SB.url + '/auth/v1/token?grant_type=refresh_token', {
    method:'POST',
    headers:{'apikey':SB.key,'Content-Type':'application/json'},
    body: JSON.stringify({refresh_token: s.refresh_token}),
  });
  const data = await res.json().catch(()=>({}));
  if(!res.ok || !data.access_token){ sbSaveSession(null); return null; }
  const next = {
    access_token: data.access_token,
    refresh_token: data.refresh_token || s.refresh_token,
    expires_at: Date.now() + (data.expires_in||3600)*1000,
    email: (data.user && data.user.email) || s.email,
  };
  sbSaveSession(next);
  return next;
}

function sbSaveSession(s){
  SB.session = s;
  try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch(e){}
}

async function sbLogin(email, password){
  const res = await fetch(SB.url + '/auth/v1/token?grant_type=password', {
    method:'POST',
    headers:{'apikey':SB.key,'Content-Type':'application/json'},
    body: JSON.stringify({email, password}),
  });
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error_description || data.msg || data.error || 'فشل الدخول');
  sbSaveSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: Date.now() + (data.expires_in||3600)*1000,
    email: (data.user && data.user.email) || email,
  });
  return SB.session;
}

function sbLogout(){ sbSaveSession(null); }

async function sbRest(path, opts={}){
  const s = SB.session;
  /* أي طلب بياخد ١٢ ثانية كحد أقصى — طلب معلّق مايجمّدش الصفحة كلها */
  const ctl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const _to = ctl ? setTimeout(function(){ try{ ctl.abort(); }catch(e){} }, opts.timeout || 12000) : null;
  let res;
  try{
  res = await fetch(SB.url + '/rest/v1/' + path, {
    method: opts.method || 'GET',
    headers: Object.assign({
      'apikey': SB.key,
      'Authorization': 'Bearer ' + (s ? s.access_token : SB.key),
      'Content-Type': 'application/json',
    }, opts.headers || {}),
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    signal: ctl ? ctl.signal : undefined,
  });
  } finally { if(_to) clearTimeout(_to); }
  if(res.status === 401 && !opts._retried && SB.session && SB.session.refresh_token){
    const fresh = await sbRefreshSession();
    if(fresh) return sbRest(path, Object.assign({}, opts, {_retried:true}));
  }
  if(!res.ok) throw new Error('rest ' + res.status);
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

/* يرجع نفس شكل ملفات JSON بالظبط، عشان الواجهة متتغيرش */
async function sbSnapshot(day){
  /* كل طلب لوحده: فشل طلب واحد مايمنعش رسم الباقي (كان الصفحة بتفضل فاضية) */
  const safe = p => p.catch(()=>null);
  const [accounts, tasks, cells, views, comments, flow, settings] = await Promise.all([
    safe(sbRest('accounts?select=*&order=position.asc')),
    safe(sbRest('tasks?select=*&order=position.asc')),
    safe(sbRest('task_cells?select=*&day=eq.' + day)),
    safe(sbRest('views?select=*&order=fetched_at.desc')),
    safe(sbRest('comments?select=*&order=created_at.desc&limit=200')),
    safe(sbRest('flow_public?select=alias,balance,read_at&order=alias')),
    safe(sbRest('app_settings?select=*')),
  ]);
  const cellBy = {};
  (cells||[]).forEach(c=>{ cellBy[c.task_id] = c; });
  const viewBy = {};
  (views||[]).forEach(v=>{ if(!viewBy[v.task_id]) viewBy[v.task_id] = v; });
  const tasksBy = {};
  (tasks||[]).forEach(t=>{ (tasksBy[t.account_id] = tasksBy[t.account_id] || []).push(t); });
  const flowTotal = (settings||[]).find(s=>s.key==='flow_total');
  return {
    accounts: (accounts||[]).map(a=>Object.assign({}, a, {
      tasks: (tasksBy[a.id]||[]).map(t=>{
        const c = cellBy[t.id] || {};
        const v = viewBy[t.id];
        return {
          id: t.id, content_id: t.id, title: t.title, type: t.type,
          status: c.status || 'pending',
          done: (c.status === 'done'),
          scheduled_at: c.scheduled_at || c.scheduled_label || null,
          blocker: c.blocker || null,
          url: c.url || null, link: c.url || null,
          views: v ? v.views : undefined,
        };
      }),
    })),
    views: { items: viewBy, checked_at: new Date().toISOString(), updated_at: new Date().toISOString() },
    comments: { items: (comments||[]).map(c=>({task_id:c.task_id, task_title:c.task_title, text:c.body, at:c.created_at, author:c.author, status:'read'})) },
    flow: {
      updated_at: ((flow||[]).map(a=>a.read_at).filter(Boolean).sort().pop()) || null,
      /* الإجمالي = قراءات النهاردة بس. صف مقروء امبارح مايتحسبش كأنه رصيد حالي */
      total: (function(){const d0=new Date();d0.setHours(0,0,0,0);const t0=d0.getTime();
        return (flow||[]).filter(a=>a.read_at&&new Date(a.read_at).getTime()>=t0)
                      .reduce((s,a)=>s+Number(a.balance||0),0);})(),
      read_today: (function(){const d0=new Date();d0.setHours(0,0,0,0);const t0=d0.getTime();
        return (flow||[]).filter(a=>a.read_at&&new Date(a.read_at).getTime()>=t0).length;})(),
      rows_total: (flow||[]).length,
      note: null,
      accounts: (flow||[]).map(a=>({email:a.alias, balance:Number(a.balance), next_renewal:null, reading_at:a.read_at})),
    },
  };
}

async function sbSetCell(taskId, day, patch){
  return sbRest('task_cells?on_conflict=id', {
    method:'POST',
    headers:{'Prefer':'resolution=merge-duplicates,return=representation'},
    body:[Object.assign({ id: taskId + '@' + day, task_id: taskId, day: day, updated_at: new Date().toISOString() }, patch)],
  });
}

async function sbAddComment(c){
  return sbRest('comments', { method:'POST', headers:{'Prefer':'return=minimal'}, body:[c] });
}
