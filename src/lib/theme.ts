"use client";
// Light, Dark or Automatic (the phone's own setting). Light until the person picks another in Settings; the choice is kept on
// the phone (localStorage "ms_theme"). THEME_BOOT runs in the page's head, so the first paint already has the right colours:
// it sets data-theme on <html> (globals.css reads it) and the colour of the bar at the top of the phone.
import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark" | "auto";
const KEY = "ms_theme";
const EVENT = "ms-theme";
declare global {
  interface Window {
    __msTheme?: () => void;
  }
}

export function getTheme(): Theme {
  try {
    const kept = localStorage.getItem(KEY);
    if (kept === "dark" || kept === "auto") return kept;
  } catch {}
  return "light";
}

export function setTheme(v: Theme) {
  try {
    localStorage.setItem(KEY, v);
  } catch {}
  window.__msTheme?.();
}

/** What is on screen now. */
export function isDark() {
  return document.documentElement.dataset.theme === "dark";
}

export function onTheme(f: () => void) {
  window.addEventListener(EVENT, f);
  return () => window.removeEventListener(EVENT, f);
}

export function useTheme(): Theme {
  return useSyncExternalStore(onTheme, getTheme, () => "light" as Theme);
}
