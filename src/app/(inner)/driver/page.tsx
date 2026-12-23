"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { normalizeCode } from "@/lib/codes";
import { track } from "@/lib/beta";
import { FieldRow, Icons, Page, Row, Section } from "@/components/ios";
import { readyTitle } from "@/lib/readiness";
import { useT } from "@/lib/i18n";

type Req = { code: string; colour: string; model: string; status: string; accepted_name: string | null; processed: boolean };
type Gal = { exists: boolean; photos?: { sold: boolean }[]; waiting?: number; held?: number };

function requestLabel(r: Req, gal: Gal | null) {
  if (r.processed) return gal ? readyTitle(gal.photos?.length ?? 0, gal.held ?? 0) : "Removing other cars";
  if (r.status === "waiting") return "Waiting for a photographer";
  if (r.status === "accepted") return `${r.accepted_name ?? "A photographer"} accepted`;
  if (r.status === "shooting") return "Being photographed";
  if (r.status === "uploading") return "Photos uploading";
  return "Removing other cars";
}

// The driver's home: their climb first (request and photos), then a code field. Nothing to pay here.
function Driver() {
  const t = useT();
  const router = useRouter();
  const [value, setValue] = useState("");
  const [recent, setRecent] = useState<string[] | null>(null);
  const [req, setReq] = useState<Req | null>(null);
  const [gal, setGal] = useState<Gal | null>(null);
  const code = normalizeCode(value);

  useEffect(() => {
    let list: string[] = [];
    try {
      list = JSON.parse(localStorage.getItem("ms_codes") || "[]");
    } catch {}
    setRecent(list);
    const c = list[0];
    if (!c) return;
    fetch(`/api/request?code=${c}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setReq(j.request ?? null))
      .catch(() => {});
    fetch(`/api/gallery?code=${c}`, { cache: "no-store" })
      .then((r) => r.json())
      .then(setGal)
      .catch(() => {});
  }, []);

  if (recent === null) return <Page title="Your climb" tabs="driver">{null}</Page>;
  const latest = recent[0];
  const shown = gal?.photos?.length ?? 0;
  const photosDetail = !gal ? "" : shown ? `${shown} ${shown === 1 ? "photo" : "photos"}` : gal.waiting ? "Being prepared" : gal.held ? "Car not found" : "None yet";

  return (
    <Page title="Your climb" tabs="driver">
      {latest && (
        <Section header={<span className="mono-code text-[20px] text-char">{latest}</span>}>
          {req && (
            <Row
              icon={Icons.car}
              label={requestLabel(req, gal)}
              sub={`${req.colour} ${req.model}`}
              href={`/driver/request?code=${req.code}`}
            />
          )}
          <Row icon={Icons.album} label="Your photos" detail={photosDetail} href={`/c/${latest}`} />
        </Section>
      )}

      {!latest && (
        <div className="mt-2">
          <p className="t-sub text-stone">{t("You need a code before a photographer can take your photos.")}</p>
          <Link href="/driver/new" className="ios-btn mt-5">
            {t("Get a code")}
          </Link>
          <p className="t-foot mt-3 text-stone">{t("Testing on your own? Get a code, then use test mode to take the photos yourself.")}</p>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (code) {
            track("code_entered", { code });
            router.push(`/c/${code}`);
          }
        }}
      >
        <Section prominent header="Have a code?" footer="Your photos are found with your code, and only with it.">
          <FieldRow
            label="Code"
            id="code"
            code
            placeholder="MS-7KQ2"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </Section>
        <button className="btn-outline mt-4" disabled={!code}>
          {t("Show my photos")}
        </button>
      </form>

      {recent.length > 1 && (
        <Section header="Other codes on this phone">
          {recent.slice(1).map((c) => (
            <Row key={c} label={<span className="mono-code">{c}</span>} href={`/c/${c}`} />
          ))}
        </Section>
      )}

      <Section>
        {latest && <Row label="Get a new code" href="/driver/new" />}
        <Row label="Taking the photos yourself?" href="/photographer" />
        <Row label="How it works" href="/demo" />
        <Row label="Privacy" href="/privacy" />
        <Row label="Report a problem" href="/problem" />
      </Section>
    </Page>
  );
}

export default function GatedDriver() {
  return (
    <BetaGate role="driver">
      <Driver />
    </BetaGate>
  );
}
