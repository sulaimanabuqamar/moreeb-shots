"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { makeClimbCard } from "@/lib/card";
import { PHOTOGRAPHER_SHARE, normalizeCode } from "@/lib/codes";
import { track, uid } from "@/lib/beta";
import ShareSheet from "@/components/ShareSheet";
import AlbumSwitch from "@/components/AlbumSwitch";
import FeedbackSheet, { canAsk } from "@/components/FeedbackSheet";
import PaySheet from "@/components/PaySheet";
import { Icons, Page, Row, Section, Sheet } from "@/components/ios";
import { heldNote } from "@/lib/readiness";
import { useT } from "@/lib/i18n";
import { DEFAULT_SPOT, spotOf } from "@/lib/spots";

type Pair = { face: boolean; plate: boolean };
type P = { id: string; sold: boolean; uploadedAt: string; deletesAt: string | null; canShow?: Pair; shown?: Pair };
type PartName = keyof Pair;
type G = { exists: boolean; code?: string; priceAED?: number; photos?: P[]; waiting?: number; held?: number; spot?: string };

function hoursLeft(iso: string) {
  const h = (new Date(iso).getTime() - Date.now()) / 3.6e6;
  return h <= 1 ? "less than an hour" : `${Math.floor(h)} hours`;
}

export default function Gallery({ code: raw }: { code: string }) {
  const t = useT();
  const code = normalizeCode(raw);
  const [g, setG] = useState<G | null>(null);
  const [buying, setBuying] = useState<P | null>(null);
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState<{ url: string; blob: Blob } | null>(null);
  const [cardBusy, setCardBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [revealing, setRevealing] = useState<{ id: string; part: PartName } | null>(null);
  const [revealMsg, setRevealMsg] = useState("");
  const [version, setVersion] = useState(0);
  // The one question about the app: after a download, or a while after the bought photo has been on the screen.
  const [askFeedback, setAskFeedback] = useState(false);
  const askTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const justBought = useRef<string | null>(null);
  const askSoon = useCallback((ms: number) => {
    if (askTimer.current) clearTimeout(askTimer.current);
    askTimer.current = setTimeout(() => canAsk() && setAskFeedback(true), ms);
  }, []);
  useEffect(() => () => void (askTimer.current && clearTimeout(askTimer.current)), []);
  // Stripe test checkout, when its test keys are set on the server; otherwise the old demo purchase.
  const [pay, setPay] = useState<{ enabled: boolean; pk: string | null } | null>(null);
  // The album (bought photos kept across visits, once the driver agrees) and the share-link message.
  const [album, setAlbum] = useState<{ consent: boolean } | null>(null);
  const [sharing, setSharing] = useState<{ code: string; id: string } | null>(null);

  const load = useCallback(async () => {
    if (!code) return setG({ exists: false });
    const r = await fetch(`/api/gallery?code=${code}`, { cache: "no-store" });
    const j: G = await r.json();
    setG(j);
    const shown = j.photos?.length ?? 0;
    track("gallery_loaded", { code, exists: j.exists, photos: shown, sold: j.photos?.filter((p) => p.sold).length ?? 0, waiting: j.waiting ?? 0 });
  }, [code]);

  // While photos are being prepared (or none have arrived yet), check again every 30 s.
  const waitingNow = !!g && g.exists && ((g.photos?.length ?? 0) === 0 || (g.waiting ?? 0) > 0);
  useEffect(() => {
    if (!waitingNow) return;
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [waitingNow, load]);

  useEffect(() => {
    fetch("/api/pay", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setPay({ enabled: !!j.enabled && !!j.pk, pk: j.pk ?? null }))
      .catch(() => setPay({ enabled: false, pk: null }));
    // Back from a payment step that left the page: let the server check it with Stripe.
    const pi = new URLSearchParams(window.location.search).get("payment_intent");
    if (pi)
      fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "done", pi, uid: uid() }) })
        .catch(() => {})
        .finally(() => {
          window.history.replaceState(null, "", window.location.pathname);
          load();
        });
  }, [load]);

  useEffect(() => {
    fetch(`/api/album?uid=${uid()}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setAlbum({ consent: !!j?.consent }))
      .catch(() => setAlbum({ consent: false }));
  }, []);

  function share(p: P) {
    setSharing({ code: code, id: p.id });
    track("share_opened", { code: code, photo: p.id });
  }


  useEffect(() => {
    load();
    try {
      const list: string[] = JSON.parse(localStorage.getItem("ms_codes") || "[]");
      if (code && !list.includes(code))
        localStorage.setItem("ms_codes", JSON.stringify([code, ...list].slice(0, 5)));
    } catch {}
  }, [load, code]);

  const src = (p: P, kind: "preview" | "full") => `/api/photo?code=${code}&id=${p.id}&kind=${kind}&v=${version}`;

  async function reveal(p: P, part: PartName, on: boolean, x = 0, y = 0) {
    setRevealMsg("");
    const r = await fetch("/api/reveal", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, id: p.id, part, on, x, y }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setRevealMsg(j.error || "Couldn't change that. Please try again.");
    setRevealing(null);
    setVersion((v) => v + 1);
    await load();
  }

  function tapPhoto(p: P, e: React.MouseEvent<HTMLImageElement>) {
    if (!revealing || revealing.id !== p.id) return;
    const r = e.currentTarget.getBoundingClientRect();
    reveal(p, revealing.part, true, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  }

  async function confirmBuy() {
    if (!buying) return;
    setBusy(true);
    track("buy_confirmed", { code, photo: buying.id, demo: true, priceAED: g?.priceAED ?? 25 });
    const r = await fetch("/api/buy", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, id: buying.id, uid: uid() }),
    }).catch(() => null);
    if (!r?.ok) track("buy_failed", { code, photo: buying.id, status: r?.status ?? 0, demo: true });
    setBusy(false);
    if (r?.ok) justBought.current = buying.id;
    setBuying(null);
    await load();
  }

  async function climbCard(p: P) {
    setCardBusy(p.id);
    setError("");
    try {
      const photo = await fetch(src(p, "full")).then((r) => {
        if (!r.ok) throw new Error("Couldn't load the photo. Please try again.");
        return r.blob();
      });
      const blob = await makeClimbCard(photo, g?.spot);
      setCard({ url: URL.createObjectURL(blob), blob });
      track("climb_card_made", { code, photo: p.id });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCardBusy(null);
    }
  }

  async function shareCard() {
    if (!card) return;
    const spot = spotOf(g?.spot);
    const file = new File([card.blob], `my-climb-${spot.id === DEFAULT_SPOT ? "tal-moreeb" : spot.id}.jpg`, { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: spot.id === DEFAULT_SPOT ? "My climb, Tal Moreeb" : `My car, ${spot.name}` });
        track("climb_card_shared", { code, how: "share sheet" });
      } catch {
        track("climb_card_share_cancelled", { code });
      }
      return;
    }
    track("climb_card_shared", { code, how: "download" });
    const a = document.createElement("a");
    a.href = card.url;
    a.download = file.name;
    a.click();
  }

  if (!g) return <Page title="Your photos" back tabs="driver">{null}</Page>;

  if (!g.exists)
    return (
      <Page title="Code not found" back tabs="driver">
        <p className="ios-intro t-body mt-2">
          {t("There's no")} <span className="mono-code">{raw}</span>. {t("Check the code on your phone and try again.")}
        </p>
        <Link href="/driver" className="ios-btn mt-6">
          {t("Enter another code")}
        </Link>
      </Page>
    );

  const photos = g.photos ?? [];
  const price = g.priceAED ?? 25;

  return (
    <Page title="Your photos" back tabs="driver">
      <p className="ios-intro t-sub text-stone">
        {t("Taken for")} <span className="mono-code text-char">{code}</span>
      </p>

      {photos.length === 0 ? (
        <Section
          plain
          footer={
            g.waiting
              ? `Your ${g.waiting === 1 ? "photo is" : `${g.waiting} photos are`} being prepared. This usually takes under a minute, and this page updates by itself.`
              : g.held
                ? heldNote(0, g.held)
                : `No photos yet. They usually show here under a minute after the upload.`
          }
        >
          <button type="button" className="btn-outline" onClick={load}>
            {t("Check again")}
          </button>
        </Section>
      ) : (
        <>
          {(g.held ?? 0) > 0 && <p className="t-foot mt-3 text-stone">{t(heldNote(photos.length, g.held ?? 0))}</p>}
          {(g.waiting ?? 0) > 0 && (
            <p className="t-foot mt-3 text-stone">
              {t(`${g.waiting} more ${g.waiting === 1 ? "photo is" : "photos are"} being prepared. This usually takes under a minute.`)}
            </p>
          )}
          {photos.map((p, k) => (
            <section key={p.id} className={`${k ? "mt-9" : "mt-5"} mb-3.5`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src(p, p.sold ? "full" : "preview")}
                alt={t("Your car on the dune")}
                className={`ios-bleed min-h-40 ${revealing?.id === p.id ? "cursor-crosshair outline-2 outline-char" : ""}`}
                onClick={(e) => tapPhoto(p, e)}
                onLoad={() => p.sold && justBought.current === p.id && ((justBought.current = null), askSoon(12000))}
              />
              {revealing?.id === p.id && (
                <Row label={revealing.part === "face" ? "Tap your own face on the photo." : "Tap your own number plate on the photo."} trailing={<button className="ios-plain bold" onClick={() => setRevealing(null)}>{t("Cancel")}</button>} />
              )}
              {revealMsg && revealing?.id === p.id && <Row label={<span className="text-alert">{t(revealMsg)}</span>} />}
              {p.sold ? (
                <>
                  <a href={`${src(p, "full")}&dl=1`} className="ios-btn mt-5" onClick={() => (track("photo_downloaded", { code, photo: p.id }), askSoon(3000))}>
                    {t("Download photo")}
                  </a>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button type="button" className="btn-outline half" onClick={() => share(p)}>
                      {Icons.share}
                      {t("Share")}
                    </button>
                    <button type="button" className="btn-outline half" disabled={!!cardBusy} onClick={() => climbCard(p)}>
                      {Icons.card}
                      {cardBusy === p.id ? t("Making it…") : t("Climb card")}
                    </button>
                    {(["face", "plate"] as PartName[])
                      .filter((part) => p.canShow?.[part])
                      .map((part) => (
                        <button
                          key={part}
                          type="button"
                          className="btn-outline half"
                          onClick={() => {
                            if (p.shown?.[part]) return void reveal(p, part, false);
                            setRevealMsg("");
                            setRevealing({ id: p.id, part });
                          }}
                        >
                          {t(p.shown?.[part] ? (part === "face" ? "Blur my face again" : "Blur my plate again") : part === "face" ? "Show my face" : "Show my plate")}
                        </button>
                      ))}
                  </div>
                </>
              ) : (
                <>
                  <p className="t-price mt-5">{t(`AED ${price}`)}</p>
                  <p className="text-[15px] leading-5 text-stone">{t(`AED ${price * PHOTOGRAPHER_SHARE} goes to your photographer`)}</p>
                  <button className="ios-btn mt-4" disabled={!pay} onClick={() => (setBuying(p), track("buy_opened", { code, photo: p.id, test: !!pay?.enabled }))}>
                    {t("Buy this photo")}
                  </button>
                  {p.deletesAt && (
                    <p className="t-foot mt-3 text-stone">
                      {pay?.enabled ? t("Test payment, no money moves.") : t("This is a demo price.")} {t("Deleted in {time} if nobody buys it.", { time: t(hoursLeft(p.deletesAt)) })}
                    </p>
                  )}
                </>
              )}
            </section>
          ))}
        </>
      )}

      {photos.some((p) => p.sold) && album && (
        <Section className="!mt-0">
          <AlbumSwitch code={code} from="gallery" on={album.consent} onChange={(v) => setAlbum({ consent: v })} />
          <Row label="Book your next climb" href="/book" onClick={() => track("book_opened", { from: "gallery" })} />
        </Section>
      )}
      {error && <p className="t-foot mt-3 text-alert">{error}</p>}

      {buying && pay?.enabled && pay.pk && (
        <PaySheet
          code={code}
          id={buying.id}
          price={price}
          share={price * PHOTOGRAPHER_SHARE}
          pk={pay.pk}
          onClose={() => (track("buy_cancelled", { code, photo: buying.id, test: true }), setBuying(null))}
          onPaid={async (inAlbum) => {
            if (inAlbum) track("album_added", { code, photo: buying.id });
            justBought.current = buying.id;
            setBuying(null);
            setVersion((v) => v + 1);
            await load();
          }}
        />
      )}
      {buying && !pay?.enabled && (
        <Sheet title="Buy this photo" closeLabel="Cancel" onClose={() => (track("buy_cancelled", { code, photo: buying.id }), setBuying(null))}>
          <Section footer="This is a demo. No money is charged and no card is needed.">
            <Row label="Full photo, no watermark" detail={`AED ${price}`} />
            <Row label="To the Al Dhafra photographer who shot it" detail={`AED ${price * PHOTOGRAPHER_SHARE}`} />
          </Section>
          <button className="ios-btn mt-6" disabled={busy} onClick={confirmBuy}>
            {busy ? t("Confirming…") : t("Confirm demo purchase")}
          </button>
        </Sheet>
      )}

      {sharing && <ShareSheet code={sharing.code} id={sharing.id} onClose={() => setSharing(null)} />}
      {askFeedback && !sharing && !card && !buying && <FeedbackSheet title="How were your photos?" onClose={() => setAskFeedback(false)} />}

      {card && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-bg p-6 pb-[max(24px,env(safe-area-inset-bottom))]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.url} alt={t("My climb card")} className="max-h-[72svh] rounded-xl border border-line" />
          <div className="grid w-full max-w-sm gap-3">
            <button className="ios-btn" onClick={shareCard}>
              {t("Share")}
            </button>
            <button
              className="ios-plain block"
              onClick={() => {
                URL.revokeObjectURL(card.url);
                setCard(null);
              }}
            >
              {t("Close")}
            </button>
          </div>
        </div>
      )}
    </Page>
  );
}
