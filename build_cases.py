# Builds the car-matching test set: 17 real multi-car photos + 15 composites, every plate made up.
import json, os, sys, random
sys.path.insert(0, "/home/claude/bench")
from plates import paste
from PIL import Image, ImageFilter, ImageDraw, ImageOps
RAW = "/mnt/user-data/uploads/Moreeb Shots video/_checks/raw/"
DET = json.load(open("/mnt/user-data/uploads/Moreeb Shots video/_checks/det/detect.json"))
OUT = "/home/claude/bench/test/"
DRIVER = ("A", "47213")
OTHERS = [("K", "90321"), ("B", "58402"), ("C", "13579"), ("D", "24680"), ("M", "36912")]
cases = []

def veh(n):
    return DET[f"raw/w{n}.jpg"]["vehicles"]

def inside(pl, box, W, H):
    cx, cy = (pl[0] + pl[2]) / 2 * W, (pl[1] + pl[3]) / 2 * H
    return box[0] <= cx <= box[2] and box[1] <= cy <= box[3]

def real(n, t, colour, model, kind):
    img = Image.open(RAW + f"w{n}.jpg").convert("RGB")
    W, H = img.size
    vs = veh(n)
    added, done, k = [], [], 0
    for i, v in enumerate(vs):
        for pl in v["plates"]:
            if any(abs(pl[0] - p[0]) < 0.01 and abs(pl[1] - p[1]) < 0.01 for p in done):
                continue
            if not inside(pl, v["box"], W, H):
                continue
            code, digits = DRIVER if i == t else OTHERS[k % len(OTHERS)]
            if i != t:
                k += 1
            paste(img, pl, code, digits)
            done.append(pl)
            added.append({"vehicle": i + 1, "plate": f"DUBAI {code} {digits}", "px_wide": round((pl[2] - pl[0]) * W)})
    b = vs[t]["box"]
    fn = f"{OUT}r{n}.jpg"
    img.save(fn, quality=92)
    cases.append({"file": f"test/r{n}.jpg", "source": f"raw/w{n}.jpg", "kind": kind, "vehicles": len(vs), "target": t + 1,
                  "target_xy": [round((b[0] + b[2]) / 2 / W, 4), round((b[1] + b[3]) / 2 / H, 4)],
                  "plate": "DUBAI A 47213", "colour": colour, "model": model, "added_plates": added})

def cut(n, flip=False):
    img = Image.open(RAW + f"w{n}.jpg").convert("RGB")
    v = veh(n)[0]
    x0, y0, x1, y1 = [int(c) for c in v["box"]]
    pad = 0.06
    w, h = x1 - x0, y1 - y0
    X0, Y0, X1, Y1 = max(0, int(x0 - w * pad)), max(0, int(y0 - h * pad)), min(img.width, int(x1 + w * pad)), min(img.height, int(y1 + h * pad))
    c = img.crop((X0, Y0, X1, Y1))
    m = Image.new("L", c.size, 0)
    ImageDraw.Draw(m).ellipse([c.width * 0.02, c.height * 0.02, c.width * 0.98, c.height * 0.98], fill=255)
    m = m.filter(ImageFilter.GaussianBlur(max(2, c.width * 0.04)))
    pls = [[(p[0] * img.width - X0) / c.width, (p[1] * img.height - Y0) / c.height, (p[2] * img.width - X0) / c.width, (p[3] * img.height - Y0) / c.height] for p in v["plates"]]
    if flip:
        c, m = ImageOps.mirror(c), ImageOps.mirror(m)
        pls = [[1 - p[2], p[1], 1 - p[0], p[3]] for p in pls]
    return c, m, pls

def comp(name, bg, inserts, target, colour, model, kind):
    """inserts: list of (src, cx, cy, width_frac, flip). target: 0 = the background's car, k = k-th insert."""
    img = Image.open(RAW + f"w{bg}.jpg").convert("RGB")
    W, H = img.size
    bv = veh(bg)[0]
    boxes = [bv["box"]]
    platebox = [[[p[0], p[1], p[2], p[3]] for p in bv["plates"]]]
    for src, cx, cy, wf, flip in inserts:
        c, m, pls = cut(src, flip)
        nw = int(W * wf); nh = int(c.height * nw / c.width)
        c = c.resize((nw, nh), Image.LANCZOS); m = m.resize((nw, nh), Image.LANCZOS)
        x, y = int(cx * W - nw / 2), int(cy * H - nh / 2)
        img.paste(c, (x, y), m)
        boxes.append([x + nw * 0.06, y + nh * 0.06, x + nw * 0.94, y + nh * 0.94])
        platebox.append([[(x + p[0] * nw) / W, (y + p[1] * nh) / H, (x + p[2] * nw) / W, (y + p[3] * nh) / H] for p in pls])
    added, k = [], 0
    for i, pls in enumerate(platebox):
        for pl in pls[:1]:
            code, digits = DRIVER if i == target else OTHERS[k % len(OTHERS)]
            if i != target:
                k += 1
            paste(img, pl, code, digits)
            added.append({"vehicle": f"{'background' if i == 0 else 'insert ' + str(i)}", "plate": f"DUBAI {code} {digits}", "px_wide": round((pl[2] - pl[0]) * W)})
    b = boxes[target]
    fn = f"{OUT}{name}.jpg"
    img.save(fn, quality=92)
    cases.append({"file": f"test/{name}.jpg", "source": f"composite: background raw/w{bg}.jpg, cars from " + ", ".join(f"raw/w{s}.jpg{' (mirrored)' if f else ''}" for s, *_, f in inserts),
                  "kind": kind, "vehicles": 1 + len(inserts), "target": "background car" if target == 0 else f"insert {target}",
                  "target_xy": [round((b[0] + b[2]) / 2 / W, 4), round((b[1] + b[3]) / 2 / H, 4)],
                  "plate": "DUBAI A 47213", "colour": colour, "model": model, "added_plates": added})

