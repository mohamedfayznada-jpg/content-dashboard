# content-dashboard

لوحة مهام الشركة + «مقر الشركة» ثلاثي الأبعاد (`company.html`).

- اللايف: https://mohamedfayznada-jpg.github.io/content-dashboard/company.html
- التجارب على `preview-company.html` — اللايف ما بيتغيّرش غير بعد ما التجربة تخلص.
- البيانات من Supabase الحقيقي (`vfxuclytapxjgxgbnprp`). لو مفيش صف، الواجهة بتكتب «مفيش بيانات» — مفيش أرقام مكتوبة بالإيد.

## الدخول (Supabase Auth)

- الدخول بالإيميل والباسورد على `/auth/v1/token?grant_type=password`، والجلسة محفوظة في `localStorage` تحت `cd_auth_v1` (توكن + refresh + `expires_at`) وبتتجدد لوحدها.
- القراءة شغالة بـanon. **الكتابة محتاجة تسجيل دخول**: `sbPatch` / `sbSetSetting` بيبعتوا `Authorization: Bearer <access_token>`، ولو مفيش جلسة بيرجعوا للـanon (وساعتها قاعدة البيانات بترفض الكتابة).
- رسائل الخطأ بالعربي (باسورد غلط · إيميل مش متأكد · محاولات كتير · الشبكة قاطعة).

## سياسات RLS (الحالة الحالية)

كل جداول `public` عليها RLS مفعّل. النمط:

- `read_anon_<table>` — `SELECT` لـ`anon, authenticated` بـ`using (true)`.
- `write_auth_<table>` — `ALL` لـ`authenticated` بـ`using (true) with check (true)`.

استثناءات مقصودة:

- `flow_balances` و`daily_reports`: مفيش `SELECT` للـanon خالص — `write_auth_*` بس.
- `flow_public` **VIEW** بيقرا `flow_balances` بصلاحيات مالكه (`postgres`)، فبيشتغل من غير أي grant على الجدول. عشان كده `anon` يقدر يقرا `alias` و`balance` من الـview، لكن `select` مباشر على `flow_balances` بيرجع 400. لو حد حب يضيف `security_invoker` للـview، القراءة هتقع — سيبها زي ما هي.

### TODO أمني مكتوب بالقصد

1. **`authenticated using (true)` مؤقتة.** معناها أي حساب مسجّل يقدر يكتب في كل حاجة. لازم تتحول لـ`auth.uid()` (عمود مالك للصفوف، أو جدول `members`) **أول ما يبقى فيه أكتر من مستخدم واحد** للوحة. دلوقتي فيه مستخدم واحد بس (محمد).
2. **مسح مستخدم Auth مش بيلغي التوكن اللي اتصدر قبل كده.** الـJWT بيفضل صالح لحد ما ينتهي (ساعة افتراضيًا). اللي بيقفل الباب فعلًا هو الخروج من الواجهة (`sbSignOut` بيمسح الجلسة) + مدة التوكن. متعتمدش على مسح المستخدم كإلغاء فوري.
3. الـanon key موجود جوه `company.html` — طبيعي (public key)، وكل الحماية جاية من الـRLS مش من سرية المفتاح.
4. في `README` بتاع Supabase: مفاتيح الـAPI القديمة (JWT secret / anon / service_role) ليها تاريخ انتهاء في **2027** — لازم تدوير المفاتيح قبل التاريخ ده.

## نشر

`node deploy.mjs <local-file> <remote-path> "message"` — بيمشي على GitHub Contents API. `git push` مرفوض بقواعد الريبو. بعد الـdeploy، GitHub Pages بياخد حوالي 100 ثانية لحد ما يخدم الملف الجديد، فاتأكد بـ`?c=<random>` + `grep` على علامة في الملف.

## ملفات مش بتتعدل من هنا

`matrix.json` و`index.html` وجدول `app_settings` بتاع وكيل تاني — بنبلّغ عن أي تعارض، مش بنعدّل.

## رجوع قرار محمد (١٧ ديسمبر ٢٠٢٦)

**شاشة الدخول والكتابة بحساب اتحادلت بالكامل بقرار محمد** — المشروع خاص بيه واللينك مش هيتشارك مع حد، فمش عايز باسورد ولا شاشة دخول. الكتابة رجعت بالـanon key زي الأصل، وسياسات الكتابة رجعت للـ`anon_all_*` (الـrollback اللي في `rls_proposal.sql`).

**النتيجة اللي لازم تفضل في الدماغ:** الـanon key ظاهر في مصدر الصفحة لأي حد يفتح اللينك، وأي حد معاه اللينك يقدر يكتب. **لو اللينك اتشارك يومًا مع حد، لازم نقفلها تاني** (auth + `allowed_writers`) قبل ما نشاركه.
