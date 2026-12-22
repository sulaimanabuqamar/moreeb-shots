"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";

export default function Shared({ token }: { token: string }) {
  const [gone, setGone] = useState(!token);
  useEffect(() => {
    track("shared_page_opened", { ok: !!token });
  }, [token]);

  return (
    <div>
      <h1 className="display text-[34px] leading-none">A climb at Tal Moreeb</h1>
      {gone ? (
        <p className="mt-6 text-[17px] leading-relaxed">This photo is no longer here.</p>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/api/shared?t=${token}`} alt="A car on Tal Moreeb" className="mt-6 w-full rounded-2xl bg-sand-soft" onError={() => setGone(true)} />
      )}
      <p className="mt-5 text-[17px] leading-relaxed">
        Shot at Tal Moreeb in Al Dhafra by a young local photographer, booked from the car with Moreeb Shots.
      </p>
      <Link href="/book" className="btn mt-8" onClick={() => track("book_opened", { from: "shared" })}>
        Book your own climb
      </Link>
      <Link href="/" className="btn-outline mt-3">
        How it works
      </Link>
    </div>
  );
}
