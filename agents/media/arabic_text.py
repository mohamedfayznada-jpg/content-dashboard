#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يرسم نص عربي/لاتيني بخط Reem Kufi كصورة PNG شفافة لـffmpeg (Pillow + raqm)."""
import argparse
import os
import pathlib
import sys
from PIL import Image, ImageDraw, ImageFont, features

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
DEFAULT_FONT_CANDIDATES = (
    os.environ.get("REEM_KUFI_FONT", ""),
    "/home/sandbox/.fonts/ReemKufi-Regular.ttf",
    str(ROOT / "fonts" / "reemkufi-ar.woff2"),
)


def resolve_font(explicit):
    if explicit:
        return explicit
    for cand in DEFAULT_FONT_CANDIDATES:
        if cand and os.path.exists(cand):
            return cand
    raise FileNotFoundError("Reem Kufi font not found — pass --font or set REEM_KUFI_FONT")


def parse_hex_color(value):
    c = value.strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    if len(c) != 6:
        raise ValueError(f"invalid hex color: {value}")
    return tuple(int(c[i : i + 2], 16) for i in (0, 2, 4)) + (255,)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--text", required=True)
    ap.add_argument("--size", type=int, default=90)
    ap.add_argument("--color", default="ffffff")
    ap.add_argument("--font", default="")
    ap.add_argument("--latin", action="store_true", help="نص لاتيني (بدون RTL)")
    ap.add_argument("--pad", type=int, default=24)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    if not a.latin and not features.check("raqm"):
        print("warn: Pillow raqm غير مفعّل — تشكيل الحروف العربية قد لا يكون دقيقًا", file=sys.stderr)

    font_path = resolve_font(a.font)
    font = ImageFont.truetype(font_path, a.size)
    rgb = parse_hex_color(a.color)

    direction = None if a.latin else "rtl"
    language = None if a.latin else "ar"
    probe = Image.new("RGBA", (10, 10))
    box = ImageDraw.Draw(probe).textbbox((0, 0), a.text, font=font, direction=direction, language=language)
    w = max(1, box[2] - box[0] + a.pad * 2)
    h = max(1, box[3] - box[1] + a.pad * 2)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(img).text((w // 2, h // 2), a.text, font=font, fill=rgb, anchor="mm", direction=direction, language=language)
    img.save(a.out)
    print(a.out, w, "x", h)


if __name__ == "__main__":
    main()
