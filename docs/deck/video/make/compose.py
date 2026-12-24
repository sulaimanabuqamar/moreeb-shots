# Slide 4 video: 1920x1080, white like slides 3 and 5, our recorded voice-over, captions in the deck's Archivo,
# AI-made story scenes labelled, app screens from real runs on the live site (rec.mjs), real wait shown where cut.
# Usage: python3 compose.py <recdir or ''> <out.mp4> [preview]
import json, os, subprocess, sys, math, glob, shutil
from PIL import Image, ImageDraw, ImageFont, ImageFilter
REC, OUT = sys.argv[1], sys.argv[2]
PREVIEW = len(sys.argv) > 3
FPS = 30
W, H = 1920, 1080
WHITE, CHAR, STONE, LINE = (255, 255, 255), (38, 35, 32), (111, 104, 96), (228, 218, 203)
V13 = os.environ.get("STORY_VIDEO", "Moreeb-Shots-narrated-v13-final.mp4")  # the story clips (AI-made scenes)
VO = os.environ.get("VOICE", "voiceover-closing.mp3")  # our recorded voice-over
DECK = os.environ.get("DECK_IMG", "../../img/")
FONT = os.environ.get("FONT", "archivo.ttf")  # Archivo from ../../fonts, as TTF
TMP = os.environ.get("BUILD", "build")

def font(size, wght):
    f = ImageFont.truetype(FONT, size)
    try: f.set_variation_by_axes([wght, 100])
    except Exception: pass
    return f

# ---- the voice-over, cut into its sentences (times in voiceover-closing.mp3), each with its captions
VO_SEGS = [
    (0.65, 3.95, [(0, "Every winter, drivers come to Tal Moreeb in Liwa,")]),
    (4.60, 7.10, [(0, "to take on one of the tallest dunes in the world.")]),
    (7.75, 10.75, [(0, "But the driver never gets a shot of his own climb.")]),
    (12.50, 16.50, [(0, "With Moreeb Shots,"), (0.9, "he asks for a photographer right from his car,")]),
    (16.80, 18.10, [(0, "no app to download.")]),
    (19.05, 24.55, [(0, "A young photographer from Al Dhafra accepts,"), (2.25, "and gets the car's plate,"), (4.25, "so he finds the right car.")]),
    (26.75, 27.95, [(0, "He shoots the climb,")]),
    (28.40, 30.05, [(0, "and uploads straight from his phone.")]),
    (34.70, 36.05, [(0, "Then AI takes over.")]),
    (36.55, 41.70, [(0, "It finds his car by its plate,"), (2.35, "and if he wants, erases every other car around it.")]),
    (43.76, 45.10, [(0, "The photos are on his phone.")]),
    (45.90, 50.85, [(0, "He buys the one he likes for twenty-five dirhams,"), (2.5, "and twenty go straight to the young photographer.")]),
    (53.70, 56.65, [(0, "Got a drone? Upload a whole flight at once.")]),
    (56.90, 60.85, [(0, "AI reads every plate,"), (1.5, "and sends each shot to the right driver.")]),
    (61.35, 67.30, [(0, "Moreeb Shots. Your climb, on camera,"), (2.55, "and real income for young people in Al Dhafra.")]),
]
GAP = [0.6] + [0.3] * 7 + [0.7] + [0.3] * 6  # the gap before each sentence (a longer one where the wait is cut)
t = 0.0; PLACED = []
for (a, b, caps), g in zip(VO_SEGS, GAP):
    t += g; PLACED.append((t, a, b, caps)); t += b - a
TOTAL = round(t + 1.2, 2)
CAPS = []
for i, (t0, a, b, caps) in enumerate(PLACED):
    for j, (o, text) in enumerate(caps):
        end = t0 + (caps[j + 1][0] if j + 1 < len(caps) else b - a + (0.25 if i + 1 < len(PLACED) else 0.9))
        CAPS.append((t0 + o, end, text))
S = [p[0] for p in PLACED]           # when each sentence starts in the video
E = [p[0] + p[2] - p[1] for p in PLACED]

# ---- recordings and their beats
MARKS = []
WAIT = None
if REC and os.path.exists(f"{REC}/marks.json"):
    mj = json.load(open(f"{REC}/marks.json"))
    MARKS = [m for m in mj["marks"] if "beat" in m]
    WAIT = next((int(m["beat"].split()[1]) for m in MARKS if m["beat"].startswith("ready ")), None)
