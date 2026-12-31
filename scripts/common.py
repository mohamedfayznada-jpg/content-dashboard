#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""أدوات مشتركة لكل سكربتات content-dashboard (مصدر واحد للوقت، الشبكة، JSON، ويوتيوب)."""
import datetime
import json
import os
import pathlib
import re
import sys
import tempfile
import urllib.error
import urllib.request

try:
    from zoneinfo import ZoneInfo
except Exception:
    ZoneInfo = None

ROOT = pathlib.Path(__file__).resolve().parent.parent
SB_URL = os.environ.get("SUPABASE_URL", "https://vfxuclytapxjgxgbnprp.supabase.co").rstrip("/")
DEFAULT_ANON_KEY = (
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9."
    "eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZmeHVjbHl0YXB4amd4Z2JucHJwIiwicm9sZSI6ImFub24iLC"
    "JpYXQiOjE3OTczNTc2MTksImV4cCI6MjExMjkzMzYxOX0.-SsH_4FMtJLxJyNelH_sb-aXKhT53pbk8PrWH3Ood5c"
)
SECRETS_DIR = pathlib.Path(os.environ.get("CD_SECRETS_DIR", "/tmp/.secrets"))
SB_SECRETS_FILE = SECRETS_DIR / "sb_keys.json"
GH_TOKEN_FILE = SECRETS_DIR / "gh_token"

AR_DIGITS = str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩")
AR_TO_EN = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")

HTTP_UA = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
}


def cairo_tz():
    """يرجّع المنطقة الزمنية للقاهرة مع مراعاة التوقيت الصيفي تلقائيًا."""
    if ZoneInfo is not None:
        try:
            return ZoneInfo("Africa/Cairo")
        except Exception:
            pass
    return datetime.timezone(datetime.timedelta(hours=2))


def cairo_now():
    return datetime.datetime.now(cairo_tz()).replace(microsecond=0)


def cairo_today():
    return cairo_now().date().isoformat()


def cairo_day(iso):
    """يوم التاريخ بتوقيت القاهرة (YYYY-MM-DD) — أساس قاعدة «تم» = النشر في نفس اليوم."""
    if iso is None:
        return None
    raw = str(iso).strip()
    if not raw or raw in ("مش متاح", "—"):
        return None
    try:
        dt = datetime.datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except Exception:
        return raw[:10] if len(raw) >= 10 else None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=cairo_tz())
    return dt.astimezone(cairo_tz()).date().isoformat()


def utc_now_iso():
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")


def get_service_key():
    """يقرأ مفتاح الخدمة من متغير بيئة موحّد (أو بديله القديم) ثم ملف الأسرار المؤقت."""
    for env_name in ("SUPABASE_SERVICE_KEY", "SUPABASE_SERVICE_ROLE"):
        val = (os.environ.get(env_name) or "").strip()
        if val:
            return val
    try:
        if SB_SECRETS_FILE.exists():
            data = json.loads(SB_SECRETS_FILE.read_text(encoding="utf-8"))
            val = (data.get("service_role") or "").strip()
            if val:
                return val
    except Exception:
        pass
    return None


def get_anon_key():
    return (os.environ.get("SUPABASE_ANON_KEY") or DEFAULT_ANON_KEY).strip()


def get_gh_token():
    tok = (os.environ.get("GH_TOKEN") or os.environ.get("GITHUB_TOKEN") or "").strip()
    if tok:
        return tok
    try:
        if GH_TOKEN_FILE.exists():
            tok = GH_TOKEN_FILE.read_text(encoding="utf-8").strip()
            if tok:
                return tok
    except Exception:
        pass
    return None


def sb_request(path, method="GET", body=None, key=None, prefer=None, timeout=25):
    """استدعاء موحّد لـSupabase REST / Storage بدون تمرير المفاتيح في سطر الأوامر."""
    auth_key = key or get_service_key() or get_anon_key()
    url = path if path.startswith("http") else f"{SB_URL}{path if path.startswith('/') else '/rest/v1/' + path}"
    headers = {
        "apikey": auth_key,
        "Authorization": f"Bearer {auth_key}",
        "Content-Type": "application/json",
    }
    if prefer:
        headers["Prefer"] = prefer
    data = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", "replace")
        if not raw.strip():
            return resp.status, None
        try:
            return resp.status, json.loads(raw)
        except Exception:
            return resp.status, raw


def load_json(path, default=None):
    p = pathlib.Path(path) if isinstance(path, (str, pathlib.Path)) else path
    if not p.is_absolute():
        p = ROOT / p
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return default


