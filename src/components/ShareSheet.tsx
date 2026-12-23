"use client";
// Share a bought photo as a link. "Hide my plate" (on by default) blurs the driver's number plate in the shared copy only.
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";
import { shareLink } from "@/lib/shareLink";
import { Row, Section, Sheet, Switch } from "@/components/ios";
import { useT } from "@/lib/i18n";

export default function ShareSheet({ code, id, onClose }: { code: string; id: string; onClose: () => void }) {
  const t = useT();
  const [found, setFound] = useState<boolean | null>(null);
  const [hide, setHide] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch(`/api/share?code=${code}&id=${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setFound(!!j.plateFound))
      .catch(() => setFound(false));
  }, [code, id]);

  async function go() {
    setBusy(true);
    setMsg("");
    try {
      const m = await shareLink(code, id, !!found && hide);
      if (m) setMsg(m);
      else onClose();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Share this photo" onClose={onClose} locked={busy}>
      <p className="t-foot mt-1 px-4 text-center text-stone">{t("The link shows the photo and a button to book a climb. It never shows your name or code.")}</p>
      {found === null && <p className="t-foot mt-6 text-center text-stone">{t("Looking for your number plate…")}</p>}
      {found === true && (
        <Section footer={hide ? "Your plate is blurred in the shared copy. Your own download stays sharp." : "The shared copy shows your plate."}>
          <Row label="Hide my plate">
            <Switch
              label="Hide my plate"
              on={hide}
              onChange={(v) => (setHide(v), track("tap", { label: `Hide my plate: ${v ? "on" : "off"}`, el: "switch" }))}
            />
          </Row>
        </Section>
      )}
      {found === false && (
        <Section footer="We couldn't find a number plate in this photo, so nothing is blurred. The shared copy is the photo as you bought it.">
          <Row label="Hide my plate" detail="No plate found" />
        </Section>
      )}
      <button className="ios-btn mt-8" disabled={busy || found === null} onClick={go}>
        {busy ? t("Making the link…") : t("Share link")}
      </button>
      {msg && <p className="t-foot mt-3 text-center text-stone">{msg}</p>}
    </Sheet>
  );
}
