// Browser only. Remembers the app's own screens in this tab, in order, so Back always goes to the screen the person came
// from, and to the screen's parent when they arrived from outside (a QR code, a link). document.referrer can't do this:
// it doesn't change while the app moves between its own screens.
const KEY = "ms_nav";
type Router = { back: () => void; push: (u: string) => void; replace: (u: string) => void };

const here = () => window.location.pathname + window.location.search;
const read = (): string[] => {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY) || "[]");
    return Array.isArray(s) ? s : [];
  } catch {
    return [];
  }
};
const write = (s: string[]) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(s.slice(-40)));
  } catch {}
};

let installed = false;
/** Called once, before the first tap. */
export function installNav() {
  if (installed) return;
  installed = true;
  const s = read(), at = s.lastIndexOf(here());
  let fromApp = false;
  try {
    fromApp = !!document.referrer && new URL(document.referrer).origin === window.location.origin;
  } catch {}
  write(at >= 0 ? s.slice(0, at + 1) : fromApp ? [...s, here()] : [here()]);

  const push = history.pushState, replace = history.replaceState;
  history.pushState = function (...a: Parameters<typeof history.pushState>) {
    const was = here();
    push.apply(this, a);
    if (here() !== was) write([...read(), here()]);
  };
  history.replaceState = function (...a: Parameters<typeof history.replaceState>) {
    const was = here();
    replace.apply(this, a);
    if (here() !== was) write([...read().slice(0, -1), here()]);
  };
  window.addEventListener("popstate", () => {
    const st = read(), i = st.lastIndexOf(here());
    write(i >= 0 ? st.slice(0, i + 1) : [...st, here()]);
  });
}

/** Where a screen belongs, for when there is nothing to go back to. */
export function parentOf(path: string) {
  if (path.startsWith("/hotspots/") || path === "/book" || path === "/car") return "/driver";
  if (path === "/booking") return "/bookings";
  if (path.startsWith("/c/") || path === "/photos") return "/photos";
  if (path.startsWith("/photographer/")) return "/photographer";
  return "/";
}

export function goBack(router: Router, fallback = parentOf(window.location.pathname)) {
  const s = read(), from = here();
  if (s.length < 2) return router.replace(fallback);
  router.back();
  // If the browser had nothing to go back to after all, go there directly.
  const direct = setTimeout(() => {
    if (here() === from) router.replace(s[s.length - 2] || fallback);
  }, 800);
  window.addEventListener("popstate", () => clearTimeout(direct), { once: true });
}
