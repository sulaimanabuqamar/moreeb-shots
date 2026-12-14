"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import { useEffect, useState } from "react";
import { PROCESSING_MINUTES, newPhotoId, normalizeCode, photoPath } from "@/lib/codes";
import { decodeToCanvas, exportPhoto, REVIEW_MAX } from "@/lib/imaging";
import { reportError, track } from "@/lib/beta";
import FeedbackSheet, { firstAsk } from "@/components/FeedbackSheet";
import DutyPanel, { type Req } from "@/components/DutyPanel";

type Item = {
  id: string;
  file: File;
  view: string; // small review image
  state: "ready" | "uploading" | "done" | "error";
  error?: string;
};

// A photographer may shoot a car many times and upload when done.
const MAX_BATCH = 30;
const MAX_DRONE = 100;

function Photographer() {
  const [pid, setPid] = useState<string | null>(null); // null = loading, "" = not signed in
  const [pidInput, setPidInput] = useState("");
  const [pidError, setPidError] = useState("");

  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState("");
  const [codeMsg, setCodeMsg] = useState("");
  const [drone, setDrone] = useState(false); // drone shots: no driver code, sorted by plate by the erase job

  const [items, setItems] = useState<Item[]>([]);
  const [processing, setProcessing] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [doneCount, setDoneCount] = useState<number | null>(null);
  const [askFeedback, setAskFeedback] = useState(false);
  const [req, setReq] = useState<Req | null>(null); // the driver request this upload is for, if any
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    let saved = "";
    try {
      saved = localStorage.getItem("ms_pid") || "";
    } catch {}
    // Opened from a driver's code screen ("Take the photos myself"): one person does both sides on one phone.
    const own = normalizeCode(new URLSearchParams(window.location.search).get("code") || "");
    if (own) {
      setCodeInput(own);
      const go = (p: string) => {
        setPid(p);
        checkCodeValue(own);
      };
      if (saved) go(saved);
      else
        fetch("/api/photographer/new", { method: "POST" })
          .then((r) => r.json())
          .then((j) => {
            if (!j.pid) return setPid("");
            try {
              localStorage.setItem("ms_pid", j.pid);
            } catch {}
            track("photographer_created", { pid: j.pid, own: true });
            go(j.pid);
          })
          .catch(() => setPid(""));
      if (saved) track("photographer_signed_in", { pid: saved, saved: true, own: true });
      return;
    }
    if (!saved) return setPid("");
    // Show the screen straight away with the saved code; check it in the background.
    setPid(saved);
    track("photographer_signed_in", { pid: saved, saved: true });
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

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setPidError("");
    const j = await fetch(`/api/photographer?pid=${encodeURIComponent(pidInput)}`).then((r) => r.json());
    if (!j.exists) return setPidError("That photographer code doesn't exist. Check it, or get a new one.");
    try {
      localStorage.setItem("ms_pid", j.pid);
    } catch {}
    track("photographer_signed_in", { pid: j.pid });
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
    await checkCodeValue(codeInput);
  }

  async function checkCodeValue(input: string) {
    const c = normalizeCode(input);
    setCodeMsg("");
    if (!c) return setCodeMsg("That isn't a claim code. Codes look like MS-7KQ2.");
    const r = await fetch(`/api/code?code=${c}`).then((x) => x.json());
    track("code_checked", { code: c, consent: !!r.exists });
    if (r.exists) setCode(c);
    else setCodeMsg("No consent on record for this code. Don't photograph this car.");
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    const files = Array.from(list).slice(0, (drone ? MAX_DRONE : MAX_BATCH) - items.length);
    setDoneCount(null);
    track("photos_added", { count: files.length, drone, bytes: files.reduce((n, f) => n + f.size, 0) });
    for (const file of files) {
      setProcessing((n) => n + 1);
      try {
        const src = await decodeToCanvas(file, REVIEW_MAX);
        const view = src.toDataURL("image/jpeg", 0.8);
        setItems((xs) => [...xs, { id: newPhotoId(), file, view, state: "ready" }]);
      } catch (e) {
        reportError("upload", `Couldn't read a photo (${file.type || "unknown type"}, ${Math.round(file.size / 1024)} KB): ${(e as Error).message}`, (e as Error).stack);
        setCodeMsg(`Couldn't read ${file.name}.`);
      } finally {
        setProcessing((n) => n - 1);
      }
    }
  }

  function update(id: string, patch: Partial<Item>) {
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }

  function remove(id: string) {
    setItems((xs) => xs.filter((x) => x.id !== id));
  }

  async function uploadAll() {
    if (!pid) return;
    setUploading(true);
    let ok = 0;
    let failed = 0;
    let bytes = 0;
    const started = Date.now();
    track("upload_started", { count: items.filter((i) => i.state !== "done").length, drone, code: drone ? null : code });
    if (req) reqStep("uploading");
    for (const it of items) {
      if (it.state === "done") continue;
      update(it.id, { state: "uploading", error: undefined });
      try {
        // Full photo (location data stripped by re-encoding) and a watermarked preview, made on the phone.
        const t0 = Date.now();
        const { fullJpeg, previewJpeg } = await exportPhoto(it.file, [], { face: false, plate: false });
        bytes += fullJpeg.size + previewJpeg.size;
        const opts = {
          access: "private" as const,
          handleUploadUrl: "/api/upload",
          clientPayload: JSON.stringify({ pid }),
          contentType: "image/jpeg",
        };
        if (drone) {
          // No code yet: the erase job reads the plates and files this shot under the right driver.
          await upload(`unsorted/${pid}/${it.id}/full.jpg`, fullJpeg, opts);
          await fetch("/api/uploaded", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ drone: true, id: it.id, pid }),
          });
        } else {
          await upload(photoPath(code, it.id, pid, "preview"), previewJpeg, opts);
          await upload(photoPath(code, it.id, pid, "full"), fullJpeg, opts);
          await fetch("/api/uploaded", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ code, id: it.id, pid }),
          });
        }
        update(it.id, { state: "done" });
        ok++;
        track("photo_uploaded", { code: drone ? null : code, photo: it.id, drone, kb: Math.round((fullJpeg.size + previewJpeg.size) / 1024), ms: Date.now() - t0 });
      } catch (e) {
        failed++;
        update(it.id, { state: "error", error: (e as Error).message });
        reportError("upload", `Upload failed for photo ${it.id}${drone ? " (drone)" : ` to ${code}`}: ${(e as Error).message}`, (e as Error).stack, { code: drone ? null : code, photo: it.id, drone });
      }
    }
    setUploading(false);
    setDoneCount(ok);
    track("upload_finished", { ok, failed, drone, code: drone ? null : code, kb: Math.round(bytes / 1024), ms: Date.now() - started });
    if (ok > 0 && firstAsk("photographer")) setTimeout(() => setAskFeedback(true), 1200);
  }

  async function reqStep(to: "uploading" | "done") {
    if (!req || !pid) return;
    await fetch("/api/request", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: to, pid, code: req.code }),
    }).catch(() => {});
    track(`request_${to}`, { code: req.code });
  }

  async function markDone() {
    setMarking(true);
    await reqStep("done");
    setMarking(false);
    nextCar();
  }

  function nextCar() {
    setReq(null);
    setDrone(false);
    setItems([]);
    setCode("");
    setCodeInput("");
    setCodeMsg("");
    setDoneCount(null);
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

      {!code && !drone && (
        <DutyPanel
          pid={pid}
          onUpload={(r) => {
            setReq(r);
            setCodeInput(r.code);
            setCode(r.code);
            setCodeMsg("");
          }}
        />
      )}
      {!code && !drone ? (
        <form className="mt-8 grid gap-3" onSubmit={checkCode}>
          <label htmlFor="claim" className="text-[15px] text-stone">
            A driver at the booth? Type their code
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
          <button type="button" className="btn-outline mt-6" onClick={() => (setDrone(true), track("drone_mode"))}>
            Upload drone shots
          </button>
          <p className="text-[15px] leading-snug text-stone">
            For photos of many cars at once. Within minutes, each photo goes to the driver whose plate is in it. Photos with
            no matching plate are deleted.
          </p>
        </form>
      ) : (
        <div className="mt-8 flex items-start justify-between gap-4 border-y border-line py-4">
          <p className="text-[17px] leading-snug">
            {drone ? (
              <>Drone shots. Within minutes, each photo goes to the driver whose plate is in it.</>
            ) : (
              <>
                {req ? `${req.colour} ${req.model}. ` : ""}The driver of <span className="wide font-bold">{code}</span> has agreed to be photographed.
              </>
            )}
          </p>
          {!uploading && !allDone && (
            <button className="link text-[15px] text-stone" onClick={nextCar}>
              Change
            </button>
          )}
        </div>
      )}

      {(code || drone) && !allDone && (
        <label
          className={`btn-outline mt-4 cursor-pointer ${processing > 0 || items.length >= (drone ? MAX_DRONE : MAX_BATCH) ? "pointer-events-none opacity-40" : ""}`}
        >
          {processing > 0 ? "Adding photos…" : items.length ? "Add more photos" : "Choose photos"}
          <input
            type="file"
            accept="image/*"
            multiple
            className="sr-only"
            disabled={processing > 0 || uploading || items.length >= (drone ? MAX_DRONE : MAX_BATCH)}
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
      )}

      {items.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-3">
          {items.map((it) => (
            <figure key={it.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.view} alt={drone ? "Drone shot" : `Photo for ${code}`} className="aspect-square w-full rounded-xl object-cover" />
              <figcaption className="mt-1.5 flex items-center justify-between text-sm text-stone">
                <span>
                  {it.state === "ready" && "Ready"}
                  {it.state === "uploading" && "Uploading…"}
                  {it.state === "done" && "Uploaded"}
                  {it.state === "error" && <span className="text-alert">Failed</span>}
                </span>
                {it.state === "ready" && !uploading && (
                  <button className="link" onClick={() => remove(it.id)}>
                    Remove
                  </button>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      {items.length > 0 && !allDone && (
        <button className="btn mt-8" disabled={uploading || processing > 0} onClick={uploadAll}>
          {uploading ? "Uploading…" : `Upload ${pending} ${pending === 1 ? "photo" : "photos"}`}
        </button>
      )}

      {doneCount !== null && allDone && (
        <div className="mt-8">
          <p className="display text-2xl">
            {doneCount} {doneCount === 1 ? "photo" : "photos"} {drone ? "uploaded" : `sent to ${code}`}
          </p>
          <p className="mt-2 text-[15px] text-stone">
            {drone
              ? `In about ${PROCESSING_MINUTES} minutes each photo is sent to the driver whose plate is in it. Photos with no matching plate are deleted.`
              : `The driver sees them with their code in about ${PROCESSING_MINUTES} minutes, once other cars are removed. Photos nobody buys are deleted after 24 hours.`}
          </p>
          {req ? (
            <button className="btn mt-6" disabled={marking} onClick={markDone}>
              {marking ? "Marking as done" : "Mark as done"}
            </button>
          ) : (
            <>
              {!drone && (
                <Link href={`/c/${code}`} className="btn mt-6">
                  See the photos for {code}
                </Link>
              )}
              <button className={drone ? "btn mt-6" : "btn-outline mt-3"} onClick={nextCar}>
                {drone ? "Done" : "Next car"}
              </button>
            </>
          )}
        </div>
      )}
      {askFeedback && <FeedbackSheet title="How was uploading?" onClose={() => setAskFeedback(false)} />}
    </div>
  );
}

export default function GatedPhotographer() {
  return (
    <BetaGate role="photographer">
      <Photographer />
    </BetaGate>
  );
}
