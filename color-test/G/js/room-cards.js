/* ==========================================================================
   room-cards.js — بديل خفيف للطبقة ٣د: غرف المقر كبطاقات على نفس الثيم الفاتح.
   بيشتغل لما WebGL ما يبقاش متاح (موبايل قديم، متصفح جوّه تطبيق، WebGL مقفول)،
   بنفس بيانات company-core: كل غرفة باسمها وموظفيها وحالتها، والضغط يفتح
   نفس شيت التفاصيل (HQ.onPick) — مفيش أي منطق مهام جديد هنا.
   ========================================================================== */
(function () {
  const HQ = window.HQ = window.HQ || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const TYPE = {
    dept: 'قسم', meet: 'اجتماعات', recep: 'استقبال', hr: 'توظيف', tiktok: 'تيك توك',
    reports: 'تقارير', blocked: 'متعطلات', rest: 'استراحة', montage: 'مونتاج',
    pubdesk: 'نشر', flowbal: 'أرصدة Flow', flow: 'Flow'
  };

  function people(r) {
    return (HQ.agents || []).filter(a => a.roomId === r.id);
  }

  function allTasks() {
    try { return HQ.allTasks ? HQ.allTasks() : []; } catch (e) { return []; }
  }

  /* حالة الغرفة: كل رقم هنا جاي من نفس داتا الصفحة، ولو الحاجة مش معروفة بنقولها */
  function statusOf(r) {
    try {
      if (r.type === 'dept' && r.dept) {
        const ids = r.dept.accounts || [];
        const t = allTasks().filter(x => ids.indexOf(x.account && x.account.id) >= 0);
        if (!t.length) return { txt: 'مفيش مهام مسجّلة', tone: 'idle' };
        const act = t.filter(x => ['in_progress', 'pending', 'scheduled'].indexOf(x.state.k) >= 0).length;
        const done = t.filter(x => x.state.k === 'done').length;
        const bad = t.filter(x => x.state.k === 'failed' || x.state.k === 'blocked').length;
        return {
          txt: t.length + ' مهمة · ' + act + ' شغّالة · ' + done + ' خلصت' + (bad ? ' · ' + bad + ' متعطلة' : ''),
          tone: bad ? 'bad' : (act ? 'live' : 'ok')
        };
      }
      if (r.id === 'meet') {
        const m = HQ.state && HQ.state.meeting;
        return { txt: m ? 'اجتماع شغّال: ' + (m.dept || '') : 'مفيش اجتماع دلوقتي', tone: m ? 'live' : 'idle' };
      }
      if (r.id === 'blocked') {
        const n = allTasks().filter(x => x.state.k === 'failed' || x.state.k === 'blocked').length;
        return { txt: n ? n + ' حاجة متعطلة' : 'مفيش حاجة متعطلة', tone: n ? 'bad' : 'ok' };
      }
      if (r.id === 'flowbal') {
        /* الأرصدة ساكنة في CD.S.flow (نفس مصدر كارت الأرصدة) */
        const f = (window.CD && window.CD.S && window.CD.S.flow) || (HQ.state && HQ.state.flow) || {};
        const accs = f.accounts || [];
        if (f.total == null) return { txt: 'الرصيد غير معروف', tone: 'idle' };
        return { txt: f.total + ' كريدت · ' + accs.length + ' حساب', tone: 'ok' };
      }
      if (r.id === 'hr') {
        const c = ((HQ.state && HQ.state.hires) || []).filter(h => h.status === 'candidate').length;
        return { txt: c ? c + ' مرشّح للتعيين' : 'مفيش مرشحين', tone: 'idle' };
      }
    } catch (e) { }
    return { txt: 'غرفة تشغيل', tone: 'idle' };
  }

  function render() {
    const host = document.getElementById('roomCards');
    if (!host) return;
    const rooms = HQ.rooms || [];
    host.innerHTML = rooms.map(r => {
      const ps = people(r);
      const st = statusOf(r);
      const names = ps.slice(0, 3).map(a => esc(a.name)).join(' · ') + (ps.length > 3 ? ' +' + (ps.length - 3) : '');
      return '<button type="button" class="rc" data-room="' + esc(r.id) + '">' +
        '<span class="rc-h"><b>' + esc(r.name) + '</b><i class="rc-tag">' + esc(TYPE[r.type] || 'غرفة') + '</i></span>' +
        '<span class="rc-p">' + (ps.length ? ps.length + ' موظف — ' + names : 'مفيش موظفين مسجّلين') + '</span>' +
        '<span class="rc-s ' + st.tone + '">' + esc(st.txt) + '</span>' +
        '</button>';
    }).join('');
  }

  const api = {
    name: 'cards',
    init(canvas) {
      const stage = document.getElementById('stage');
      if (!stage) return false;
      if (canvas) canvas.style.display = 'none';
      stage.classList.add('cards-mode');
      let host = document.getElementById('roomCards');
      if (!host) {
        host = document.createElement('div');
        host.id = 'roomCards';
        host.className = 'room-cards';
        stage.appendChild(host);
      }
      render();
      host.onclick = e => {
        const b = e.target.closest ? e.target.closest('[data-room]') : null;
        if (!b) return;
        const r = (HQ.rooms || []).find(x => x.id === b.getAttribute('data-room'));
        if (r && HQ.onPick) HQ.onPick({ kind: 'room', ref: r });
      };
      const hint = document.getElementById('hint');
      if (hint) hint.textContent = 'دوس على أي غرفة تفتح تفاصيلها';
      return true;
    },
    dispose() {
      const stage = document.getElementById('stage');
      if (stage) stage.classList.remove('cards-mode');
      const h = document.getElementById('roomCards');
      if (h && h.parentNode) h.parentNode.removeChild(h);
      const cv = document.getElementById('cv');
      if (cv) cv.style.display = '';
    },
    rebuild() { render(); }
  };

  window.HQ_VIEWS = window.HQ_VIEWS || {};
  window.HQ_VIEWS['cards'] = api;
})();
