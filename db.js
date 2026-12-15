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
    if(s.expires_at && Date.now() > s.expires_at - 60000) return null;
    return s;
  } catch(e){ return null; }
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
  if(!s) throw new Error('no session');
  const res = await fetch(SB.url + '/rest/v1/' + path, {
    method: opts.method || 'GET',
    headers: Object.assign({
      'apikey': SB.key,
      'Authorization': 'Bearer ' + s.access_token,
      'Content-Type': 'application/json',
    }, opts.headers || {}),
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if(res.status === 401){ sbSaveSession(null); throw new Error('session expired'); }
  if(!res.ok) throw new Error('rest ' + res.status);
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

/* يرجع نفس شكل ملفات JSON بالظبط، عشان الواجهة متتغيرش */
async function sbSnapshot(day){
  const [accounts, tasks, cells, views, comments, flow, settings] = await Promise.all([
    sbRest('accounts?select=*&order=position.asc'),
    sbRest('tasks?select=*&order=position.asc'),
    sbRest('task_cells?select=*&day=eq.' + day),
    sbRest('views?select=*&order=fetched_at.desc'),
    sbRest('comments?select=*&order=created_at.desc&limit=200'),
    sbRest('flow_balances?select=*&order=id.asc'),
    sbRest('app_settings?select=*'),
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
      updated_at: (flow&&flow[0]&&flow[0].reading_at) || null,
      total: flowTotal ? flowTotal.value.total : (flow||[]).reduce((s,a)=>s+Number(a.balance||0),0),
      note: flowTotal ? flowTotal.value.note : null,
      accounts: (flow||[]).map(a=>({email:a.email, balance:Number(a.balance), next_renewal:a.next_renewal, reading_at:a.reading_at})),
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
