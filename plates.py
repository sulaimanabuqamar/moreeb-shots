# Made-up UAE-style number plates, pasted over a car's own plate (found by the plate detector), so every plate in the
# test set is invented. Every pasted plate is listed in cases.json ("added": [...]).
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageStat
import os
FONT_B = next(p for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/System/Library/Fonts/Supplemental/Arial Bold.ttf"] if os.path.exists(p))

def plate_img(code, digits, emirate="DUBAI", w=520, h=112):
    im = Image.new("RGB", (w, h), (250, 250, 248))
    d = ImageDraw.Draw(im)
    d.rectangle([2, 2, w - 3, h - 3], outline=(20, 20, 20), width=4)
    fe = ImageFont.truetype(FONT_B, int(h * 0.22))
    fc = ImageFont.truetype(FONT_B, int(h * 0.55))
    fd = ImageFont.truetype(FONT_B, int(h * 0.72))
    d.text((int(w * 0.04), int(h * 0.08)), emirate, font=fe, fill=(20, 20, 20))
    d.text((int(w * 0.07), int(h * 0.34)), code, font=fc, fill=(20, 20, 20))
    tw = d.textlength(digits, font=fd)
    d.text((w - tw - int(w * 0.05), int(h * 0.1)), digits, font=fd, fill=(20, 20, 20))
    return im

def paste(img, box_frac, code, digits, emirate="DUBAI"):
    W, H = img.size
    x0, y0, x1, y1 = [box_frac[0] * W, box_frac[1] * H, box_frac[2] * W, box_frac[3] * H]
    bw, bh = max(8, int(x1 - x0)), max(4, int(y1 - y0))
    p = plate_img(code, digits, emirate).resize((bw, bh), Image.LANCZOS)
    region = img.crop((int(x0), int(y0), int(x0) + bw, int(y0) + bh))
    lum = ImageStat.Stat(region.convert("L")).mean[0]
    f = max(0.55, min(1.0, 0.45 + lum / 255))
    p = Image.eval(p, lambda v: int(v * f))
    blur = max(0.0, min(1.6, 700 / max(img.size) * 0.6))
    if blur > 0.2:
        p = p.filter(ImageFilter.GaussianBlur(blur))
    img.paste(p, (int(x0), int(y0)))
    return img
