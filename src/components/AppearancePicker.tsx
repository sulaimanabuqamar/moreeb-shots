"use client";
import { setTheme, useTheme, type Theme } from "@/lib/theme";
import { useT } from "@/lib/i18n";

// Light, Dark or Automatic, on Home. A real <select>, so an iPhone opens its own menu.
export default function AppearancePicker() {
  const t = useT();
  const theme = useTheme();
  const names: Record<Theme, string> = { light: t("Light"), dark: t("Dark"), auto: t("Automatic") };
  return (
    <label className="home-link ios-appearance">
      <span aria-hidden="true">
        {t("Appearance")}: {names[theme]}
      </span>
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
