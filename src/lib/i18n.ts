"use client";
// English and Arabic. English strings in the code are the keys; Arabic comes from AR (src/lib/ar.ts).
// The phone's own language decides (Arabic phone, Arabic app; anything else, English) until the person flips the
// switch on Home or in Settings; that choice is kept on the phone (localStorage "ms_lang"). Arabic switches the page to right to left.
import { useCallback, useSyncExternalStore } from "react";
import { AR, AR_PATTERNS, arDate } from "./ar";

export type Lang = "en" | "ar";
const KEY = "ms_lang";
const listeners = new Set<() => void>();

/** The phone's language: Arabic if the phone's first language is Arabic, otherwise English. */
export function phoneLang(): Lang {
  try {
    const first = (navigator.languages && navigator.languages[0]) || navigator.language || "";
    return first.toLowerCase().startsWith("ar") ? "ar" : "en";
  } catch {
    return "en";
  }
}

export function getLang(): Lang {
  try {
    const kept = localStorage.getItem(KEY);
    if (kept === "ar" || kept === "en") return kept;
  } catch {}
  return phoneLang();
}

export function applyLang(l: Lang) {
  document.documentElement.lang = l;
  document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
}

export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch {}
  applyLang(l);
  listeners.forEach((f) => f());
}

function subscribe(f: () => void) {
  listeners.add(f);
  const onStorage = (e: StorageEvent) => e.key === KEY && f();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, () => "en");
}

export type Vars = Record<string, string | number>;

/** Translate one English string. {name} placeholders are filled from vars in both languages. */
export function tr(l: Lang, s: string, vars?: Vars): string {
  let out = s;
  if (l === "ar") {
    if (AR[s] !== undefined) out = AR[s];
    else {
      const p = AR_PATTERNS.find(([re]) => re.test(s));
      out = p ? s.replace(p[0], (...m) => p[1](...(m.slice(1, -2) as string[]))) : arDate(s);
    }
  }
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

export type T = (s: string, vars?: Vars) => string;

export function useT(): T {
  const l = useLang();
  return useCallback((s: string, vars?: Vars) => tr(l, s, vars), [l]);
}
