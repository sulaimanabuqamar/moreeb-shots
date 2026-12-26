"use client";
// The driver's photos, by booking: the ones waiting to be bought (a watermarked preview and the price) and the bought ones.
// Three pages show it: Photos (all of them), one booking (/photos?b=12) and an old link to one code (/c/MS-XXXX).
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import AlbumSwitch from "@/components/AlbumSwitch";
import FeedbackSheet, { canAsk } from "@/components/FeedbackSheet";
import PaySheet from "@/components/PaySheet";
import ShareSheet from "@/components/ShareSheet";
import { ActionSheet, Icons, Page, Row, Section, Sheet } from "@/components/ios";
import { call } from "@/lib/api";
import { track, uid } from "@/lib/beta";
import { makeClimbCard } from "@/lib/card";
import { PHOTOGRAPHER_SHARE, PRICE_AED } from "@/lib/codes";
import { useT } from "@/lib/i18n";
import { mine, rememberCode } from "@/lib/phone";
import { heldNote } from "@/lib/readiness";
import { DEFAULT_SPOT, spotOf } from "@/lib/spots";
import { and, dayWord } from "@/lib/when";

type P = { id: string; code: string; sold: boolean; deletesAt: string | null; inAlbum: boolean; by: string; asShot?: boolean };
type Group = { code: string; day: string; part: string; spot: string; waiting: number; held: number; photos: P[] };

function hoursLeft(iso: string) {
  const h = (Date.parse(iso) - Date.now()) / 3.6e6;
  return h <= 1 ? "less than an hour" : `${Math.floor(h)} hours`;
}
const prepared = (n: number) => `${n === 1 ? "Your photo is" : `Your ${n} photos are`} being prepared. This usually takes under a minute, and this page updates by itself.`;

