"use client";
import { setLang, useLang } from "@/lib/i18n";

// The language switch on Home. The app starts in the phone's own language; this flips it and the choice is kept.
export default function LanguagePicker() {
  const lang = useLang();
  const other = lang === "ar" ? "en" : "ar";
  return (
    <div className="flex justify-center pt-4">
      <button
        type="button"
        className="ios-lang-switch"
        lang={other}
        aria-label={lang === "ar" ? "Switch to English" : "التبديل إلى العربية"}
        onClick={() => setLang(other)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
        </svg>
        <span>{lang === "ar" ? "English" : "العربية"}</span>
      </button>
    </div>
  );
}
