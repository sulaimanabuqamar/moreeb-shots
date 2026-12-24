"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useEffect, useState } from "react";
import SpotsMap from "@/components/SpotsMap";
import { track } from "@/lib/beta";
import { DEFAULT_SPOT, SPOTS, driveTime, spotOf, type SpotId } from "@/lib/spots";
import { Chevron, TabBar } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { useSpots } from "../hotspots/useSpots";

// Where a driver starts: the map of the spots, and a card for the picked one with the button to book a photographer there.
function MapPage() {
  const t = useT();
  const { done, times } = useSpots();
  const [picked, setPicked] = useState<SpotId>(DEFAULT_SPOT);
  useEffect(() => track("map_shown"), []);

  const s = spotOf(picked), mine = times?.[SPOTS.indexOf(s)];
  return (
    <main className="map-page">
      <h1 className="sr-only">{t("Map")}</h1>
      <div className="map-area">
        <SpotsMap picked={picked} done={done} onPick={(id) => (setPicked(id), track("spot_picked", { spot: id }))} />
        <a className="map-credit" dir="ltr" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
      </div>
      <section className="map-card">
        <Link href={`/hotspots/${s.id}`} className="map-spot" onClick={() => track("spot_opened", { spot: s.id })}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/spots/${s.id}-s.jpg`} alt="" width={92} height={92} />
          <span className="min-w-0 flex-1">
            <span className="t-title2 block">{t(s.short)}</span>
            <span className="t-sub mt-0.5 block text-stone">{t(`${driveTime(mine ?? s.townMin)} from ${mine != null ? "you" : s.town}`)}</span>
            <span className="t-sub block text-stone">{t(s.bestShort)}</span>
          </span>
          <Chevron />
        </Link>
        <Link href={`/book?spot=${s.id}`} className="ios-btn mt-5" onClick={() => track("book_opened", { from: "map", spot: s.id })}>
          {t("Book a photographer here")}
        </Link>
      </section>
      <TabBar which="driver" />
    </main>
  );
}

export default function GatedMap() {
  return (
    <BetaGate role="driver">
      <MapPage />
    </BetaGate>
  );
}