export default function PhotoList({ code }: { code?: string }) {
  const t = useT();
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [keep, setKeep] = useState(false);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false); // a link to photos that aren't there
  const [one, setOne] = useState(!!code); // one booking's photos, opened from its page or a link
  const [version, setVersion] = useState(0);
  const [buying, setBuying] = useState<P | null>(null);
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState<P | null>(null);
  const [more, setMore] = useState<P | null>(null);
  const [card, setCard] = useState<{ url: string; blob: Blob; spot: string } | null>(null);
  const [cardBusy, setCardBusy] = useState<string | null>(null);
  const [cardError, setCardError] = useState("");
  // Stripe test checkout, when its test keys are set on the server; otherwise the demo purchase.
  const [pay, setPay] = useState<{ enabled: boolean; pk: string | null } | null>(null);
  // The one question about the app: after a download, or a while after the bought photo has been on the screen.
  const [askFeedback, setAskFeedback] = useState(false);
  const askTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const justBought = useRef<string | null>(null);
  const seen = useRef<Record<string, string>>({});
  const askSoon = useCallback((ms: number) => {
    if (askTimer.current) clearTimeout(askTimer.current);
    askTimer.current = setTimeout(() => canAsk() && setAskFeedback(true), ms);
  }, []);
  useEffect(() => () => void (askTimer.current && clearTimeout(askTimer.current)), []);

  const load = useCallback(async () => {
    const b = new URLSearchParams(window.location.search).get("b");
    setOne(!!code || !!b);
    const r = await call<{ groups: Group[]; keep: boolean }>(`/api/photos?${mine()}${code ? `&code=${encodeURIComponent(code)}` : b ? `&b=${encodeURIComponent(b)}` : ""}`);
    if (r.status === 404) return setMissing(true);
    setError(r.ok ? "" : r.error!);
    if (!r.groups) return;
    setGroups(r.groups);
    setKeep(!!r.keep);
    if (code) rememberCode(code);
    for (const g of r.groups) {
      const now = `${g.photos.length} ${g.photos.filter((p) => p.sold).length} ${g.waiting}`;
      if (seen.current[g.code] === now) continue; // only when something changed, not on every look
      seen.current[g.code] = now;
      track("gallery_loaded", { code: g.code, exists: true, photos: g.photos.length, sold: g.photos.filter((p) => p.sold).length, waiting: g.waiting });
    }
  }, [code]);

  useEffect(() => {
    load();
    call<{ enabled: boolean; pk: string }>("/api/pay").then((j) => setPay({ enabled: !!j.enabled && !!j.pk, pk: j.pk ?? null }));
    // Back from a payment step that left the page: the server checks it with Stripe.
    const pi = new URLSearchParams(window.location.search).get("payment_intent");
    if (pi)
      call("/api/pay", { action: "done", pi, uid: uid() }).finally(() => {
        window.history.replaceState(null, "", window.location.pathname);
        load();
      });
  }, [load]);

  // While photos are being prepared, or one booking has none yet, look again every 15 seconds.
  const all = (groups ?? []).flatMap((g) => g.photos), waiting = (groups ?? []).some((g) => g.waiting > 0) || (one && all.length === 0);
  useEffect(() => {
    if (!waiting) return;
    const id = setInterval(load, 15000);
    return () => clearInterval(id);
  }, [waiting, load]);

  const src = (p: P, kind: "preview" | "full", more = "") => `/api/photo?code=${p.code}&id=${p.id}&kind=${kind}${more}&v=${version}`;

  async function confirmBuy() {
    if (!buying) return;
    setBusy(true);
    track("buy_confirmed", { code: buying.code, photo: buying.id, demo: true, priceAED: PRICE_AED });
    const r = await call("/api/buy", { code: buying.code, id: buying.id, uid: uid() });
    if (!r.ok) track("buy_failed", { code: buying.code, photo: buying.id, status: r.status, demo: true });
    setBusy(false);
    if (r.ok) justBought.current = buying.id;
    setBuying(null);
    await load();
  }

  async function climbCard(p: P, spot: string) {
    setCardBusy(p.id);
    setCardError("");
    try {
      const photo = await fetch(src(p, "full")).then((r) => {
        if (!r.ok) throw new Error("Couldn't load the photo. Please try again.");
        return r.blob();
      });
      const blob = await makeClimbCard(photo, spot);
      setCard({ url: URL.createObjectURL(blob), blob, spot });
      track("climb_card_made", { code: p.code, photo: p.id });
    } catch (e) {
      setCardError((e as Error).message);
    } finally {
      setCardBusy(null);
    }
  }

  async function shareCard() {
    if (!card) return;
    const spot = spotOf(card.spot), home = spot.id === DEFAULT_SPOT;
    const file = new File([card.blob], `my-climb-${home ? "tal-moreeb" : spot.id}.jpg`, { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: home ? "My climb, Tal Moreeb" : `My car, ${spot.name}` });
        track("climb_card_shared", { how: "share sheet" });
      } catch {
        track("climb_card_share_cancelled");
      }
      return;
    }
    track("climb_card_shared", { how: "download" });
    const a = document.createElement("a");
    a.href = card.url;
    a.download = file.name;
    a.click();
  }

  async function removeFromAlbum(p: P) {
    setMore(null);
    await call("/api/album", { action: "remove", uid: uid(), code: p.code, id: p.id });
    track("album_removed", { code: p.code, photo: p.id });
    load();
  }

  const title = one ? "Your photos" : "Photos";
  if (missing)
    return (
      <Page title="No photos here" back tabs="driver">
        <p className="t-body text-stone">{t("We couldn't find these photos.")}</p>
        <Link href="/photos" className="ios-btn mt-6">
          {t("See my photos")}
        </Link>
      </Page>
    );
  if (!groups) return <Page title={title} back={one} tabs="driver">{error ? <p className="t-body mt-2 text-alert">{t(error)}</p> : null}</Page>;

  const heading = (g: Group) => and(t, dayWord(t, g.day), t(spotOf(g.spot).name));
  return (
    <Page title={title} sub={one && groups[0] ? `${heading(groups[0])}.` : undefined} back={one} tabs="driver">
      {!one && groups.length === 0 && (
        <>
          <p className="t-body text-stone">{t("Your photos show here once a photographer adds them.")}</p>
          <Link href="/driver" className="ios-btn mt-6">
            {t("Pick a place")}
          </Link>
        </>
      )}
      {groups.map((g) => (
        <section key={`${g.code}${g.day}`} className={one ? "mt-4" : "mt-8 first-of-type:mt-3"}>
          {!one && <h2 className="ios-section-header prominent">{heading(g)}</h2>}
          {g.photos.length === 0 && (
            <p className="t-body mt-1 text-stone">{t(g.waiting ? prepared(g.waiting) : g.held ? heldNote(0, g.held) : "No photos yet. They usually show here under a minute after the photographer adds them.")}</p>
          )}
          {g.photos.length > 0 && g.held > 0 && <p className="t-foot mb-3 text-stone">{t(heldNote(g.photos.length, g.held))}</p>}
          {g.photos.length > 0 && g.waiting > 0 && (
            <p className="t-foot mb-3 text-stone">{t(`${g.waiting} more ${g.waiting === 1 ? "photo is" : "photos are"} being prepared. This usually takes under a minute.`)}</p>
          )}
          {g.photos.map((p, k) => (
            <article key={p.id} className={`mb-3.5 ${k ? "mt-9" : "mt-1.5"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={p.sold ? src(p, "full", "&w=1200") : src(p, "preview")}
                alt={t("Your car on the dune")}
                className="ios-bleed [aspect-ratio:auto_3/2]"
                onLoad={() => p.sold && justBought.current === p.id && ((justBought.current = null), askSoon(12000))}
              />
              {p.sold ? (
                <>
                  <a href={src(p, "full", "&dl=1")} className="ios-btn mt-5" onClick={() => (track("photo_downloaded", { code: p.code, photo: p.id }), askSoon(3000))}>
                    {t("Download photo")}
                  </a>
                  <div className={`mt-3 grid items-center gap-3 ${p.asShot ? (p.inAlbum ? "grid-cols-[1fr_44px]" : "") : p.inAlbum ? "grid-cols-[1fr_1fr_44px]" : "grid-cols-2"}`}>
                    {/* A photo as taken still has the other cars and their plates, so it gets no public link. */}
                    {!p.asShot && (
                      <button type="button" className={`btn-outline half ${p.inAlbum ? "tight" : ""}`} onClick={() => (setSharing(p), track("share_opened", { code: p.code, photo: p.id }))}>
                        {Icons.share}
                        {t("Share")}
                      </button>
                    )}
                    <button type="button" className={`btn-outline half ${p.inAlbum ? "tight" : ""}`} disabled={!!cardBusy} onClick={() => climbCard(p, g.spot)}>
                      {Icons.card}
                      {t(cardBusy === p.id ? "Making it…" : "Climb card")}
                    </button>
                    {p.inAlbum && (
                      <button type="button" className="ios-plain" aria-label={t("More")} onClick={() => setMore(p)}>
                        {Icons.ellipsis}
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="t-price mt-5">{t(`AED ${PRICE_AED}`)}</p>
                  <p className="text-[15px] leading-5 text-stone">{p.by ? t("Photo by {name}, who gets AED {share}", { name: p.by, share: PRICE_AED * PHOTOGRAPHER_SHARE }) : t(`AED ${PRICE_AED * PHOTOGRAPHER_SHARE} goes to your photographer`)}</p>
                  <button className="ios-btn mt-4" disabled={!pay} onClick={() => (setBuying(p), track("buy_opened", { code: p.code, photo: p.id, test: !!pay?.enabled }))}>
                    {t("Buy this photo")}
                  </button>
                  {p.deletesAt && (
                    <p className="t-foot mt-3 text-stone">
                      {t(pay?.enabled ? "Test payment, no money moves." : "This is a demo price.")} {t("Deleted in {time} if nobody buys it.", { time: t(hoursLeft(p.deletesAt)) })}
                    </p>
                  )}
                </>
              )}
            </article>
          ))}
        </section>
      ))}
      {cardError && <p className="t-foot mt-3 text-alert">{t(cardError)}</p>}
      {(all.some((p) => p.sold) || (keep && !one)) && (
        <Section
          className="!mt-6"
          footer={
            keep ? undefined : (
              <>
                {t("Every photo you buy, in one album, with the date of each climb.")} {t("Album photos stay until you remove them. Without an album they're deleted after 7 days.")}{" "}
                <Link href="/privacy" className="ios-link">
                  {t("Privacy")}
                </Link>
              </>
            )
          }
        >
          <AlbumSwitch from={one ? "gallery" : "album"} on={keep} onChange={load} />
        </Section>
      )}

      {buying && pay?.enabled && pay.pk && (
        <PaySheet
          code={buying.code}
          id={buying.id}
          price={PRICE_AED}
          share={PRICE_AED * PHOTOGRAPHER_SHARE}
          pk={pay.pk}
          onClose={() => (track("buy_cancelled", { code: buying.code, photo: buying.id, test: true }), setBuying(null))}
          onPaid={async (inAlbum) => {
            if (inAlbum) track("album_added", { code: buying.code, photo: buying.id });
            justBought.current = buying.id;
            setBuying(null);
            setVersion((v) => v + 1);
            await load();
          }}
        />
      )}
      {buying && !pay?.enabled && (
        <Sheet title="Buy this photo" closeLabel="Cancel" onClose={() => (track("buy_cancelled", { code: buying.code, photo: buying.id }), setBuying(null))}>
          <Section footer="This is a demo. No money is charged and no card is needed.">
            <Row label="Full photo, no watermark" detail={`AED ${PRICE_AED}`} />
            <Row label="To the Al Dhafra photographer who shot it" detail={`AED ${PRICE_AED * PHOTOGRAPHER_SHARE}`} />
          </Section>
          <button className="ios-btn mt-6" disabled={busy} onClick={confirmBuy}>
            {t(busy ? "Confirming…" : "Confirm demo purchase")}
          </button>
        </Sheet>
      )}
      {sharing && <ShareSheet code={sharing.code} id={sharing.id} onClose={() => setSharing(null)} />}
      {more && (
        <ActionSheet
          title="This photo stays in your album until you remove it."
          onCancel={() => setMore(null)}
          actions={[{ label: "Remove from my album", style: "destructive", onPress: () => removeFromAlbum(more) }]}
        />
      )}
      {askFeedback && !sharing && !card && !buying && !more && <FeedbackSheet title="How were your photos?" onClose={() => setAskFeedback(false)} />}
      {card && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-bg p-6 pb-[max(24px,env(safe-area-inset-bottom))]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.url} alt={t("My climb card")} className="max-h-[72svh] rounded-xl border border-line" />
          <div className="grid w-full max-w-sm gap-3">
            <button className="ios-btn" onClick={shareCard}>
              {t("Share")}
            </button>
            <button className="ios-plain block" onClick={() => (URL.revokeObjectURL(card.url), setCard(null))}>
              {t("Close")}
            </button>
          </div>
        </div>
      )}
    </Page>
  );
}
