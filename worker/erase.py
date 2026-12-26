"""Overnight job, step 2 of 3.

For every photo waiting for a claim code:
  1. find every vehicle and its outline (Mask R-CNN, torchvision, open source),
  2. ask Claude which numbered vehicle is the customer's car: first by the number plate the driver gave,
     then, for angles where the plate can't be read, by comparing with the shots where it could,
  3. erase every other vehicle with LaMa (open source) and fill in the sand.
     The plates are first read on the runner itself from enlarged, sharp cut-outs (fast-plate-ocr, free); Claude is
     asked only when that read can't decide. Then by look; then (switch MATCH_BY_DESCRIPTION) by the colour and
     model the driver typed, but only when exactly one car could fit. If Claude can't be reached, that step is "couldn't tell".
A photo where the customer's car can't be picked with confidence is marked held: nothing is erased, and the app shows it as taken.

Reads  WORK/manifest.json (from pull.mjs)
Writes WORK/out/<code>/<id>__<pid>.jpg and WORK/results.json (for push.mjs)
"""
import base64
import io
import json
import os
import re
import sys

import threading
import time
from concurrent.futures import ThreadPoolExecutor

import cv2
import numpy as np
import torch
import torch.nn.functional as F
import torchvision
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps
from torchvision.models.detection import MaskRCNN_ResNet50_FPN_V2_Weights, maskrcnn_resnet50_fpn_v2

WORK = os.environ.get("WORK_DIR", "work")
LAMA = os.environ.get("LAMA_MODEL", "models/big-lama.pt")
MODEL = os.environ.get("CLAUDE_MODEL", "claude-sonnet-5-5")
VEHICLES = {3: "car", 4: "motorcycle", 6: "bus", 8: "truck"}  # COCO labels
MIN_SCORE = 0.5
LOW_SCORE = float(os.environ.get("LOW_SCORE", "0.2"))  # a weaker detection still counts when a number plate sits on it (toy cars)
MAX_REFS = 3
# LaMa runs on each erased region shrunk to at most this many pixels on its long side (CPU time grows with area:
# 1024 took ~17 s per photo on the GitHub runner, 22 Dec). The fill is scaled back up and pasted inside the mask only.
LAMA_MAX = int(os.environ.get("LAMA_MAX", "1024"))
# Claude calls per photo (tokens and time), reported to /admin so the cost per photo can be shown.
FAR_CROWD = int(os.environ.get("FAR_CROWD", "8"))  # this many small, far-away vehicles are a car park: left as they are
USAGE = {}
USAGE_LOCK = threading.Lock()
# Claude questions for different photos are asked at the same time (stage demo: 3-5 photos in one pass).
PARALLEL = int(os.environ.get("CLAUDE_PARALLEL", "6"))
# Number plates, for "Hide my plate" on shared photos: open-image-models (MIT), YOLOv9 plate detector, ONNX.
PLATE_MODEL = os.environ.get("PLATE_MODEL", "yolo-v9-t-640-license-plate-end2end")
PLATE_CONF = float(os.environ.get("PLATE_CONF", "0.3"))

torch.set_grad_enabled(False)
torch.set_num_threads(max(1, os.cpu_count() or 1))


def log(*a):
    print(*a, flush=True)


# ---------- vehicles ----------
def iou(a, b):
    x0, y0, x1, y1 = max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, x1 - x0) * max(0, y1 - y0)
    ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / ua if ua > 0 else 0


DET = None


def vehicles(img):
    """Every vehicle in the photo: box, outline mask, score. Numbered left to right."""
    global DET
    if DET is None:
        DET = maskrcnn_resnet50_fpn_v2(weights=MaskRCNN_ResNet50_FPN_V2_Weights.DEFAULT).eval()
    out = DET([torchvision.transforms.functional.to_tensor(img)])[0]
    found = []
    for b, l, s, m in zip(out["boxes"], out["labels"], out["scores"], out["masks"]):
        if int(l) in VEHICLES and float(s) >= MIN_SCORE:
            found.append({"box": [float(v) for v in b], "mask": (m[0] > 0.5).numpy(), "score": float(s)})
    keep = []  # the same vehicle can come back as both "car" and "truck"
    for v in sorted(found, key=lambda v: -v["score"]):
        if all(iou(v["box"], k["box"]) < 0.7 for k in keep):
            keep.append(v)
    # Second chance: a vehicle the detector was unsure of (toy cars, dust) counts if a number plate sits on it.
    weak = [{"box": [float(v) for v in b], "mask": (m[0] > 0.5).numpy(), "score": float(s), "weak": True}
            for b, l, s, m in zip(out["boxes"], out["labels"], out["scores"], out["masks"])
            if int(l) in VEHICLES and LOW_SCORE <= float(s) < MIN_SCORE]
    for v in sorted(weak, key=lambda v: -v["score"]):
        if all(iou(v["box"], k["box"]) < 0.3 for k in keep):
            W, H = img.size
            on = [b for b in (plates_on(img, v["box"]) or [])
                  if v["box"][0] <= (b[0] + b[2]) / 2 * W <= v["box"][2] and v["box"][1] <= (b[1] + b[3]) / 2 * H <= v["box"][3]]
            if on:
                keep.append(v)
    keep.sort(key=lambda v: (v["box"][0] + v["box"][2]) / 2)
    return keep


