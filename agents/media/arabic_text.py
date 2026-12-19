#!/usr/bin/env python3
"""يرسم نص عربي/لاتيني بخط Reem Kufi كصورة PNG شفافة، عشان ffmpeg يركّبها.

ليه مش drawtext؟ لأن ffmpeg بيرسم حروف Reem Kufi العربية مربعات (tofu) —
جرّبنا المتغير والثابت، مع text_shaping وبدونه. Pillow + raqm هي الطريق اللي بيشكّل العربي صح.

الاستخدام:
  python3 agents/media/arabic_text.py --text "الفحص الذاتي" --size 110 --color ffffff --out cap.png
  python3 agents/media/arabic_text.py --text "STEP 5" --size 54 --color D4AF37 --latin --out sub.png

ثم في ffmpeg:
  ffmpeg -i clip.mp4 -i cap.png -filter_complex "[0:v][1:v]overlay=x=(W-w)/2:y=H*0.55" out.mp4
"""
import argparse
from PIL import Image, ImageDraw, ImageFont

FONT = "/home/sandbox/.fonts/ReemKufi-Regular.ttf"   # خط محمد المعتمد (Reem Kufi 400)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--text", required=True)
    ap.add_argument("--size", type=int, default=90)
    ap.add_argument("--color", default="ffffff")
    ap.add_argument("--font", default=FONT)
    ap.add_argument("--latin", action="store_true", help="نص لاتيني (بدون RTL)")
    ap.add_argument("--pad", type=int, default=24)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()

    font = ImageFont.truetype(a.font, a.size)
    rgb = tuple(int(a.color[i:i+2], 16) for i in (0, 2, 4)) + (255,)

    probe = Image.new("RGBA", (10, 10))
    box = ImageDraw.Draw(probe).textbbox((0, 0), a.text, font=font,
                                         direction=None if a.latin else "rtl",
                                         language=None if a.latin else "ar")
    w, h = box[2] - box[0] + a.pad * 2, box[3] - box[1] + a.pad * 2
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.text((w // 2, h // 2), a.text, font=font, fill=rgb, anchor="mm",
           direction=None if a.latin else "rtl", language=None if a.latin else "ar")
    img.save(a.out)
    print(a.out, w, "x", h)

if __name__ == "__main__":
    main()
