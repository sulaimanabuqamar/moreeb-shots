// Browser only. The driver's phone sharing where it is, for one booking, until a time the driver picked.
// It goes on while they move between the app's pages. A web page can't send anything while the phone is locked or another app is
// open, so the screen is kept awake, and sharing carries on by itself as soon as the app is back.
import { useEffect, useSyncExternalStore } from "react";
import { call } from "./api";
import { track, uid } from "./beta";

export type Sharing = { id: number; until: number; state: "asking" | "on" | "blocked" | "failed" };
const KEY = "ms_live", AGAIN = "ms_live_again";
const EVERY = 4000, STILL = 15000; // while moving, and while standing still (so photographers know the phone is still there)
const SILENT = 20000; // the phone hasn't said where it is for this long: ask it again

let now: Sharing | null = null;
let watch: number | null = null;
let beat: ReturnType<typeof setInterval> | null = null;
type At = { lat: number; lon: number; acc: number };
let last: At | null = null, sent: At | null = null;
let sentAt = 0, heardAt = 0, sending = false;
let refused = false; // "Don't Allow" was tapped since this page was opened
let awake: WakeLockSentinel | null = null;
const listeners = new Set<() => void>();

function set(s: Sharing | null) {
  now = s;
  try {
    if (s?.state === "on") localStorage.setItem(KEY, JSON.stringify({ id: s.id, until: s.until }));
    else if (!s) localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((f) => f());
}

const far = (a: At, b: At) => Math.hypot((a.lat - b.lat) * 111320, (a.lon - b.lon) * 111320 * Math.cos((a.lat * Math.PI) / 180));

async function keepAwake() {
  try {
    if (document.visibilityState === "visible") awake = (await navigator.wakeLock?.request("screen")) ?? null;
  } catch {} // low battery, or a browser without it: the note on the page says to keep it open
}

async function send(force = false) {
  if (!now || now.state !== "on" || !last || sending) return;
  if (Date.now() >= now.until) return end();
  const age = Date.now() - sentAt;
  if (!force && (age < EVERY || (age < STILL && sent && far(sent, last) < 5))) return;
  sending = true;
  const at = last, r = await call<{ ended: boolean }>("/api/live", { action: "at", uid: uid(), id: now.id, ...at });
  sending = false;
  if (r.ended) return end(); // the time is up, or the booking was cancelled
  if (r.ok) (sentAt = Date.now()), (sent = at);
}

// No maximumAge: given a saved position first, Safari never sends a new one after it.
function look(first?: (ok: boolean) => void) {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  heardAt = Date.now();
  watch = navigator.geolocation.watchPosition(
    (p) => {
      heardAt = Date.now();
      last = { lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.round(p.coords.accuracy) };
      first?.(true);
      first = undefined;
      send();
    },
    (e) => {
      const id = now?.id;
      if (e.code === e.PERMISSION_DENIED && id) {
        refused = true;
        end();
        set({ id, until: 0, state: "blocked" });
      } else first?.(false); // no fix yet; while sharing it simply keeps looking
      first = undefined;
    },
    { enableHighAccuracy: true, timeout: 20000 },
  );
}

function begin() {
  if (beat) clearInterval(beat);
  beat = setInterval(() => {
    if (Date.now() - heardAt > SILENT && document.visibilityState === "visible") look();
    send();
  }, 2000);
  keepAwake();
  document.addEventListener("visibilitychange", back);
}
function back() {
  if (document.visibilityState !== "visible" || now?.state !== "on") return;
  if (Date.now() >= now.until) return end();
  keepAwake();
  look(); // a phone stops looking while the app is away
}

function end() {
  if (watch !== null) navigator.geolocation.clearWatch(watch);
  if (beat) clearInterval(beat);
  document.removeEventListener("visibilitychange", back);
  awake?.release().catch(() => {});
  watch = beat = awake = null;
  last = sent = null;
  sentAt = 0;
  set(null);
}

/** Asks the phone where it is, then shares that for the picked time. */
export function startSharing(id: number, minutes: number) {
  if (now?.state === "on" && now.id !== id) stopSharing(now.id); // one booking at a time
  if (!navigator.geolocation) return set({ id, until: 0, state: "blocked" });
  if (refused) {
    // Safari remembers a refusal until the page is opened again. So open it again, and ask then (resumeSharing).
    try {
      sessionStorage.setItem(AGAIN, JSON.stringify({ id, minutes }));
      return window.location.reload();
    } catch {}
  }
  set({ id, until: 0, state: "asking" });
  look(async (ok) => {
    const r = ok && last ? await call<{ until: string }>("/api/live", { action: "start", uid: uid(), id, minutes, ...last }) : null;
    if (now?.id !== id || now.state !== "asking") return; // stopped meanwhile
    if (!r?.until) {
      end();
      return set({ id, until: 0, state: "failed" });
    }
    sentAt = Date.now();
    sent = last;
    set({ id, until: Date.parse(r.until), state: "on" });
    track("live_started", { minutes });
    begin();
  });
}

export function stopSharing(id: number) {
  end();
  track("live_stopped");
  return call("/api/live", { action: "stop", uid: uid(), id });
}

/** After the page was reloaded or the app opened again: carry on until the picked time. */
export function resumeSharing() {
  if (now) return;
  try {
    const again = JSON.parse(sessionStorage.getItem(AGAIN) || "null") as { id: number; minutes: number } | null;
    if (again) {
      sessionStorage.removeItem(AGAIN);
      return startSharing(again.id, again.minutes);
    }
    const s = JSON.parse(localStorage.getItem(KEY) || "null") as { id: number; until: number } | null;
    if (!s) return;
    if (!(s.until > Date.now())) return localStorage.removeItem(KEY);
    set({ ...s, state: "on" });
    look();
    begin();
  } catch {}
}

const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
/** What this phone is sharing, if anything. */
export function useSharing(): Sharing | null {
  useEffect(resumeSharing, []);
  return useSyncExternalStore(subscribe, () => now, () => null);
}