FIRST = {}
def phone_video(name):
    """The phone's screen stream (one JPEG per change, with times) made into a 30 fps video. Returns the first frame's time."""
    fr = json.load(open(f"{REC}/{name}/frames.json"))
    if not os.path.exists(f"{REC}/{name}.mp4"):
        with open(f"{TMP}/{name}_list.txt", "w") as f:
            for a, b in zip(fr, fr[1:] + [{"t": fr[-1]["t"] + 1.0}]):
                f.write(f"file '{REC}/{name}/{a['file']}'\nduration {max(0.001, b['t'] - a['t']):.4f}\n")
            f.write(f"file '{REC}/{name}/{fr[-1]['file']}'\n")
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", f"{TMP}/{name}_list.txt", "-vf", "fps=30,scale=1180:-2,format=yuv420p",
                        "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", f"{REC}/{name}.mp4"], check=True)
    return fr[0]["t"]
if MARKS:
    os.makedirs(TMP, exist_ok=True)
    FIRST = {"D": phone_video("driver"), "P": phone_video("photographer")}
DRONE = f"{REC}/drone.mp4"   # the drone scene: one upload of 4 different photos (scripts/record-drone-webkit.mjs)
if os.path.exists(DRONE):
    dm = json.load(open(f"{REC}/drone-marks.json"))["marks"]; MARKS += dm; FIRST["N"] = json.load(open(f"{REC}/first.json"))[0]["t"]
BOOK = f"{REC}/book.mp4"   # the last screen: a driver books his next climb (scripts/record-book-webkit.mjs)
if os.path.exists(BOOK):
    bm = json.load(open(f"{REC}/book-marks.json")); MARKS += bm["marks"]; FIRST["B"] = bm["first"]
VIDEO = {"B": BOOK, "D": f"{REC}/driver.mp4", "P": f"{REC}/photographer.mp4", "N": DRONE}
def find(key):  # "D:tap request" -> that beat's time in the driver's video
    who, beat = key.split(":", 1)
    return next((m["epoch"] - FIRST[who] for m in MARKS if m["who"] == who and m["beat"].startswith(beat)), None)

# ---- shots: (start, end, layout, [sources]); a source is ("story", v13 start) | ("D"/"P", recording start[, speed]) | ("still", file) | ("ba", before, after)
STORY = lambda s, end, speed=1.0: ("story", s, speed, end)
def app(who, key, lead=0.0, speed=1.0, still=None, focus=((0, 0.4, 1.15, 0.5),)):
    """An app screen: (who, start in that phone's video, speed, focus). focus = when, where (0-1 down), how close, where (0-1 across):
    the zoom panel moves to each one in turn, so it always shows the part being talked about."""
    if REC and os.path.exists(VIDEO[who]) and find(key) is not None:
        return (who, max(0.0, find(key) - lead + (FIRST[key[0]] - FIRST[who])), speed, focus)
    return ("still", DECK + (still or "screen-request.png"))
