"use client";
// Sending photos from the photographer's phone, for one job or as drone photos (sorted by plate later).
// Each photo stays on the phone until it has arrived, so nothing is lost when the app closes or the connection drops, and
// nothing arrives twice: every photo keeps its id, and a second try first asks whether it is already there.
import { upload } from "@vercel/blob/client";
import { useCallback, useState } from "react";
import { call } from "./api";
import { reportError, track } from "./beta";
import { newPhotoId, photoPath } from "./codes";
import { REVIEW_MAX, decodeToCanvas, exportPhoto } from "./imaging";
import { listPending, removePending, savePending, type Pending } from "./pendingUploads";

export type Item = {
  id: string;
  file: File;
  view: string; // small picture for the screen
  state: "ready" | "sending" | "sent" | "failed";
  resumed?: boolean; // kept from an upload that was cut off
};
const MAX = { job: 30, drone: 100 };
const sameKey = (f: File) => `${f.name}|${f.size}`;

export type For = { drone: true } | { drone?: false; code: string; job: string; car: string };

export function useUpload(pid: string, to: For | null) {
  const drone = to?.drone === true;
  const code = to && !to.drone ? to.code : "";
  const [items, setItems] = useState<Item[]>([]);
  const [adding, setAdding] = useState(0);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<number | null>(null); // how many the last batch sent
  const [message, setMessage] = useState("");

  const change = (id: string, patch: Partial<Item>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  const add = useCallback(
    async (list: FileList | File[] | null, keepIds?: Map<File, string>) => {
      if (!list?.length) return;
      // The same photo picked twice (same name and size) is added once, so a driver never gets it twice.
      const seen = new Set(items.map((i) => sameKey(i.file)));
      const fresh = Array.from(list).filter((f) => !seen.has(sameKey(f)) && !!seen.add(sameKey(f)));
      const files = fresh.slice(0, (drone ? MAX.drone : MAX.job) - items.length);
      setSent(null);
      setMessage("");
      setAdding(files.length);
      track("photos_added", { count: files.length, drone, bytes: files.reduce((n, f) => n + f.size, 0) });
      for (const file of files) {
        try {
          const view = (await decodeToCanvas(file, REVIEW_MAX)).toDataURL("image/jpeg", 0.8);
          const kept = keepIds?.get(file);
          setItems((xs) => (xs.some((x) => sameKey(x.file) === sameKey(file)) ? xs : [...xs, { id: kept ?? newPhotoId(), file, view, state: "ready", resumed: !!kept }]));
        } catch (e) {
          reportError("upload", `Couldn't read a photo (${file.type || "unknown type"}, ${Math.round(file.size / 1024)} KB): ${(e as Error).message}`, (e as Error).stack);
          setMessage(`Couldn't read ${file.name}.`);
        }
        setAdding((n) => n - 1);
      }
    },
    [items, drone],
  );

  /** Photos from an upload that was cut off, back on the screen with their own ids. */
  const resume = useCallback(async () => {
    const mine = (await listPending().catch(() => [] as Pending[])).filter((p) => (drone ? p.drone : p.code === code));
    const ids = new Map<File, string>();
    const files = mine.map((p) => {
      const f = new File([p.blob], p.name, { type: p.type || "image/jpeg" });
      ids.set(f, p.id);
      return f;
    });
    await add(files, ids);
  }, [drone, code, add]);

  async function send() {
    if (!pid || !to) return;
    const todo = items.filter((x) => x.state !== "sent"), started = Date.now();
    let ok = 0, bytes = 0;
    setSending(true);
    track("upload_started", { count: todo.length, drone, code: code || null });
    if (!to.drone) call("/api/jobs", { action: "uploading", pid, job: to.job });
    const job = to.drone ? {} : { job: to.job, car: to.car };
    await savePending(todo.map((x) => ({ id: x.id, code, ...job, drone, name: x.file.name, type: x.file.type, blob: x.file, at: Date.now() }))).catch(() => {});
    for (const it of todo) {
      const last = it === todo[todo.length - 1]; // the batch is complete, so the erase job starts at once
      const again = it.resumed || it.state === "failed"; // it may already be there
      const arrived = () => call("/api/uploaded", drone ? { drone: true, id: it.id, pid, last } : { code, id: it.id, pid, last });
      change(it.id, { state: "sending" });
      try {
        if (!(again && (await arrived()).ok)) {
          // The full photo (location removed) and a watermarked preview, both made on the phone.
          const t0 = Date.now();
          const { fullJpeg, previewJpeg } = await exportPhoto(it.file, [], { face: false, plate: false });
          const opts = { access: "private" as const, handleUploadUrl: "/api/upload", clientPayload: JSON.stringify({ pid }), contentType: "image/jpeg" };
          const files: [string, Blob][] = drone ? [[`unsorted/${pid}/${it.id}/full.jpg`, fullJpeg]] : [[photoPath(code, it.id, pid, "preview"), previewJpeg], [photoPath(code, it.id, pid, "full"), fullJpeg]];
          for (const [path, body] of files) {
            // On a second try the store refuses a file it already has. That is fine: /api/uploaded checks them right after.
            await upload(path, body, opts).catch((e) => {
              if (!again) throw e;
            });
            bytes += body.size;
          }
          if (!(await arrived()).ok) throw new Error("The photo didn't arrive.");
          track("photo_uploaded", { code: code || null, photo: it.id, drone, kb: Math.round((fullJpeg.size + previewJpeg.size) / 1024), ms: Date.now() - t0 });
        }
        change(it.id, { state: "sent" });
        removePending(it.id).catch(() => {});
        ok++;
      } catch (e) {
        change(it.id, { state: "failed" });
        reportError("upload", `Upload failed for photo ${it.id}${drone ? " (drone)" : ` to ${code}`}: ${(e as Error).message}`, (e as Error).stack, { code: code || null, photo: it.id, drone });
      }
    }
    setSending(false);
    if (ok === todo.length) setSent(ok);
    else setMessage("Some photos didn't arrive. Tap Send to try again.");
    track("upload_finished", { ok, failed: todo.length - ok, drone, code: code || null, kb: Math.round(bytes / 1024), ms: Date.now() - started });
  }

  return {
    items, adding: adding > 0, sending, sent, message, add, resume, send,
    remove: (id: string) => setItems((xs) => xs.filter((x) => x.id !== id)),
    clear: () => (setItems([]), setSent(null), setMessage("")),
    left: items.filter((i) => i.state !== "sent").length,
    full: items.length >= (drone ? MAX.drone : MAX.job),
  };
}
