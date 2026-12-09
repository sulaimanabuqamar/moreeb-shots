"use client";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import { useEffect, useRef, useState } from "react";
import { newPhotoId, newPid, normalizeCode, photoPath } from "@/lib/codes";
import {
  type Box,
  decodeToCanvas,
  detectFaces,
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
  view: string; // review image (faces already pixelated)
  state: "ready" | "uploading" | "done" | "error";
  error?: string;
};

const MAX_BATCH = 8;

export default function Shoot() {
  const [pin, setPin] = useState("");
  const [pinOk, setPinOk] = useState<boolean | null>(null);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState("");
  const [pid, setPid] = useState("");

  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState("");
  const [codeMsg, setCodeMsg] = useState("");

  const [detector, setDetector] = useState<"loading" | "ready" | "unavailable">("loading");
  const [items, setItems] = useState<Item[]>([]);
  const [processing, setProcessing] = useState(0);
  const [checked, setChecked] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [doneCount, setDoneCount] = useState<number | null>(null);
  const bases = useRef(new Map<string, HTMLCanvasElement>());

  // Photographer identity: an anonymous ID kept on this phone. No names.
  useEffect(() => {
    try {
      let p = localStorage.getItem("ms_pid");
      if (!p) {
        p = newPid();
        localStorage.setItem("ms_pid", p);
      }
      setPid(p);
      const saved = localStorage.getItem("ms_pin") || "";
      if (saved) checkPin(saved);
      else setPinOk(false);
    } catch {
      setPinOk(false);
    }
  }, []);

  useEffect(() => {
    if (!pinOk) return;
    loadFaceDetector().then((fa) => setDetector(fa ? "ready" : "unavailable"));
  }, [pinOk]);

  async function checkPin(p: string) {
    const r = await fetch("/api/pin", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin: p }),
    });
    if (r.ok) {
      setPin(p);
      setPinOk(true);
      try {
        localStorage.setItem("ms_pin", p);
      } catch {}
    } else {
      setPinOk(false);
      setPinError("That PIN is not right.");
    }
  }

  async function checkCode() {
    const c = normalizeCode(codeInput);
    setCodeMsg("");
    if (!c) return setCodeMsg("That is not a claim code. Codes look like MS-7KQ2.");
    const r = await fetch(`/api/code?code=${c}`).then((x) => x.json());
    if (r.exists) setCode(c);
    else setCodeMsg("No consent on record for this code. Do not photograph this car.");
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
        const auto = fa ? await detectFaces(src, fa) : [];
        const id = newPhotoId();
        const s = Math.min(1, REVIEW_MAX / Math.max(src.width, src.height));
        const base = document.createElement("canvas");
        base.width = Math.round(src.width * s);
        base.height = Math.round(src.height * s);
        base.getContext("2d")!.drawImage(src, 0, 0, base.width, base.height);
        bases.current.set(id, base);
        const view = drawView(id, src.width, auto, []);
        setItems((xs) => [...xs, { id, file, w: src.width, h: src.height, auto, manual: [], view, state: "ready" }]);
      } catch {
        alert(`Could not read ${file.name}`);
      } finally {
        setProcessing((n) => n - 1);
      }
    }
  }

  function tap(item: Item, e: React.MouseEvent<HTMLImageElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * item.w;
    const y = ((e.clientY - r.top) / r.height) * item.h;
    const side = Math.min(item.w, item.h) * 0.1;
    const manual = [...item.manual, { x: x - side / 2, y: y - side / 2, w: side, h: side, manual: true }];
    update(item.id, { manual, view: drawView(item.id, item.w, item.auto, manual) });
    setChecked(false);
  }

  function update(id: string, patch: Partial<Item>) {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  function remove(id: string) {
    bases.current.delete(id);
    setItems((xs) => xs.filter((x) => x.id !== id));
  }

  async function uploadAll() {
    setUploading(true);
    let ok = 0;
    for (const it of items) {
      if (it.state === "done") continue;
      update(it.id, { state: "uploading", error: undefined });
      try {
        const { fullJpeg, previewJpeg } = await exportPhoto(it.file, [...it.auto, ...it.manual]);
        const opts = {
          access: "private" as const,
          handleUploadUrl: "/api/upload",
          clientPayload: JSON.stringify({ pin }),
          contentType: "image/jpeg",
        };
        await upload(photoPath(code, it.id, pid, "preview"), previewJpeg, opts);
        await upload(photoPath(code, it.id, pid, "full"), fullJpeg, opts);
        await fetch("/api/uploaded", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ code, id: it.id, pid, pin }),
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
    setChecked(false);
    setDoneCount(null);
  }

  // ---------- screens ----------
  if (pinOk === null) return <p className="text-sm text-ink/60">Loading…</p>;

  if (!pinOk)
    return (
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          checkPin(pinInput.trim());
        }}
      >
        <h1 className="text-3xl font-black text-dusk">Photographer</h1>
        <p className="text-sm text-ink/70">Enter the photographer PIN you were given.</p>
        <input
          className="input"
          inputMode="numeric"
          placeholder="PIN"
          value={pinInput}
          onChange={(e) => {
            setPinInput(e.target.value);
            setPinError("");
          }}
        />
        {pinError && <p className="text-sm font-semibold text-red-700">{pinError}</p>}
        <button className="btn" disabled={!pinInput.trim()}>
          Continue
        </button>
      </form>
    );

  const allDone = items.length > 0 && items.every((i) => i.state === "done");
  const totalFaces = items.reduce((n, i) => n + i.auto.length + i.manual.length, 0);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black text-dusk">Shoot</h1>
        <Link href="/ledger" className="text-sm text-dune-dark underline">
          My ledger · {pid}
        </Link>
      </div>

      {/* Step 1: claim code */}
      {!code ? (
        <section className="card space-y-3">
          <h2 className="font-bold">1 · Read the driver&apos;s claim code</h2>
          <p className="text-sm text-ink/70">
            Only photograph a car whose driver shows you a claim code. No code, no photos.
          </p>
          <input
            className="input"
            placeholder="MS-XXXX"
            autoCapitalize="characters"
            autoComplete="off"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
          />
          {codeMsg && <p className="text-sm font-semibold text-red-700">{codeMsg}</p>}
          <button className="btn" onClick={checkCode} disabled={!codeInput.trim()}>
            Check code
          </button>
        </section>
      ) : (
        <section className="card flex items-center justify-between">
          <div>
            <p className="text-xs text-ink/60">Consent on record ✓</p>
            <p className="font-mono text-2xl font-black text-dusk">{code}</p>
          </div>
          {!uploading && !allDone && (
            <button className="text-sm text-dune-dark underline" onClick={nextCar}>
              Change
            </button>
          )}
        </section>
      )}

      {/* Step 2: photos */}
      {code && !allDone && (
        <section className="card space-y-3">
          <h2 className="font-bold">2 · Add this car&apos;s photos</h2>
          <p className="text-xs text-ink/60">
            Face detector:{" "}
            {detector === "ready" ? (
              <b className="text-green-700">on</b>
            ) : detector === "loading" ? (
              "loading…"
            ) : (
              <b className="text-red-700">unavailable: tap every face yourself</b>
            )}
            . Up to {MAX_BATCH} photos per car.
          </p>
          <label className="btn-light cursor-pointer">
            {processing > 0 ? `Blurring faces… (${processing})` : "Choose photos"}
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              disabled={processing > 0 || uploading || items.length >= MAX_BATCH || detector === "loading"}
              onChange={(e) => {
                addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </section>
      )}

      {/* Step 3: review */}
      {items.length > 0 && (
        <section className="space-y-3">
          {!allDone && (
            <div className="rounded-2xl bg-dusk/90 p-4 text-sm text-white">
              <b>3 · Check every photo.</b> Faces found and blurred: {totalFaces}. If you can still see any
              face, <b>tap it</b> to blur it. Cars only: remove photos that are mainly people.
            </div>
          )}
          {items.map((it) => (
            <figure key={it.id} className="card space-y-2 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={it.view}
                alt="Photo with faces blurred"
                className="w-full touch-manipulation rounded-xl"
                onClick={(e) => it.state === "ready" && tap(it, e)}
              />
              <figcaption className="flex items-center justify-between text-xs text-ink/70">
                <span>
                  {it.auto.length} auto · {it.manual.length} tapped
                  {it.state === "uploading" && " · uploading…"}
                  {it.state === "done" && " · uploaded ✓"}
                  {it.state === "error" && ` · failed: ${it.error}`}
                </span>
                {it.state === "ready" && (
                  <span className="flex gap-3">
                    {it.manual.length > 0 && (
                      <button
                        className="underline"
                        onClick={() => {
                          const manual = it.manual.slice(0, -1);
                          update(it.id, { manual, view: drawView(it.id, it.w, it.auto, manual) });
                        }}
                      >
                        Undo tap
                      </button>
                    )}
                    <button className="text-red-700 underline" onClick={() => remove(it.id)}>
                      Remove
                    </button>
                  </span>
                )}
              </figcaption>
            </figure>
          ))}
        </section>
      )}

      {/* Step 4: upload */}
      {items.length > 0 && !allDone && (
        <section className="card space-y-3">
          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-1 size-5 accent-[#3b1d0c]"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
            />
            <span>I checked every photo: it shows the car, and no face is visible.</span>
          </label>
          <button className="btn" disabled={!checked || uploading || processing > 0} onClick={uploadAll}>
            {uploading ? "Uploading…" : `Upload ${items.filter((i) => i.state !== "done").length} photos to ${code}`}
          </button>
        </section>
      )}

      {doneCount !== null && allDone && (
        <section className="card space-y-3 text-center">
          <p className="text-lg font-bold text-dusk">
            {doneCount} photo{doneCount === 1 ? "" : "s"} uploaded to {code}
          </p>
          <p className="text-sm text-ink/70">
            The driver finds them with their code. Unbought photos are deleted after 24 hours.
          </p>
          <button className="btn" onClick={nextCar}>
            Next car
          </button>
          <Link href="/ledger" className="btn-light">
            My ledger
          </Link>
        </section>
      )}
    </div>
  );
}
