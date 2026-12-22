"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { makeClimbCard } from "@/lib/card";
import { PHOTOGRAPHER_SHARE, PROCESSING_MINUTES, normalizeCode } from "@/lib/codes";
import { track, uid } from "@/lib/beta";
import { shareLink } from "@/lib/shareLink";
import FeedbackSheet, { firstAsk } from "@/components/FeedbackSheet";
import PaySheet from "@/components/PaySheet";

type Pair = { face: boolean; plate: boolean };
type P = { id: string; sold: boolean; uploadedAt: string; deletesAt: string | null; canShow?: Pair; shown?: Pair };
type PartName = keyof Pair;
type G = { exists: boolean; code?: string; priceAED?: number; photos?: P[]; waiting?: number };

function hoursLeft(iso: string) {
  const h = (new Date(iso).getTime() - Date.now()) / 3.6e6;
  return h <= 1 ? "less than an hour" : `${Math.floor(h)} hours`;
}

export default function Gallery({ code: raw }: { code: string }) {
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
  const [askFeedback, setAskFeedback] = useState(false);
  // Stripe test checkout, when its test keys are set on the server; otherwise the old demo purchase.
  const [pay, setPay] = useState<{ enabled: boolean; pk: string | null } | null>(null);
  // The album (bought photos kept across visits, once the driver agrees) and the share-link message.
  const [album, setAlbum] = useState<{ consent: boolean } | null>(null);
  const [albumBusy, setAlbumBusy] = useState(false);
  const [shareMsg, setShareMsg] = useState<{ id: string; text: string } | null>(null);

  const load = useCallback(async () => {
    if (!code) return setG({ exists: false });
    const r = await fetch(`/api/gallery?code=${code}`, { cache: "no-store" });
    const j: G = await r.json();
    setG(j);
    const shown = j.photos?.length ?? 0;
    track("gallery_loaded", { code, exists: j.exists, photos: shown, sold: j.photos?.filter((p) => p.sold).length ?? 0, waiting: j.waiting ?? 0 });
    if (shown > 0 && firstAsk("driver")) setTimeout(() => setAskFeedback(true), 6000);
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

  async function keepAlbum() {
    setAlbumBusy(true);
    let codes: string[] = [];
    try {
      codes = JSON.parse(localStorage.getItem("ms_codes") || "[]");
    } catch {}
    const r = await fetch("/api/album", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "consent", uid: uid(), codes: [code, ...codes] }),
    }).catch(() => null);
    setAlbumBusy(false);
    if (r?.ok) {
      setAlbum({ consent: true });
      track("album_consent", { code, checked: true });
    } else setError("Couldn't start your album. Please try again.");
  }

  async function share(p: P) {
    setShareMsg(null);
    try {
      const m = await shareLink(code, p.id);
      if (m) setShareMsg({ id: p.id, text: m });
    } catch (e) {
      setShareMsg({ id: p.id, text: (e as Error).message });
    }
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
      const blob = await makeClimbCard(photo);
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
    const file = new File([card.blob], "my-climb-tal-moreeb.jpg", { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "My climb, Tal Moreeb" });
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

  if (!g) return null;

  if (!g.exists)
    return (
      <div>
        <h1 className="display text-[34px] leading-none">Code not found</h1>
        <p className="mt-5 text-[17px] leading-relaxed">
          There&apos;s no <span className="wide font-bold">{raw}</span>. Check the code on your phone and try again.
        </p>
        <Link href="/driver" className="btn mt-8">
          Enter another code
        </Link>
      </div>
    );

  const photos = g.photos ?? [];
  const price = g.priceAED ?? 25;

  return (
    <div>
      <h1 className="display text-[34px] leading-none">Your photos</h1>
      <p className="mt-3 text-[17px] text-stone">
        Taken for code <span className="wide font-bold text-char">{code}</span>
      </p>

      {photos.length > 0 && (g.waiting ?? 0) > 0 && (
        <p className="mt-6 text-[15px] text-stone">
          {g.waiting} more {g.waiting === 1 ? "photo is" : "photos are"} being prepared. This takes about {PROCESSING_MINUTES} minutes.
        </p>
      )}
      {photos.length === 0 ? (
        <div className="mt-8">
          <p className="text-[17px] leading-relaxed">
            {g.waiting
              ? `Your ${g.waiting === 1 ? "photo is" : `${g.waiting} photos are`} being prepared. This takes about ${PROCESSING_MINUTES} minutes, and this page updates by itself.`
              : `There are no photos yet. They show here about ${PROCESSING_MINUTES} minutes after the photographer uploads them, and this page updates by itself.`}
          </p>
          <button className="btn-outline mt-6" onClick={load}>
            Check again
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-10">
          {photos.map((p) => (
            <figure key={p.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src(p, p.sold ? "full" : "preview")}
                alt="Your car on the dune"
                className={`w-full rounded-2xl bg-sand-soft ${revealing?.id === p.id ? "cursor-crosshair ring-2 ring-char ring-offset-4 ring-offset-warm" : ""}`}
                onClick={(e) => tapPhoto(p, e)}
              />
              {revealing?.id === p.id && (
                <div className="mt-3 flex items-center justify-between text-[15px]">
                  <span>Tap your own {revealing.part === "face" ? "face" : "number plate"} on the photo.</span>
                  <button className="link text-stone" onClick={() => setRevealing(null)}>
                    Cancel
                  </button>
                </div>
              )}
              {revealMsg && revealing?.id === p.id && <p className="mt-2 text-[15px] text-alert">{revealMsg}</p>}
              {p.sold ? (
                <div className="mt-4 grid gap-3">
                  <button className="btn" onClick={() => climbCard(p)} disabled={!!cardBusy}>
                    {cardBusy === p.id ? "Making your card…" : "Make my climb card"}
                  </button>
                  <a className="btn-outline" href={`${src(p, "full")}&dl=1`} onClick={() => track("photo_downloaded", { code, photo: p.id })}>
                    Download photo
                  </a>
                  <button className="btn-outline" onClick={() => share(p)}>
                    Share a link
                  </button>
                  {shareMsg?.id === p.id && <p className="text-center text-[15px] text-stone">{shareMsg.text}</p>}
                  {(["face", "plate"] as PartName[])
                    .filter((part) => p.canShow?.[part])
                    .map((part) =>
                      p.shown?.[part] ? (
                        <button key={part} className="link mt-1 text-[15px] text-stone" onClick={() => reveal(p, part, false)}>
                          Blur my {part === "face" ? "face" : "plate"} again
                        </button>
                      ) : (
                        <button
                          key={part}
                          className="link mt-1 text-[15px]"
                          onClick={() => {
                            setRevealMsg("");
                            setRevealing({ id: p.id, part });
                          }}
                        >
                          Show my {part === "face" ? "face" : "plate"}
                        </button>
                      ),
                    )}
                </div>
              ) : (
                <div className="mt-4">
                  <button className="btn" disabled={!pay} onClick={() => (setBuying(p), track("buy_opened", { code, photo: p.id, test: !!pay?.enabled }))}>
                    Buy for AED {price}
                  </button>
                  {p.deletesAt && (
                    <p className="mt-2 text-center text-sm text-stone">
                      {pay?.enabled ? "Test payment, no money moves." : "This is a demo price."} The photo is deleted in{" "}
                      {hoursLeft(p.deletesAt)} if nobody buys it.
                    </p>
                  )}
                </div>
              )}
            </figure>
          ))}
        </div>
      )}
      {photos.some((p) => p.sold) && album && (
        <section className="mt-12 border-t border-line pt-6">
          {album.consent ? (
            <>
              <h2 className="text-[19px] font-bold">In your album</h2>
              <p className="mt-2 text-[16px] leading-relaxed">Every photo you buy stays in your album, with the date of each climb.</p>
              <Link href="/album" className="btn-outline mt-4">
                Open my album
              </Link>
            </>
          ) : (
            <>
              <h2 className="text-[19px] font-bold">Keep them in an album</h2>
              <p className="mt-2 text-[16px] leading-relaxed">
                Your bought photos stay together across visits, with the date of each climb. You can remove them any time.
              </p>
              <button className="btn mt-4" disabled={albumBusy} onClick={keepAlbum}>
                {albumBusy ? "Saving" : "Keep my photos in an album"}
              </button>
            </>
          )}
          <Link href="/book" className="btn-outline mt-3" onClick={() => track("book_opened", { from: "gallery" })}>
            Book your next climb
          </Link>
        </section>
      )}
      {error && <p className="mt-4 text-[15px] text-alert">{error}</p>}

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
            setBuying(null);
            setVersion((v) => v + 1);
            await load();
          }}
        />
      )}
      {buying && !pay?.enabled && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-char/45" onClick={() => setBuying(null)}>
          <div
            className="sheet-in w-full max-w-md rounded-t-3xl bg-warm px-6 pt-7 pb-[max(1.75rem,env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="display text-[26px] leading-tight">Buy this photo</h2>
            <p className="mt-3 text-[16px] leading-relaxed">
              AED {price} for the full photo without a watermark. AED {price * PHOTOGRAPHER_SHARE} goes to the young
              Al Dhafra photographer who shot it.
            </p>
            <p className="mt-3 text-[15px] text-stone">
              This is a demo. No money is charged and no card is needed.
            </p>
            <div className="mt-6 grid gap-3">
              <button className="btn" disabled={busy} onClick={confirmBuy}>
                {busy ? "Confirming…" : "Confirm demo purchase"}
              </button>
              <button className="btn-outline" onClick={() => (track("buy_cancelled", { code, photo: buying.id }), setBuying(null))}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {askFeedback && <FeedbackSheet title="How were your photos?" onClose={() => setAskFeedback(false)} />}

      {card && (
        <div className="page-in fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-char p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.url} alt="My climb card" className="max-h-[72svh] rounded-xl" />
          <div className="grid w-full max-w-sm grid-cols-2 gap-3">
            <button className="btn bg-warm text-char" onClick={shareCard}>
              Share
            </button>
            <button
              className="btn-outline border-warm/25 text-warm active:bg-transparent"
              onClick={() => {
                URL.revokeObjectURL(card.url);
                setCard(null);
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
