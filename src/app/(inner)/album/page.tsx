"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { track, uid } from "@/lib/beta";
import { dayLabel } from "@/lib/days";
import AlbumSwitch from "@/components/AlbumSwitch";
import ShareSheet from "@/components/ShareSheet";
import { ActionSheet, Icons, Page, Row, Section } from "@/components/ios";
import { useLang, useT } from "@/lib/i18n";
import { DEFAULT_SPOT, SPOTS, spotOf } from "@/lib/spots";

type Photo = { code: string; id: string; climbOn: string; spot?: string };
type Booking = { id: number; climbOn: string; part: string; colour: string; model: string; status: string; photographer: string | null; spot?: string };
type A = { consent: boolean; photos: Photo[]; bookings: Booking[]; spots?: string[] };

// The driver's album: every bought photo, grouped by the day of the climb, and their next booked climb.
function Album() {
  const t = useT();
  const lang = useLang();
  const [a, setA] = useState<A | null>(null);
  const [sharing, setSharing] = useState<{ code: string; id: string } | null>(null);
  const [error, setError] = useState("");
  const [more, setMore] = useState<Photo | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/album?uid=${uid()}`, { cache: "no-store" });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j) return setError(j?.error || "Couldn't load your album. Please try again.");
    setA(j);
    track("album_loaded", { photos: j.photos.length, climbs: new Set(j.photos.map((p: Photo) => p.climbOn)).size, booked: j.bookings.length });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function remove(p: Photo) {
    await fetch("/api/album", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "remove", uid: uid(), code: p.code, id: p.id }),
    }).catch(() => null);
    track("album_removed", { code: p.code, photo: p.id });
    load();
  }

  function share(p: Photo) {
    setSharing({ code: p.code, id: p.id });
    track("share_opened", { code: p.code, photo: p.id });
  }


  if (error)
    return (
      <Page title="Album" tabs="driver">
        <p className="t-body mt-2 text-alert">{t(error)}</p>
      </Page>
    );
  if (!a) return <Page title="Album" tabs="driver">{null}</Page>;

  const group = (p: Photo) => `${p.climbOn} ${spotOf(p.spot).id}`;
  const days = [...new Set(a.photos.map(group))];
  const next = a.bookings[0];

  return (
    <Page title="Album" tabs="driver">
      {next ? (
        <Section header="Your next climb">
          <Row
            icon={Icons.calendar}
            label={`${dayLabel(next.climbOn)}, ${next.part.toLowerCase()}`}
            sub={
              <>
                <span className="block">{t(spotOf(next.spot).name)}</span>
                {t(next.photographer ? `${next.photographer} will take your photos.` : "Waiting for a photographer to accept.")}
              </>
            }
            href="/book"
          />
          {a.bookings.length > 1 && <Row label={`See all ${a.bookings.length} booked climbs`} href="/book" />}
        </Section>
      ) : (
        <Section>
          <Row icon={Icons.calendar} label="Book your next climb" href="/book" onClick={() => track("book_opened", { from: "album" })} />
        </Section>
      )}

      <Section className="!mt-0">
        <Row icon={Icons.pin} label="Your spots" detail={`${a.spots?.length ?? 0} of ${SPOTS.length}`} href="/hotspots" onClick={() => track("hotspots_opened", { from: "album" })} />
      </Section>

      {!a.consent ? (
        <Section
          className="!mt-0"
          footer={
            <>
              {t("Every photo you buy, in one album, with the date of each climb.")} {t("Album photos stay until you remove them. Without an album they're deleted after 7 days.")}{" "}
              <Link href="/privacy" className="ios-link">{t("Privacy")}</Link>
            </>
          }
        >
          <AlbumSwitch from="album" on={false} onChange={load} />
        </Section>
      ) : days.length === 0 ? (
        <Section footer="Photos you buy show here, with the date of each climb.">
          <Row label="No photos yet" sub="Buy a photo from your gallery and it comes here." />
        </Section>
      ) : (
        days.map((d) => (
          <Section key={d} prominent header={d.endsWith(` ${DEFAULT_SPOT}`) ? `Climb on ${dayLabel(d.slice(0, 10))}` : `${t(spotOf(d.slice(11)).name)}${lang === "ar" ? "،" : ","} ${t(dayLabel(d.slice(0, 10)))}`}>
            {a.photos
              .filter((p) => group(p) === d)
              .map((p) => (
                <div key={`${p.code}/${p.id}`} className="contents">
                  <a href={`/api/photo?code=${p.code}&id=${p.id}&kind=full`} target="_blank" rel="noreferrer" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/photo?code=${p.code}&id=${p.id}&kind=full&w=900`} alt={t("Your car on the dune")} className="ios-bleed mt-1.5 min-h-40" />
                  </a>
                  <div className="mt-3 mb-7 grid grid-cols-[1fr_1fr_44px] items-center gap-3">
                    <button type="button" className="btn-outline half" onClick={() => share(p)}>
                      {Icons.share}
                      {t("Share")}
                    </button>
                    <a
                      className="btn-outline half"
                      href={`/api/photo?code=${p.code}&id=${p.id}&kind=full&dl=1`}
                      onClick={() => track("photo_downloaded", { code: p.code, photo: p.id, from: "album" })}
                    >
                      {t("Download")}
                    </a>
                    <button className="ios-plain" aria-label={t("More")} onClick={() => setMore(p)}>
                      {Icons.ellipsis}
                    </button>
                  </div>
                </div>
              ))}
          </Section>
        ))
      )}
      {a.consent && (
        <Section>
          <AlbumSwitch from="album" on onChange={load} />
        </Section>
      )}
      {sharing && <ShareSheet code={sharing.code} id={sharing.id} onClose={() => setSharing(null)} />}
      {more && (
        <ActionSheet
          title="This photo stays in your album until you remove it."
          onCancel={() => setMore(null)}
          actions={[{ label: "Remove from my album", style: "destructive", onPress: () => (remove(more), setMore(null)) }]}
        />
      )}
    </Page>
  );
}

export default function GatedAlbum() {
  return (
    <BetaGate role="driver">
      <Album />
    </BetaGate>
  );
}
