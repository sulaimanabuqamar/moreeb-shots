"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { makeClimbCard } from "@/lib/card";
import { PHOTOGRAPHER_SHARE, normalizeCode } from "@/lib/codes";

type P = { id: string; sold: boolean; uploadedAt: string; deletesAt: string | null };
type G = { exists: boolean; code?: string; priceAED?: number; photos?: P[] };

function hoursLeft(iso: string) {
  const h = (new Date(iso).getTime() - Date.now()) / 3.6e6;
  return h <= 1 ? "less than 1 h" : `${Math.floor(h)} h`;
}

export default function Gallery({ code: raw }: { code: string }) {
  const code = normalizeCode(raw);
  const [g, setG] = useState<G | null>(null);
  const [buying, setBuying] = useState<P | null>(null);
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState<{ url: string; blob: Blob } | null>(null);
  const [cardBusy, setCardBusy] = useState<string | null>(null);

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
    try {
      const photo = await fetch(src(p, "full")).then((r) => {
        if (!r.ok) throw new Error("Could not load the photo");
        return r.blob();
      });
      const blob = await makeClimbCard(photo);
      setCard({ url: URL.createObjectURL(blob), blob });
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setCardBusy(null);
    }
  }

  async function share() {
    if (!card) return;
    const file = new File([card.blob], `my-climb-tal-moreeb.jpg`, { type: "image/jpeg" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: "My climb · Tal Moreeb, Liwa" });
        return;
      } catch {
        return;
      }
    }
    const a = document.createElement("a");
    a.href = card.url;
    a.download = file.name;
    a.click();
  }

  if (!g) return <p className="text-sm text-ink/60">Looking for {code || raw}…</p>;

  if (!g.exists)
    return (
      <div className="space-y-4">
        <h1 className="text-3xl font-black text-dusk">Code not found</h1>
        <p className="text-sm text-ink/70">
          We couldn&apos;t find <b className="font-mono">{raw}</b>. Check the code and try again.
        </p>
        <Link href="/find" className="btn">
          Try another code
        </Link>
      </div>
    );

  const photos = g.photos ?? [];
  const price = g.priceAED ?? 25;

  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-semibold text-ink/60">Your photos</p>
        <h1 className="font-mono text-4xl font-black text-dusk">{code}</h1>
      </div>

      {photos.length === 0 ? (
        <div className="card space-y-2 text-sm">
          <p className="font-bold">No photos yet.</p>
          <p className="text-ink/70">
            Photographers usually upload soon after your climb. Keep your code and check back.
          </p>
          <button className="btn-light" onClick={load}>
            Refresh
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {photos.map((p) => (
            <figure key={p.id} className="card space-y-3 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src(p, p.sold ? "full" : "preview")}
                alt="Your car on the dune"
                className="w-full rounded-xl bg-sand-deep"
              />
              {p.sold ? (
                <div className="space-y-2">
                  <button className="btn" onClick={() => climbCard(p)} disabled={!!cardBusy}>
                    {cardBusy === p.id ? "Making your card…" : "Make my climb card ✨"}
                  </button>
                  <a className="btn-light" href={`${src(p, "full")}&dl=1`}>
                    Download full photo
                  </a>
                </div>
              ) : (
                <div className="space-y-2">
                  <button className="btn" onClick={() => setBuying(p)}>
                    Buy · AED {price} <span className="demo-tag bg-white/20 text-white">demo</span>
                  </button>
                  {p.deletesAt && (
                    <p className="text-center text-xs text-ink/50">
                      Deleted in {hoursLeft(p.deletesAt)} if not bought
                    </p>
                  )}
                </div>
              )}
            </figure>
          ))}
        </div>
      )}

      {buying && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-4 sm:items-center">
          <div className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6">
            <p className="demo-tag">Demo payment</p>
            <h2 className="text-2xl font-black text-dusk">Buy this photo · AED {price}</h2>
            <p className="text-sm text-ink/70">
              This is a simulated payment for the hackathon demo. <b>No money is charged</b> and no card
              details are needed.
            </p>
            <div className="rounded-2xl bg-sand p-3 text-sm">
              AED {price * PHOTOGRAPHER_SHARE} goes to the young Al Dhafra photographer who shot it · AED{" "}
              {price * (1 - PHOTOGRAPHER_SHARE)} runs the service. <span className="demo-tag">demo figures</span>
            </div>
            <button className="btn" disabled={busy} onClick={confirmBuy}>
              {busy ? "Confirming…" : "Confirm demo purchase"}
            </button>
            <button className="btn-light" onClick={() => setBuying(null)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {card && (
        <div className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-4 bg-black/80 p-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={card.url} alt="My climb card" className="max-h-[70dvh] rounded-2xl shadow-2xl" />
          <div className="flex w-full max-w-md gap-3">
            <button className="btn" onClick={share}>
              Share to story
            </button>
            <button
              className="btn-light"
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
