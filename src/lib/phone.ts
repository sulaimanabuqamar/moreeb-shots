// Browser only. What this phone remembers: codes from the old app, and this person's photographer record.
import { track, uid } from "./beta";

/** Codes saved by the old app (and by old links). They show up as bookings and photos; nobody types or sees them any more. */
export function phoneCodes(): string[] {
  try {
    return (JSON.parse(localStorage.getItem("ms_codes") || "[]") as string[]).filter((c) => /^MS-[A-Z0-9]{4}$/.test(c)).slice(0, 10);
  } catch {
    return [];
  }
}
export function rememberCode(code: string) {
  try {
    localStorage.setItem("ms_codes", JSON.stringify([code, ...phoneCodes().filter((c) => c !== code)].slice(0, 10)));
  } catch {}
}
export const mine = () => `uid=${uid()}&codes=${phoneCodes().join(",")}`;

let making: Promise<string> | null = null;
/** This person's photographer record, made silently the first time they open the photographer side. "" = no connection. */
export function photographerId(): Promise<string> {
  return (making ??= (async () => {
    let saved = "";
    try {
      saved = localStorage.getItem("ms_pid") || "";
    } catch {}
    if (saved) {
      track("photographer_signed_in", { pid: saved, saved: true });
      // Checked in the background: a record the server no longer has is replaced the next time.
      fetch(`/api/photographer?pid=${saved}`)
        .then((r) => r.json())
        .then((j) => {
          if (j.exists === false) forgetPhotographer();
        })
        .catch(() => {});
      return saved;
    }
    const j = await fetch("/api/photographer/new", { method: "POST" }).then((r) => r.json());
    if (!j.pid) throw new Error("no record");
    try {
      localStorage.setItem("ms_pid", j.pid);
    } catch {}
    track("photographer_created", { pid: j.pid });
    return j.pid as string;
  })().catch(() => {
    making = null;
    return "";
  }));
}

/** The server doesn't know this phone's record any more: the next call makes a new one. */
export function forgetPhotographer() {
  making = null;
  try {
    localStorage.removeItem("ms_pid");
  } catch {}
}