# ---- real photos (target index is 0-based in detection order, left to right)
real("006", 0, "Black", "Lexus LX", "dust, near, same car seen twice")
real("016", 0, "White", "Nissan Patrol", "near and far, through a windscreen")
real("018", 1, "White", "Nissan Patrol", "two white SUVs, target far up the slope")
real("023", 0, "White", "Toyota Land Cruiser", "far, steep dune")
real("026", 0, "Black and red", "Dune buggy", "far, by the water")
real("031", 0, "Orange", "Jeep Wrangler", "four jeeps, beach")
real("034", 2, "White", "SUV", "very far, four cars")
real("042", 1, "Orange", "Rally car", "rally, dust, people")
real("053", 0, "Red and white", "Mercedes truck", "truck and a far car")
real("063", 3, "Silver", "Toyota Land Cruiser", "through a windscreen")
real("068", 4, "White", "Toyota Land Cruiser", "sunset dust, same colour cars")
real("069", 2, "White", "Toyota Land Cruiser", "sunset, very far")
real("070", 0, "White", "Toyota Land Cruiser", "six cars, same colour")
real("071", 2, "White", "Toyota Land Cruiser", "three same colour, no plate on target")
real("072", 0, "White", "Toyota Land Cruiser", "sunset, same colour")
real("073", 2, "White", "Toyota Land Cruiser", "three same colour, from above the slope")
real("074", 1, "White", "Toyota Land Cruiser", "three same colour, close")
# ---- composites
comp("c01", "014", [("013", 0.18, 0.62, 0.28, False)], 0, "White", "Toyota Land Cruiser", "composite, two colours, no plate on target")
comp("c02", "065", [("065", 0.25, 0.55, 0.20, True)], 0, "White", "Toyota Land Cruiser", "composite, two identical cars, plates")
comp("c03", "058", [("054", 0.82, 0.70, 0.25, False)], 0, "White", "Toyota Land Cruiser", "composite, SUV and van, no plate on target")
comp("c04", "052", [("049", 0.22, 0.62, 0.14, False)], 1, "White", "Toyota Land Cruiser", "composite, small far car next to a truck")
comp("c05", "045", [("013", 0.17, 0.68, 0.22, False)], 1, "Blue", "Volkswagen Touareg", "composite, buggy and rally car")
comp("c06", "000", [("048", 0.20, 0.55, 0.22, False)], 0, "Teal", "Mercedes truck", "composite, plates on both")
comp("c07", "057", [("065", 0.72, 0.55, 0.18, False)], 0, "White", "Toyota Land Cruiser", "composite, near and far same colour, sunset")
comp("c08", "054", [("014", 0.85, 0.35, 0.18, False)], 0, "Silver", "Mercedes van", "composite, van with plate and a far SUV")
comp("c09", "048", [("000", 0.80, 0.45, 0.16, False)], 0, "Blue", "Hummer", "composite, dust, plates")
comp("c10", "027", [("045", 0.20, 0.72, 0.22, False)], 0, "Red", "Polaris RZR", "composite, two buggies")
comp("c11", "013", [("054", 0.88, 0.30, 0.16, False)], 0, "Blue", "Volkswagen Touareg", "composite, rally car with plate and a far van")
comp("c12", "049", [("049", 0.40, 0.25, 0.35, True)], 0, "White", "Toyota Land Cruiser", "composite, two identical cars, no plates")
comp("c13", "014", [("058", 0.80, 0.30, 0.22, False)], 0, "White", "Toyota Land Cruiser", "composite, two white Land Cruisers, no plates")
comp("c14", "052", [("013", 0.20, 0.70, 0.22, False), ("054", 0.45, 0.40, 0.16, False)], 2, "Silver", "Mercedes van", "composite, three vehicles")
comp("c15", "058", [("065", 0.15, 0.40, 0.16, True), ("014", 0.80, 0.80, 0.24, False)], 0, "White", "Toyota Land Cruiser", "composite, three white SUVs, no plates")
random.seed(7)
idx = list(range(len(cases)))
random.shuffle(idx)
for j, i in enumerate(idx):
    cases[i]["set"] = "dev" if j % 2 == 0 else "final"
json.dump(cases, open("/home/claude/bench/cases.json", "w"), indent=1)
print(len(cases), sum(c["set"] == "dev" for c in cases), "dev")
