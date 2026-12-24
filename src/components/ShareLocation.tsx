"use client";
// On the driver's booking: "Share my live location", for 15 minutes, 30 minutes or an hour, so the photographer finds the car.
import { useState } from "react";
import { ActionSheet } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { startSharing, stopSharing, useSharing } from "@/lib/liveShare";
import { clockText } from "@/lib/when";

/** until = what the server knows, for a page opened on another phone. main = the time is near, so this is the page's main button. */
export default function ShareLocation({ id, until, name, main, offer }: { id: number; until: string | null; name: string; main: boolean; offer: boolean }) {
  const t = useT();
  const mine = useSharing();
  const [picking, setPicking] = useState(false);
  const [stopped, setStopped] = useState(0); // the server's answer can be a few seconds old
  const here = mine?.id === id ? mine : null;
  const on = here?.state === "on" ? here.until : until && Date.parse(until) > Date.now() && Date.now() - stopped > 8000 ? Date.parse(until) : null;

  if (on)
    return (
      <>
        <div className="duty !mt-6">
          <div>
            <p className="t-headline">{t("Sharing your live location")}</p>
            <p className="t-foot text-stone">{t("Until {time}. Only {name} can see it.", { time: t(clockText(on)), name })}</p>
          </div>
          <button type="button" className="ios-btn compact shrink-0" onClick={() => (setStopped(Date.now()), stopSharing(id))}>
            {t("Stop")}
          </button>
        </div>
        <p className="t-foot mt-2.5 text-stone">{t("Keep this app open. It pauses when you lock your phone.")}</p>
      </>
    );
  if (!offer) return null;
  return (
    <>
      <button type="button" className={`${main ? "ios-btn" : "btn-outline"} mt-7`} disabled={here?.state === "asking"} onClick={() => setPicking(true)}>
        {t(here?.state === "asking" ? "Finding you" : "Share my live location")}
      </button>
      {here?.state === "blocked" && <p className="t-foot mt-2 text-alert">{t("Your phone doesn't let this app see where you are. Allow it in your phone's settings, then try again.")}</p>}
      {here?.state === "failed" && <p className="t-foot mt-2 text-alert">{t("We couldn't find where you are. Please try again.")}</p>}
      {picking && (
        <ActionSheet
          title={t("Share your live location with {name} for", { name })}
          onCancel={() => setPicking(false)}
          actions={([["15 minutes", 15], ["30 minutes", 30], ["1 hour", 60]] as const).map(([label, minutes]) => ({ label, onPress: () => (setPicking(false), startSharing(id, minutes)) }))}
        />
      )}
    </>
  );
}
