"use client";
// Settings, one for drivers and one for photographers: language and appearance, what belongs to that side, the pages about the app,
// and a button to the other side. One sign-up covers both, so one person can be a driver and a photographer on one phone.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";
import { carName, carReady, savedCar } from "@/lib/car";
import { setLang, useLang, useT, type Lang } from "@/lib/i18n";
import { photographerId } from "@/lib/phone";
import { setTheme, useTheme, type Theme } from "@/lib/theme";
import WorkSpots from "@/components/WorkSpots";
import { Page, Row, Section, Switcher } from "@/components/ios";

export default function SettingsPage({ who }: { who: "driver" | "photographer" }) {
  const t = useT();
  const router = useRouter();
  const lang = useLang();
  const theme = useTheme();
  const [pid, setPid] = useState("");
  const [car, setCar] = useState("");
  const other = who === "driver" ? "photographer" : "driver";

  useEffect(() => {
    if (who === "photographer") photographerId().then(setPid);
    else {
      const c = savedCar();
      setCar(carReady(c) ? carName(c) : "");
    }
  }, [who]);

  return (
    <Page title="Settings" tabs={who}>
      <Section prominent header="Language" plain>
        <Switcher label="Language" options={[["en", "English"], ["ar", "العربية"]] as [Lang, string][]} value={lang} onChange={(v) => (setLang(v), track("tap", { label: `Language: ${v}`, el: "switcher" }))} />
      </Section>
      <Section prominent header="Appearance" plain>
        <Switcher label="Appearance" options={[["light", "Light"], ["dark", "Dark"], ["auto", "Automatic"]] as [Theme, string][]} value={theme} onChange={(v) => (setTheme(v), track("tap", { label: `Appearance: ${v}`, el: "switcher" }))} />
      </Section>
      {who === "photographer" && pid && <WorkSpots pid={pid} />}
      <Section className="!mt-4">
        {who === "driver" && <Row label="Your car" detail={car || undefined} href="/car" />}
        <Row label="How it works" href="/demo" />
        <Row label="Privacy" href="/privacy" />
        <Row label="Report a problem" href="/problem" />
      </Section>
      <button type="button" className="btn-outline mt-7" onClick={() => (track("side_switched", { to: other }), router.push(`/${other}`))}>
        {t(`Switch to ${other}`)}
      </button>
    </Page>
  );
}
