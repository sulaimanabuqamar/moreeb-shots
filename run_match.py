# Runs the erase job's car matching (no erasing) on test cases and scores it against the marked target car.
# old = Claude reads the plate on the whole photo (the job as live on 22 Dec); a photo alone has no look references.
# new = plates read on the runner from enlarged cut-outs first (fast-plate-ocr), then Claude by plate,
#       then the typed colour read on the runner (only when exactly one car clearly fits).
# Usage: python run_match.py cases.json old|new out.json
import json, os, sys, time
sys.path.insert(0, os.environ["REPO"] + "/worker")
import erase as E
from PIL import Image, ImageOps
cases, mode, outp = json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3]
if mode == "old":
    E.LOW_SCORE = 1.0  # the job as live on 22 Dec: no second-chance detection
res = []
for c in cases:
    img = ImageOps.exif_transpose(Image.open(c["file"])).convert("RGB")
    vs = E.vehicles(img)
    key = (mode, c["file"])
    t0 = time.time()
    keep, how, reads, cshares = None, None, {}, None
    if len(vs) == 1:
        ok, why = E.single_ok(img, vs, c["plate"]) if mode == "new" else (True, "only vehicle")
        keep, how = (0, why) if ok else (None, None)
    elif len(vs) > 1:
        if mode == "new":
            keep, reads = E.by_plate_read(img, vs, c["plate"])
            how = "plate read" if keep is not None else None
        if keep is None:
            keep = E.by_plate(img, vs, c["plate"], key)
            how = "claude plate" if keep is not None else None
        if keep is None and mode == "new" and c.get("colour") and os.environ.get("MATCH_BY_COLOUR", "0") == "1":  # off in the live job
            keep, cshares = E.by_colour_local(img, vs, c["colour"])
            how = "colour" if keep is not None else None
    tx, ty = c["target_xy"]
    W, H = img.size
    hit = None
    if keep is not None:
        b = vs[keep]["box"]
        hit = b[0] <= tx * W <= b[2] and b[1] <= ty * H <= b[3]
    u = E.USAGE.get(key, {})
    r = {"file": c["file"], "set": c.get("set"), "kind": c.get("kind"), "vehicles": len(vs), "kept": None if keep is None else keep + 1,
         "how": how, "result": "held" if keep is None else ("right" if hit else "WRONG"), "secs": round(time.time() - t0, 1),
         "plates_read": {str(i + 1): rs for i, rs in reads.items()}, "colour": cshares, "claude_calls": u.get("calls", 0), "claude_error": bool(u.get("errors")),
         "in": u.get("input_tokens", 0), "out": u.get("output_tokens", 0),
         "boxes": [[round(x) for x in v["box"]] + (["weak"] if v.get("weak") else []) for v in vs]}
    print(json.dumps(r), flush=True)
    res.append(r)
json.dump(res, open(outp, "w"), indent=1)
tin = sum(r["in"] for r in res); tout = sum(r["out"] for r in res)
usd = tin / 1e6 * float(os.environ.get("PRICE_IN", "2")) + tout / 1e6 * float(os.environ.get("PRICE_OUT", "10"))
print("SUMMARY", mode, {k: sum(r["result"] == k for r in res) for k in ("right", "WRONG", "held")}, "claude errors", sum(r["claude_error"] for r in res), "tokens", tin, tout, "AED", round(usd * 3.6725, 4))
