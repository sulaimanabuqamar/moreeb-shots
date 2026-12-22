"use client";
import { useEffect, useState } from "react";
import { langChosen, setLang, useLang } from "@/lib/i18n";

// First open: ask once, English or Arabic, in both languages. Afterwards a small switch at the foot of the screen.
export default function LanguagePicker({ inline }: { inline?: boolean }) {
  const lang = useLang();
  const [ask, setAsk] = useState(false);
  useEffect(() => setAsk(!inline && !langChosen()), [inline]);
  return (
    <>
      <div className={inline ? "" : "flex justify-center pt-3"}>
        <button
          type="button"
          className="ios-plain small"
          lang={lang === "ar" ? "en" : "ar"}
          onClick={() => setLang(lang === "ar" ? "en" : "ar")}
        >
          {lang === "ar" ? "English" : "العربية"}
        </button>
      </div>
      {ask && (
        <div className="ios-dim ios-alert-dim" role="alertdialog" aria-modal="true" aria-label="Language, اللغة">
          <div className="ios-alert">
            <div className="ios-alert-body">
              <p className="t-headline">Choose your language</p>
              <p className="t-headline mt-1" lang="ar" dir="rtl">
                اختر لغتك
              </p>
            </div>
            <div className="ios-alert-actions">
              <button type="button" onClick={() => (setLang("en"), setAsk(false))}>
                English
              </button>
              <button type="button" lang="ar" onClick={() => (setLang("ar"), setAsk(false))}>
                العربية
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
