"use client";
// "Keep my photos in my album": one switch, on the photos page after buying and in the album itself.
import { useState } from "react";
import { track, uid } from "@/lib/beta";
import { Alert, Row, Switch } from "@/components/ios";
import { useT } from "@/lib/i18n";

export default function AlbumSwitch({ on, onChange, code, from }: { on: boolean; onChange: (v: boolean) => void; code?: string; from: "gallery" | "album" }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");

  async function set(v: boolean) {
    setBusy(true);
    setError("");
    let codes: string[] = [];
    try {
      codes = JSON.parse(localStorage.getItem("ms_codes") || "[]");
    } catch {}
    const r = await fetch("/api/album", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(v ? { action: "consent", uid: uid(), codes: [code, ...codes].filter(Boolean) } : { action: "leave", uid: uid() }),
    }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setError("Couldn't change your album. Please try again.");
    track("album_consent", { checked: v, from, ...(code ? { code } : {}) });
    onChange(v);
  }

  return (
    <>
      <Row label="Keep my photos in my album">
        <Switch label="Keep my photos in my album" on={on} disabled={busy} onChange={(v) => (v ? set(true) : setAsking(true))} />
      </Row>
      {error && <p className="t-foot mt-3 text-alert">{t(error)}</p>}
      {asking && (
        <Alert
          title="Stop keeping your album?"
          message="Your album is emptied and its photos are deleted after 7 days. Download the ones you want first."
          actions={[
            { label: "Keep", style: "cancel", onPress: () => setAsking(false) },
            { label: "Stop", style: "destructive", onPress: () => (setAsking(false), set(false)) },
          ]}
        />
      )}
    </>
  );
}
