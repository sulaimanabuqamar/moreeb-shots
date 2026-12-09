"use client";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import { useEffect, useRef, useState } from "react";
import { filePath, newPhotoId, normalizeCode, photoPath, type Part } from "@/lib/codes";
import {
  type Box,
  blurRect,
  decodeToCanvas,
  detectFaces,
  detectGlass,
  loadCarDetector,
  exportPhoto,
  loadFaceDetector,
  pixelate,
  REVIEW_MAX,
} from "@/lib/imaging";

type Item = {
  id: string;
  file: File;
  w: number;
  h: number;
  auto: Box[];
  manual: Box[];
  view: string; // review image, faces already pixelated
  // Car windows: blurred automatically, tapped by the photographer, confirmed none, or still missing.
  windows: "auto" | "tapped" | "none" | "missing";
  state: "ready" | "uploading" | "done" | "error";
  error?: string;
};

const MAX_BATCH = 8;

type Mode = "blur-glass" | "blur-face" | "blur-plate" | "own-face" | "own-plate";
const MODE_LABEL: Record<Mode, string> = {
  "blur-glass": "Blur a window",
  "blur-face": "Blur a face",
  "blur-plate": "Blur a plate",
  "own-face": "Driver's face",
  "own-plate": "This car's plate",
};

export default function Photographer() {
  const [pid, setPid] = useState<string | null>(null); // null = loading, "" = not signed in
  const [pidInput, setPidInput] = useState("");
  const [pidError, setPidError] = useState("");

  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState("");
  const [codeMsg, setCodeMsg] = useState("");
  const [allow, setAllow] = useState({ face: false, plate: false });
  const [mode, setMode] = useState<Mode>("blur-glass");

  const [detector, setDetector] = useState<"loading" | "ready" | "unavailable">("loading");
  const [items, setItems] = useState<Item[]>([]);
  const [processing, setProcessing] = useState(0);
  const [checked, setChecked] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [doneCount, setDoneCount] = useState<number | null>(null);
  const bases = useRef(new Map<string, HTMLCanvasElement>());

  useEffect(() => {
    let saved = "";
    try {
      saved = localStorage.getItem("ms_pid") || "";
    } catch {}
    if (!saved) return setPid("");
    // Show the screen straight away with the saved code; check it in the background.
    setPid(saved);
    fetch(`/api/photographer?pid=${saved}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.exists) {
          try {
            localStorage.removeItem("ms_pid");
          } catch {}
          setPid("");
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!pid) return;
    loadFaceDetector().then((fa) => setDetector(fa ? "ready" : "unavailable"));
    loadCarDetector(); // window-band blur; loads in parallel
  }, [pid]);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setPidError("");
    const j = await fetch(`/api/photographer?pid=${encodeURIComponent(pidInput)}`).then((r) => r.json());
    if (!j.exists) return setPidError("That photographer code doesn't exist. Check it, or get a new one.");
    try {
      localStorage.setItem("ms_pid", j.pid);
    } catch {}
    setPid(j.pid);
  }

  function signOut() {
    try {
      localStorage.removeItem("ms_pid");
    } catch {}
    nextCar();
    setPid("");
  }

  async function checkCode(e: React.FormEvent) {
    e.preventDefault();
    const c = normalizeCode(codeInput);
    setCodeMsg("");
    if (!c) return setCodeMsg("That isn't a claim code. Codes look like MS-7KQ2.");
    const r = await fetch(`/api/code?code=${c}`).then((x) => x.json());
    if (r.exists) {
      setCode(c);
      setAllow({ face: !!r.showFace, plate: !!r.showPlate });
      setMode("blur-glass");
    } else setCodeMsg("No consent on record for this code. Don't photograph this car.");
  }

  function drawView(id: string, w: number, auto: Box[], manual: Box[]) {
    const base = bases.current.get(id)!;
    const c = document.createElement("canvas");
    c.width = base.width;
    c.height = base.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(base, 0, 0);
    const s = base.width / w;
    for (const b of [...auto, ...manual]) pixelate(ctx, b, s);
    // Outline the driver's own marked face / plate so the photographer can see the mark.
    ctx.lineWidth = Math.max(2, c.width / 240);
    ctx.strokeStyle = "#faf7f2";
    for (const b of [...auto, ...manual].filter((x) => x.own)) {
      const r = blurRect(b, s, c.width, c.height);
      ctx.strokeRect(r.x, r.y, r.w, r.h);
    }
    return c.toDataURL("image/jpeg", 0.8);
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const files = Array.from(list).slice(0, MAX_BATCH - items.length);
    setDoneCount(null);
    setChecked(false);
    const fa = detector === "ready" ? await loadFaceDetector() : null;
    for (const file of files) {
      setProcessing((n) => n + 1);
      try {
        const src = await decodeToCanvas(file);
        const cm = await loadCarDetector();
        const glass: Box[] = cm ? await detectGlass(src, cm) : [];
        const faces: Box[] = (fa ? await detectFaces(src, fa, glass) : []).map((b) => ({ ...b, kind: "face" as Part }));
        const auto = [...glass, ...faces];
        const id = newPhotoId();
        const s = Math.min(1, REVIEW_MAX / Math.max(src.width, src.height));
        const base = document.createElement("canvas");
        base.width = Math.round(src.width * s);
        base.height = Math.round(src.height * s);
        base.getContext("2d")!.drawImage(src, 0, 0, base.width, base.height);
        bases.current.set(id, base);
        const view = drawView(id, src.width, auto, []);
        setItems((xs) => [
          ...xs,
          { id, file, w: src.width, h: src.height, auto, manual: [], view, windows: glass.length ? "auto" : "missing", state: "ready" },
        ]);
      } catch {
        setCodeMsg(`Couldn't read ${file.name}.`);
      } finally {
        setProcessing((n) => n - 1);
      }
    }
  }

  function update(id: string, patch: Partial<Item>) {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  function tap(item: Item, e: React.MouseEvent<HTMLImageElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * item.w;
    const y = ((e.clientY - r.top) / r.height) * item.h;
    const kind: Part | "glass" = mode === "blur-glass" ? "glass" : mode.endsWith("plate") ? "plate" : "face";
    const own = mode.startsWith("own");
    const m = Math.min(item.w, item.h);
    // Windows are wide bands, plates are wide and short, faces are square.
    // Faces behind a windscreen are small: a tapped face box is 5% of the short side (about 70 px on a 2048 px photo).
    const bw = kind === "glass" ? m * 0.34 : kind === "plate" ? m * 0.16 : m * 0.05;
    const bh = kind === "glass" ? m * 0.16 : kind === "plate" ? m * 0.06 : m * 0.05;
    let auto = item.auto;
    let manual = item.manual;
    if (own) {
      // Only one face and one plate per photo can be the driver's own. Clear the old mark first.
      const unmark = (bs: Box[]) => bs.map((b) => ((b.kind ?? "face") === kind ? { ...b, own: false } : b));
      auto = unmark(auto);
      manual = unmark(manual);
      const hitIn = (bs: Box[]) =>
        bs.findIndex((b) => (b.kind ?? "face") === kind && x >= b.x - b.w * 0.4 && x <= b.x + b.w * 1.4 && y >= b.y - b.h * 0.4 && y <= b.y + b.h * 1.4);
      const ia = hitIn(auto);
      const im = ia < 0 ? hitIn(manual) : -1;
      if (ia >= 0) auto = auto.map((b, i) => (i === ia ? { ...b, own: true } : b));
      else if (im >= 0) manual = manual.map((b, i) => (i === im ? { ...b, own: true } : b));
      else manual = [...manual, { x: x - bw / 2, y: y - bh / 2, w: bw, h: bh, manual: true, kind, own: true }];
    } else {
      manual = [...manual, { x: x - bw / 2, y: y - bh / 2, w: bw, h: bh, manual: true, kind }];
    }
    update(item.id, {
      auto,
      manual,
      view: drawView(item.id, item.w, auto, manual),
      ...(kind === "glass" ? { windows: "tapped" as const } : {}),
    });
    setChecked(false);
  }

  function remove(id: string) {
    bases.current.delete(id);
    setItems((xs) => xs.filter((x) => x.id !== id));
  }

  async function uploadAll() {
    if (!pid) return;
    setUploading(true);
    let ok = 0;
    for (const it of items) {
      if (it.state === "done") continue;
      update(it.id, { state: "uploading", error: undefined });
      try {
        const { fullJpeg, previewJpeg, own, meta } = await exportPhoto(it.file, [...it.auto, ...it.manual], allow);
        const opts = {
          access: "private" as const,
          handleUploadUrl: "/api/upload",
          clientPayload: JSON.stringify({ pid }),
          contentType: "image/jpeg",
        };
        await upload(photoPath(code, it.id, pid, "preview"), previewJpeg, opts);
        await upload(photoPath(code, it.id, pid, "full"), fullJpeg, opts);
        // Only if the driver opted in: their own face / plate crop, and where it sits. Nothing else unblurred.
        for (const part of ["face", "plate"] as Part[]) {
          const blob = own[part];
          if (blob) await upload(filePath(code, it.id, pid, `own-${part}.jpg`), blob, opts);
        }
        if (own.face || own.plate)
          await upload(
            filePath(code, it.id, pid, "boxes.json"),
            new Blob([JSON.stringify(meta)], { type: "application/json" }),
            { ...opts, contentType: "application/json" },
          );
        await fetch("/api/uploaded", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code, id: it.id, pid }),
        });
        update(it.id, { state: "done" });
        ok++;
      } catch (e) {
        update(it.id, { state: "error", error: (e as Error).message });
      }
    }
    setUploading(false);
    setDoneCount(ok);
  }

  function nextCar() {
    bases.current.clear();
    setItems([]);
    setCode("");
    setCodeInput("");
    setCodeMsg("");
    setChecked(false);
    setDoneCount(null);
    setAllow({ face: false, plate: false });
    setMode("blur-glass");
  }

  // ---------- screens ----------
  // First paint (before the saved code is read, a few ms): a static heading, never a blank page.
  if (pid === null) return <h1 className="display text-[34px] leading-none">Photographer</h1>;

  if (!pid)
    return (
      <div>
        <h1 className="display text-[34px] leading-none">Photographer</h1>
        <form className="mt-8 grid gap-3" onSubmit={signIn}>
          <label htmlFor="pid" className="text-[15px] text-stone">
            Enter your photographer code
          </label>
          <input
            id="pid"
            className="field"
            placeholder="P-4KQ7ZD"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            value={pidInput}
            onChange={(e) => {
              setPidInput(e.target.value);
              setPidError("");
            }}
          />
          {pidError && <p className="text-[15px] text-alert">{pidError}</p>}
          <button className="btn mt-1" disabled={!pidInput.trim()}>
            Continue
          </button>
        </form>
        <p className="mt-6 text-center text-[15px] text-stone">
          I don&apos;t have one.{" "}
          <Link href="/photographer/new" className="link font-semibold text-char">
            Get a photographer code
          </Link>
        </p>
      </div>
    );

  const allDone = items.length > 0 && items.every((i) => i.state === "done");
  const pending = items.filter((i) => i.state !== "done").length;

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <h1 className="display text-[34px] leading-none">Shoot</h1>
        <span className="wide text-sm font-bold">{pid}</span>
      </div>
      <p className="mt-2 flex gap-4 text-[15px] text-stone">
        <Link href="/ledger" className="link">
          My earnings
        </Link>
        <button onClick={signOut} className="link">
          Switch code
        </button>
      </p>

      {!code ? (
        <form className="mt-8 grid gap-3" onSubmit={checkCode}>
          <label htmlFor="claim" className="text-[15px] text-stone">
            The driver&apos;s code
          </label>
          <input
            id="claim"
            className="field"
            placeholder="MS-7KQ2"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            value={codeInput}
            onChange={(e) => {
              setCodeInput(e.target.value);
              setCodeMsg("");
            }}
          />
          {codeMsg && <p className="text-[15px] font-semibold text-alert">{codeMsg}</p>}
          <button className="btn mt-1" disabled={!codeInput.trim()}>
            Check code
          </button>
          <p className="mt-2 text-[15px] text-stone">Only photograph a car whose driver shows you a code.</p>
        </form>
      ) : (
        <div className="mt-8 flex items-start justify-between gap-4 border-y border-line py-4">
          <div>
            <p className="text-[17px] leading-snug">
              The driver of <span className="wide font-bold">{code}</span> has agreed to be photographed.
            </p>
            {(allow.face || allow.plate) && (
              <p className="mt-1 text-[15px] text-stone">
                They chose to show their {allow.face && allow.plate ? "face and plate" : allow.face ? "face" : "plate"}
              </p>
            )}
          </div>
          {!uploading && !allDone && (
            <button className="link text-[15px] text-stone" onClick={nextCar}>
              Change
            </button>
          )}
        </div>
      )}

      {code && !allDone && (
        <div className="mt-4">
          <label
            className={`btn-outline cursor-pointer ${processing > 0 || items.length >= MAX_BATCH || detector === "loading" ? "pointer-events-none opacity-40" : ""}`}
          >
            {processing > 0
              ? "Blurring faces…"
              : detector === "loading"
                ? "Loading face blur…"
                : items.length
                  ? "Add more photos"
                  : "Choose photos"}
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              disabled={processing > 0 || uploading || items.length >= MAX_BATCH || detector === "loading"}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          {detector === "unavailable" && (
            <p className="mt-2 text-[15px] text-alert">Face blur couldn&apos;t load. Tap every face to blur it.</p>
          )}
        </div>
      )}

      {items.length > 0 && !allDone && (
        <div className="mt-8">
          <p className="text-[15px] leading-relaxed">
            Car windows and faces are blurred on this phone. Check every photo: tap any window, face or number plate
            that is still visible.
            {(allow.face || allow.plate) &&
              ` This driver chose to show their own ${allow.face && allow.plate ? "face and plate" : allow.face ? "face" : "plate"}: pick "${allow.face ? "Driver's face" : "This car's plate"}" and tap it, so only theirs can be shown.`}
          </p>
          <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="What a tap does">
            {(["blur-glass", "blur-face", "blur-plate", ...(allow.face ? ["own-face"] : []), ...(allow.plate ? ["own-plate"] : [])] as Mode[]).map(
              (m) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => setMode(m)}
                  className={`rounded-full border px-4 py-2 text-[15px] font-semibold transition-colors ${mode === m ? "border-char bg-char text-warm" : "border-char/15 text-char"}`}
                >
                  {MODE_LABEL[m]}
                </button>
              ),
            )}
          </div>
        </div>
      )}

      {items.length > 0 && (
        <div className="mt-4 grid gap-5">
          {items.map((it) => (
            <figure key={it.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={it.view}
                alt="Photo with faces blurred"
                className="w-full touch-manipulation rounded-2xl"
                onClick={(e) => it.state === "ready" && tap(it, e)}
              />
              <figcaption className="mt-2 flex items-center justify-between text-sm text-stone">
                <span>
                  {it.state === "uploading" && "Uploading…"}
                  {it.state === "done" && "Uploaded"}
                  {it.state === "error" && <span className="text-alert">Failed: {it.error}</span>}
                  {it.state === "ready" &&
                    `${
                      it.windows === "auto"
                        ? `Windows blurred on ${it.auto.filter((b) => b.kind === "glass").length} ${it.auto.filter((b) => b.kind === "glass").length === 1 ? "car" : "cars"}`
                        : it.windows === "tapped"
                          ? "Windows blurred by hand"
                          : it.windows === "none"
                            ? "No car windows"
                            : "No car found"
                    }, ${it.auto.filter((b) => b.kind !== "glass").length + it.manual.filter((b) => b.kind !== "glass").length} more ${
                      [...it.auto, ...it.manual].filter((b) => b.kind !== "glass").length === 1 ? "blur" : "blurs"
                    }${
                      [...it.auto, ...it.manual].some((b) => b.own && (b.kind ?? "face") === "face") ? ", driver's face marked" : ""
                    }${[...it.auto, ...it.manual].some((b) => b.own && b.kind === "plate") ? ", plate marked" : ""}`}
                </span>
                {it.state === "ready" && (
                  <span className="flex gap-4">
                    {it.manual.length > 0 && (
                      <button
                        className="link"
                        onClick={() => {
                          const manual = it.manual.slice(0, -1);
                          update(it.id, { manual, view: drawView(it.id, it.w, it.auto, manual) });
                        }}
                      >
                        Undo
                      </button>
                    )}
                    <button className="link" onClick={() => remove(it.id)}>
                      Remove
                    </button>
                  </span>
                )}
              </figcaption>
              {it.state === "ready" && it.windows === "missing" && (
                <div className="mt-2 text-[15px] leading-snug">
                  No car was found automatically. Choose &quot;Blur a window&quot; and tap each car window, or confirm
                  there are none.
                  <button
                    className="link mt-2 block font-semibold"
                    onClick={() => update(it.id, { windows: "none" })}
                  >
                    No car windows in this photo
                  </button>
                </div>
              )}
            </figure>
          ))}
        </div>
      )}

      {items.length > 0 && !allDone && (
        <div className="mt-8 grid gap-4">
          <label className="flex items-start gap-4 text-[16px] leading-snug">
            <input
              type="checkbox"
              className="mt-0.5 size-6 shrink-0 accent-[#262320]"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>I checked every photo. No face, number plate or person behind the glass is visible.</span>
          </label>
          {items.some((i) => i.windows === "missing" && i.state !== "done") && (
            <p className="text-[15px] text-alert">Blur the car windows in every photo before uploading.</p>
          )}
          <button
            className="btn"
            disabled={
              !checked || uploading || processing > 0 || items.some((i) => i.windows === "missing" && i.state !== "done")
            }
            onClick={uploadAll}
          >
            {uploading ? "Uploading…" : `Upload ${pending} ${pending === 1 ? "photo" : "photos"}`}
          </button>
        </div>
      )}

      {doneCount !== null && allDone && (
        <div className="mt-8">
          <p className="display text-2xl">
            {doneCount} {doneCount === 1 ? "photo" : "photos"} sent to {code}
          </p>
          <p className="mt-2 text-[15px] text-stone">
            The driver finds them with their code. Photos nobody buys are deleted after 24 hours.
          </p>
          <button className="btn mt-6" onClick={nextCar}>
            Next car
          </button>
        </div>
      )}
    </div>
  );
}
