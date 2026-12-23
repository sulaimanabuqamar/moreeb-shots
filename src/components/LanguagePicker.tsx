"use client";
import { setLang, useLang } from "@/lib/i18n";

// The language switch on Home. The app starts in the phone's own language; this flips it and the choice is kept.
export default function LanguagePicker() {
  const lang = useLang();
  const other = lang === "ar" ? "en" : "ar";
  return (
    <button type="button" className="home-link ios-lang-switch" lang={other} aria-label={lang === "ar" ? "Switch to English" : "التبديل إلى العربية"} onClick={() => setLang(other)}>
      {lang === "ar" ? "English" : "العربية"}
    </button>
  );
}
