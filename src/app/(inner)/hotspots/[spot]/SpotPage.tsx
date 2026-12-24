"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useEffect } from "react";
import { track } from "@/lib/beta";
import { SPOTS, coverText, driveText, spotOf, type SpotId } from "@/lib/spots";
import { DoneMark, Page, Row, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { mapsLink } from "@/lib/maps";
import { useSpots } from "../useSpots";

// One spot: what it is, when to go, how far it is, who covers it, and the button to book a photographer there.
function Spot({ id }: { id: SpotId }) {
  const t = useT();
  const s = spotOf(id);
  const { cover, done, times, state, locate } = useSpots();
  const mine = times?.[SPOTS.indexOf(s)];
  useEffect(() => track("hotspot_shown", { spot: id }), [id]);

  return (
    <Page title={s.name} back tabs="driver">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/spots/${s.id}.jpg`} alt={t(s.name)} width={1200} height={800} className="ios-bleed spot-hero mt-1" />
      <p className="spot-line mt-4">{t(s.line)}</p>
      {s.note && <p className="t-foot mt-1 text-stone">{t(s.note)}</p>}
      <Section className="!mt-2">
        <Row label="Best time for photos" sub={s.best} />
        <Row label="Drive" sub={mine != null ? `${driveText(mine)} from you` : `${driveText(s.townMin)} from ${s.town}`} />
        <Row label="Photographers" sub={cover ? coverText(cover[s.id] ?? 0) : "\u00a0"} />
        {done.includes(s.id) && <Row icon={<DoneMark />} label="You have a photo from here" />}
      </Section>
      <div className="ios-cta mt-5">
        <Link href={`/book?spot=${s.id}`} className="ios-btn" onClick={() => track("book_opened", { from: "hotspot", spot: id })}>
          {t("Book a photographer here")}
        </Link>
      </div>
      <a
        href={`https://www.google.com/maps/dir/?api=1&destination=${s.at.join(",")}`}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => (track("hotspot_maps", { spot: id }), (e.currentTarget.href = mapsLink(s.at)))}
        className="btn-outline mt-3"
      >
        {t("Directions")}
      </a>
      {!times && (
        <button type="button" className="btn-outline mt-3" disabled={state === "asking"} onClick={locate}>
          {t(state === "asking" ? "Finding you" : "Show the drive time from me")}
        </button>
      )}
      {(state === "off" || state === "far") && (
        <p className="t-foot mt-2 text-stone">{t(state === "off" ? "Your location is off, so the time is from the nearest town." : "We can't work out a time from where you are, so it is from the nearest town.")}</p>
      )}
      <p className="t-foot mt-4 text-stone">{t("Stay on the road. Sand needs a 4x4 and a second car.")}</p>
      <p className="t-caption mt-3 text-stone">{t("Photo: {by}, {licence}, cropped", { by: s.photo.by, licence: s.photo.licence })}</p>
    </Page>
  );
}

export default function GatedSpot({ id }: { id: SpotId }) {
  return (
    <BetaGate role="driver">
      <Spot id={id} />
    </BetaGate>
  );
}
