"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { upload } from "@vercel/blob/client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { newPhotoId, normalizeCode, photoPath } from "@/lib/codes";
import { decodeToCanvas, exportPhoto, REVIEW_MAX } from "@/lib/imaging";
import { reportError, track } from "@/lib/beta";
import FeedbackSheet, { canAsk } from "@/components/FeedbackSheet";
import DutyPanel, { type Req } from "@/components/DutyPanel";
import { listPending, removePending, savePending, type Pending } from "@/lib/pendingUploads";
import { DoneMark, FieldRow, Fresh, Icons, Page, Row, Section } from "@/components/ios";
import { goBack } from "@/lib/nav";
import { useLang, useT } from "@/lib/i18n";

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

// Three pages share this: Shoot (/photographer), Upload (/photographer/upload?code=MS-XXXX) and Drone shots
// (/photographer/drone, sorted by plate by the erase job). Each has its own address, so Back works everywhere.
type Mode = "shoot" | "upload" | "drone";

function Photographer({ mode }: { mode: Mode }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const drone = mode === "drone";
  const [pid, setPid] = useState<string | null>(null); // null = loading, "" = not signed in
  const [pidInput, setPidInput] = useState("");
  const [pidError, setPidError] = useState("");

  const [codeInput, setCodeInput] = useState("");
  const [code, setCode] = useState("");
  const [codeMsg, setCodeMsg] = useState("");

  const [items, setItems] = useState<Item[]>([]);
  const [processing, setProcessing] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [doneCount, setDoneCount] = useState<number | null>(null);
  const [askFeedback, setAskFeedback] = useState(false);
  const [req, setReq] = useState<Req | null>(null); // the driver request this upload is for, if any
  const [marking, setMarking] = useState(false);
  const [recent, setRecent] = useState(""); // the latest code made on this phone, offered when there is none in the address
  const [cutOff, setCutOff] = useState<Pending[]>([]); // photos from an upload that was cut off (app closed)

  useEffect(() => {
    if (pid) listPending().then(setCutOff).catch(() => {});
  }, [pid]);

  useEffect(() => {
    let saved = "";
    try {
      saved = localStorage.getItem("ms_pid") || "";
    } catch {}
    const q = new URLSearchParams(window.location.search);
    // An old link: /photographer?code=MS-XXXX is the upload page now.
    if (mode === "shoot" && normalizeCode(q.get("code") || "")) return router.replace(`/photographer/upload?code=${normalizeCode(q.get("code") || "")}`);
    if (mode === "upload") {
      const own = normalizeCode(q.get("code") || "");
      try {
        setRecent((JSON.parse(localStorage.getItem("ms_codes") || "[]") as string[])[0] || "");
      } catch {}
      if (own) {
        setCodeInput(own);
        checkCodeValue(own);
      }
      // One person can do both sides on one phone ("Take the photos myself"): make the photographer code for them.
      if (!saved) {
        fetch("/api/photographer/new", { method: "POST" })
          .then((r) => r.json())
          .then((j) => {
            if (!j.pid) return setPid("");
            try {
              localStorage.setItem("ms_pid", j.pid);
            } catch {}
            track("photographer_created", { pid: j.pid, own: true });
            setPid(j.pid);
          })
          .catch(() => setPid(""));
        return;
      }
      // The driver request this upload is for, if this photographer accepted one.
      if (own)
        fetch(`/api/request?pid=${saved}`, { cache: "no-store" })
          .then((r) => r.json())
          .then((j) => setReq((j.mine as Req[] | undefined)?.find((x) => x.code === own) ?? null))
          .catch(() => {});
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // "Upload them now" on Shoot opens this page with ?resume=1: take this page's photos out of the phone's list and add them.
  const resume = useCallback(async () => {
    const want = normalizeCode(new URLSearchParams(window.location.search).get("code") || "");
    const mine = (await listPending().catch(() => [] as Pending[])).filter((p) => (drone ? p.drone : p.code === want));
    if (!mine.length) return;
    const keep = new Map<File, string>();
    const files = mine.map((p) => {
      const f = new File([p.blob], p.name, { type: p.type || "image/jpeg" });
      keep.set(f, p.id);
      return f;
    });
    window.history.replaceState(null, "", drone ? "/photographer/drone" : `/photographer/upload?code=${want}`);
    addFiles(files, keep);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drone]);
  useEffect(() => {
    if (mode !== "shoot" && new URLSearchParams(window.location.search).get("resume")) resume();
    if (drone) track("drone_mode");
  }, [mode, drone, resume]);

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
    if (r.exists) {
      if (mode === "shoot") return router.push(`/photographer/upload?code=${c}`);
      // Keep the address in step with the code, so a reload or Back finds the same page.
      if (window.location.search !== `?code=${c}` && !new URLSearchParams(window.location.search).get("resume")) window.history.replaceState(null, "", `/photographer/upload?code=${c}`);
      setCode(c);
    } else setCodeMsg("No consent on record for this code. Don't photograph this car.");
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
    if (ok > 0 && failed === 0) window.scrollTo({ top: 0, behavior: "smooth" });
    track("upload_finished", { ok, failed, drone, code: drone ? null : code, kb: Math.round(bytes / 1024), ms: Date.now() - started });
    if (ok > 0 && failed === 0) setTimeout(() => canAsk() && setAskFeedback(true), 2500);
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
    leave();
  }

  /** Finished here: back to Shoot (or to where the upload was opened from). */
  function leave() {
    goBack(router, "/photographer");
  }

  // ---------- screens ----------
  // First paint (before the saved code is read, a few ms): the title, never a blank page.
  if (pid === null) return <Page title={mode === "shoot" ? "Shoot" : drone ? "Drone shots" : "Upload"} back={mode !== "shoot"} tabs="photographer">{null}</Page>;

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

  // Take the photos myself, with no code on this phone yet: ask for one.
  if (mode === "upload" && !code)
    return (
      <Page title="Take the photos myself" back tabs="photographer">
        <form onSubmit={checkCode}>
          <Section footer={codeMsg ? <span className="font-semibold text-alert">{t(codeMsg)}</span> : "The photos go to the driver with this code."}>
            <FieldRow label="Code" id="claim" code placeholder={recent || "MS-7KQ2"} autoCapitalize="characters" autoComplete="off" spellCheck={false} value={codeInput} onChange={(e) => (setCodeInput(e.target.value), setCodeMsg(""))} />
          </Section>
          <button className="ios-btn mt-6" disabled={!codeInput.trim()}>
            {t("Continue")}
          </button>
        </form>
        <Section>
          <Row label="I don't have one" detail="Get a code" href="/driver/new" />
        </Section>
      </Page>
    );

  // Uploading for one driver, or drone shots.
  if (mode !== "shoot")
    return (
      <Page title={drone ? "Drone shots" : "Upload"} back={!uploading} tabs="photographer">
        {/* What this upload is; once it is sent, that it arrived, so the news and the button are on one screen. */}
        {doneCount !== null && allDone ? (
          <Section
            footer={
              drone
                ? "Usually in a few minutes, each photo goes to the driver whose plate is in it. The rest are deleted."
                : "The driver usually sees them in under a minute. Photos nobody buys are deleted after 24 hours."
            }
          >
            <Row
              icon={<DoneMark />}
              label={<span className="font-semibold">{t(`${doneCount} ${doneCount === 1 ? "photo" : "photos"} ${drone ? "uploaded" : `sent to ${code}`}`)}</span>}
            />
          </Section>
        ) : (
          <Section
            footer={
              drone
                ? "Within minutes, each photo goes to the driver whose plate is in it. The rest are deleted."
                : undefined
            }
          >
            {drone ? (
              <Row icon={Icons.camera} label="Sorted by plate after upload" />
            ) : (
              <Row
                icon={Icons.car}
                label={req ? `${req.colour} ${req.model}` : <span className="mono-code">{code}</span>}
                sub={<>{t("The driver of")} <span className="mono-code">{code}</span> {t("has agreed to be photographed.")}</>}
              />
            )}
          </Section>
        )}

        {!allDone && (
          <div className="mt-6">
            <label className={`btn-outline cursor-pointer ${processing > 0 || full ? "pointer-events-none opacity-40" : ""}`}>
              <span>{processing > 0 ? t("Adding photos…") : items.length ? t("Add more photos") : t("Choose photos")}</span>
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
          </div>
        )}
        {codeMsg && <p className="t-foot mt-3 font-semibold text-alert">{t(codeMsg)}</p>}

        {items.length > 0 && (
          <div className="mt-4 grid grid-cols-3 gap-1.5">
            {items.map((it) => (
              <figure key={it.id} className="relative overflow-hidden rounded-[12px]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.view} alt={drone ? t("Drone shot") : t("Photo for {code}", { code })} className="aspect-square w-full object-cover" />
                <figcaption className="t-caption absolute inset-x-0 bottom-0 flex items-center justify-between bg-[#262320]/60 px-2 py-1 text-white">
                  <span>
                    {it.state === "ready" && t("Ready")}
                    {it.state === "uploading" && t("Uploading…")}
                    {it.state === "done" && (lang === "ar" ? "رُفعت" : "Uploaded")}
                    {it.state === "error" && t("Failed")}
                  </span>
                </figcaption>
                {it.state === "ready" && !uploading && (
                  <button
                    className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center"
                    onClick={() => remove(it.id)}
                    aria-label={t("Remove this photo")}
                  >
                    <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-[#262320]/75 text-[15px] leading-none text-white">
                      ×
                    </span>
                  </button>
                )}
              </figure>
            ))}
          </div>
        )}

        {items.length > 0 && !allDone && (
          <div className="ios-cta mt-7">
            <button className="ios-btn" disabled={uploading || processing > 0} onClick={uploadAll}>
              {uploading ? t("Uploading…") : t(`Upload ${pending} ${pending === 1 ? "photo" : "photos"}`)}
            </button>
          </div>
        )}

        {doneCount !== null && allDone && (
          <>
            {req ? (
              <div className="ios-cta mt-7">
                <button className="ios-btn" disabled={marking} onClick={markDone}>
                  {marking ? t("Marking as done") : t("Mark as done")}
                </button>
              </div>
            ) : drone ? (
              <div className="ios-cta mt-7">
                <button className="ios-btn" onClick={leave}>
                  {t("Done")}
                </button>
              </div>
            ) : (
              <>
                <div className="ios-cta mt-7">
                  <Link href={`/c/${code}`} className="ios-btn">
                    {t("See the photos for {code}", { code })}
                  </Link>
                </div>
                <Link href="/photographer" className="btn-outline mt-3">
                  {t("Next car")}
                </Link>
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
      <p className="ios-intro t-sub text-stone">
        {t("Photographer code")} <span className="mono-code text-char">{pid}</span>
      </p>
      {cutOff.length > 0 && cutGroup.length > 0 && (
        <Section
          plain
          header={t("Didn't finish uploading")}
          footer={t(`${cutGroup.length} ${cutGroup.length === 1 ? "photo" : "photos"} for ${cutOff[0].drone ? "drone shots" : cutOff[0].code} stopped when the app closed. They're still on this phone.`)}
        >
          <div className="grid grid-cols-2 gap-3 pt-2">
            <Link href={cutOff[0].drone ? "/photographer/drone?resume=1" : `/photographer/upload?code=${cutOff[0].code}&resume=1`} className="ios-btn">
              {t("Upload them now")}
            </Link>
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                for (const p of cutGroup) removePending(p.id).catch(() => {});
                setCutOff(cutOff.filter((p) => !cutGroup.includes(p)));
              }}
            >
              {t("Discard them")}
            </button>
          </div>
        </Section>
      )}
      <DutyPanel pid={pid} />

      <form onSubmit={checkCode}>
        <Section
          prominent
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
        </Section>
        <button className="btn-outline mt-4" disabled={!codeInput.trim()}>
          {t("Check code")}
        </button>
      </form>

      <Section footer="For photos of many cars at once. Each one goes to the driver whose plate is in it.">
        <Row icon={Icons.camera} label="Upload drone shots" href="/photographer/drone" />
      </Section>
    </Page>
  );
}

export default function GatedPhotographer({ mode = "shoot" }: { mode?: Mode }) {
  return (
    <BetaGate role="photographer">
      <Fresh>
        <Photographer mode={mode} />
      </Fresh>
    </BetaGate>
  );
}
