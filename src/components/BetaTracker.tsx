"use client";
import { useEffect } from "react";
import { flush, network, reportError, screenName, track, watchFetch } from "@/lib/beta";
import { resumeSharing } from "@/lib/liveShare";
import { installNav } from "@/lib/nav";

// Mounted once in the root layout. Records screens (and time on each), taps, API calls, page errors and a 30 s heartbeat.
// Reads window.location instead of usePathname: the layout must not suspend (see the ledger, rule 7).
export default function BetaTracker() {
  useEffect(() => {
    installNav();
    if (window.location.pathname.startsWith("/admin")) return;
    resumeSharing(); // a live location the driver is sharing carries on after a reload
    const params = new URLSearchParams(window.location.search);
    if (params.get("t") === "internal") {
      try {
        localStorage.setItem("ms_internal", "1");
      } catch {}
      track("marked_internal");
    }
    watchFetch();

    let path = window.location.pathname;
    let shownAt = Date.now();
    const code = (p: string) => (p.startsWith("/c/") ? { code: decodeURIComponent(p.slice(3)).toUpperCase() } : undefined);
    track("screen_view", { first: true, ...code(path), ref: document.referrer ? new URL(document.referrer).hostname : null, net: network() });
    // How long the first page took to load on this phone.
    const timing = () => {
      const n = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (!n || !n.loadEventEnd) return;
      track("page_load", {
        screen: screenName(),
        ttfb: Math.round(n.responseStart),
        dcl: Math.round(n.domContentLoadedEventEnd),
        loadMs: Math.round(n.loadEventEnd),
        kb: Math.round((n.transferSize || 0) / 1024),
        net: network(),
      });
    };
    if (document.readyState === "complete") setTimeout(timing, 0);
    else window.addEventListener("load", () => setTimeout(timing, 0), { once: true });

    const leave = (p: string) => track("screen_leave", { screen: screenName(p), ms: Date.now() - shownAt });
    const check = () => {
      const now = window.location.pathname;
      if (now === path) return;
      leave(path);
      path = now;
      shownAt = Date.now();
      track("screen_view", code(now));
    };
    const push = history.pushState;
    const replace = history.replaceState;
    history.pushState = function (...a: Parameters<typeof history.pushState>) {
      push.apply(this, a);
      setTimeout(check, 0);
    };
    history.replaceState = function (...a: Parameters<typeof history.replaceState>) {
      replace.apply(this, a);
      setTimeout(check, 0);
    };
    window.addEventListener("popstate", check);
    const poll = setInterval(check, 1000);

    const onVis = () => {
      if (document.visibilityState === "hidden") {
        leave(path);
        track("app_hidden");
        flush(true);
      } else {
        shownAt = Date.now();
        track("app_visible");
      }
    };
    document.addEventListener("visibilitychange", onVis);
    const beat = setInterval(() => {
      if (document.visibilityState === "visible") track("heartbeat");
    }, 30000);

    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.("button, a, [role=button], input[type=checkbox], input[type=file]");
      if (!el || el.closest("[data-beta-private]")) return;
      const text = el instanceof HTMLInputElement ? el.closest("label")?.textContent || el.type : el.getAttribute("aria-label") || el.textContent || "";
      const label = text.replace(/\s+/g, " ").trim().slice(0, 60);
      const checked = el instanceof HTMLInputElement && el.type === "checkbox" ? !el.checked : undefined; // value before this tap flips it
      const href = el instanceof HTMLAnchorElement ? new URL(el.href, window.location.href).pathname : undefined;
      track("tap", { label, href, el: el.tagName.toLowerCase(), ...(checked === undefined ? {} : { checkedNow: !checked }) });
    };
    document.addEventListener("click", onClick, true);

    const onError = (e: ErrorEvent) => reportError("page", e.message || "Script error", e.error?.stack);
    const onRejection = (e: PromiseRejectionEvent) => {
      const r = e.reason as Error | undefined;
      reportError("page", `Unhandled: ${r?.message ?? String(e.reason)}`, r?.stack);
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    return () => {
      history.pushState = push;
      history.replaceState = replace;
      window.removeEventListener("popstate", check);
      clearInterval(poll);
      clearInterval(beat);
      document.removeEventListener("visibilitychange", onVis);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}
