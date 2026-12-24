# دوال RPC في Supabase — مرجع

الدوال دي **معرّفة جوه مشروع Supabase** (`vfxuclytapxjgxgbnprp`) مش في الريبو.
لو المشروع اتعاد بناؤه من الريبو، الصفحات اللي بتستخدمها هتكسر. الملف ده بيسجّل
العقد (params + اللي بيعمله) عشان إعادة الإنشاء تبقى ممكنة.

## 1) `stc` — كتابة خلية مهمة (task cell)

**المستخدم:** `js/core.js` → `saveCell()` (زرار «تم / مجدول / واقف» في شيت المهمة).

**الاستدعاء:** `POST /rest/v1/rpc/stc` بالـJSON:

| param | معناه |
| --- | --- |
| `p` | مفتاح الخلية `"<task_id>@<day>"` |
| `q` | `task_id` |
| `d` | اليوم `YYYY-MM-DD` (بتوقيت القاهرة) |
| `s` | الحالة: `done` / `scheduled` / `blocked` / `failed` / `pending` / `canceled` |
| `l` | `scheduled_label` (نص الوقت المعروض) أو null |
| `u` | لينك النشر أو null |
| `b` | سبب التعطّل أو null |
| `t` | `done_at` (ISO) لما الحالة `done`، وإلا null |

**المتوقع:** upsert على `task_cells` بمفتاح `id = p` (on conflict merge)، وتحديث `updated_at`.

**ليه دالة مش كتابة مباشرة:** الجدول مقفول للكتابة من المتصفح (RLS) — الكتابة بتعدّي من الدالة بس.

سكيتش إعادة الإنشاء:

```sql
create or replace function public.stc(p text, q text, d date, s text, l text, u text, b text, t timestamptz)
returns void language plpgsql security definer as $$
begin
  insert into public.task_cells (id, task_id, day, status, scheduled_label, url, blocker, done_at, updated_at)
  values (p, q, d, s, l, u, b, t, now())
  on conflict (id) do update set
    status = excluded.status, scheduled_label = excluded.scheduled_label, url = excluded.url,
    blocker = excluded.blocker, done_at = excluded.done_at, updated_at = now();
end $$;
```

## 2) `request_points` — طلب صرف نقاط

**المستخدم:** `js/v3-shell.js` (زرار «استغل النقاط» في صفحة الأرصدة).

**الاستدعاء:** `POST /rest/v1/rpc/request_points` بـ`{ a: <اسم الحساب>, n: <عدد النقاط> }`.

**المتوقع:** يسجّل طلب صرف (`status: requested`) ويحتفظ بيه مقروء للصفحة
(`app_settings` أو جدول طلبات)، من غير ما يخصم من الرصيد قبل الموافقة.

## 3) `hire_agent` — غير مستخدمة حاليًا

مفيش استدعاء ليها في الكود الحالي. التعيين في `js/company-ui.js` بيكتب مباشرة
على `hires.status` + `hired_at` + `app_settings.assignments`. سايبينها هنا
للتوثيق بس؛ لو اتشالت من المشروع مش هتأثر على الصفحات.

## التحقق

```bash
curl -s -X POST "https://vfxuclytapxjgxgbnprp.supabase.co/rest/v1/rpc/stc" \
  -H "apikey: $ANON" -H "Content-Type: application/json" \
  -d '{"p":"x@2026-01-01","q":"x","d":"2026-01-01","s":"pending","l":null,"u":null,"b":null,"t":null}'
```
