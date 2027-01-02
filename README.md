# content-dashboard

لوحة مهام محمد فايز + شات الوكلاء + السلسلة + مقر الشركة ثلاثي الأبعاد (`company.html`).

- **الواجهة الرئيسية:** `index.html` (خط الإنتاج · المهام · المحتوى · الحسابات · الأرصدة)
- **الصفحات المرتبطة:** `agents.html` (شات الوكلاء) · `chain.html` (القرار ← الخطة ← الهدف ← المهمة ← النتيجة) · `company.html` (مقر الشركة 3D بـThree.js)
- **نظام التصميم:** `css/tokens.css` + `css/app.css` (تصميم «ورق» الكريمي والحبر، خطوط `Lemonada` و`IBM Plex Mono`)
- **قاعدة البيانات:** Supabase (`vfxuclytapxjgxgbnprp`) — أي قيمة مش موجودة في الداتا بتتعرض «مش متاح» أو «—»، بدون أرقام مخترعة.

## هيكل المشروع (بعد التنظيف)

```text
├── index.html             # التطبيق الرئيسي (SPA)
├── agents.html            # شات الوكلاء والمدير + بحث وفلتر بالوكيل
├── chain.html             # سلسلة التتبع الكاملة + بحث وفلاتر
├── company.html           # مقر الشركة 3D (Three.js)
├── manifest.webmanifest   # إعدادات PWA (ألوان ورق + أيقونات الجذر)
├── sw.js                  # Service Worker هجين (ignoreSearch + SWR)
├── css/
│   ├── tokens.css         # توكنز الألوان والخطوط والمسافات
│   └── app.css            # هيكل ومكوّنات الواجهة المتجاوبة
├── js/
│   ├── core.js            # البيانات، توقيت القاهرة، شبكة، راوتر، safeUrl
│   ├── ui.js              # الهيكل، التوست، الشيت (focus trap)، شيت المهمة
│   └── app.js             # شاشات اللوحة الـ5 والأحداث والتحديث التلقائي
├── scripts/
│   ├── common.py          # وحدة مشتركة (توقيت القاهرة، Supabase، JSON ذري، YouTube)
│   ├── sync.py            # مزامنة يوتيوب + youtube_kinds + محتوى اليوم
│   ├── metrics.py         # أرقام يوتيوب بدون تكرار صفوف
│   ├── agents-feed.py     # بناء agents_feed.json
│   ├── hr-github.py       # مسح GitHub (كل 6 ساعات باستخدام GH_TOKEN لو متاح)
│   ├── ensure_tasks.py    # ربط بنود اليوم بالمهام
│   ├── refresh_matrix.py  # تحديث accounts/tasks في matrix.json من Supabase
│   ├── production.py      # بناء قسم الإنتاج اليومي
│   ├── chain.py           # بناء chain.json
│   ├── apply-flow-readings.py
│   ├── deliver.py         # فهرسة تسليمات Supabase Storage بدون حفظ MP4 في git
│   ├── task_status.py
│   ├── views.py
│   ├── wird.py
│   ├── check-data-json.py
│   ├── smoke_test.py      # اختبارات سلامة قبل الـpipeline
│   ├── pipeline.sh        # دورة التشغيل الكاملة
│   └── guard-data.sh      # حارس يمنع حذف أو إتلاف ملفات الداتا
├── agents/                # تعريفات أدوار الوكلاء + runner.sh + media/arabic_text.py
├── vendor/                # three.module.min.js + addons/OrbitControls.js فقط
├── fonts/ + fonts.css     # الخطوط المحلية
├── deliveries/index.json  # فهرس التسليمات (الفيديوهات على Supabase Storage)
└── *.json                 # ملفات البيانات الحية
```

## التشغيل والفحص

```bash
# فحص سلامة الكود والـJSON والروابط والـmanifest
python3 scripts/smoke_test.py

# فحص صيغة السكربتات
python3 -m py_compile scripts/*.py agents/media/*.py
bash -n scripts/*.sh agents/runner.sh

# معاينة محلية
python3 -m http.server 8080
```

## ملاحظات أمنية وتشغيلية

