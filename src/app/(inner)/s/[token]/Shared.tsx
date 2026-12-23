"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";
import { Page, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";

export default function Shared({ token }: { token: string }) {
  const t = useT();
  const [gone, setGone] = useState(!token);
  useEffect(() => {
    track("shared_page_opened", { ok: !!token });
  }, [token]);

  return (
    <Page title="A climb at Tal Moreeb">
      <Section footer="Shot at Tal Moreeb in Al Dhafra by a young local photographer, booked from the car with Moreeb Shots.">
        {gone ? (
          <p className="t-body mt-2">{t("This photo is no longer here.")}</p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/shared?t=${token}`} alt={t("A car on Tal Moreeb")} className="ios-bleed min-h-40" onError={() => setGone(true)} />
        )}
      </Section>
      <Link href="/book" className="ios-btn mt-8" onClick={() => track("book_opened", { from: "shared" })}>
        {t("Book your own climb")}
      </Link>
      <Link href="/" className="btn-outline mt-3">
        {t("How it works")}
      </Link>
    </Page>
  );
}
