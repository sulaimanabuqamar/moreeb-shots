// Browser only. Beta-test usage tracking: one event stream for everything /admin shows.
// Every event: user id, role, session id, time, screen, name, details. Never a name, email, plate or photo.
import { APP_VERSION } from "./version";
import { deviceLabel, parseUA } from "./ua";

export type Role = "driver" | "photographer";
type Ev = { t: string; screen: string; name: string; role: Role | null; d?: Record<string, unknown> };
type Recent = { t: string; screen: string; name: string; d?: Record<string, unknown> };

const SESSION_IDLE_MS = 30 * 60 * 1000;
const queue: Ev[] = [];
const recent: Recent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let origFetch: typeof fetch | null = null;

const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

function randomId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function uid(): string {
  let id = ls.get("ms_uid");
  if (!id) {
    id = randomId();
    ls.set("ms_uid", id);
  }
  return id;
}

/** A session ends after 30 minutes without activity. */
export function sid(): string {
  const now = Date.now();
  const last = Number(ls.get("ms_last") || 0);
  let s = ls.get("ms_sid");
  if (!s || now - last > SESSION_IDLE_MS) {
    s = randomId();
    ls.set("ms_sid", s);
  }
  ls.set("ms_last", String(now));
  return s;
}

export const isInternal = () => ls.get("ms_internal") === "1";
export const isSignedUp = () => ls.get("ms_signed") === "1";
export const markSignedUp = () => ls.set("ms_signed", "1");

/** /c/MS-7KQ2 -> /c/[code]; the code goes in the details instead. */
export function screenName(path = typeof window !== "undefined" ? window.location.pathname : "/") {
  if (path.startsWith("/c/")) return "/c/[code]";
  if (path.startsWith("/s/")) return "/s/[link]";
  return path.replace(/\/+$/, "") || "/";
}

export function roleFor(path = typeof window !== "undefined" ? window.location.pathname : "/"): Role | null {
  if (path.startsWith("/driver") || path.startsWith("/c/") || path.startsWith("/album") || path.startsWith("/book") || path.startsWith("/settings")) return "driver";
  if (path.startsWith("/photographer") || path.startsWith("/ledger")) return "photographer";
  const r = ls.get("ms_role");
  return r === "driver" || r === "photographer" ? r : null;
}

/** The connection type the browser reports (Chrome and Android; Safari gives none). */
export function network(): string | null {
  const c = (navigator as Navigator & { connection?: { effectiveType?: string; type?: string } }).connection;
  return c?.type && c.type !== "unknown" ? `${c.type}${c.effectiveType ? " " + c.effectiveType : ""}` : c?.effectiveType ?? null;
}

export function device() {
  return parseUA(navigator.userAgent, navigator.maxTouchPoints || 0);
}

function tracking() {
  return typeof window !== "undefined" && !window.location.pathname.startsWith("/admin");
}

export function track(name: string, d?: Record<string, unknown>) {
  if (!tracking()) return;
  const role = roleFor();
  if (role) ls.set("ms_role", role);
  const ev: Ev = { t: new Date().toISOString(), screen: screenName(), name, role, d };
  queue.push(ev);
  if (name !== "heartbeat") {
    recent.push({ t: ev.t, screen: ev.screen, name, d });
    if (recent.length > 10) recent.shift();
  }
  sid();
  if (!timer) timer = setTimeout(() => flush(), 4000);
}

export function lastActions() {
  return recent.slice();
}

/** Errors are sent at once, with the last 10 actions before them. */
export function reportError(kind: "page" | "upload" | "api", message: string, stack?: string, extra?: Record<string, unknown>) {
  if (!tracking()) return;
  const before = lastActions();
  queue.push({
    t: new Date().toISOString(),
    screen: screenName(),
    name: "error",
    role: roleFor(),
    d: { kind, message: String(message).slice(0, 1000), stack: stack?.slice(0, 3000), device: deviceLabel(device()), recent: before, extra },
  });
  flush();
}

export function flush(beacon = false) {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (!queue.length) return;
  const body = JSON.stringify({ uid: uid(), sid: sid(), internal: isInternal(), v: APP_VERSION, events: queue.splice(0, 60) });
  if (beacon && navigator.sendBeacon) {
    navigator.sendBeacon("/api/beta/events", new Blob([body], { type: "application/json" }));
  } else {
    const f = origFetch ?? fetch;
    f("/api/beta/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: body.length < 60000 }).catch(() => {});
  }
  if (queue.length) timer = setTimeout(() => flush(), 1000);
}

export async function signUp(role: Role, name: string, email: string) {
  const f = origFetch ?? fetch;
  const r = await f("/api/beta/signup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ uid: uid(), sid: sid(), role, name, email, consent: true, internal: isInternal(), v: APP_VERSION, screen: screenName(), touch: navigator.maxTouchPoints || 0 }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Couldn't sign you up. Please try again.");
  markSignedUp();
  ls.set("ms_role", role);
}

export async function sendFeedback(kind: "feedback" | "problem", f: { rating?: number | null; wentWrong?: string; wouldAdd?: string; screen?: string; who?: string | null; fromDhafra?: boolean | null; comeBack?: "yes" | "maybe" | "no" | null }) {
  const g = origFetch ?? fetch;
  const r = await g("/api/beta/feedback", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ uid: uid(), kind, role: roleFor(f.screen) ?? roleFor(), ...f, screen: f.screen ?? screenName(), recent: lastActions(), internal: isInternal(), v: APP_VERSION }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Couldn't send. Please try again.");
  track(kind === "problem" ? "problem_reported" : "feedback_sent", { rating: f.rating ?? null, who: f.who ?? null, fromDhafra: f.fromDhafra ?? null, comeBack: f.comeBack ?? null });
}

/** Watch the app's own API calls: time and status of each, and an error for every failure. */
export function watchFetch() {
  if (origFetch) return;
  origFetch = window.fetch.bind(window);
  const orig = origFetch;
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    let u: URL;
    try {
      u = new URL(raw, window.location.href);
    } catch {
      return orig(input, init);
    }
    const watched = u.origin === window.location.origin && u.pathname.startsWith("/api/") && !/^\/api\/(beta|admin)\//.test(u.pathname);
    if (!watched) return orig(input, init);
    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const t0 = performance.now();
    try {
      const r = await orig(input, init);
      const ms = Math.round(performance.now() - t0);
      track("api", { path: u.pathname, method, status: r.status, ms });
      if (!r.ok) {
        let msg = "";
        try {
          msg = (await r.clone().json()).error || "";
        } catch {}
        reportError("api", `${method} ${u.pathname} returned ${r.status}${msg ? `: ${msg}` : ""}`, undefined, { path: u.pathname, status: r.status, ms });
      }
      return r;
    } catch (e) {
      const ms = Math.round(performance.now() - t0);
      track("api", { path: u.pathname, method, status: 0, ms });
      reportError("api", `${method} ${u.pathname} failed: ${(e as Error).message}`, (e as Error).stack, { path: u.pathname, ms });
      throw e;
    }
  };
}
