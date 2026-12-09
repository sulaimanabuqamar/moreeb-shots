"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { makeClimbCard } from "@/lib/card";
import { PHOTOGRAPHER_SHARE, normalizeCode } from "@/lib/codes";

type P = { id: string; sold: boolean; uploadedAt: string; deletesAt: string | null };
type G = { exists: boolean; code?: string; priceAED?: number; photos?: P[] };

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

  const load = useCallback(async () => {
    if (!code) return setG({ exists: false });
    const r = await fetch(`/api/gallery?code=${code}`, { cache: "no-store" });
    setG(await r.json());
  }, [code]);

  useEffect(() => {
    load();
    try {
      const list: string[] = JSON.parse(localStorage.getItem("ms_codes") || "[]");
      if (code && !list.includes(code))
        localStorage.setItem("ms_codes", JSON.stringify([code, ...list].slice(0, 5)));
    } catch {}
  }, [load, code]);

  const src = (p: P, kind: "preview" | "full") => `/api/photo?code=${code}&id=${p.id}&kind=${kind}`;

  async function confirmBuy() {
    if (!buying) return;
    setBusy(true);
    await fetch("/api/buy", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, id: buying.id }),
    });
    setBusy(false);
    setBuying(null);
    await load();
  }

  async function climbCard(p: P) {
    setCardBusy(p.id);
    setError("");
    try {
      const photo = await fetch(src(p, "full")).then((r) => {
        if (!r.ok) throw new Error("Couldn't load the photo. Try again.");
        return r.blob();
      });
      const blob = await makeClimbCard(photo);
      setCard({ url: URL.createObjectURL(blob), blob });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCardBusy(null);
    }
  }

  async function share() {
    if (!card) return;
    const file = new File([card.blob], "my-climb-tal-moreeb.jpg", { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "My climb, Tal Moreeb" });
      } catch {}
      return;
    }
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
      <p className="text-[15px] text-stone">Your photos</p>
      <h1 className="display mt-1 text-[40px] leading-none">{code}</h1>

      {photos.length === 0 ? (
        <div className="mt-8">
          <p className="text-[17px] leading-relaxed">
            No photos yet. Photographers upload soon after your climb, so check back in a little while.
          </p>
          <button className="btn-quiet mt-6" onClick={load}>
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
                className="w-full rounded-2xl bg-sand-soft"
              />
              {p.sold ? (
                <div className="mt-4 grid gap-3">
                  <button className="btn" onClick={() => climbCard(p)} disabled={!!cardBusy}>
                    {cardBusy === p.id ? "Making your card…" : "Make my climb card"}
                  </button>
                  <a className="btn-quiet" href={`${src(p, "full")}&dl=1`}>
                    Download photo
                  </a>
                </div>
              ) : (
                <div className="mt-4">
                  <button className="btn" onClick={() => setBuying(p)}>
                    Buy for AED {price}
                  </button>
                  {p.deletesAt && (
                    <p className="mt-2 text-center text-sm text-stone">
                      Demo price. Deleted in {hoursLeft(p.deletesAt)} if not bought.
                    </p>
                  )}
                </div>
              )}
            </figure>
          ))}
        </div>
      )}
      {error && <p className="mt-4 text-[15px] text-alert">{error}</p>}

      {buying && (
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
              <button className="btn-quiet" onClick={() => setBuying(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {card && (
        <div className="page-in fixed inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-char p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.url} alt="My climb card" className="max-h-[72svh] rounded-xl" />
          <div className="grid w-full max-w-sm grid-cols-2 gap-3">
            <button className="btn bg-warm text-char" onClick={share}>
              Share
            </button>
            <button
              className="btn-quiet border-warm/25 text-warm active:bg-transparent"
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
