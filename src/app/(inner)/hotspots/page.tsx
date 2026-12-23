"use client";
import BetaGate from "@/components/BetaGate";
import SpotMap from "@/components/SpotMap";
import { useEffect } from "react";
import { track } from "@/lib/beta";
import { SPOTS, driveText } from "@/lib/spots";
import { DoneMark, Page, Row, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { useSpots } from "./useSpots";

// The places a driver can book a photographer at: a small map, then each one with its photo, its line and the drive.
function Hotspots() {
  const t = useT();
  const { done, times, state, locate } = useSpots();
  useEffect(() => track("hotspots_shown"), []);

  return (
    <Page title="Hotspots" back tabs="driver">
      <SpotMap done={done} />
      {!times && (
        <button type="button" className="btn-outline mt-4" disabled={state === "asking"} onClick={locate}>
          {t(state === "asking" ? "Finding you" : "Show drive times from me")}
        </button>
      )}
      {(state === "off" || state === "far") && (
        <p className="t-foot mt-2 text-stone">{t(state === "off" ? "Your location is off, so times are from the nearest town." : "We can't work out times from where you are, so they are from the nearest town.")}</p>
      )}
      <Section
        prominent
        className="spots"
        header={`Your spots, ${done.length} of ${SPOTS.length}`}
        footer={done.length < SPOTS.length ? "Buy a photo taken at a spot to collect it." : undefined}
      >
        {SPOTS.map((s, i) => (
          <Row key={s.id} href={`/hotspots/${s.id}`}>
            <span className="spot-photo">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/spots/${s.id}-s.jpg`} alt="" width={84} height={84} />
              {done.includes(s.id) && <DoneMark />}
            </span>
            <span className="ios-row-main">
              <span className="block font-bold">{t(s.name)}</span>
              <span className="ios-row-sub block">{t(s.line)}</span>
              <span className="ios-row-sub block">{t(times?.[i] != null ? `${driveText(times[i])} from you` : `${driveText(s.townMin)} from ${s.town}`)}</span>
            </span>
          </Row>
        ))}
      </Section>
    </Page>
  );
}

export default function GatedHotspots() {
  return (
    <BetaGate role="driver">
      <Hotspots />
    </BetaGate>
  );
}
