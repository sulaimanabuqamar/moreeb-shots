"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { track, uid } from "@/lib/beta";
import { dayLabel } from "@/lib/days";
import { shareLink } from "@/lib/shareLink";

type Photo = { code: string; id: string; climbOn: string };
type Booking = { id: number; climbOn: string; part: string; colour: string; model: string; status: string; photographer: string | null };
type A = { consent: boolean; photos: Photo[]; bookings: Booking[] };

// The driver's album: every bought photo, grouped by the day of the climb, and their next booked climb.
function Album() {
  const [a, setA] = useState<A | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ id: string; text: string } | null>(null);
  const [error, setError] = useState("");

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

  async function keep() {
    setBusy(true);
    let codes: string[] = [];
    try {
      codes = JSON.parse(localStorage.getItem("ms_codes") || "[]");
    } catch {}
    const r = await fetch("/api/album", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "consent", uid: uid(), codes }),
    }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setError("Couldn't start your album. Please try again.");
    track("album_consent", { checked: true, from: "album" });
    load();
  }

  async function remove(p: Photo) {
    await fetch("/api/album", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "remove", uid: uid(), code: p.code, id: p.id }),
    }).catch(() => null);
    track("album_removed", { code: p.code, photo: p.id });
    load();
  }

  async function share(p: Photo) {
    setMsg(null);
    try {
      const m = await shareLink(p.code, p.id);
      if (m) setMsg({ id: p.id, text: m });
    } catch (e) {
      setMsg({ id: p.id, text: (e as Error).message });
    }
  }

  if (error) return <p className="text-[17px] text-alert">{error}</p>;
  if (!a) return <h1 className="display text-[34px] leading-none">Your album</h1>;

  const days = [...new Set(a.photos.map((p) => p.climbOn))];
  const next = a.bookings[0];

  return (
    <div>
      <h1 className="display text-[34px] leading-none">Your album</h1>

      {next ? (
        <div className="mt-6 border-y border-line py-4">
          <p className="text-[15px] text-stone">Your next climb</p>
          <p className="mt-1 text-[19px] font-bold">
            {dayLabel(next.climbOn)}, {next.part.toLowerCase()}
          </p>
          <p className="text-[15px] text-stone">
            {next.photographer ? `${next.photographer} will take your photos.` : "Waiting for a photographer to accept."}
          </p>
          <Link href="/book" className="link mt-2 inline-block text-[15px] font-semibold">
            {a.bookings.length > 1 ? `See all ${a.bookings.length} booked climbs` : "Change or book another"}
          </Link>
        </div>
      ) : (
        <Link href="/book" className="btn mt-6" onClick={() => track("book_opened", { from: "album" })}>
          Book your next climb
        </Link>
      )}

      {!a.consent ? (
        <div className="mt-8">
          <p className="text-[17px] leading-relaxed">
            Keep every photo you buy in one album, with the date of each climb, so it&apos;s here next time you come back.
          </p>
          <p className="mt-3 text-[15px] text-stone">
            Bought photos in your album are kept until you remove them. Without an album they are deleted after 7 days.{" "}
            <Link href="/privacy" className="link">
              Privacy
            </Link>
          </p>
          <button className="btn mt-5" disabled={busy} onClick={keep}>
            {busy ? "Saving" : "Keep my photos in an album"}
          </button>
        </div>
      ) : days.length === 0 ? (
        <p className="mt-8 text-[17px] leading-relaxed">Photos you buy show here, with the date of each climb.</p>
      ) : (
        <div className="mt-8 grid gap-10">
          {days.map((d) => (
            <section key={d}>
              <h2 className="text-[19px] font-bold">Climb on {dayLabel(d)}</h2>
              <div className="mt-3 grid gap-6">
                {a.photos
                  .filter((p) => p.climbOn === d)
                  .map((p) => (
                    <figure key={`${p.code}/${p.id}`}>
                      <a href={`/api/photo?code=${p.code}&id=${p.id}&kind=full`} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/api/photo?code=${p.code}&id=${p.id}&kind=full&w=900`} alt="Your car on the dune" className="w-full rounded-2xl bg-sand-soft" />
                      </a>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button className="btn-outline" onClick={() => share(p)}>
                          Share a link
                        </button>
                        <a className="btn-outline" href={`/api/photo?code=${p.code}&id=${p.id}&kind=full&dl=1`} onClick={() => track("photo_downloaded", { code: p.code, photo: p.id, from: "album" })}>
                          Download
                        </a>
                      </div>
                      {msg?.id === p.id && <p className="mt-2 text-center text-[15px] text-stone">{msg.text}</p>}
                      <button className="link mt-2 text-[14px] text-stone" onClick={() => remove(p)}>
                        Remove from my album
                      </button>
                    </figure>
                  ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export default function GatedAlbum() {
  return (
    <BetaGate role="driver">
      <Album />
    </BetaGate>
  );
}
