"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";
import { Page, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { DEFAULT_SPOT, spotOf, type SpotId } from "@/lib/spots";

export default function Shared({ token, spot }: { token: string; spot: SpotId }) {
  const t = useT();
  const home = spot === DEFAULT_SPOT, place = t(spotOf(spot).name), where = t(spotOf(spot).where);
  const [gone, setGone] = useState(!token);
  useEffect(() => {
    track("shared_page_opened", { ok: !!token });
  }, [token]);

  return (
    <Page title={home ? "A climb at Tal Moreeb" : t("A car {where}", { where })}>
      <Section footer={home ? "Shot at Tal Moreeb in Al Dhafra by a young local photographer, booked from the car with Moreeb Shots." : t("Shot {where} by a young local photographer, booked with Moreeb Shots.", { where })}>
        {gone ? (
          <p className="t-body mt-2">{t("This photo is no longer here.")}</p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/shared?t=${token}`} alt={home ? t("A car on Tal Moreeb") : place} className="ios-bleed min-h-40" onError={() => setGone(true)} />
        )}
      </Section>
      <Link href={home ? "/book" : `/book?spot=${spot}`} className="ios-btn mt-8" onClick={() => track("book_opened", { from: "shared" })}>
        {t("Book your own climb")}
      </Link>
      <Link href="/" className="btn-outline mt-3">
        {t("How it works")}
      </Link>
    </Page>
  );
}