def _strip_volatile(obj, ignore_keys):
    if isinstance(obj, dict):
        return {k: v for k, v in obj.items() if k not in ignore_keys}
    return obj


def atomic_write_json(path, data, indent=2):
    p = pathlib.Path(path)
    if not p.is_absolute():
        p = ROOT / p
    p.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, indent=indent)
    fd, tmp_name = tempfile.mkstemp(prefix=f".{p.name}.", dir=str(p.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
            f.write("\n")
        os.replace(tmp_name, p)
    except Exception:
        try:
            os.unlink(tmp_name)
        except OSError:
            pass
        raise


def save_json_if_changed(path, data, ignore_keys=("updated_at", "generated_at", "checked_at", "ran_at"), indent=2):
    """يكتب الملف ذريًا فقط إذا تغيّر المحتوى الفعلي (بخلاف حقول التوقيت المتغيرة)."""
    p = pathlib.Path(path)
    if not p.is_absolute():
        p = ROOT / p
    prev = load_json(p, None)
    if prev is not None and _strip_volatile(prev, ignore_keys) == _strip_volatile(data, ignore_keys):
        return False
    atomic_write_json(p, data, indent=indent)
    return True


def parse_time_minutes(t):
    """يحوّل «٣:٢٢م» أو «3:22 PM» أو «15:30» إلى دقائق من بداية اليوم، أو None لو غير صالح."""
    s = str(t or "").translate(AR_TO_EN).strip()
    m = re.search(r"(?<!\d)(\d{1,2}):(\d{2})\s*(ص|م|AM|PM)?", s, re.I)
    if not m:
        return None
    h, mm = int(m.group(1)), int(m.group(2))
    period = (m.group(3) or "").lower()
    if mm < 0 or mm > 59 or h < 0 or h > 23:
        return None
    if period:
        if h > 12:
            return None
        h = h % 12
        if period in ("م", "pm"):
            h += 12
    return h * 60 + mm


def norm_text(t):
    """توحيد بسيط للنص العربي/الإنجليزي للمطابقة الدقيقة."""
    s = str(t or "").strip().lower()
    s = re.sub(r"[\u0640\u064B-\u0652]", "", s)
    s = s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ة", "ه").replace("ى", "ي")
    s = re.sub(r"[\s،,|\-–—:()«»\"']+", "", s)
    return s


# ---------------- أدوات YouTube RSS ----------------

def fetch_text(url, timeout=25, headers=None):
    req = urllib.request.Request(url, headers=headers or HTTP_UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "ignore")


def yt_id(url):
    if not url:
        return None
    m = re.search(r"(?:shorts/|youtu\.be/|watch\?v=|/embed/)([A-Za-z0-9_-]{11})", str(url))
    return m.group(1) if m else None


def channel_id_from_url(url):
    if not url:
        return None
    m = re.search(r"channel/(UC[\w-]{22})", str(url))
    if m:
        return m.group(1)
    h = re.search(r"youtube\.com/(@[\w.\-]+)", str(url))
    if not h:
        return None
    try:
        html = fetch_text(f"https://www.youtube.com/{h.group(1)}")
        m = re.search(r'"channelId":"(UC[\w-]{22})"', html) or re.search(r"channel/(UC[\w-]{22})", html)
        return m.group(1) if m else None
    except Exception as e:
        print("handle fail", url, e, file=sys.stderr)
        return None


def fetch_yt_feed(channel_id, timeout=25):
    """يرجّع قائمة فيديوهات القناة من خلاصة يوتيوب الرسمية."""
    xml = fetch_text(f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}", timeout=timeout)
    out = []
    for entry in re.findall(r"<entry>(.*?)</entry>", xml, re.S):
        vid = re.search(r"<yt:videoId>([^<]+)</yt:videoId>", entry)
        if not vid:
            continue
        st = re.search(r'<media:statistics views="(\d+)"', entry)
        ti = re.search(r"<title>([^<]*)</title>", entry)
        pub = re.search(r"<published>([^<]+)</published>", entry)
        out.append({
            "id": vid.group(1),
            "views": int(st.group(1)) if st else None,
            "title": (ti.group(1) if ti else "").strip(),
            "published": pub.group(1) if pub else None,
        })
    return out


def fetch_watch_views(vid, timeout=25):
    html = fetch_text(f"https://www.youtube.com/watch?v={vid}&hl=en&gl=US", timeout=timeout)
    m = re.search(r'"viewCount":"(\d+)"', html)
    return int(m.group(1)) if m else None
