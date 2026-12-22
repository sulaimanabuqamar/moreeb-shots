# Finds vehicles in each raw test photo (same detector and threshold as the erase job) and plates on each,
# writes detect.json and contact sheets with numbered boxes for choosing the test set.
import json, os, sys, glob
sys.path.insert(0, os.environ["REPO"] + "/worker")
import erase as E
from PIL import Image, ImageOps, ImageDraw
out = {}
files = sorted(glob.glob("raw/*.jpg"))
thumbs = []
for f in files:
    img = ImageOps.exif_transpose(Image.open(f)).convert("RGB")
    vs = E.vehicles(img)
    pl = []
    for v in vs:
        p = E.plates_on(img, v["box"]) or []
        pl.append(p)
    out[f] = {"size": img.size, "vehicles": [{"box": v["box"], "score": round(v["score"], 3), "plates": p} for v, p in zip(vs, pl)]}
    print(f, len(vs), [len(p) for p in pl], flush=True)
    if 2 <= len(vs) <= 6:
        t = E.numbered(img, vs, 600)
        d = ImageDraw.Draw(t); d.text((5, 5), os.path.basename(f), fill=(255, 0, 0))
        thumbs.append(t)
json.dump(out, open("detect.json", "w"), indent=1)
# contact sheets, 3x3 of 600px
for k in range(0, len(thumbs), 9):
    g = thumbs[k:k + 9]
    sheet = Image.new("RGB", (1830, 1830), "white")
    for i, t in enumerate(g):
        t.thumbnail((600, 600)); sheet.paste(t, ((i % 3) * 610, (i // 3) * 610))
    sheet.save(f"sheet_{k // 9}.jpg", quality=80)
print("multi", len(thumbs))
