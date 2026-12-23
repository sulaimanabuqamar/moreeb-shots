"use client";
// Settings, one for drivers (4th tab) and one for photographers (3rd tab): language and appearance as switchers,
// then the pages that used to be scattered around, and for photographers "Switch code" at the end.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";
import { setLang, useLang, useT, type Lang } from "@/lib/i18n";
import { setTheme, useTheme, type Theme } from "@/lib/theme";
import WorkSpots from "@/components/WorkSpots";
import { Alert, Page, Row, Section, Switcher } from "@/components/ios";

export default function SettingsPage({ who }: { who: "driver" | "photographer" }) {
  const t = useT();
  const router = useRouter();
  const lang = useLang();
  const theme = useTheme();
  const [latest, setLatest] = useState("");
  const [pid, setPid] = useState("");
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    try {
      setLatest((JSON.parse(localStorage.getItem("ms_codes") || "[]") as string[])[0] || "");
      setPid(localStorage.getItem("ms_pid") || "");
    } catch {}
  }, []);

  function switchCode() {
    try {
      localStorage.removeItem("ms_pid");
    } catch {}
    track("photographer_signed_out");
    router.push("/photographer");
  }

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
        {who === "driver" ? (
          <Row label="Take the photos myself" href={latest ? `/photographer/upload?code=${latest}` : "/photographer/upload"} />
        ) : (
          <Row label="Switch to driver" href="/driver" />
        )}
        <Row label="How it works" href="/demo" />
        <Row label="Privacy" href="/privacy" />
        <Row label="Report a problem" href="/problem" />
      </Section>
      {who === "photographer" && pid && (
        <button type="button" className="btn-outline danger mt-7" onClick={() => setSwitching(true)}>
          {t("Switch code")}
        </button>
      )}
      {switching && (
        <Alert
          title="Switch photographer code?"
          message={`You can sign back in with ${pid}. Keep it: your sales are tracked under it.`}
          actions={[
            { label: "Cancel", style: "cancel", onPress: () => setSwitching(false) },
            { label: "Switch", style: "destructive", onPress: () => (setSwitching(false), switchCode()) },
          ]}
        />
      )}
    </Page>
  );
}
