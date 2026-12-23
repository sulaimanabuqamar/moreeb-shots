"use client";
import { setTheme, useTheme, type Theme } from "@/lib/theme";
import { useT } from "@/lib/i18n";

// Light, Dark or Automatic, next to the language switch on Home. A real <select>, so an iPhone opens its own menu.
export default function AppearancePicker() {
  const t = useT();
  const theme = useTheme();
  const names: Record<Theme, string> = { light: t("Light"), dark: t("Dark"), auto: t("Automatic") };
  return (
    <label className="ios-appearance">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
      </svg>
      <span aria-hidden="true">{names[theme]}</span>
      <select aria-label={t("Appearance")} value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
        {(["light", "dark", "auto"] as Theme[]).map((v) => (
          <option key={v} value={v}>
            {names[v]}
          </option>
        ))}
      </select>
    </label>
  );
}
