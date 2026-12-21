/* تسجيل الـservice worker + بانر «فيه تحديث» + تحديث ذاتي من غير hard refresh */
(function(){
  if(!('serviceWorker' in navigator)) return;
  var shown = false;
  function banner(){
    if(shown || document.getElementById('swUpd')) return;
    shown = true;
    var d = document.createElement('div');
    d.id = 'swUpd';
    d.dir = 'rtl';
    d.style.cssText = 'position:fixed;inset-inline:0;bottom:86px;margin:0 auto;width:min(420px,calc(100% - 28px));z-index:9999;background:#1C1C1E;color:#fff;border-radius:16px;padding:12px 14px;display:flex;gap:10px;align-items:center;justify-content:space-between;box-shadow:0 14px 34px rgba(0,0,0,.28);font-size:14px';
    d.innerHTML = '<span>فيه تحديث جديد للوحة</span>';
    var b = document.createElement('button');
    b.textContent = 'حدّث دلوقتي';
    b.style.cssText = 'background:#C9A23F;color:#1C1C1E;border:0;border-radius:10px;padding:8px 14px;font-family:inherit;font-weight:700;font-size:14px;cursor:pointer';
    b.onclick = function(){
      b.textContent = 'بيحدّث…';
      navigator.serviceWorker.getRegistration().then(function(r){
        if(r && r.waiting) r.waiting.postMessage({type:'SKIP_WAITING'});
        setTimeout(function(){ location.reload(); }, 500);
      });
    };
    d.appendChild(b);
    document.body.appendChild(d);
  }
  navigator.serviceWorker.register('../sw.js', {updateViaCache:'none'}).then(function(reg){
    if(reg.waiting && navigator.serviceWorker.controller) banner();
    reg.addEventListener('updatefound', function(){
      var w = reg.installing;
      if(!w) return;
      w.addEventListener('statechange', function(){
        if(w.state === 'installed' && navigator.serviceWorker.controller) banner();
      });
    });
    // اسأل عن نسخة جديدة كل ساعة، وأول ما الصفحة ترجع للواجهة
    setInterval(function(){ reg.update().catch(function(){}); }, 3600000);
    document.addEventListener('visibilitychange', function(){
      if(document.visibilityState === 'visible') reg.update().catch(function(){});
    });
    reg.update().catch(function(){});
  }).catch(function(){});

  // أول ما نسخة جديدة تاخد السيطرة: تحديث الصفحة مرة واحدة أوتوماتيك (بحاجز 15 ثانية يمنع أي لوب).
  var GUARD = 'sw_reloaded_at';
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    var last = 0;
    try { last = Number(sessionStorage.getItem(GUARD) || 0); } catch (e) { }
    if (Date.now() - last < 15000) return;
    try { sessionStorage.setItem(GUARD, String(Date.now())); } catch (e) { }
    location.reload();
  });
})();