def single_ok(img, vs, plate):
    """One vehicle found. Keep it unless a plate says otherwise: its own plate read clearly as someone else's, or the
    driver's plate read somewhere outside it (their car is in the photo but wasn't found)."""
    code, digits = plate_parts(plate)
    if len(digits) < 2:
        return True, "only vehicle"
    for text, conf in (reads_of(img, vs).get(0) or []):
        d = "".join(re.findall(r"\d", text))
        if conf >= OCR_MIN and len(d) >= 2 and digits not in d and d not in digits:
            log(f"  only vehicle, but its plate reads {text} ({conf}) -> held")
            return False, "plate says another car"
    W, H = img.size
    bx = vs[0]["box"]
    outside = [b for b in (plates_on(img) or []) if not (bx[0] <= (b[0] + b[2]) / 2 * W <= bx[2] and bx[1] <= (b[1] + b[3]) / 2 * H <= bx[3])]
    for b in outside[:3]:
        pw, ph = (b[2] - b[0]) * W, (b[3] - b[1]) * H  # a box around the plate, about the size of the car it is on
        ghost = [{"box": [max(0, b[0] * W - pw), max(0, b[1] * H - 2 * ph), min(W, b[2] * W + pw), min(H, b[3] * H + 2 * ph)], "mask": None}]
        for text, conf in (reads_of(img, ghost).get(0) or []):
            if digits in "".join(re.findall(r"\d", text)) and conf >= OCR_MIN:
                log(f"  only vehicle, but the driver's plate {text} is elsewhere in the photo -> held")
                return False, "driver's car not found"
    return True, "only vehicle"


def numbered(img, vs, max_side=1568):
    """A copy for Claude with every vehicle outlined and numbered 1, 2, 3..."""
    s = min(1.0, max_side / max(img.size))
    im = img.resize((round(img.width * s), round(img.height * s))) if s < 1 else img.copy()
    d = ImageDraw.Draw(im)
    lw = max(3, round(max(im.size) / 300))
    fs = max(22, round(max(im.size) / 28))
    try:
        font = ImageFont.load_default(size=fs)
    except TypeError:
        font = ImageFont.load_default()
    for i, v in enumerate(vs, 1):
        x0, y0, x1, y1 = [c * s for c in v["box"]]
        d.rectangle([x0, y0, x1, y1], outline=(255, 214, 0), width=lw)
        tx, ty = x0 + lw, max(0, y0 - fs - 2 * lw)
        d.rectangle([tx, ty, tx + fs * 1.2, ty + fs * 1.3], fill=(255, 214, 0))
        d.text((tx + fs * 0.25, ty + fs * 0.1), str(i), fill=(0, 0, 0), font=font)
    return im


def crop(img, v, pad=0.08):
    x0, y0, x1, y1 = v["box"]
    w, h = x1 - x0, y1 - y0
    return img.crop((max(0, x0 - w * pad), max(0, y0 - h * pad), min(img.width, x1 + w * pad), min(img.height, y1 + h * pad)))


# ---------- number plates (for blurring the plate on a shared copy; the driver's own photo is never changed) ----------
PLATE_NET = None


def plate_net():
    global PLATE_NET
    if PLATE_NET is None:
        try:
            import warnings
            warnings.filterwarnings("ignore")
            from open_image_models import LicensePlateDetector
            PLATE_NET = LicensePlateDetector(detection_model=PLATE_MODEL)
        except Exception as e:  # no detector: the photo is marked "plates unknown", never guessed
            log(f"plate detector unavailable: {e}")
            PLATE_NET = False
    return PLATE_NET


def plates_on(img, box=None):
    """Number plates on one car (its box, a little wider) or on the whole photo.
    Returns boxes as fractions of the photo [x0, y0, x1, y1], [] if none, None if the detector isn't available.
    Looking at the car alone, enlarged to the detector's size, finds plates too small to see in the whole photo."""
    net = plate_net()
    if not net:
        return None
    W, H = img.size
    if box is None:
        x0, y0, x1, y1 = 0, 0, W, H
    else:
        bx0, by0, bx1, by1 = box
        px, py = (bx1 - bx0) * 0.08, (by1 - by0) * 0.08
        x0, y0, x1, y1 = max(0, int(bx0 - px)), max(0, int(by0 - py)), min(W, int(bx1 + px)), min(H, int(by1 + py))
    bgr = np.ascontiguousarray(np.asarray(img.crop((x0, y0, x1, y1)))[:, :, ::-1])
    found = []
    for r in net.predict(bgr):
        if r.confidence < PLATE_CONF:
            continue
        b = r.bounding_box
        found.append([round((x0 + b.x1) / W, 4), round((y0 + b.y1) / H, 4), round((x0 + b.x2) / W, 4), round((y0 + b.y2) / H, 4)])
    return found


# ---------- Claude ----------
CLIENT = None


