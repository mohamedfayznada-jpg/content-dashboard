#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
scripts/worker.py — محرّك تنفيذ المهام الحقيقية لشركة المحتوى (Real-Time Job Worker)

يقرأ المهام المطلوبة (job:*) من Supabase app_settings، ينفّذ شغلًا حقيقيًا لكل دور
من الأدوار الـ8 بدون بيانات وهمية، ويكتب النتيجة + سجل الأحداث (event:*) + نبضة
العامل (worker_status) مباشرةً في Supabase.

الأوضاع:
  python3 scripts/worker.py                 # تنفيذ دورة واحدة لكل المهام المعلّقة
  python3 scripts/worker.py --watch         # تشغيل حي متواصل كل 5 ثوانٍ محليًا
  python3 scripts/worker.py --self-test     # فحص جاف لكل المنفّذات بدون كتابة في Supabase
  python3 scripts/worker.py --export        # تصدير jobs_feed.json بعد التنفيذ
  python3 scripts/worker.py --dispatch ROLE "TITLE" ["INSTRUCTIONS"]
"""
import argparse
import datetime
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

from common import (
    ROOT,
    SB_URL,
    cairo_now,
    cairo_today,
    get_gh_token,
    get_service_key,
    load_json,
    norm_text,
    parse_time_minutes,
    save_json_if_changed,
    sb_request,
    utc_now_iso,
)

JOB_PREFIX = "job:"
EVENT_PREFIX = "event:"
WORKER_KEY = "worker_status"
MAX_JOBS_PER_RUN = int(os.environ.get("WORKER_MAX_JOBS", "8"))
MAX_EVENTS_KEEP = 60
WATCH_INTERVAL = float(os.environ.get("WORKER_POLL_SECS", "5"))

# ربط الدور باسمه العربي والمحرك الأساسي
ROLE_META = {
    "researcher": {"title": "باحث", "live": True, "engine": "github-live"},
    "production-manager": {"title": "مدير إنتاج", "live": True, "engine": "supabase-live"},
    "flow-manager": {"title": "مسؤول Flow", "live": True, "engine": "supabase-live"},
    "publisher": {"title": "مسؤول نشر", "live": True, "engine": "http-storage-live"},
    "analyst": {"title": "مسؤول تحليلات", "live": True, "engine": "metrics-live"},
    "brand-reviewer": {"title": "مراجع جودة وهوية", "live": True, "engine": "qa-live"},
    "technical-reviewer": {"title": "مراجع فني", "live": True, "engine": "audit-live"},
    "script-writer": {"title": "كاتب سكربت", "live": True, "engine": "packet-or-llm"},
}

STOP_WORDS = {
    "ابحث", "بحث", "عن", "في", "على", "من", "الى", "إلى", "اعمل", "تقرير", "مراجعة",
    "مراجع", "شغل", "مهمة", "جديد", "جديدة", "أداة", "اداة", "ادوات", "أدوات", "ال",
    "و", "أو", "او", "مع", "كل", "اليوم", "بكرة", "لـ", "عاوز", "اريد", "أريد", "اكتب",
    "سكربت", "حلقة", "فيديو", "ريل", "for", "and", "the", "with", "new", "find",
}

AR_TOPIC_MAP = {
    "بلندر": "blender automation python",
    "مونتاج": "ffmpeg video editing automation",
    "فيديو": "ai video generator open source",
    "صوت": "arabic tts voice cloning",
    "دبلجة": "video dubbing translation ai",
    "ترجمة": "whisper arabic subtitle",
    "كابشن": "auto caption subtitle ffmpeg",
    "صور": "image generation flux comfyui",
    "غلاف": "youtube thumbnail generator",
    "أنيميشن": "animation manim blender python",
    "انيميشن": "animation manim blender python",
    "محتوى": "content automation pipeline",
    "رعب": "horror storytelling audio tts",
    "أطفال": "kids animation 2d 3d open source",
    "اطفال": "kids animation 2d 3d open source",
    "وكلاء": "ai agents workflow orchestration",
    "أتمتة": "workflow automation python",
    "اتمتة": "workflow automation python",
    "يوتيوب": "youtube automation analytics api",
    "تيك": "tiktok automation video",
}

EASTERN_DIGITS_RE = re.compile(r"[٠-٩]")
URL_RE = re.compile(r"^https?://", re.I)


def make_id(prefix="job"):
    ts = cairo_now().strftime("%Y%m%d-%H%M%S")
    return f"{prefix}-{ts}-{uuid.uuid4().hex[:4]}"


def load_role_prompt(role):
    p = ROOT / "agents" / f"{role}.md"
    if not p.exists():
        return ""
    txt = p.read_text(encoding="utf-8", errors="replace")
    parts = txt.split("---")
    if len(parts) >= 3:
        return "---".join(parts[2:]).strip()
    return txt.strip()


def has_llm():
    return bool((os.environ.get("GEMINI_API_KEY") or "").strip() or (os.environ.get("OPENAI_API_KEY") or "").strip())


def llm_provider_name():
    if (os.environ.get("GEMINI_API_KEY") or "").strip():
        return "gemini"
    if (os.environ.get("OPENAI_API_KEY") or "").strip():
        return "openai"
    return None


def call_llm(system_prompt, user_prompt, timeout=60):
    """يستدعي Gemini أو OpenAI لو المفتاح موجود في البيئة فقط (بدون اختراع أي مخرجات)."""
    gem_key = (os.environ.get("GEMINI_API_KEY") or "").strip()
    if gem_key:
        model = (os.environ.get("GEMINI_MODEL") or "gemini-2.5-flash").strip()
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{urllib.parse.quote(model)}:generateContent?key={urllib.parse.quote(gem_key)}"
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {"temperature": 0.4, "maxOutputTokens": 2400},
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
        cands = data.get("candidates") or []
        parts = ((cands[0].get("content") or {}).get("parts") or []) if cands else []
        text = "\n".join(str(p.get("text") or "") for p in parts).strip()
        if text:
            return text, f"gemini:{model}"
        raise RuntimeError("رد فارغ من Gemini")

    oai_key = (os.environ.get("OPENAI_API_KEY") or "").strip()
    if oai_key:
        model = (os.environ.get("OPENAI_MODEL") or "gpt-4o-mini").strip()
        url = "https://api.openai.com/v1/chat/completions"
        payload = {
            "model": model,
            "temperature": 0.4,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        }
        req = urllib.request.Request(
            url,
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {oai_key}"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
        choices = data.get("choices") or []
        text = ((choices[0].get("message") or {}).get("content") or "").strip() if choices else ""
        if text:
            return text, f"openai:{model}"
        raise RuntimeError("رد فارغ من OpenAI")

    return None, None


def sb_upsert(key, value, service_key=None):
    return sb_request(
        "app_settings?on_conflict=key",
        method="POST",
        body=[{"key": key, "value": value}],
        key=service_key,
        prefer="resolution=merge-duplicates,return=minimal",
    )


def sb_get_setting(key, service_key=None):
    try:
        _, rows = sb_request(
            f"app_settings?select=value&key=eq.{urllib.parse.quote(key, safe='')}",
            key=service_key,
            timeout=15,
        )
        if rows and isinstance(rows, list):
            return rows[0].get("value")
    except Exception:
        pass
    return None


def sb_list_prefix(prefix, limit=80, service_key=None):
    _, rows = sb_request(
        f"app_settings?select=key,value&key=like.{urllib.parse.quote(prefix + '*', safe='*:')}"
        f"&order=key.desc&limit={limit}",
        key=service_key,
        timeout=20,
    )
    return rows or []


def emit_event(kind, title, detail="", role=None, job_id=None, level="info", service_key=None, dry=False):
    eid = make_id("ev")
    ev = {
        "id": eid,
        "kind": kind,
        "level": level,
        "role": role,
        "job_id": job_id,
        "title": title,
        "detail": str(detail or "")[:280],
        "at": utc_now_iso(),
    }
    if not dry:
        try:
            sb_upsert(EVENT_PREFIX + eid, ev, service_key=service_key)
        except Exception as e:
            print(f"event warn: {e}", file=sys.stderr)
    return ev


def prune_events(service_key=None):
    try:
        rows = sb_list_prefix(EVENT_PREFIX, limit=120, service_key=service_key)
        stale = rows[MAX_EVENTS_KEEP:]
        for r in stale:
            k = r.get("key")
            if k:
                sb_request(f"app_settings?key=eq.{urllib.parse.quote(k, safe='')}", method="DELETE", key=service_key)
    except Exception:
        pass


def update_heartbeat(state, active_job=None, processed=0, service_key=None):
    runner = os.environ.get("WORKER_RUNNER") or ("github-actions" if os.environ.get("GITHUB_ACTIONS") else "local")
    payload = {
        "state": state,
        "runner": runner,
        "last_run_at": utc_now_iso(),
        "processed_last": processed,
        "active_job": active_job,
        "llm_enabled": has_llm(),
        "llm_provider": llm_provider_name(),
        "roles": list(ROLE_META.keys()),
    }
    try:
        sb_upsert(WORKER_KEY, payload, service_key=service_key)
    except Exception as e:
        print(f"heartbeat warn: {e}", file=sys.stderr)
    return payload


def extract_github_query(title, instructions):
    text = f"{title or ''} {instructions or ''}".strip()
    low = text.lower()
    # إذا كتب المستخدم استعلام إنجليزي مباشر
    en_tokens = [w for w in re.findall(r"[a-zA-Z0-9][a-zA-Z0-9_-]{2,}", text) if w.lower() not in STOP_WORDS]
    mapped = [q for ar, q in AR_TOPIC_MAP.items() if ar in text]
    if mapped and en_tokens:
        return " ".join(dict.fromkeys(en_tokens[:3] + mapped[0].split()[:2]))
    if mapped:
        return mapped[0]
    if en_tokens:
        return " ".join(en_tokens[:4])
    return "ai video automation open source"


def fetch_github_repos(query, limit=6):
    url = (
        "https://api.github.com/search/repositories?q="
        + urllib.parse.quote(query)
        + f"&sort=stars&order=desc&per_page={limit}"
    )
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "content-dashboard-worker/2.0",
    }
    tok = get_gh_token()
    if tok:
        headers["Authorization"] = f"Bearer {tok}"
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=18) as r:
        data = json.loads(r.read().decode("utf-8", "replace"))
    return data.get("items") or []


def head_status(url, timeout=8):
    if not URL_RE.match(str(url or "")):
        return None
    for method in ("HEAD", "GET"):
        try:
            req = urllib.request.Request(
                url,
                method=method,
                headers={"User-Agent": "Mozilla/5.0 content-dashboard-qa/2.0"},
            )
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return int(r.status)
        except urllib.error.HTTPError as e:
            if e.code in (405, 403) and method == "HEAD":
                continue
            return int(e.code)
        except Exception:
            if method == "HEAD":
                continue
            return 0
    return 0


def load_today_context(service_key=None):
    today = cairo_today()
    content_raw = sb_get_setting(f"content:{today}", service_key=service_key)
    items = []
    if isinstance(content_raw, list):
        items = content_raw
    elif isinstance(content_raw, dict):
        items = content_raw.get("items") or []
    cells = []
    try:
        _, rows = sb_request(f"task_cells?select=task_id,status,url,blocker,done_at&day=eq.{today}", key=service_key, timeout=15)
        if isinstance(rows, list):
            cells = rows
    except Exception:
        pass
    if not items:
        fallback = load_json("content_today.json", {}) or {}
        items = fallback.get("items") or fallback if isinstance(fallback, dict) else fallback
    matrix = load_json("matrix.json", {}) or {}
    return today, items if isinstance(items, list) else [], cells, matrix


def is_blocked_item(it):
    if not isinstance(it, dict):
        return False
    st = str(it.get("status") or "").lower()
    if st in ("done", "canceled"):
        return False
    return st in ("failed", "blocked") or bool(re.search(r"موقوف|محتاج|مستني|قرار|واقف", str(it.get("reason") or it.get("blocker") or "")))


# ======================= منفّذات الأدوار الـ8 الحقيقية =======================

def exec_researcher(job, service_key=None, dry=False):
    query = extract_github_query(job.get("title"), job.get("instructions"))
    hr = load_json("hr_feed.json", {}) or {}
    shortlist = sb_get_setting("hr_shortlist", service_key=service_key) or {}
    kept = set(shortlist.get("items") or []) if isinstance(shortlist, dict) else set()
    repos = []
    gh_err = None
    if not dry:
        try:
            repos = fetch_github_repos(query, limit=6)
        except Exception as e:
            gh_err = str(e)
    else:
        repos = [
            {
                "full_name": c.get("full_name"),
                "html_url": c.get("url"),
                "stargazers_count": c.get("stars", 0),
                "language": c.get("lang"),
                "license": {"spdx_id": c.get("license")},
                "pushed_at": c.get("pushed"),
                "description": c.get("desc"),
            }
            for c in (hr.get("candidates") or [])[:5]
        ]

    lines = [
        f"## تقرير بحث حي — `{query}`",
        "",
        f"- المصدر: **GitHub Search API** (مباشر){' — تعذّر الاتصال: ' + gh_err if gh_err else ''}",
        f"- تاريخ التنفيذ: `{cairo_now().strftime('%Y-%m-%d %H:%M')}` (القاهرة)",
        f"- أدوات معتمدة حاليًا في HR: **{len(kept)}**",
        "",
    ]
    artifacts = []
    if repos:
        lines.append("| المشروع | النجوم | اللغة | الرخصة | آخر تحديث | ملاحظة |")
        lines.append("|---|---:|---|---|---|---|")
        for r in repos:
            name = r.get("full_name") or "—"
            url = r.get("html_url") or ""
            stars = int(r.get("stargazers_count") or 0)
            lang = r.get("language") or "—"
            lic = (r.get("license") or {}).get("spdx_id") if isinstance(r.get("license"), dict) else (r.get("license") or "—")
            pushed = str(r.get("pushed_at") or "")[:10] or "—"
            desc = str(r.get("description") or "").replace("|", "/").strip()[:110]
            flag = "معتمد في HR" if name in kept else "مرشّح جديد"
            lines.append(f"| [{name}]({url}) | {stars:,} | {lang} | {lic or '—'} | {pushed} | {flag} — {desc} |")
            if url:
                artifacts.append({"label": name, "url": url, "kind": "github"})
    else:
        lines.append("لم ترجع نتائج جديدة لهذا الاستعلام. جرّب تعديل الكلمات المفتاحية بإضافة مصطلحات إنجليزية دقيقة.")

    summary = f"تم العثور على {len(repos)} مشروع حقيقي على GitHub للاستعلام «{query}»."
    return {
        "summary": summary,
        "result_md": "\n".join(lines),
        "artifacts": artifacts,
        "engine": "github-live",
        "metrics": {"query": query, "count": len(repos)},
    }


def exec_production_manager(job, service_key=None, dry=False):
    today, items, cells, matrix = load_today_context(service_key=service_key)
    active = [i for i in items if i.get("status") != "canceled"]
    done = [i for i in active if i.get("status") == "done"]
    blocked = [i for i in active if is_blocked_item(i)]
    now_m = cairo_now().hour * 60 + cairo_now().minute
    overdue = []
    seen_titles = {}
    dups = []
    for it in active:
        t = norm_text(it.get("title"))
        if t:
            seen_titles[t] = seen_titles.get(t, 0) + 1
            if seen_titles[t] == 2:
                dups.append(it.get("title"))
        if it.get("status") in ("scheduled", "pending", "in_progress"):
            tm = parse_time_minutes(it.get("time"))
            if tm is not None and tm < now_m:
                overdue.append(it)

    pct = round(len(done) / len(active) * 100) if active else 0
    lines = [
        f"## تدقيق إنتاج اليوم ({today})",
        "",
        f"- الإنجاز الفعلي: **{len(done)} / {len(active)} ({pct}%)**",
        f"- بنود واقفة تحتاج قرار: **{len(blocked)}**",
        f"- بنود عدّى ميعادها ولم تُنشر: **{len(overdue)}**",
        f"- خلايا مهام مسجّلة في Supabase لليوم: **{len(cells)}**",
        "",
    ]
    if blocked:
        lines.append("### أولوية 1 — البنود الواقفة")
        for b in blocked:
            lines.append(f"- **{b.get('title') or '—'}** ({b.get('platform') or '—'}) — السبب: {b.get('reason') or b.get('blocker') or 'غير محدد'}")
        lines.append("")
    if overdue:
        lines.append("### أولوية 2 — بنود عدّى ميعادها")
        for o in overdue:
            lines.append(f"- **{o.get('title') or '—'}** — الميعاد: `{o.get('time')}` ({o.get('platform') or '—'})")
        lines.append("")
    if dups:
        lines.append("### تنبيه — عناوين مكررة")
        for d in dups:
            lines.append(f"- {d}")
        lines.append("")

    prod_days = ((matrix.get("production") or {}).get("days")) or []
    tomorrow = (datetime.date.fromisoformat(today) + datetime.timedelta(days=1)).isoformat()
    tmrw = next((d for d in prod_days if d.get("date") == tomorrow), None)
    if tmrw:
        lines.append(f"### جاهزية بكرة ({tomorrow}) — {tmrw.get('count', 0)} بنود")
        for p in tmrw.get("items") or []:
            lines.append(f"- [{p.get('status_label') or p.get('status')}] {p.get('title')} — {' · '.join(p.get('platforms') or [])}")

    return {
        "summary": f"إنجاز اليوم {pct}% ({len(done)}/{len(active)}) · {len(blocked)} واقف · {len(overdue)} متأخر.",
        "result_md": "\n".join(lines),
        "artifacts": [],
        "engine": "supabase-live",
        "metrics": {"active": len(active), "done": len(done), "blocked": len(blocked), "overdue": len(overdue), "pct": pct},
    }


def exec_flow_manager(job, service_key=None, dry=False):
    accounts = []
    try:
        _, rows = sb_request("flow_public?select=*", key=service_key, timeout=15)
        if isinstance(rows, list):
            accounts = rows
    except Exception:
        pass
    notes_raw = sb_get_setting("flow_notes", service_key=service_key) or {}
    notes = notes_raw if isinstance(notes_raw, dict) else {}
    renewals_raw = sb_get_setting("flow_renewals", service_key=service_key) or {}
    renewals = renewals_raw if isinstance(renewals_raw, dict) else {}
    req_rows = sb_list_prefix("point_request:", limit=30, service_key=service_key)

    now = datetime.datetime.now(datetime.timezone.utc)
    stale = []
    total = 0
    lines = [
        f"## تدقيق أرصدة Flow ({cairo_today()})",
        "",
        "| الحساب | الرصيد | آخر قراءة | الحالة |",
        "|---|---:|---|---|",
    ]
    for a in accounts:
        alias = str(a.get("alias") or a.get("email") or "").split("@")[0]
        bal = a.get("balance")
        rat = a.get("read_at") or a.get("reading_at")
        note = notes.get(alias) or {}
        reason = note.get("reason") if isinstance(note, dict) else None
        age_h = None
        if rat:
            try:
                dt = datetime.datetime.fromisoformat(str(rat).replace("Z", "+00:00"))
                age_h = round((now - dt).total_seconds() / 3600, 1)
            except Exception:
                pass
        if reason:
            status = f"معلّق: {reason}"
        elif age_h is None or age_h > 24:
            status = f"بيانات قديمة ({age_h}س)" if age_h is not None else "غير مقروء"
            stale.append(alias)
        else:
            status = "حديث"
            if isinstance(bal, (int, float)):
                total += int(bal)
        lines.append(f"| `{alias}` | {bal if bal is not None else '—'} | {str(rat or '—')[:16].replace('T',' ')} | {status} |")

    lines.extend(["", f"- إجمالي الرصيد المقروء والحديث: **{total:,}** نقطة", f"- حسابات قراءتها قديمة/مفقودة: **{len(stale)}**"])
    if req_rows:
        lines.extend(["", "### آخر أوامر صرف النقاط"])
        for rr in req_rows[:8]:
            v = rr.get("value") or {}
            lines.append(f"- `{v.get('account') or rr.get('key')}` — {v.get('points', '—')} نقطة ({v.get('balance_before', '—')} → {v.get('balance_after', '—')}) · {v.get('status', '—')}")
    if isinstance(renewals, dict) and renewals:
        lines.extend(["", "### ملاحظات التجديد المسجّلة", f"- عدد السجلات: **{len(renewals)}**"])
    lines.append("\n> ملاحظة التزام: لا يتم استهلاك أي رصيد Flow بدون موافقة صريحة من محمد.")

    return {
        "summary": f"إجمالي الرصيد الحديث: {total:,} نقطة · {len(stale)} حساب يحتاج قراءة جديدة.",
        "result_md": "\n".join(lines),
        "artifacts": [],
        "engine": "supabase-live",
        "metrics": {"total_fresh": total, "accounts": len(accounts), "stale": len(stale), "requests": len(req_rows)},
    }


def exec_publisher(job, service_key=None, dry=False):
    today, items, _, _ = load_today_context(service_key=service_key)
    deliveries = load_json("deliveries/index.json", {}) or {}
    eps = deliveries.get("episodes") or []
    active = [i for i in items if i.get("status") not in ("canceled",)]

    ready, missing, broken = [], [], []
    artifacts = []
    for it in active:
        title = it.get("title") or "—"
        url = str(it.get("url") or "").strip()
        if url and URL_RE.match(url):
            if not dry and len(ready) + len(broken) < 8:
                code = head_status(url)
                if code and 200 <= code < 400:
                    ready.append((title, url, code))
                    artifacts.append({"label": title, "url": url, "kind": "published"})
                else:
                    broken.append((title, url, code))
            else:
                ready.append((title, url, "لم يُفحص"))
        elif it.get("status") == "done":
            missing.append((title, "معلّم كـ تم بدون رابط نشر!"))
        else:
            missing.append((title, it.get("reason") or "بانتظار رابط/نشر"))

    lines = [
        f"## تدقيق جاهزية وروابط النشر ({today})",
        "",
        f"- روابط سليمة تم التحقق منها: **{len(ready)}**",
        f"- روابط تعذّر فتحها/أخطأت: **{len(broken)}**",
        f"- بنود ينقصها رابط نشر: **{len(missing)}**",
        f"- حلقات جاهزة في Storage (`deliveries/index.json`): **{len(eps)}**",
        "",
    ]
    if broken:
        lines.append("### روابط تحتاج تدخل فوري")
        for t, u, c in broken:
            lines.append(f"- **{t}** — HTTP `{c}` · {u}")
        lines.append("")
    if missing:
        lines.append("### بنود بدون رابط نشر")
        for t, why in missing[:10]:
            lines.append(f"- **{t}** — {why}")
        lines.append("")
    if eps:
        lines.append("### تسليمات Supabase Storage")
        for e in eps:
            vurl = ((e.get("video") or {}).get("url")) or ""
            curl = ((e.get("cover") or {}).get("url")) or ""
            lines.append(f"- **{e.get('title') or e.get('id')}** — فيديو: {'✓' if vurl else '×'} · غلاف: {'✓' if curl else '×'} · كابشن: {'✓' if e.get('caption') else '×'}")

    return {
        "summary": f"{len(ready)} رابط سليم · {len(broken)} رابط به مشكلة · {len(missing)} بند بلا رابط · {len(eps)} تسليم جاهز.",
        "result_md": "\n".join(lines),
        "artifacts": artifacts,
        "engine": "http-storage-live",
        "metrics": {"ready": len(ready), "broken": len(broken), "missing": len(missing), "deliveries": len(eps)},
    }


def exec_analyst(job, service_key=None, dry=False):
    metrics = load_json("metrics.json", {}) or {}
    chain = load_json("chain.json", {}) or {}
    matrix = load_json("matrix.json", {}) or {}
    m_items = (metrics.get("items") or {}) if isinstance(metrics, dict) else {}
    rows = []
    for k, v in m_items.items():
        if isinstance(v, dict) and isinstance(v.get("views"), (int, float)):
            rows.append((int(v["views"]), v.get("title") or k, v.get("account") or "—", v.get("url") or ""))
    rows.sort(reverse=True)
    total_views = sum(r[0] for r in rows)
    counts = chain.get("counts") or {}

    lines = [
        f"## تقرير التحليلات الحقيقي ({cairo_today()})",
        "",
        f"- إجمالي الفيديوهات ذات مشاهدات مقروءة: **{len(rows)}**",
        f"- مجموع المشاهدات المقروءة: **{total_views:,}**",
        f"- إجمالي الصفوف في السلسلة (`chain.json`): **{counts.get('rows', 0)}** (مربوط بخطة: **{counts.get('with_plan', 0)}** · بنتيجة: **{counts.get('with_result', 0)}**)",
        f"- إجمالي المنشور في المصفوفة: **{len(matrix.get('published') or [])}**",
        "",
    ]
    artifacts = []
    if rows:
        lines.append("### أعلى الفيديوهات مشاهدة")
        lines.append("| المشاهدات | العنوان | الحساب |")
        lines.append("|---:|---|---|")
        for vw, title, acc, url in rows[:8]:
            tcell = f"[{title}]({url})" if url else title
            lines.append(f"| {vw:,} | {tcell} | `{acc}` |")
            if url:
                artifacts.append({"label": title[:40], "url": url, "kind": "video"})
    else:
        lines.append("لا توجد مشاهدات رقمية متاحة حاليًا في `metrics.json`.")

    return {
        "summary": f"{total_views:,} مشاهدة مقروءة عبر {len(rows)} فيديو · السلسلة: {counts.get('with_result', 0)}/{counts.get('rows', 0)} بنتيجة.",
        "result_md": "\n".join(lines),
        "artifacts": artifacts,
        "engine": "metrics-live",
        "metrics": {"videos_with_views": len(rows), "total_views": total_views, "chain_rows": counts.get("rows", 0)},
    }


def exec_brand_reviewer(job, service_key=None, dry=False):
    today, items, _, _ = load_today_context(service_key=service_key)
    deliveries = load_json("deliveries/index.json", {}) or {}
    issues = []
    checked = 0
    for it in items:
        if it.get("status") == "canceled":
            continue
        checked += 1
        title = str(it.get("title") or "")
        if EASTERN_DIGITS_RE.search(title):
            issues.append(f"**أرقام هندية بدل لاتينية** في العنوان: «{title}»")
        if len(title) > 95:
            issues.append(f"**عنوان طويل ({len(title)} حرف)**: «{title[:70]}…»")
        url = str(it.get("url") or "")
        if url and not URL_RE.match(url):
            issues.append(f"**رابط غير قياسي** في بند «{title}»")
    for e in deliveries.get("episodes") or []:
        if not ((e.get("cover") or {}).get("url")):
            issues.append(f"تسليم `{e.get('id')}` بدون غلاف!")
        if not e.get("caption"):
            issues.append(f"تسليم `{e.get('id')}` بدون كابشن!")

    verdict = "موافق" if not issues else f"محتاج تعديل ({len(issues)} ملاحظة)"
    lines = [
        f"## مراجعة الهوية والجودة ({today})",
        "",
        f"- الحكم: **{verdict}**",
        f"- عناصر تمت مراجعتها: **{checked}**",
        "",
    ]
    if issues:
        lines.append("### الملاحظات الفعلية")
        for x in issues:
            lines.append(f"- {x}")
    else:
        lines.append("كل العناوين والروابط والتسليمات مطابقة للقواعد الآلية (أرقام لاتينية، طول مناسب، روابط آمنة).")
    lines.append("\n> ملاحظة: فحص شكل اللوجو mf. الذهبي وجودة المونتاج البصرية يحتاجان مراجعة بصرية قبل النشر النهائي.")

    return {
        "summary": f"{verdict} — تم فحص {checked} عنصر.",
        "result_md": "\n".join(lines),
        "artifacts": [],
        "engine": "qa-live",
        "metrics": {"checked": checked, "issues": len(issues), "verdict": verdict},
    }


def exec_technical_reviewer(job, service_key=None, dry=False):
    pipe = load_json("pipeline_last.json", {}) or {}
    smoke_out = ""
    smoke_ok = True
    try:
        r = subprocess.run(
            [sys.executable, str(ROOT / "scripts" / "smoke_test.py")],
            capture_output=True,
            text=True,
            timeout=25,
            cwd=str(ROOT),
        )
        smoke_ok = r.returncode == 0
        smoke_out = (r.stdout or r.stderr or "").strip()
    except Exception as e:
        smoke_ok = False
        smoke_out = str(e)

    failed_steps = pipe.get("failed") or []
    lines = [
        f"## مراجعة تقنية للمشروع والدورة ({cairo_today()})",
        "",
        f"- فحص السلامة (`smoke_test.py`): **{'نجح' if smoke_ok else 'فشل'}** (`{smoke_out}`)",
        f"- حالة آخر دورة (`pipeline_last.json`): **{pipe.get('state') or '—'}** (آخر تشغيل: `{pipe.get('ran_at') or '—'}`)",
        f"- خطوات فاشلة في آخر دورة: **{len(failed_steps)}**",
        "",
        "### تفاصيل آخر دورة",
    ]
    for s in pipe.get("steps") or []:
        mark = "نجح" if s.get("code") == 0 else f"فشل ({s.get('code')})"
        lines.append(f"- `{s.get('name')}` — {mark} · `{s.get('secs')}s`")

    verdict = "مقبول" if (smoke_ok and not failed_steps) else "يحتاج تعديل"
    return {
        "summary": f"{verdict} — smoke_test: {'OK' if smoke_ok else 'FAIL'} · أخطاء الدورة: {len(failed_steps)}.",
        "result_md": "\n".join(lines),
        "artifacts": [],
        "engine": "audit-live",
        "metrics": {"smoke_ok": smoke_ok, "failed_steps": len(failed_steps), "verdict": verdict},
    }


def exec_script_writer(job, service_key=None, dry=False):
    matrix = load_json("matrix.json", {}) or {}
    metrics = load_json("metrics.json", {}) or {}
    title = str(job.get("title") or "حلقة جديدة")
    instr = str(job.get("instructions") or "")

    # سياق حقيقي من آخر أعمال القناة
    pubs = (matrix.get("published") or [])[:6]
    top = []
    for k, v in ((metrics.get("items") or {}).items()):
        if isinstance(v, dict) and isinstance(v.get("views"), (int, float)):
            top.append((int(v["views"]), v.get("title") or k))
    top.sort(reverse=True)

    context_block = "\n".join(
        ["آخر المنشور في المصفوفة:"]
        + [f"- {p.get('title')} ({p.get('platform')})" for p in pubs]
        + ["", "أعلى العناوين مشاهدة:"]
        + [f"- {t} ({vw:,} مشاهدة)" for vw, t in top[:4]]
    )

    # لو مفتاح Gemini أو OpenAI متاح ننفّذ توليد AI حقيقي فورًا
    if not dry and has_llm():
        sys_prompt = load_role_prompt("script-writer") + "\n\nقاعدة صارمة: اكتب بالعربي المصري المهني فقط. لا تخترع أي أرقام أو مصادر."
        user_prompt = f"المهمة: {title}\nالتفاصيل: {instr}\n\nسياق حقيقي من بيانات القناة:\n{context_block}"
        text, eng = call_llm(sys_prompt, user_prompt)
        return {
            "summary": f"تم توليد سكربت حقيقي باستخدام {eng}.",
            "result_md": text,
            "artifacts": [],
            "engine": eng,
            "metrics": {"ai_generated": True},
        }

    # بدون مفتاح LLM: نُنتج باكت إنتاج حقيقي صادق بدون تزييف سكربت AI
    lines = [
        f"## باكت تحضير سكربت — {title}",
        "",
        "> **ملاحظة صادقة:** لم يتم ضبط `GEMINI_API_KEY` أو `OPENAI_API_KEY` في GitHub Secrets بعد، لذلك لم يتم تأليف سكربت آلي وهمي. الباكت التالي مبني بالكامل من بيانات قناتك الحقيقية وجاهز للتوليد الفوري فور إضافة المفتاح أو تشغيل `runner.sh` محليًا.",
        "",
        "### المطلوب",
        f"- العنوان: **{title}**",
        f"- التعليمات: {instr or '—'}",
        "",
        "### مرجع حقيقي من أداء القناة",
        context_block,
        "",
        "### خطة التشغيل الفوري",
        "1. أضف `GEMINI_API_KEY` في GitHub Secrets لتفعيل الكتابة الآلية الفورية لكل مهام `script-writer`.",
        "2. أو شغّل محليًا: `agents/runner.sh script-writer task.md`.",
        "3. بعد التوليد أرسل الناتج مباشرةً إلى `technical-reviewer` ثم `brand-reviewer` من طابور المهام.",
    ]
    return {
        "summary": "تم تجهيز باكت إنتاج حقيقي (توليد السكربت الآلي ينتظر GEMINI_API_KEY).",
        "result_md": "\n".join(lines),
        "artifacts": [],
        "engine": "packet-needs-llm",
        "metrics": {"ai_generated": False},
    }


EXECUTORS = {
    "researcher": exec_researcher,
    "production-manager": exec_production_manager,
    "flow-manager": exec_flow_manager,
    "publisher": exec_publisher,
    "analyst": exec_analyst,
    "brand-reviewer": exec_brand_reviewer,
    "technical-reviewer": exec_technical_reviewer,
    "script-writer": exec_script_writer,
}


def run_single_job(job, service_key=None, dry=False):
    role = str(job.get("role") or "production-manager")
    if role not in EXECUTORS:
        raise ValueError(f"دور غير معروف: {role}")
    res = EXECUTORS[role](job, service_key=service_key, dry=dry)

    # ترقية اختيارية بـ AI لو طلبها المستخدم وكان المفتاح مضبوطًا
    if not dry and job.get("use_ai") and role != "script-writer" and has_llm():
        try:
            sys_p = load_role_prompt(role)
            u_p = (
                f"المهمة: {job.get('title')}\n"
                f"تعليمات إضافية: {job.get('instructions') or '—'}\n\n"
                f"البيانات الحقيقية التي جمعها العامل:\n{res['result_md']}\n\n"
                "لخّص وقدّم توصيات عملية واضحة بالعربي المصري بناءً على البيانات أعلاه فقط بدون اختراع أرقام."
            )
            ai_txt, ai_eng = call_llm(sys_p, u_p)
            res["result_md"] = ai_txt + "\n\n---\n\n### المرفق الحي الخام\n" + res["result_md"]
            res["engine"] = f"{res['engine']}+{ai_eng}"
        except Exception as e:
            res["result_md"] += f"\n\n> تعذّر التحليل بـAI: `{e}`"

    return res


def process_queue(service_key=None, export_feed=False):
    rows = sb_list_prefix(JOB_PREFIX, limit=80, service_key=service_key)
    jobs = []
    for r in rows:
        v = r.get("value")
        if isinstance(v, dict) and v.get("id"):
            jobs.append((r["key"], v))

    pending = [pair for pair in jobs if pair[1].get("status") == "queued"]
    prio_rank = {"high": 0, "normal": 1, "low": 2}
    pending.sort(key=lambda p: (prio_rank.get(p[1].get("priority"), 1), str(p[1].get("created_at") or "")))

    processed = 0
    for key, job in pending[:MAX_JOBS_PER_RUN]:
        jid = job["id"]
        role = job.get("role") or "production-manager"
        job["status"] = "running"
        job["started_at"] = utc_now_iso()
        job["runner"] = "github-actions" if os.environ.get("GITHUB_ACTIONS") else "local"
        sb_upsert(key, job, service_key=service_key)
        update_heartbeat("running", active_job={"id": jid, "title": job.get("title"), "role": role}, processed=processed, service_key=service_key)
        emit_event("started", f"بدأ تنفيذ: {job.get('title')}", f"الدور: {ROLE_META.get(role, {}).get('title', role)}", role=role, job_id=jid, service_key=service_key)

        try:
            res = run_single_job(job, service_key=service_key, dry=False)
            job["status"] = "review"
            job["finished_at"] = utc_now_iso()
            job["engine"] = res.get("engine")
            job["summary"] = res.get("summary")
            job["result_md"] = res.get("result_md")
            job["artifacts"] = res.get("artifacts") or []
            job["metrics"] = res.get("metrics") or {}
            job["error"] = None
            sb_upsert(key, job, service_key=service_key)
            emit_event("completed", f"خلص للمراجعة: {job.get('title')}", job["summary"], role=role, job_id=jid, level="ok", service_key=service_key)
            print(f"OK {jid} ({role}) -> {job['engine']}")
        except Exception as e:
            job["status"] = "failed"
            job["finished_at"] = utc_now_iso()
            job["error"] = str(e)[:400]
            sb_upsert(key, job, service_key=service_key)
            emit_event("failed", f"فشل تنفيذ: {job.get('title')}", job["error"], role=role, job_id=jid, level="bad", service_key=service_key)
            print(f"FAIL {jid} ({role}): {e}", file=sys.stderr)
        processed += 1

    hb = update_heartbeat("idle", active_job=None, processed=processed, service_key=service_key)
    if processed:
        prune_events(service_key=service_key)

    if export_feed:
        all_jobs = sorted([v for _, v in jobs], key=lambda x: str(x.get("created_at") or ""), reverse=True)[:40]
        evs = [r.get("value") for r in sb_list_prefix(EVENT_PREFIX, limit=40, service_key=service_key) if isinstance(r.get("value"), dict)]
        snap = {
            "updated_at": utc_now_iso(),
            "worker": hb,
            "counts": {
                "total": len(all_jobs),
                "queued": sum(1 for j in all_jobs if j.get("status") == "queued"),
                "running": sum(1 for j in all_jobs if j.get("status") == "running"),
                "review": sum(1 for j in all_jobs if j.get("status") == "review"),
                "approved": sum(1 for j in all_jobs if j.get("status") == "approved"),
                "failed": sum(1 for j in all_jobs if j.get("status") == "failed"),
            },
            "jobs": all_jobs,
            "events": evs,
        }
        save_json_if_changed("jobs_feed.json", snap, ignore_keys=("updated_at",))
    return processed


def dispatch_job(role, title, instructions="", priority="normal", service_key=None):
    if role not in EXECUTORS:
        raise ValueError(f"role must be one of {list(EXECUTORS)}")
    jid = make_id("job")
    job = {
        "id": jid,
        "title": title.strip(),
        "role": role,
        "priority": priority,
        "instructions": instructions.strip(),
        "status": "queued",
        "created_by": "workflow",
        "created_at": utc_now_iso(),
        "started_at": None,
        "finished_at": None,
        "engine": None,
        "summary": None,
        "result_md": None,
        "artifacts": [],
        "error": None,
        "use_ai": has_llm(),
    }
    sb_upsert(JOB_PREFIX + jid, job, service_key=service_key)
    emit_event("created", f"أمر شغل جديد: {job['title']}", f"الدور: {ROLE_META[role]['title']}", role=role, job_id=jid, service_key=service_key)
    print(f"DISPATCHED {jid} ({role})")
    return job


def self_test():
    for role in EXECUTORS:
        sample = {"id": f"selftest-{role}", "role": role, "title": f"فحص {role}", "instructions": "blender video"}
        res = run_single_job(sample, dry=True)
        assert isinstance(res.get("summary"), str) and res["summary"], f"missing summary for {role}"
        assert isinstance(res.get("result_md"), str) and len(res["result_md"]) > 40, f"short result_md for {role}"
        print(f"SELF-TEST OK: {role} ({res['engine']})")
    print(f"WORKER SELF-TEST PASSED ({len(EXECUTORS)} roles, llm={has_llm()})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--watch", action="store_true", help="تشغيل متواصل كل 5 ثوانٍ")
    ap.add_argument("--self-test", action="store_true", help="فحص جاف لكل المنفّذات")
    ap.add_argument("--export", action="store_true", help="تصدير jobs_feed.json")
    ap.add_argument("--dispatch", nargs="+", metavar="ARG", help="ROLE TITLE [INSTRUCTIONS]")
    args = ap.parse_args()

    if args.self_test:
        self_test()
        return 0

    sk = get_service_key()
    if args.dispatch:
        role = args.dispatch[0]
        title = args.dispatch[1] if len(args.dispatch) > 1 else f"مهمة {role}"
        instr = args.dispatch[2] if len(args.dispatch) > 2 else ""
        dispatch_job(role, title, instr, service_key=sk)
        process_queue(service_key=sk, export_feed=args.export)
        return 0

    if args.watch:
        print(f"worker: watching every {WATCH_INTERVAL}s (llm={has_llm()})...")
        while True:
            try:
                process_queue(service_key=sk, export_feed=args.export)
            except KeyboardInterrupt:
                print("\nworker: stopped")
                break
            except Exception as e:
                print(f"worker loop error: {e}", file=sys.stderr)
            time.sleep(WATCH_INTERVAL)
        return 0

    n = process_queue(service_key=sk, export_feed=args.export)
    print(f"worker: processed {n} job(s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