1. **مفتاح `anon` ظاهر في `js/core.js`** — طبيعي لمشروع Supabase خاص، ولكن **قرار 17 ديسمبر 2026** بإلغاء شاشة الدخول يعني إن أي شخص يملك اللينك يمكنه الكتابة عبر السياسات المفتوحة. لو الرابط سيُشارك مع أحد، يجب إعادة تفعيل Auth + `allowed_writers` أولًا.
2. **متغير البيئة الموحّد:** كل سكربتات Python تقرأ `SUPABASE_SERVICE_KEY` (مع دعم احتياطي لـ`SUPABASE_SERVICE_ROLE` و`/tmp/.secrets/sb_keys.json`).
3. **دوال RPC:** موثّقة في `docs/SUPABASE-RPC.md`. لاحظ أن تعليق `scripts/refresh_matrix.py` يوضح ضرورة تعديل `rpc/stc` في Supabase لاستخدام `done_at = excluded.done_at` بدل `coalesce`.
4. **مفاتيح API القديمة في Supabase:** راجع تدويرها قبل تاريخ الانتهاء في 2027.
5. **فحص «الفيديو متاح ولا لأ» من السيرفر مش موثوق — متبنيش عليه.**
   - `curl` على `https://www.youtube.com/watch?v=ID` بيرجع صفحة فيها `UNPLAYABLE` / «Video unavailable» **حتى للفيديوهات المنشورة فعلًا** (اتأكدنا بمقارنة أربع فيديوهات معروفة، منهم فيديو عليه مشاهدات).
   - نفس الحكاية في متصفح حقيقي من بيئة السيرفر: يوتيوب بيحجب الجلسة ويعرض «This content isn't available».
   - `oembed` بيفضل بيرجع عنوان الفيديو حتى لو الصفحة نفسها مش متاحة للعامة، والخلاصة (RSS) بتفضل تشاور عليه لحد ما يختفي منها.
   - **القاعدة العملية:** قبل تسجيل «تم» طابق الـID حرف بحرف مع خلاصة القناة الرسمية (`0` مش `O`، `1` مش `l`)، واعتبر `oembed` تأكيد للعنوان مش دليل نشر. القرار النهائي في أي شك: اسأل main قبل ما تغيّر حالة خانة.
6. **جدول `read_requests` — طلبات القراءة من الزوار.**
   - الغرض: زرار «اطلب قراءة جديدة» في صفحة الأرصدة. الزائر (anon) **بس بيضيف صف**، مفيش أي كتابة تانية مفتوحة على الجداول.
   - الأعمدة: `id` (uuid)، `kind` (text، افتراضي `flow_read`)، `at` (timestamptz = وقت الطلب)، `handled_at` (timestamptz، null = لسه ما اتنفذش).
   - الصلاحيات: RLS مفعّل، `grant insert` للـanon، وسياسة `anon insert only` (INSERT فقط، `with check (true)`). مفيش select/update/delete للزائر.
   - **اللي بيقرا الطلبات:** قارئ الأرصدة يقرا `where handled_at is null` بالـ`service_role`، يعمل القراءة، وبعدها يكتب `handled_at` — وإلا الطابور بيتملي صفوف مكررة.
   - اتقفل في 2 يناير 2027 من المتصفح السحابي (SQL Editor) بعد ما الزرار كان بيرجع خطأ.
7. **شات «كلّم بقلاوة» — `dash_messages` + `dash_replies`.**
   - `dash_messages`: `id` (uuid، العميل هو اللي بيولّده)، `at`، `body`، `page`، `context` (jsonb: الصفحة + ملخص الأرصدة)، `handled_at` (null = لسه ما وصلش للوكيل).
   - `dash_replies`: `id`، `message_id` (fk → `dash_messages`)، `at`، `body`.
   - الصلاحيات: anon **insert بس** على `dash_messages`، وanon **select** على `dash_replies` (محمد مش بيعمل login). الكتابة في `dash_replies` بالـ`service_role` من `scripts/dash_inbox.py`.
   - الشيت في المتصفح بيسجّل الرسالة في `localStorage` (`cd_chat_v1`)، ولو الشبكة وقعت بتفضل في الطابور وتتبعت لوحدها، وبيعمل polling كل ١٥ ثانية على ردود الرسايل دي.
   - **دورة الوكيل:** wake كل ٥ دقايق → `python3 scripts/dash_inbox.py --emit` (بيطلع JSON بمسارات ملفات الرسايل) → تتبعت لـmain بالـ`agent_message` → `--mark ID` بعد الإرسال. رد main على رسالة معينة بيتكتب بـ`--reply ID --body-file`.
