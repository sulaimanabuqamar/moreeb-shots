"use client";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import { useEffect, useRef, useState } from "react";
import { newPhotoId, normalizeCode, photoPath } from "@/lib/codes";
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
  view: string; // review image, faces already pixelated
  state: "ready" | "uploading" | "done" | "error";
  error?: string;
};

const MAX_BATCH = 8;

export default function Photographer() {
  const [pid, setPid] = useState<string | null>(null); // null = loading, "" = not signed in
  const [pidInput, setPidInput] = useState("");
  const [pidError, setPidError] = useState("");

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

  useEffect(() => {
    let saved = "";
    try {
      saved = localStorage.getItem("ms_pid") || "";
    } catch {}
    if (!saved) return setPid("");
    fetch(`/api/photographer?pid=${saved}`)
      .then((r) => r.json())
      .then((j) => setPid(j.exists ? j.pid : ""))
      .catch(() => setPid(""));
  }, []);

  useEffect(() => {
    if (!pid) return;
    loadFaceDetector().then((fa) => setDetector(fa ? "ready" : "unavailable"));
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
    if (r.exists) setCode(c);
    else setCodeMsg("No consent on record for this code. Don't photograph this car.");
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
    const side = Math.min(item.w, item.h) * 0.1;
    const manual = [...item.manual, { x: x - side / 2, y: y - side / 2, w: side, h: side, manual: true }];
    update(item.id, { manual, view: drawView(item.id, item.w, item.auto, manual) });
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
        const { fullJpeg, previewJpeg } = await exportPhoto(it.file, [...it.auto, ...it.manual]);
        const opts = {
          access: "private" as const,
          handleUploadUrl: "/api/upload",
          clientPayload: JSON.stringify({ pid }),
          contentType: "image/jpeg",
        };
        await upload(photoPath(code, it.id, pid, "preview"), previewJpeg, opts);
        await upload(photoPath(code, it.id, pid, "full"), fullJpeg, opts);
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
  }

  // ---------- screens ----------
  if (pid === null) return null;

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
  const faces = items.reduce((n, i) => n + i.auto.length + i.manual.length, 0);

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
        <div className="panel mt-8 flex items-center justify-between">
          <div>
            <p className="text-sm text-stone">Consent on record</p>
            <p className="display text-2xl">{code}</p>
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
            className={`btn-quiet cursor-pointer ${processing > 0 || items.length >= MAX_BATCH || detector === "loading" ? "pointer-events-none opacity-40" : ""}`}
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
        <p className="mt-8 text-[15px] leading-relaxed">
          {faces} {faces === 1 ? "face" : "faces"} blurred. Check every photo. If a face is still visible, tap it.
        </p>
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
                    `${it.auto.length} found${it.manual.length ? `, ${it.manual.length} tapped` : ""}`}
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
            <span>I checked every photo. It shows the car and no face is visible.</span>
          </label>
          <button className="btn" disabled={!checked || uploading || processing > 0} onClick={uploadAll}>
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
