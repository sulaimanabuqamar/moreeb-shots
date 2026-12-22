# Runs the erase job's car matching (no erasing) on test cases, the old way or the new way, and scores it.
# Old = plate read on the whole photo, then by look (no references when the photo is alone) -> held.
# New = + plate re-read from enlarged cut-outs, + colour and model when exactly one car fits.
# Usage: python run_match.py cases.json old|new out.json
import json, os, sys, time
sys.path.insert(0, os.environ["REPO"] + "/worker")
import erase as E
from PIL import Image, ImageOps
cases, mode, outp = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
res = []
for c in cases:
    img = ImageOps.exif_transpose(Image.open(c["file"])).convert("RGB")
    vs = E.vehicles(img)
    key = (mode, c["file"])
    t0 = time.time()
    keep, how = None, None
    if len(vs) == 1:
        keep, how = 0, "only vehicle"
    elif len(vs) > 1:
        keep = E.by_plate(img, vs, c["plate"], key)
        how = "plate" if keep is not None else None
        if keep is None and mode == "new":
            keep = E.by_plate_closeup(img, vs, c["plate"], key)
            how = "plate close-up" if keep is not None else None
        if keep is None and mode == "new":
            keep = E.by_description(img, vs, c["colour"], c["model"], key)
            how = "colour and model" if keep is not None else None
    # ground truth: the target box centre inside the kept vehicle's box
    tx, ty = c["target_xy"]
    W, H = img.size
    hit = None
    if keep is not None:
        b = vs[keep]["box"]
        hit = b[0] <= tx * W <= b[2] and b[1] <= ty * H <= b[3]
    u = E.USAGE.get(key, {})
    r = {"file": c["file"], "set": c.get("set"), "kind": c.get("kind"), "vehicles": len(vs), "kept": None if keep is None else keep + 1,
         "how": how, "result": "held" if keep is None else ("right" if hit else "WRONG"), "secs": round(time.time() - t0, 1),
         "calls": u.get("calls", 0), "in": u.get("input_tokens", 0), "out": u.get("output_tokens", 0)}
    print(json.dumps(r), flush=True)
    res.append(r)
json.dump(res, open(outp, "w"), indent=1)
tin = sum(r["in"] for r in res); tout = sum(r["out"] for r in res)
usd = tin / 1e6 * float(os.environ.get("PRICE_IN", "3")) + tout / 1e6 * float(os.environ.get("PRICE_OUT", "15"))
print("SUMMARY", mode, {k: sum(r["result"] == k for r in res) for k in ("right", "WRONG", "held")}, "tokens", tin, tout, "USD", round(usd, 4), "AED", round(usd * 3.6725, 4))