SHOTS = [
    (0, S[1], "one", [STORY(0.0, 4.0, 0.95)]),
    (S[1], S[3], "one", [STORY(4.05, 11.45)]),
    # he asks: car colour and model, the button, then "waiting for a photographer"
    (S[3], S[3] + 4.3, "pair", [STORY(9.0, 11.45, 0.42), app("D", "D:tap request", 3.9, 1.0, "screen-request.png", ((0, 0.337, 1.0, 0.5), (2.0, 0.44, 1.0, 0.5)))]),
    (S[3] + 4.3, S[5], "pair", [STORY(9.0 + 4.3 * 0.42, 11.45, 0.42), app("D", "D:waiting", -0.1, 1.0, "screen-request.png", ((0, 0.38, 1.0, 0.5),))]),
    # the request comes in, accept, the plate
    (S[5], S[5] + 3.3, "pair", [STORY(18.15, 20.85, 0.5), app("P", "P:request in", 0.3, 1.8, "screen-duty.png", ((0, 0.421, 1.0, 0.5), (2.2, 0.47, 1.0, 0.5)))]),
    (S[5] + 3.3, S[6], "pair", [STORY(18.15 + 3.3 * 0.5, 20.85, 0.5), app("P", "P:accepted", -0.6, 0.7, "screen-duty.png", ((0, 0.47, 1.0, 0.5),))]),
    (S[6], S[8], "pair", [STORY(25.85, 29.9), app("P", "P:photos picked", 0.2, 1.7, "screen-plate.png", ((0, 0.48, 1.0, 0.5),))]),
    (S[8], S[9], "one", [app("D", "D:removing other", -2.6, 1.0, "screen-ready.png", ((0, 0.65, 1.0, 0.5),))]),
    (S[9], S[10], "ba", [("ba", os.environ.get("BEFORE", "../../../demo-assets/tal-moreeb/two-cars.jpg"), f"{REC}/after.jpg" if REC else DECK + "own-after.jpg")]),
    (S[10], S[11], "one", [app("D", "D:ready", 0.0, 1.0, "screen-ready.png", ((0, 0.70, 1.05, 0.5),))]),
    # he buys it: the price, the photographer's share and the test payment line, then the card form
    (S[11], S[11] + 1.5, "one", [app("D", "D:tap buy", 0.5, 1.0, "screen-ready.png", ((0, 0.50, 1.0, 0.5), (0.5, 0.605, 1.0, 0.5)))]),
    (S[11] + 1.5, S[11] + 3.3, "one", [app("D", "D:tap pay", 1.6, 1.0, "screen-ready.png", ((0, 0.245, 1.0, 0.5),))]),
    (S[11] + 3.3, S[12], "pair", [STORY(48.9, 53.3), app("P", "D:full photo", -0.4, 1.0, "screen-duty.png", ((0, 0.337, 1.0, 0.5),))]),
    (S[12], S[13], "pair", [STORY(53.4, 57.0, 0.85), app("N", "N:drone tap upload", 0.75, 2.3, "screen-drone.png", ((0, 0.53, 1.0, 0.5),))]),
    (S[13], S[13] + 1.55, "one", [app("N", "N:drone tap upload", 0.75 - (S[13] - S[12]) * 2.3, 2.15, "screen-drone.png", ((0, 0.649, 1.08, 0.5),))]),
    (S[13] + 1.55, S[14], "one", [app("N", "N:drone sent", -0.12, 0.25, "screen-drone.png", ((0, 0.42, 1.0, 0.5),))]),
    (S[14], S[14] + 2.6, "one", [app("D", "D:album", -0.6, 1.0, "screen-album.png", ((0, 0.48, 1.0, 0.5),))]),
    (S[14] + 2.6, TOTAL, "one", [app("B", "B:tap day", 0.5, 1.1, "screen-book.png", ((0, 0.40, 1.0, 0.5), (1.9, 0.62, 1.0, 0.5)))]),
]

