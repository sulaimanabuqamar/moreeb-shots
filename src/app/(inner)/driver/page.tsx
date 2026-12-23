"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { normalizeCode } from "@/lib/codes";
import { track } from "@/lib/beta";
import { FieldRow, Icons, Page, Row, Section } from "@/components/ios";
import { requestLabel, type Gal, type Req } from "@/lib/requestLabel";
import { useT } from "@/lib/i18n";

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
  // The photos show here once there are any.
  const photosDetail = !gal ? "" : shown ? `${shown} ${shown === 1 ? "photo" : "photos"}` : gal.waiting ? "Being prepared" : gal.held ? "Car not found" : "";

  return (
    <Page title="Your climb" tabs="driver">
      {latest && (
        <Section>
          <Row label={<span className="mono-code text-[20px]">{latest}</span>} sub={req ? "Your code" : "Ask for a photographer"} href={`/driver/code?code=${latest}`} />
          {req && (
            <Row
              icon={Icons.car}
              label={requestLabel(req, gal)}
              sub={`${req.colour} ${req.model}`}
              href={`/driver/request?code=${req.code}`}
            />
          )}
          {photosDetail && <Row icon={Icons.album} label="See my photos" detail={photosDetail} href={`/c/${latest}`} />}
        </Section>
      )}

      {!latest && (
        <div className="mt-2">
          <p className="t-sub text-stone">{t("You need a code before a photographer can take your photos.")}</p>
          <Link href="/driver/new" className="ios-btn mt-5">
            {t("Get a code")}
          </Link>
          <p className="t-foot mt-3 text-stone">{t("Testing on your own? Get a code, then tap Take the photos myself in Settings.")}</p>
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
        <Row icon={Icons.pin} label="Hotspots" href="/hotspots" onClick={() => track("hotspots_opened", { from: "climb" })} />
        {latest && <Row icon={Icons.card} label="Get a new code" href="/driver/new" />}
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