def jpeg_block(im, max_side=1568):
    s = min(1.0, max_side / max(im.size))
    if s < 1:
        im = im.resize((round(im.width * s), round(im.height * s)))
    buf = io.BytesIO()
    im.convert("RGB").save(buf, "JPEG", quality=85)
    return {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": base64.b64encode(buf.getvalue()).decode()}}


CLIENT_LOCK = threading.Lock()


def ask(content, key, room=1500):  # at 400 tokens an answer could be cut off before it named the car, and the photo was held
    global CLIENT
    with CLIENT_LOCK:
        if CLIENT is None:
            from anthropic import Anthropic

            CLIENT = Anthropic()
    t0 = time.time()
    try:
        r = CLIENT.messages.create(model=MODEL, max_tokens=room, messages=[{"role": "user", "content": content}])
    except Exception as e:  # out of credit, rate limit, network: treated as "couldn't tell", never as a guess
        log(f"  claude unavailable: {type(e).__name__}: {str(e)[:160]}")
        with USAGE_LOCK:
            USAGE.setdefault(key, {"model": MODEL, "calls": 0, "input_tokens": 0, "output_tokens": 0, "ms": 0})["errors"] = 1
        return {}
    with USAGE_LOCK:
        u = USAGE.setdefault(key, {"model": MODEL, "calls": 0, "input_tokens": 0, "output_tokens": 0, "ms": 0})
        u["calls"] += 1
        u["input_tokens"] += getattr(r.usage, "input_tokens", 0) or 0
        u["output_tokens"] += getattr(r.usage, "output_tokens", 0) or 0
        u["ms"] += int((time.time() - t0) * 1000)
    text = "".join(getattr(b, "text", "") for b in r.content)
    if not re.search(r"\{.*\}", text, re.S):
        log(f"  claude gave no JSON ({len(text)} chars)")
    m = re.search(r"\{.*\}", text, re.S)
    try:
        return json.loads(m.group(0)) if m else {}
    except json.JSONDecodeError:
        return {}


def pick(answer, n):
    c = answer.get("car")
    try:
        c = int(c)
    except (TypeError, ValueError):
        return None
    return c - 1 if 1 <= c <= n else None


def closeups(img, vs, side=768):
    """Each numbered vehicle on its own, enlarged, so a small plate is readable."""
    out = []
    for i, v in enumerate(vs, 1):
        c = crop(img, v, pad=0.05)
        s = side / max(c.size)
        if s > 1:
            c = c.resize((round(c.width * s), round(c.height * s)), Image.LANCZOS)
        out += [{"type": "text", "text": f"Vehicle {i}, close up:"}, jpeg_block(c, side)]
    return out


def by_plate(img, vs, plate, key):
    a = ask([
        {"type": "text", "text": "A photo taken on a desert dune. Every vehicle is outlined in yellow and numbered:"},
        jpeg_block(numbered(img, vs)),
        *closeups(img, vs),
        {"type": "text", "text": (
            f'The customer\'s number plate is "{plate}". UAE plates show a letter or number code and up to 5 digits; '
            "the emirate name is small and may be unreadable.\n"
            "Read the plate on each numbered vehicle as well as you can. Which vehicle carries the customer's plate? "
            "Choose it if the code and digits you can read match the customer's plate and no other vehicle's plate "
            "matches as well. If no plate can be read well enough to tell, answer null.\n"
            'Reply with JSON only: {"car": <number or null>, "confidence": "high" | "medium" | "low"}'
        )},
    ], key)
    log(f"  claude by plate: car={a.get('car')} confidence={a.get('confidence')}")
    if a.get("confidence") == "low":
        return None
    return pick(a, len(vs))


def by_look(img, vs, refs, key):
    content = [{"type": "text", "text": "Reference photos of the customer's car:"}]
    content += [jpeg_block(r, 768) for r in refs]
    content += [
        {"type": "text", "text": "New photo. Every vehicle is outlined in yellow and numbered:"},
        jpeg_block(numbered(img, vs)),
        *closeups(img, vs),
        {"type": "text", "text": (
            "Which numbered vehicle in the new photo is the same vehicle as in the reference photos? Compare model, "
            "colour, roof rack, stickers, wheels and any damage. If none matches, or two vehicles look the same and "
            "you can't tell them apart, answer null.\n"
            'Reply with JSON only: {"car": <number or null>, "confidence": "high" | "medium" | "low"}'
        )},
    ]
    a = ask(content, key)
    log(f"  claude by look: car={a.get('car')} confidence={a.get('confidence')}")
    if a.get("confidence") == "low":
        return None
    return pick(a, len(vs))


def plate_crops(img, vs, variants=False):
    """Each vehicle's number plate cut out by the plate detector, enlarged and sharpened, so it is read from a big,
    clear cut-out instead of a few pixels in the whole photo. A plate is given to the smallest vehicle box that holds
    its centre, so a car detected twice, or a car behind another, does not get a second copy of the same plate.
    Returns [(vehicle index, [PIL images])]; with variants, each plate comes as [sharpened, plain] pairs."""
    W, H = img.size
    found = []  # (x0, y0, x1, y1) in pixels, from every vehicle's search
    for v in vs:
        for b in plates_on(img, v["box"]) or []:
            box = (b[0] * W, b[1] * H, b[2] * W, b[3] * H)
            if all(iou(box, f) < 0.5 for f in found):
                found.append(box)
    owner = {}
    for box in found:
        cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2
        holders = [i for i, v in enumerate(vs) if v["box"][0] <= cx <= v["box"][2] and v["box"][1] <= cy <= v["box"][3]]
        if holders:
            i = min(holders, key=lambda k: (vs[k]["box"][2] - vs[k]["box"][0]) * (vs[k]["box"][3] - vs[k]["box"][1]))
            owner.setdefault(i, []).append(box)
    out = []
    for i in sorted(owner):
        crops = []
        for x0, y0, x1, y1 in owner[i][:2]:
            pw, ph = x1 - x0, y1 - y0
            c = img.crop((max(0, int(x0 - pw * 0.25)), max(0, int(y0 - ph * 0.5)), min(W, int(x1 + pw * 0.25)), min(H, int(y1 + ph * 0.5))))
            s = min(6.0, 640 / max(1, c.width))
            if s > 1:
                c = c.resize((round(c.width * s), round(c.height * s)), Image.LANCZOS)
            sharp = ImageOps.autocontrast(c, cutoff=1).filter(ImageFilter.UnsharpMask(radius=2, percent=160, threshold=2))
            crops.append([sharp, c] if variants else sharp)
        out.append((i, crops))
    return out



# ---------- number plates read on the runner (no AI service, no cost) ----------
# fast-plate-ocr (MIT), a small ONNX model trained on plates from many countries, reads each plate cut-out.
OCR_MODEL = os.environ.get("OCR_MODEL", "cct-s-v2-global-model")
OCR_MIN = float(os.environ.get("OCR_MIN", "0.6"))
OCR_EXACT = float(os.environ.get("OCR_EXACT", "0.5"))  # a read of the whole plate, code and digits, may be a little less sure
OCR_NET = None


def ocr_net():
    global OCR_NET
    if OCR_NET is None:
        try:
            from fast_plate_ocr import LicensePlateRecognizer
            OCR_NET = LicensePlateRecognizer(OCR_MODEL)
        except Exception as e:  # no reader: this step is skipped, the others still run
            log(f"plate reader unavailable: {e}")
            OCR_NET = False
    return OCR_NET


def plate_parts(plate):
    """'DUBAI A 47213' -> ('A', '47213'): the code and the digits, the parts printed large on a UAE plate."""
    t = re.sub(r"[^A-Z0-9 ]", " ", str(plate or "").upper())
    words = [w for w in t.split() if w not in {"DUBAI", "ABU", "DHABI", "AD", "SHARJAH", "AJMAN", "UAQ", "RAK", "FUJAIRAH", "UAE", "DXB", "SHJ",
                                        "KSA", "OMAN", "QATAR", "KUWAIT", "BAHRAIN"}]
    digits = "".join(re.findall(r"\d+", " ".join(words)))
    code = "".join(w for w in words if not w.isdigit() and not re.search(r"\d", w))
    return code, digits


def reads_of(img, vs):
    """Every plate the detector finds on each vehicle, read from an enlarged, sharpened cut-out.
    Returns {vehicle index: [(text, lowest character confidence)]}."""
    net = ocr_net()
    if not net:
        return {}
    out = {}
    for i, plates in plate_crops(img, vs, variants=True):
        for pair in plates:
            best = None
            for c in pair:  # the sharpened cut-out and the plain one; the surer read wins
                if getattr(getattr(net, "config", None), "image_color_mode", "rgb") == "grayscale":
                    g = np.asarray(c.convert("L"))[:, :, None]
                else:
                    g = np.ascontiguousarray(np.asarray(c.convert("RGB")))
                try:
                    pr = net.run(g, return_confidence=True)[0]
                except Exception as e:
                    log(f"  plate read failed: {e}")
                    continue
                text = re.sub(r"[^A-Z0-9]", "", str(getattr(pr, "plate", "")).upper())
                probs = getattr(pr, "char_probs", None)
                conf = float(np.min(probs[: len(text)])) if probs is not None and len(text) else 0.0
                if best is None or conf > best[1]:
                    best = (text, round(conf, 3))
            if best:
                out.setdefault(i, []).append(best)
    return out


def by_plate_read(img, vs, plate):
    """Keep the one vehicle whose plate reads as the driver's digits (and code, when it can be read), with every
    character read confidently. Two vehicles that could carry those digits = no decision."""
    code, digits = plate_parts(plate)
    if len(digits) < 2:
        return None, {}
    reads = reads_of(img, vs)
    hits = set()
    for i, rs in reads.items():
        for text, conf in rs:
            d = "".join(re.findall(r"\d", text))
            letters = re.sub(r"\d", "", text)
            exact = bool(code) and text == code + digits  # every character of the driver's plate, in order
            if digits in d and len(d) <= len(digits) + 1 and (conf >= OCR_MIN or (exact and conf >= OCR_EXACT)) and (not code or not letters or code in letters):
                hits.add(i)
    log(f"  plate read: {{{', '.join(f'{i + 1}: {rs}' for i, rs in reads.items())}}} -> {'car ' + str(next(iter(hits)) + 1) if len(hits) == 1 else 'no decision'}")
    return (next(iter(hits)) if len(hits) == 1 else None), reads


COLOUR_WORDS = {"white": "white", "pearl": "white", "black": "black", "silver": "grey", "grey": "grey", "gray": "grey",
                "red": "red", "maroon": "red", "burgundy": "red", "blue": "blue", "navy": "blue", "green": "green",
                "yellow": "yellow", "gold": "yellow", "orange": "orange", "brown": "brown", "beige": "brown", "tan": "brown",
                "bronze": "brown", "sand": "brown"}
COLOUR_MIN = float(os.environ.get("COLOUR_MIN", "0.35"))    # the driver's colour must cover this much of one car...
COLOUR_OTHERS = float(os.environ.get("COLOUR_OTHERS", "0.12"))  # ...and less than this of every other car


def colour_shares(img, v):
    """Share of each colour name over a vehicle's own pixels (its mask, edges trimmed). Reads only the photo."""
    x0, y0, x1, y1 = [int(round(c)) for c in v["box"]]
    m = v["mask"][y0:y1, x0:x1]
    if m.sum() < 200:
        return {}
    h, s_, val = [np.asarray(ch, dtype=np.float32) for ch in img.crop((x0, y0, x1, y1)).convert("HSV").split()]
    h, s_, val = h[m] * (360 / 255), s_[m] / 255, val[m] / 255
    names = np.full(h.shape, "other", dtype=object)
    chroma = (s_ >= 0.25) & (val >= 0.22)
    names[(val < 0.22)] = "black"
    names[(~chroma) & (val >= 0.22) & (val >= 0.72)] = "white"
    names[(~chroma) & (val >= 0.22) & (val < 0.72)] = "grey"
    hue = lambda a, b: chroma & (h >= a) & (h < b)
    names[hue(0, 14) | hue(340, 361)] = "red"
    names[hue(14, 40) & (val < 0.55)] = "brown"
    names[hue(14, 40) & (val >= 0.55)] = "orange"
    names[hue(40, 70)] = "yellow"
    names[hue(70, 170)] = "green"
    names[hue(170, 260)] = "blue"
    n = len(names)
    return {k: float((names == k).sum()) / n for k in set(names.tolist())}


def by_colour_local(img, vs, colour):
    """The colour the driver typed, read from the photo on the runner (no AI service). Keeps a car only when exactly
    one vehicle is clearly that colour and every other vehicle clearly is not. Light colours (white, silver, grey) count
    as one family, so a white car next to a silver one is never decided by colour."""
    words = {COLOUR_WORDS[w] for w in re.findall(r"[a-z]+", colour.lower()) if w in COLOUR_WORDS}
    if len(words) != 1:
        return None, []
    want = next(iter(words))
    family = {"white", "grey"} if want in ("white", "grey") else {want}
    shares = [colour_shares(img, v) for v in vs]
    fits = [i for i, sh in enumerate(shares) if sh.get(want, 0) >= COLOUR_MIN]
    clear = all(sum(sh.get(f, 0) for f in family) < COLOUR_OTHERS for i, sh in enumerate(shares) if i not in fits)
    pick = fits[0] if len(fits) == 1 and clear else None
    log(f"  colour '{want}': {[round(sh.get(want, 0), 2) for sh in shares]} -> {'car ' + str(pick + 1) if pick is not None else 'no decision'}")
    return pick, [round(sh.get(want, 0), 2) for sh in shares]


def by_plate_closeup(img, vs, plate, key):
    """Second try at the plate: only the plates, cut out large and sharp. No call when no plate was found at all."""
    pc = plate_crops(img, vs)
    if not pc:
        return None
    content = [{"type": "text", "text": "Number plates cut out of a photo of cars on a desert dune, enlarged:"}]
    for i, crops in pc:
        content.append({"type": "text", "text": f"Plate on vehicle {i + 1}:"})
        content += [jpeg_block(c, 640) for c in crops]
    content.append({"type": "text", "text": (
        f'The customer\'s number plate is "{plate}". UAE plates show a letter or number code and up to 5 digits; '
        "the emirate name is small and may be unreadable.\n"
        "Read each plate. Which vehicle carries the customer's plate? Choose it only if the code and digits you can read "
        "match the customer's plate and no other plate matches as well. If you can't tell, answer null.\n"
        'Reply with JSON only: {"car": <vehicle number or null>, "confidence": "high" | "medium" | "low"}'
    )})
    a = ask(content, key)
    log(f"  claude plate close-up: car={a.get('car')} confidence={a.get('confidence')} ({len(pc)} plates cut out)")
    if a.get("confidence") not in ("high", "medium"):
        return None
    k = pick(a, len(vs))
    return k if k is not None and any(i == k for i, _ in pc) else None


def by_description(img, vs, colour, model, key):
    """Last try: the colour and model the driver typed. Kept only when exactly one vehicle could be that car.
    Two cars that could both fit = the photo is held: never show the driver someone else's car."""
    a = ask([
        {"type": "text", "text": "A photo taken on a desert dune. Every vehicle is outlined in yellow and numbered:"},
        jpeg_block(numbered(img, vs, 1024)),
        *closeups(img, vs, side=384),
        {"type": "text", "text": (
            f'The customer says their car is: colour "{colour}", model "{model}".\n'
            "For each numbered vehicle, decide whether it could be that car. A vehicle could fit if its colour could be "
            "described that way (in this light) and its make, model or body shape could be that model. Be generous: "
            "list every vehicle that could possibly fit, even if you are unsure.\n"
            'Reply with JSON only: {"could_fit": [<vehicle numbers>], "confidence": "high" | "medium" | "low"}'
        )},
    ], key)
    fits = a.get("could_fit") or []
    try:
        fits = sorted({int(x) for x in fits})
    except (TypeError, ValueError):
        fits = []
    log(f"  claude by description: could fit {fits} confidence={a.get('confidence')}")
    if len(fits) != 1 or a.get("confidence") != "high":
        return None
    return pick({"car": fits[0]}, len(vs))


# ---------- LaMa ----------
LAMA_NET = None


def dilate(mask, k):
    t = torch.from_numpy(mask.astype(np.float32))[None, None]
    t = F.max_pool2d(t, (2 * k + 1, 1), stride=1, padding=(k, 0))  # rows, then columns: the same square, many times faster
    return F.max_pool2d(t, (1, 2 * k + 1), stride=1, padding=(0, k))[0, 0].numpy() > 0


def lama(img, mask):
    """LaMa on one region: img PIL RGB, mask bool array of the same size. Returns PIL RGB."""
    global LAMA_NET
    if LAMA_NET is None:
        LAMA_NET = torch.jit.load(LAMA, map_location="cpu").eval()
    a = np.asarray(img).astype(np.float32) / 255.0
    h, w = mask.shape
    ph, pw = (8 - h % 8) % 8, (8 - w % 8) % 8
    a = np.pad(a, ((0, ph), (0, pw), (0, 0)), mode="symmetric")
    m = np.pad(mask.astype(np.float32), ((0, ph), (0, pw)), mode="symmetric")
    t = torch.from_numpy(a).permute(2, 0, 1)[None]
    tm = torch.from_numpy(m)[None, None]
    out = LAMA_NET(t, tm)[0].permute(1, 2, 0).numpy()[:h, :w]
    return Image.fromarray(np.clip(out * 255, 0, 255).astype(np.uint8))


def fill(region, hole):
    """LaMa on a region of any size (large ones are filled small and enlarged)."""
    s = min(1.0, LAMA_MAX / max(region.size))
    if s == 1:
        return lama(region, hole)
    small = region.resize((round(region.width * s), round(region.height * s)), Image.LANCZOS)
    smask = np.asarray(Image.fromarray(hole.astype(np.uint8) * 255).resize(small.size, Image.NEAREST)) > 0
    return lama(small, smask).resize(region.size, Image.LANCZOS)


ODD_TONES = 0.02  # this share of a fill may be darker or lighter than everything around it


def tone_range(region, around):
    """The darkest and lightest tones the ground and sky around a fill have, with a little room."""
    low, high = np.percentile(np.asarray(region.convert("L"))[around], (0.5, 99.5))
    return low - 12, high + 12


def odd_tones(filled, mask, region, around):
    """The share of the filled-in pixels that are darker or lighter than the ground and sky around them."""
    if around.sum() < 200 or not mask.any():
        return 0.0
    low, high = tone_range(region, around)
    got = np.asarray(filled.convert("L"))[mask]
    return float(((got < low) | (got > high)).mean())


def far_crowd(img, vs, keep):
    """The parked cars far behind the climb (seen from up the dune, the car park shows dozens). When there are FAR_CROWD or more
    vehicles under 2% of the photo's long side and under 30% of the driver's car, they are scenery: erasing them one by one
    smears the background. Returns their numbers; fewer than that are erased like any other car."""
    size = max(img.size)
    kept = vs[keep]["box"][3] - vs[keep]["box"][1]
    far = {i for i, v in enumerate(vs) if i != keep and v["box"][3] - v["box"][1] < min(0.02 * size, 0.3 * kept)}
    return far if len(far) >= FAR_CROWD else set()


def cast_shadow(img, v, k, cars):
    """The shadow a vehicle throws to its side on bright, even ground: pixels clearly darker than the ground around it that touch
    the vehicle. cars = every vehicle's outline together. Returns a mask, empty when the ground is busy or the dark area is
    far bigger than the vehicle or runs on past it."""
    H, W = v["mask"].shape
    x0, y0, x1, y1 = [int(c) for c in v["box"]]
    w, h = x1 - x0, y1 - y0
    none = np.zeros_like(v["mask"])
    cx0, cy0, cx1, cy1 = max(0, x0 - w), max(0, y0 - h // 3), min(W, x1 + w), min(H, y1 + h // 2)
    if cx1 - cx0 < 8 or cy1 - cy0 < 8:
        return none
    lum = np.asarray(img.convert("L").filter(ImageFilter.GaussianBlur(max(1, k / 12))).crop((cx0, cy0, cx1, cy1))).astype(np.float32)
    car = v["mask"][cy0:cy1, cx0:cx1]
    low = max(0, y0 + h // 2 - cy0)  # the ground is what lies beside and below the lower half of the vehicle
    ground = lum[low:][~car[low:]]
    if ground.size < 50:
        return none
    ref = float(np.percentile(ground, 60))
    spread = float(np.percentile(ground, 75) - np.percentile(ground, 45))
    if ref < 90 or spread > 0.2 * ref:  # not bright, even sand
        return none
    free = ~cars[cy0:cy1, cx0:cx1]
    free[: max(0, y0 - cy0)] = False  # nothing above the roof line is a shadow on the ground
    step = max(2, k // 3)  # steps over small gaps (dust, a ridge of sand)
    best = None
    # The shadow's core, then its paler edge, then a piece cut off from it by a cloud of dust, with its edge.
    for limit, reach in ((0.74, 0), (0.82, 0), (0.74, 2 * k), (0.82, 0)):
        dark = (lum < limit * ref) & free
        if best is None:
            seed = dilate(car, max(3, k // 3)) & dark
        elif reach:
            seed = best | (dilate(best, reach) & dark)
            dark = dark | best
        else:
            seed = best
        while True:  # grow from the vehicle through the dark pixels only
            grown = dilate(seed, step) & dark
            if grown.sum() == seed.sum():
                break
            seed = grown
        runs_on = (cx0 > 0 and seed[:, 0].any()) or (cx1 < W and seed[:, -1].any()) or (cy1 < H and seed[-1].any())
        if runs_on or seed.sum() > 1.2 * max(1, car.sum()):  # a hill's shade or a group's shadow, not this vehicle's own
            break
        best = seed
    if best is None:
        return none
    seed = best
    none[cy0:cy1, cx0:cx1] = seed
    return none


def erase(img, vs, keep, leave=()):
    """Erase every vehicle except vs[keep] and the ones to leave. Each one is filled in from its own neighbourhood; while one is
    filled in, the other cars are masked too, so nothing is copied from them."""
    W, H = img.size
    k = max(10, round(max(W, H) * 0.015))
    cars = np.any([v["mask"] for v in vs], axis=0)
    others = np.any([v["mask"] for i, v in enumerate(vs) if i != keep and i not in leave] or [np.zeros((H, W), bool)], axis=0)
    # The customer's car and its own shadow stay. Where that shadow runs into another car's, each dark spot goes with the nearer car.
    own = vs[keep]["mask"]
    dark = cast_shadow(img, vs[keep], k, cars)
    far_from = lambda m: cv2.distanceTransform((~m).astype(np.uint8), cv2.DIST_L2, 3) if m.any() else np.full((H, W), 1e9, np.float32)
    mine = far_from(own) <= far_from(others)
    keep_mask = own | (dilate(dark & mine, 2) & mine)
    masks = {}
    for i, v in enumerate(vs):
        if i == keep or i in leave:
            continue
        # The car's own outline, grown a little, plus its shadow on the sand (below it, and where the sun throws it).
        shadow = np.zeros_like(v["mask"])
        vh = int(v["box"][3] - v["box"][1])
        for dy in range(0, max(1, int(vh * 0.25)), max(1, vh // 40)):
            shadow[dy:] |= v["mask"][: v["mask"].shape[0] - dy]
        masks[i] = dilate(v["mask"] | shadow | cast_shadow(img, v, k, cars), k) & ~keep_mask  # never paint over the customer's car
    out = img.copy()
    todo = dilate(dark & ~mine, k) & ~keep_mask
    for m in masks.values():
        todo |= m
    # Cars whose areas touch are filled in together, so no seam or leftover stays between them.
    n, parts = cv2.connectedComponents(todo.astype(np.uint8))
    open_ground = ~(todo | dilate(cars | keep_mask, k))  # no car and no shadow of one
    for part in range(1, n):
        m = parts == part
        ys, xs = np.nonzero(m)
        if len(xs) == 0:
            continue
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        mw, mh = x1 - x0, y1 - y0
        pad = max(32, round(max(mw, mh) * 0.75))  # a tiny leftover spot still gets enough sand around it (LaMa fails under 17 pixels)
        cx0, cy0, cx1, cy1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
        region = out.crop((cx0, cy0, cx1, cy1))
        rmask = m[cy0:cy1, cx0:cx1]
        hole = (todo | own)[cy0:cy1, cx0:cx1]  # the customer's car is hidden too, so its paint isn't copied into the sand
        filled = fill(region, hole)
        # With the customer's car hidden there is sometimes too little ground left to copy, and the fill turns dark. When it holds
        # tones the ground and sky around it don't have, try again with the car visible and keep whichever fits better.
        around = open_ground[cy0:cy1, cx0:cx1]
        odd = odd_tones(filled, rmask, region, around)
        if odd > ODD_TONES and own[cy0:cy1, cx0:cx1].any():
            mine_here = own[cy0:cy1, cx0:cx1]
            second = fill(region, hole & ~mine_here)
            # Whatever odd patch is left is filled once more, now from the fresh ground around it.
            low, high = tone_range(region, around)
            lum = np.asarray(second.convert("L"))
            spot = dilate(((lum < low) | (lum > high)) & rmask, k) & ~mine_here
            ns, spots = cv2.connectedComponents(spot.astype(np.uint8))
            for i in range(1, ns):  # close in on each patch, so the ground next to it fills the frame
                sy, sx = np.nonzero(spots == i)
                sp = max(64, 2 * max(sx.max() - sx.min(), sy.max() - sy.min()))
                bx = (max(0, int(sx.min()) - sp), max(0, int(sy.min()) - sp), min(region.width, int(sx.max()) + sp), min(region.height, int(sy.max()) + sp))
                near = region.copy()
                near.paste(second, (0, 0), Image.fromarray(rmask.astype(np.uint8) * 255))
                near = near.crop(bx)
                m1 = (spots == i)[bx[1]:bx[3], bx[0]:bx[2]]
                third = fill(near, m1 | mine_here[bx[1]:bx[3], bx[0]:bx[2]])
                second.paste(third, bx[:2], Image.fromarray(m1.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(2)))
            if odd_tones(second, rmask, region, around) < odd:
                filled, rmask = second, rmask | spot
        soft = Image.fromarray(rmask.astype(np.uint8) * 255).filter(ImageFilter.GaussianBlur(2))
        region.paste(filled, (0, 0), soft)
        out.paste(region, (cx0, cy0))
    return out


# ---------- one claim code ----------
def process(entry):
    code, plate, results = entry["code"], (entry.get("plate") or "").strip(), []
    if entry.get("removeOthers") is False:  # the driver chose to keep other cars: nothing to erase
        return [{"code": code, "id": p["id"], "pid": p["pid"], "src": p["file"], "vehicles": None, "status": "ready", "erased": 0, "how": "driver kept other cars",
                 "plates": plates_on(ImageOps.exif_transpose(Image.open(p["file"])).convert("RGB"))} for p in entry["photos"]]
    items = []
    for p in entry["photos"]:
        img = ImageOps.exif_transpose(Image.open(p["file"])).convert("RGB")
        vs = vehicles(img)
        items.append({**p, "img": img, "vs": vs, "keep": None, "how": None})
        log(f"{code} {p['id']}: {len(vs)} vehicles")

    have_claude = bool(os.environ.get("ANTHROPIC_API_KEY"))
    # Pass 0: read the plates on the runner itself (enlarged, sharpened cut-outs; free and fast).
    for it in items:
        if len(it["vs"]) == 1:
            ok, why = single_ok(it["img"], it["vs"], plate) if plate else (True, "only vehicle")
            it["keep"], it["how"] = (0, why) if ok else (None, None)
            it["held_why"] = None if ok else why
        elif plate:
            k, it["reads"] = by_plate_read(it["img"], it["vs"], plate)
            if k is not None:
                it["keep"], it["how"] = k, "plate read"
    # Pass 1: Claude by plate, where the read couldn't decide (every photo's question at the same time).
    ask_plate = [it for it in items if it["keep"] is None and len(it["vs"]) > 1 and plate and have_claude]
    with ThreadPoolExecutor(max_workers=PARALLEL) as ex:
        picks = list(ex.map(lambda it: by_plate(it["img"], it["vs"], plate, (code, it["id"])), ask_plate))
    for it, k in zip(ask_plate, picks):
        if k is not None:
            it["keep"], it["how"] = k, "plate"
    # Learn the car from the shots where the plate matched (or, if none, from shots with only one vehicle).
    refs = [crop(it["img"], it["vs"][it["keep"]]) for it in items if it["how"] in ("plate read", "plate")]
    if not refs:
        refs = [crop(it["img"], it["vs"][it["keep"]]) for it in items if it["how"] == "only vehicle"]
    refs = sorted(refs, key=lambda r: -r.width * r.height)[:MAX_REFS]
    # Pass 2: by look, for angles where the plate couldn't be read (again all at once).
    ask_look = [it for it in items if it["keep"] is None and len(it["vs"]) > 1 and refs and have_claude]
    with ThreadPoolExecutor(max_workers=PARALLEL) as ex:
        picks = list(ex.map(lambda it: by_look(it["img"], it["vs"], refs, (code, it["id"])), ask_look))
    for it, k in zip(ask_look, picks):
        if k is not None:
            it["keep"], it["how"] = k, "look"
    # Pass 3: the colour and model the driver typed, only when exactly one vehicle could be that car.
    colour, model = (entry.get("colour") or "").strip(), (entry.get("model") or "").strip()
    use_desc = os.environ.get("MATCH_BY_DESCRIPTION", "0") == "1"  # off until it has been measured
    ask_desc = [it for it in items if use_desc and it["keep"] is None and len(it["vs"]) > 1 and colour and model and have_claude]
    with ThreadPoolExecutor(max_workers=PARALLEL) as ex:
        picks = list(ex.map(lambda it: by_description(it["img"], it["vs"], colour, model, (code, it["id"])), ask_desc))
    for it, k in zip(ask_desc, picks):
        if k is not None:
            it["keep"], it["how"] = k, "colour and model"
    # Pass 4: the typed colour read on the runner, when Claude could not be reached or was not asked.
    if os.environ.get("MATCH_BY_COLOUR", "0") == "1" and colour:  # off: on the test set it decided nothing
        for it in items:
            if it["keep"] is None and len(it["vs"]) > 1:
                k, _ = by_colour_local(it["img"], it["vs"], colour)
                if k is not None:
                    it["keep"], it["how"] = k, "colour"

    os.makedirs(f"{WORK}/out/{code}", exist_ok=True)
    for it in items:
        base = {"code": code, "id": it["id"], "pid": it["pid"], "src": it["file"], "vehicles": len(it["vs"]), "claude": USAGE.get((code, it["id"])),
                "plates_read": sum(len(r) for r in (it.get("reads") or {}).values())}
        if not it["vs"]:
            results.append({**base, "status": "ready", "erased": 0, "how": "no vehicles", "plates": plates_on(it["img"])})
            continue
        if it["keep"] is None:
            if not have_claude:  # no API key yet: leave the photo waiting for a later run, don't hold it back
                results.append({**base, "status": "waiting", "erased": 0, "how": "no Claude key"})
                continue
            results.append({**base, "status": "held", "erased": 0, "how": "customer's car not identified"})
            continue
        leave = far_crowd(it["img"], it["vs"], it["keep"])
        n = len(it["vs"]) - 1 - len(leave)
        img = erase(it["img"], it["vs"], it["keep"], leave) if n else it["img"]
        out = f"{WORK}/out/{code}/{it['id']}__{it['pid']}.jpg"
        img.save(out, "JPEG", quality=88)
        pl = plates_on(img, it["vs"][it["keep"]]["box"])
        results.append({**base, "status": "ready", "erased": n, "how": it["how"], "file": out, "plates": pl})
        log(f"{code} {it['id']}: kept {it['keep'] + 1} ({it['how']}), erased {n}, left {len(leave)} far away, plates found {'?' if pl is None else len(pl)}")
    return results


# ---------- drone shots: file each one under the driver whose plate it shows ----------
def norm(p):
    return re.sub(r"[^A-Z0-9]", "", str(p or "").upper())


def by_plates(img, vs, plates, key):
    """Which numbered vehicle carries which of tonight's customers' plates. Returns {vehicle index: plate entry}."""
    listed = "\n".join(f"- {p['plate']}" for p in plates)
    content = [
        {"type": "text", "text": "A drone photo taken over desert dunes. Every vehicle is outlined in yellow and numbered:"},
        jpeg_block(numbered(img, vs)),
        *closeups(img, vs),
        {"type": "text", "text": (
            "These are the number plates of today's customers:\n" + listed + "\n"
            "UAE plates show a letter or number code and up to 5 digits; the emirate name is small and may be unreadable.\n"
            "For each numbered vehicle whose plate you can read, say which listed plate it is, if any. Only match when "
            "the code and digits you read match that listed plate. Leave out vehicles whose plate you can't read.\n"
            'Reply with JSON only: {"matches": [{"car": <number>, "plate": "<plate exactly as listed>", '
            '"confidence": "high" | "medium" | "low"}]}'
        )},
    ]
    # Room to finish: at 400 tokens the answer could be cut off, which read as "no customer's plate" and the photo was
    # deleted. An answer that still can't be read is asked for once more.
    a = ask(content, key, 1500) or ask(content, key, 1500)
    by = {norm(p["plate"]): p for p in plates}
    found = {}
    for m in a.get("matches") or []:
        if not isinstance(m, dict) or m.get("confidence") == "low":
            continue
        i, p = pick(m, len(vs)), by.get(norm(m.get("plate")))
        if i is not None and p is not None:
            found[i] = p
    log(f"  claude drone: {len(found)} of {len(vs)} vehicles matched a customer's plate")
    return found


def drone_reads(img, vs, plates):
    """Drone shots: read each vehicle's plate on the runner and file it under the one customer whose digits (and code)
    it shows. A read that fits two customers is left out."""
    reads = reads_of(img, vs)
    found = {}
    for i, rs in reads.items():
        fits = set()
        for text, conf in rs:
            if conf < OCR_MIN:
                continue
            d, letters = "".join(re.findall(r"\d", text)), re.sub(r"\d", "", text)
            for p in plates:
                code, digits = plate_parts(p["plate"])
                if len(digits) >= 2 and digits in d and len(d) <= len(digits) + 1 and (not code or not letters or code in letters):
                    fits.add(p["code"])
        if len(fits) == 1:
            found[i] = next(p for p in plates if p["code"] in fits)
    log(f"  drone plate read: {len(found)} of {len(vs)} vehicles placed")
    return found


def new_id():
    return "".join(np.random.choice(list("abcdefghijklmnopqrstuvwxyz0123456789"), 10))


def process_drone(photos, plates):
    results = []
    have_claude = bool(os.environ.get("ANTHROPIC_API_KEY"))
    for p in photos:
        base = {"unsorted": p["path"], "pid": p["pid"], "src": p["file"]}
        if not have_claude:
            results.append({**base, "status": "waiting", "how": "no Claude key"})
            continue
        img = ImageOps.exif_transpose(Image.open(p["file"])).convert("RGB")
        vs = vehicles(img)
        found = drone_reads(img, vs, plates) if vs and plates else {}
        if vs and plates and len(found) < len(vs):  # Claude for the vehicles the read couldn't place
            more = by_plates(img, vs, plates, ("drone", p["id"]))
            for i, pl in more.items():
                if i not in found and pl["code"] not in {x["code"] for x in found.values()}:
                    found[i] = pl
        base["claude"] = USAGE.get(("drone", p["id"]))
        base["vehicles"] = len(vs)
        if not found:
            results.append({**base, "status": "discard", "how": "no customer's plate in this photo"})
            log(f"drone {p['id']}: {len(vs)} vehicles, no match: deleted")
            continue
        for i, pl in found.items():
            erase_others = pl["removeOthers"] and len(vs) > 1
            leave = far_crowd(img, vs, i) if erase_others else set()
            n = len(vs) - 1 - len(leave) if erase_others else 0
            out_img = erase(img, vs, i, leave) if n else img
            nid = new_id()
            os.makedirs(f"{WORK}/out/{pl['code']}", exist_ok=True)
            out = f"{WORK}/out/{pl['code']}/{nid}__{p['pid']}.jpg"
            out_img.save(out, "JPEG", quality=88)
            results.append({**base, "code": pl["code"], "id": nid, "status": "ready", "filed": True,
                            "claude": base["claude"] if i == next(iter(found)) else None,
                            "erased": n, "how": "drone, plate", "file": out,
                            "plates": plates_on(out_img, vs[i]["box"])})
            log(f"drone {p['id']}: filed under {pl['code']}, erased {n}, left {len(leave)} far away")
    return results


def main():
    manifest = json.load(open(f"{WORK}/manifest.json"))
    results = []
    for entry in manifest:
        try:
            results += process(entry)
        except Exception as e:  # one bad code must not stop the night's run
            log(f"{entry['code']}: failed: {e}")
    if os.path.exists(f"{WORK}/drone.json"):
        d = json.load(open(f"{WORK}/drone.json"))
        try:
            results += process_drone(d["photos"], d["plates"])
        except Exception as e:
            log(f"drone shots: failed: {e}")
    json.dump(results, open(f"{WORK}/results.json", "w"), indent=2)
    log(f"erase: " + ", ".join(f"{sum(r['status'] == k for r in results)} {k}" for k in ("ready", "held", "waiting", "discard")))


if __name__ == "__main__":
    sys.exit(main())