# ---- geometry: phone screens big enough to read from the back of a hall
PT, PH = 40, 880
SW = round(1080 / 1650 * PH)          # story panel width
SRC_W, SRC_H = 1180, 1978             # phone stream (WebKit, iPhone 15 at 3x)
FULLW = round(SRC_W / SRC_H * PH)     # the whole phone, for context
ZW_PAIR, ZW_ONE = 780, 1060           # the zoomed part of the phone
def boxes(layout, srcs):
    if layout == "pair":
        tot = SW + 70 + ZW_PAIR; x = (W - tot) // 2
        return [(x, PT, SW, PH, "story"), (x + SW + 70, PT, ZW_PAIR, PH, "zoom")]
    if srcs[0][0] in ("D", "P", "N", "B"):
        tot = FULLW + 70 + ZW_ONE; x = (W - tot) // 2
        return [(x, PT, FULLW, PH, "full"), (x + FULLW + 70, PT, ZW_ONE, PH, "zoom")]
    w = SW if srcs[0][0] == "story" else FULLW
    return [((W - w) // 2, PT, w, PH, "story" if srcs[0][0] == "story" else "full")]

def rounded(img, r, border=True):
    m = Image.new("L", img.size, 0); ImageDraw.Draw(m).rounded_rectangle([0, 0, img.width - 1, img.height - 1], r, fill=255)
    out = Image.new("RGBA", img.size, (0, 0, 0, 0)); out.paste(img, (0, 0), m)
    if border: ImageDraw.Draw(out).rounded_rectangle([0, 0, img.width - 1, img.height - 1], r, outline=LINE + (255,), width=2)
    return out

# ---- frame sources
def extract(kind, src_start, dur, w, h, speed=1.0, crop=None):
    key = f"{kind}_{src_start:.2f}_{dur:.2f}_{w}x{h}_{speed}".replace("/", "_")
    d = f"{TMP}/{key}"
    if not os.path.isdir(d):
        os.makedirs(d)
        src = V13 if kind == "story" else f"{REC}/{'driver' if kind == 'D' else 'photographer'}.mp4"
        vf = (f"crop={crop}," if crop else "") + f"setpts=PTS/{speed}," + f"fps={FPS},scale={w}:{h}:flags=lanczos"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{src_start:.3f}", "-i", src, "-t", f"{dur * speed + (0.5 if kind != 'story' else 0):.3f}", "-vf", vf, "-q:v", "3", f"{d}/%05d.jpg"], check=True)
    fs = sorted(glob.glob(f"{d}/*.jpg"))
    return fs

CACHE = {}
def app_frames(src):
    who, st, sp = src[0], src[1], src[2]
    key = f"app_{who}_{st:.2f}_{sp}"
    d = f"{TMP}/{key}"
    if not os.path.isdir(d):
        os.makedirs(d)
        vid = VIDEO[who]
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{st:.3f}", "-i", vid, "-t", f"{16.0 * sp:.3f}", "-vf", f"setpts=PTS/{sp},fps={FPS}", "-q:v", "2", f"{d}/%05d.jpg"], check=True)
    return sorted(glob.glob(f"{d}/*.jpg"))

def ease(x): x = max(0.0, min(1.0, x)); return x * x * (3 - 2 * x)

def zoom_rect(src, t_rel, w, h):
    foc = src[3]; _, cy, zz, cx = foc[0]
    for t0, cy1, z1, cx1 in foc[1:]:   # move to the next part over 0.7 s
        k = ease((t_rel - t0) / 0.7); cy, zz, cx = cy + (cy1 - cy) * k, zz + (z1 - zz) * k, cx + (cx1 - cx) * k
    cw = SRC_W / zz; ch = cw * h / w
    x0 = min(max(0, cx * SRC_W - cw / 2), SRC_W - cw); y0 = min(max(0, cy * SRC_H - ch / 2), SRC_H - ch)
    return (x0, y0, x0 + cw, y0 + ch)

def panel(src, t_rel, w, h, mode):
    kind = src[0]
    if kind == "still":
        k = (src[1], w, h)
        if k not in CACHE:
            im = Image.open(src[1]).convert("RGB"); s = max(w / im.width, h / im.height)
            im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); x = (im.width - w) // 2
            CACHE[k] = im.crop((x, 0, x + w, h))
        return CACHE[k]
    if kind == "story":
        fs = extract(kind, src[1], src[3] - src[1], w, h, 1.0, "1080:1650:0:0")
        i = min(len(fs) - 1, int(t_rel * src[2] * FPS)); return Image.open(fs[i]).convert("RGB")
    fs = app_frames(src)
    im = Image.open(fs[min(len(fs) - 1, int(t_rel * FPS))]).convert("RGB")
    if mode == "full":
        out = im.resize((w, h), Image.LANCZOS)
        r = zoom_rect(src, t_rel, ZW_ONE, PH); s = w / SRC_W   # where the zoom is, outlined on the whole phone
        ImageDraw.Draw(out).rounded_rectangle([r[0] * s, r[1] * s, r[2] * s, r[3] * s], 10, outline=(160, 98, 26), width=4)
        return out
    return im.crop(tuple(round(v) for v in zoom_rect(src, t_rel, w, h))).resize((w, h), Image.LANCZOS)

def caption_img(text):
    f = font(42, 600)
    d = ImageDraw.Draw(Image.new("RGB", (10, 10)))
    w = d.textlength(text, font=f)
    im = Image.new("RGBA", (int(w) + 8, 60), (0, 0, 0, 0)); ImageDraw.Draw(im).text((4, 4), text, font=f, fill=CHAR + (255,))
    return im
CAPIMG = {}
LABEL = font(22, 600); SMALL = font(26, 500); NOTE = font(32, 600)

def ai_label(img):
    d = ImageDraw.Draw(img); txt = "AI-generated scene"; tw = d.textlength(txt, font=LABEL)
    ov = Image.new("RGBA", img.size, (0, 0, 0, 0)); od = ImageDraw.Draw(ov)
    od.rounded_rectangle([16, 16, 16 + tw + 24, 16 + 38], 8, fill=(0, 0, 0, 120))
    od.text((28, 22), txt, font=LABEL, fill=(255, 255, 255, 255))
    return Image.alpha_composite(img.convert("RGBA"), ov)

def ba_frame(before, after, t_rel):
    k = ("ba", before, after)
    if k not in CACHE:
        fr = Image.new("RGB", (W, H), WHITE); d = ImageDraw.Draw(fr)
        bw = 860
        for i, (p, lab) in enumerate(((before, "As shot"), (after, "What the driver gets"))):
            im = Image.open(p).convert("RGB"); s = bw / im.width; im = im.resize((bw, round(im.height * s)), Image.LANCZOS)
            x = 80 + i * (bw + 40); y = 170
            d.text((x, y - 54), lab, font=SMALL, fill=STONE)
            fr.paste(rounded(im, 24), (x, y), rounded(im, 24))
        CACHE[k] = fr
    return CACHE[k]

def frame(t):
    fr = Image.new("RGB", (W, H), WHITE)
    for s0, s1, layout, srcs in SHOTS:
        if not (s0 <= t < s1): continue
        rel = t - s0
        if layout == "ba":
            fr = ba_frame(srcs[0][1], srcs[0][2], rel).copy()
        else:
            bx = boxes(layout, srcs)
            for (x, y, w, h, mode) in bx:
                src = srcs[0] if (mode == "story" or layout != "pair" or len(srcs) == 1) else srcs[1]
                if layout == "pair" and mode == "zoom": src = srcs[1]
                if layout == "pair" and mode == "story": src = srcs[0]
                p = panel(src, rel, w, h, mode)
                p = rounded(p, 28 if src[0] == "story" else (44 if mode == "full" else 30))
                if src[0] == "story": p = ai_label(p)
                fr.paste(p, (x, y), p)
            if WAIT and s0 in (S[8], S[10]):  # the cut wait, shown as it really was
                x, y, w, h, _ = bx[-1]; txt = f"Wait cut here: ready {WAIT} seconds after upload"
                ImageDraw.Draw(fr).rounded_rectangle([x + 3, y + h - 112, x + w - 4, y + h - 3], 27, fill=WHITE, corners=(False, False, True, True))  # nothing shows behind the note
                pill = Image.new("RGBA", (int(NOTE.getlength(txt)) + 56, 66), (0, 0, 0, 0)); d = ImageDraw.Draw(pill)
                d.rounded_rectangle([0, 0, pill.width - 1, 65], 16, fill=CHAR + (235,)); d.text((28, 13), txt, font=NOTE, fill=(255, 255, 255, 255))
                fr.paste(pill, (x + (w - pill.width) // 2, y + h - 86), pill)
        break
    for c0, c1, text in CAPS:
        if c0 <= t < c1:
            if text not in CAPIMG: CAPIMG[text] = caption_img(text)
            ci = CAPIMG[text]; fr.paste(ci, ((W - ci.width) // 2, 968), ci)
    return fr

def shot_start(t):
    return max([s for s, *_ in SHOTS if s <= t] or [0])

os.makedirs(TMP, exist_ok=True)
N = int(TOTAL * FPS)
times = [i / FPS for i in range(N)] if not PREVIEW else [float(x) for x in sys.argv[3].split(",")]
if PREVIEW:
    for tt in times: frame(tt).save(f"{OUT}_{tt:05.1f}.jpg", quality=85)
    print("TOTAL", TOTAL); sys.exit()
p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", f"{TMP}/video_only.mp4"], stdin=subprocess.PIPE)
prev = None; XF = 0.3
for i, tt in enumerate(times):
    f = frame(tt)
    s0 = shot_start(tt)
    if prev is not None and s0 > 0 and tt - s0 < XF:  # a short cross-fade into each new shot
        a = (tt - s0) / XF; f = Image.blend(prev_shot_last, f, a)
    if not (tt - s0 < XF and s0 > 0): prev_shot_last = f
    if tt < 0.6: f = Image.blend(Image.new("RGB", (W, H), WHITE), f, tt / 0.6)   # from slide 3's white
    if tt > TOTAL - 0.8: f = Image.blend(f, Image.new("RGB", (W, H), WHITE), min(1, (tt - (TOTAL - 0.8)) / 0.8))  # to slide 5's white
    p.stdin.write(f.tobytes()); prev = f
p.stdin.close(); p.wait()
TAPS = []  # every recorded tap that is on screen, at its time in this video
for s0, s1, layout, srcs in SHOTS:
    for src in srcs:
        if src[0] in ("D", "P", "N", "B"):
            sp = src[2] if len(src) > 2 else 1.0
            for m in MARKS:
                if "tap" in m["beat"]:
                    vt = m["epoch"] - FIRST[src[0]] if m["who"] == src[0] else None
                    if vt is not None and src[1] <= vt and s0 + (vt - src[1]) / sp < s1: TAPS.append(round(s0 + (vt - src[1]) / sp, 2))
json.dump({"TOTAL": TOTAL, "S": S, "E": E, "CAPS": CAPS, "WAIT": WAIT, "TAPS": sorted(set(TAPS))}, open(f"{TMP}/timeline.json", "w"), indent=1)
print("TOTAL", TOTAL)
