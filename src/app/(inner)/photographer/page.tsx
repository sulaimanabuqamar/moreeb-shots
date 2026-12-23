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
import { listPending, removePending, savePending, type Pending } from "@/lib/pendingUploads";
import { Alert, FieldRow, Icons, Page, Row, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";

type Item = {
  id: string;
  file: File;
  view: string; // small review image
  state: "ready" | "uploading" | "done" | "error";
  error?: string;
  resumed?: boolean; // from "Didn't finish uploading": keeps its id, so a photo that already reached the store is not sent twice
};

// A photographer may shoot a car many times and upload when done.
const MAX_BATCH = 30;
const MAX_DRONE = 100;

function Photographer() {
  const t = useT();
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
  const [switching, setSwitching] = useState(false);
  const [cutOff, setCutOff] = useState<Pending[]>([]); // photos from an upload that was cut off (app closed)

  useEffect(() => {
    if (pid) listPending().then(setCutOff).catch(() => {});
  }, [pid]);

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

  async function addFiles(list: FileList | File[] | null, keepIds?: Map<File, string>) {
    if (!list) return;
    // The same photo picked twice (same name and size) is added once, so a driver never gets it twice.
    const seen = new Set(items.map((i) => `${i.file.name}|${i.file.size}`));
    const fresh = Array.from(list).filter((f) => {
      const k = `${f.name}|${f.size}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    const files = fresh.slice(0, (drone ? MAX_DRONE : MAX_BATCH) - items.length);
    setDoneCount(null);
    track("photos_added", { count: files.length, drone, bytes: files.reduce((n, f) => n + f.size, 0) });
    for (const file of files) {
      setProcessing((n) => n + 1);
      try {
        const src = await decodeToCanvas(file, REVIEW_MAX);
        const view = src.toDataURL("image/jpeg", 0.8);
        const kept = keepIds?.get(file);
        setItems((xs) => [...xs, { id: kept ?? newPhotoId(), file, view, state: "ready", resumed: !!kept }]);
      } catch (e) {
        reportError("upload", `Couldn't read a photo (${file.type || "unknown type"}, ${Math.round(file.size / 1024)} KB): ${(e as Error).message}`, (e as Error).stack);
        setCodeMsg(`Couldn't read ${file.name}.`);
      } finally {
        setProcessing((n) => n - 1);
      }
    }
  }

  // Upload one file. On a second try the file may already be in the store (sent before the app closed or the connection
  // dropped), and the store refuses to overwrite it; that is fine, because /api/uploaded checks both files right after.
  async function sendOnce(path: string, body: Blob, opts: Parameters<typeof upload>[2], again?: boolean) {
    try {
      await upload(path, body, opts);
    } catch (e) {
      if (!again) throw e;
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
    // Keep each photo on the phone until it is sent, so closing the app mid-upload loses nothing.
    await savePending(items.filter((x) => x.state !== "done").map((x) => ({ id: x.id, code, drone, name: x.file.name, type: x.file.type, blob: x.file, at: Date.now() }))).catch(() => {});
    const todo = items.filter((x) => x.state !== "done");
    for (const it of items) {
      if (it.state === "done") continue;
      const last = it === todo[todo.length - 1]; // tells the erase job the batch is complete, so it starts at once
      const again = it.resumed || it.state === "error"; // resumed after the app closed, or retried after a failure
      update(it.id, { state: "uploading", error: undefined });
      try {
        if (again) {
          // It may have reached the store before the app closed or the connection dropped: confirm it instead of sending it again.
          const r = await fetch("/api/uploaded", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(drone ? { drone: true, id: it.id, pid, last } : { code, id: it.id, pid, last }),
          });
          if (r.ok) {
            update(it.id, { state: "done" });
            removePending(it.id).catch(() => {});
            ok++;
            continue;
          }
        }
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
          await sendOnce(`unsorted/${pid}/${it.id}/full.jpg`, fullJpeg, opts, again);
          const u = await fetch("/api/uploaded", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ drone: true, id: it.id, pid, last }),
          });
          if (!u.ok) throw new Error("The photo didn't arrive. Tap Upload to try again.");
        } else {
          await sendOnce(photoPath(code, it.id, pid, "preview"), previewJpeg, opts, again);
          await sendOnce(photoPath(code, it.id, pid, "full"), fullJpeg, opts, again);
          const u = await fetch("/api/uploaded", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ code, id: it.id, pid, last }),
          });
          if (!u.ok) throw new Error("The photo didn't arrive. Tap Upload to try again.");
        }
        update(it.id, { state: "done" });
        removePending(it.id).catch(() => {});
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
  // First paint (before the saved code is read, a few ms): the title, never a blank page.
  if (pid === null) return <Page title="Shoot" tabs="photographer">{null}</Page>;

  if (!pid)
    return (
      <Page title="Photographer" back>
        <form onSubmit={signIn}>
          <Section footer={pidError ? <span className="text-alert">{t(pidError)}</span> : "The code you got when you signed up as a photographer."}>
            <FieldRow
              label="Code"
              id="pid"
              code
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
          </Section>
          <button className="ios-btn mt-8" disabled={!pidInput.trim()}>
            {t("Continue")}
          </button>
        </form>
        <Section>
          <Row label="I don't have one" detail="Get a photographer code" href="/photographer/new" />
        </Section>
      </Page>
    );

  const allDone = items.length > 0 && items.every((i) => i.state === "done");
  const pending = items.filter((i) => i.state !== "done").length;
  const full = items.length >= (drone ? MAX_DRONE : MAX_BATCH);

  // Uploading for one driver (or drone shots): its own screen, back to the duty list with Change.
  if (code || drone)
    return (
      <Page title={drone ? "Drone shots" : "Upload"} onBack={!uploading && !allDone ? nextCar : undefined} backLabel="Shoot" tabs="photographer">
        <Section
          footer={
            drone
              ? "Within minutes, each photo goes to the driver whose plate is in it. Photos with no matching plate are deleted."
              : undefined
          }
        >
          {drone ? (
            <Row icon={Icons.camera} label="Drone shots" sub="Sorted by plate after upload" />
          ) : (
            <Row
              icon={Icons.car}
              label={req ? `${req.colour} ${req.model}` : <span className="mono-code">{code}</span>}
              sub={<>{t("The driver of")} <span className="mono-code">{code}</span> {t("has agreed to be photographed.")}</>}
            />
          )}
        </Section>

        {!allDone && (
          <Section>
            <label className={`ios-row tinted cursor-pointer ${processing > 0 || full ? "pointer-events-none opacity-40" : ""}`}>
              <span className="ios-row-main">{processing > 0 ? t("Adding photos…") : items.length ? t("Add more photos") : t("Choose photos")}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={processing > 0 || uploading || full}
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          </Section>
        )}
        {codeMsg && <p className="t-foot mt-3 px-4 font-semibold text-alert">{codeMsg}</p>}

        {items.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-[2px] overflow-hidden rounded-[10px]">
            {items.map((it) => (
              <figure key={it.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.view} alt={drone ? t("Drone shot") : t("Photo for {code}", { code })} className="aspect-square w-full object-cover" />
                <figcaption className="t-caption absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/45 px-2 py-1 text-white">
                  <span>
                    {it.state === "ready" && "Ready"}
                    {it.state === "uploading" && "Uploading…"}
                    {it.state === "done" && "Uploaded"}
                    {it.state === "error" && "Failed"}
                  </span>
                </figcaption>
                {it.state === "ready" && !uploading && (
                  <button
                    className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center"
                    onClick={() => remove(it.id)}
                    aria-label={t("Remove this photo")}
                  >
                    <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-[15px] leading-none text-white">
                      ×
                    </span>
                  </button>
                )}
              </figure>
            ))}
          </div>
        )}

        {items.length > 0 && !allDone && (
          <button className="ios-btn mt-8" disabled={uploading || processing > 0} onClick={uploadAll}>
            {uploading ? t("Uploading…") : t(`Upload ${pending} ${pending === 1 ? "photo" : "photos"}`)}
          </button>
        )}

        {doneCount !== null && allDone && (
          <>
            <Section
              footer={
                drone
                  ? `In about ${PROCESSING_MINUTES} minutes each photo is sent to the driver whose plate is in it. Photos with no matching plate are deleted.`
                  : `The driver sees them with their code in about ${PROCESSING_MINUTES} minutes, once other cars are removed. Photos nobody buys are deleted after 24 hours.`
              }
            >
              <Row
                icon={<span className="flex size-6 items-center justify-center rounded-full bg-[var(--ms-green)] text-white">{"\u2713"}</span>}
                label={<span className="font-semibold">{t(`${doneCount} ${doneCount === 1 ? "photo" : "photos"} ${drone ? "uploaded" : `sent to ${code}`}`)}</span>}
              />
            </Section>
            {req ? (
              <button className="ios-btn mt-8" disabled={marking} onClick={markDone}>
                {marking ? t("Marking as done") : t("Mark as done")}
              </button>
            ) : drone ? (
              <button className="ios-btn mt-8" onClick={nextCar}>
                {t("Done")}
              </button>
            ) : (
              <>
                <Link href={`/c/${code}`} className="ios-btn mt-8">
                  {t("See the photos for {code}", { code })}
                </Link>
                <button className="ios-plain block mt-1" onClick={nextCar}>
                  {t("Next car")}
                </button>
              </>
            )}
          </>
        )}
        {askFeedback && <FeedbackSheet title="How was uploading?" onClose={() => setAskFeedback(false)} />}
      </Page>
    );

  // Photos that stopped uploading are offered one code at a time (the oldest code first).
  const cutGroup = cutOff.length ? cutOff.filter((p) => p.code === cutOff[0].code && p.drone === cutOff[0].drone) : [];
  return (
    <Page title="Shoot" tabs="photographer">
      <p className="ios-intro t-sub mt-1 px-1 text-stone">
        {t("Photographer code")} <span className="mono-code text-char">{pid}</span>
      </p>
      {cutOff.length > 0 && cutGroup.length > 0 && (
        <Section
          header={t("Didn't finish uploading")}
          footer={t(`${cutGroup.length} ${cutGroup.length === 1 ? "photo" : "photos"} for ${cutOff[0].drone ? "drone shots" : cutOff[0].code} stopped when the app closed. They're still on this phone.`)}
        >
          <Row
            label={t("Upload them now")}
            onClick={() => {
              const first = cutOff[0];
              const mine = cutGroup;
              if (first.drone) setDrone(true);
              else {
                setCodeInput(first.code);
                setCode(first.code);
              }
              // only this code's photos leave the list; photos for another code stay on the phone and are offered next
              for (const p of mine) removePending(p.id).catch(() => {});
              setCutOff(cutOff.filter((p) => !mine.includes(p)));
              const keep = new Map<File, string>();
              const files = mine.map((p) => { const f = new File([p.blob], p.name, { type: p.type || "image/jpeg" }); keep.set(f, p.id); return f; });
              addFiles(files, keep);
            }}
          />
          <Row
            label={t("Discard them")}
            onClick={() => {
              for (const p of cutGroup) removePending(p.id).catch(() => {});
              setCutOff(cutOff.filter((p) => !cutGroup.includes(p)));
            }}
          />
        </Section>
      )}
      <DutyPanel
        pid={pid}
        onUpload={(r) => {
          setReq(r);
          setCodeInput(r.code);
          setCode(r.code);
          setCodeMsg("");
        }}
      />

      <form onSubmit={checkCode}>
        <Section
          header="A driver at the booth?"
          footer={codeMsg ? <span className="font-semibold text-alert">{t(codeMsg)}</span> : "Only photograph a car whose driver shows you a code."}
        >
          <FieldRow
            label="Their code"
            id="claim"
            code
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
          <button className="ios-row tinted" disabled={!codeInput.trim()}>
            <span className={codeInput.trim() ? "" : "text-[var(--ms-label3)]"}>{t("Check code")}</span>
          </button>
        </Section>
      </form>

      <Section footer="For photos of many cars at once. Within minutes, each photo goes to the driver whose plate is in it. Photos with no matching plate are deleted.">
        <Row icon={Icons.camera} label="Upload drone shots" chevron onClick={() => (setDrone(true), track("drone_mode"))} />
      </Section>

      <Section>
        <Row label="Privacy" href="/privacy" />
        <Row label="Report a problem" href="/problem" />
        <Row label="Switch code" tone="destructive" onClick={() => setSwitching(true)} />
      </Section>

      {switching && (
        <Alert
          title="Switch photographer code?"
          message={`You can sign back in with ${pid}. Keep it: your sales are tracked under it.`}
          actions={[
            { label: "Cancel", style: "cancel", onPress: () => setSwitching(false) },
            { label: "Switch", style: "destructive", onPress: () => (setSwitching(false), signOut()) },
          ]}
        />
      )}
      {askFeedback && <FeedbackSheet title="How was uploading?" onClose={() => setAskFeedback(false)} />}
    </Page>
  );
}

export default function GatedPhotographer() {
  return (
    <BetaGate role="photographer">
      <Photographer />
    </BetaGate>
  );
}
