# Toy-car test set for the stage demo: openly licensed RC-car photos from Wikimedia Commons, with the two stage plates
# pasted on (A 47 = the driver's car, K 90 = the other car), at the size of our printed sheet: letters 3.5 cm tall, so the
# plate is about 12 cm wide, roughly 60% of a 1:10 car's width seen from the front. Every plate is made up and listed.
import json
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageEnhance, ImageStat, ImageFilter
from plates import FONT_B
SRC = "/mnt/user-data/uploads/Moreeb Shots video/_checks/rc/"

def stage_plate(code, digits, w=240, h=100):
    im = Image.new("RGB", (w, h), (250, 250, 248)); d = ImageDraw.Draw(im)
    d.rectangle([2, 2, w - 3, h - 3], outline=(20, 20, 20), width=5)
    f = ImageFont.truetype(FONT_B, int(h * 0.62))
    t = f"{code} {digits}"; tw = d.textlength(t, font=f)
    d.text(((w - tw) / 2, h * 0.14), t, font=f, fill=(20, 20, 20))
    return im

def put(img, box, code, digits):
    W, H = img.size
    x0, y0, x1, y1 = int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)
    p = stage_plate(code, digits).resize((x1 - x0, y1 - y0), Image.LANCZOS)
    lum = ImageStat.Stat(img.crop((x0, y0, x1, y1)).convert("L")).mean[0]
    p = Image.eval(p, lambda v: int(v * max(0.6, min(1.0, 0.5 + lum / 255))))
    img.paste(p, (x0, y0)); return round(x1 - x0)

cases = []
def real(name, src, plates, target_xy, kind, colour, model, vehicles):
    img = Image.open(SRC + src).convert("RGB")
    if max(img.size) > 1920: img.thumbnail((1920, 1920))
    added = [{"plate": f"{c} {d}", "box": b, "px_wide": put(img, b, c, d)} for b, c, d in plates]
    img.save(f"rc/{name}.jpg", quality=92)
    cases.append({"file": f"rc/{name}.jpg", "source": src, "kind": kind, "vehicles": vehicles, "target_xy": target_xy,
                  "plate": "A 47", "colour": colour, "model": model, "added_plates": added, "set": "rc"})

real("t01", "rc15.jpg", [((0.075, 0.715, 0.15, 0.765), "A", "47"), ((0.515, 0.585, 0.575, 0.625), "K", "90")], [0.24, 0.66], "table height, two toy race cars, front plates", "Yellow", "NASCAR toy car", 3)
real("t02", "rc15.jpg", [((0.075, 0.715, 0.15, 0.765), "K", "90"), ((0.515, 0.585, 0.575, 0.625), "A", "47")], [0.66, 0.56], "table height, driver's car further back", "White", "NASCAR toy car", 3)
real("t03", "rc16.jpg", [((0.075, 0.70, 0.13, 0.75), "A", "47"), ((0.525, 0.645, 0.585, 0.69), "K", "90")], [0.26, 0.66], "side on, same colour toy cars", "White", "NASCAR toy car", 2)
real("t04", "rc63.jpg", [((0.29, 0.835, 0.385, 0.875), "K", "90"), ((0.705, 0.82, 0.80, 0.86), "A", "47")], [0.75, 0.85], "from above at 45 degrees, two toy buggies, people", "Blue and orange", "toy buggy", 2)
real("t05", "rc31.jpg", [((0.29, 0.645, 0.36, 0.695), "A", "47"), ((0.805, 0.655, 0.865, 0.705), "K", "90")], [0.29, 0.66], "table height, two toy race cars on a model track", "Red", "toy race car", 2)
real("t06", "rc52.jpg", [((0.63, 0.895, 0.72, 0.945), "A", "47"), ((0.10, 0.305, 0.14, 0.325), "K", "90")], [0.69, 0.92], "near and far, dust and sun", "Green and white", "toy buggy", 3)

def cut(src, box):
    im = Image.open(SRC + src).convert("RGB"); W, H = im.size
    return im.crop((int(box[0] * W), int(box[1] * H), int(box[2] * W), int(box[3] * H)))

def comp(name, bg_src, bg_box, inserts, target, kind, colour, model):
    bg = cut(bg_src, bg_box).resize((1600, 1200), Image.LANCZOS)
    added, xy = [], None
    for k, (src, box, pbox, code, digits, x, y, w, mirror) in enumerate(inserts):
        car = cut(src, box)
        if mirror:  # mirror the car, then put the plate on, so its letters read the right way
            car = ImageOps.mirror(car); pbox = (1 - pbox[2], pbox[1], 1 - pbox[0], pbox[3])
        pw = put(car, pbox, code, digits)
        s = w * 1600 / car.width; car = car.resize((round(car.width * s), round(car.height * s)), Image.LANCZOS)
        px, py = int(x * 1600 - car.width / 2), int(y * 1200 - car.height / 2)
        bg.paste(car, (px, py))
        added.append({"plate": f"{code} {digits}", "insert": src, "px_wide": round(pw * s)})
        if k == target: xy = [round(x, 4), round(y, 4)]
    bg.save(f"rc/{name}.jpg", quality=92)
    cases.append({"file": f"rc/{name}.jpg", "source": f"composite: ground from {bg_src}, cars from " + ", ".join(i[0] for i in inserts),
                  "kind": kind, "vehicles": len(inserts), "target_xy": xy, "plate": "A 47", "colour": colour, "model": model, "added_plates": added, "set": "rc"})

BLUE = ("rc19.jpg", (0.26, 0.21, 0.83, 0.66), (0.70, 0.74, 0.88, 0.84))   # plate on the front bumper, in the crop's own fractions
BUGGY = ("rc08.jpg", (0.17, 0.22, 0.75, 0.69), (0.40, 0.66, 0.62, 0.76))
SAND = ("rc08.jpg", (0.0, 0.75, 1.0, 1.0))
comp("t07", *SAND, [(*BLUE, "A", "47", 0.30, 0.50, 0.38, False), (*BUGGY, "K", "90", 0.72, 0.52, 0.36, False)], 0, "table height, car and buggy, 20 cm apart", "Blue", "toy sports car")
comp("t08", *SAND, [(*BLUE, "K", "90", 0.30, 0.50, 0.38, False), (*BLUE, "A", "47", 0.72, 0.52, 0.38, True)], 1, "two identical toy cars, only the plate differs", "Blue", "toy sports car")
comp("t09", *SAND, [(*BUGGY, "A", "47", 0.28, 0.62, 0.22, False), (*BLUE, "K", "90", 0.70, 0.40, 0.42, False)], 0, "driver's toy car smaller and further away", "Green and red", "toy buggy")
comp("t10", *SAND, [(*BLUE, "A", "47", 0.50, 0.50, 0.34, False), (*BLUE, "K", "90", 0.82, 0.56, 0.30, True)], 0, "two identical toy cars close together", "Blue", "toy sports car")
json.dump(cases, open("cases-rc.json", "w"), indent=1)
print(len(cases))
