"use client";
// Guided demo with sample photos. Fully static: no API calls, nothing is stored or counted.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { makeClimbCard } from "@/lib/card";

type Side = "driver" | "photographer";
type Step = { side: Side; title: string; body: string; screen: React.ReactNode };

const CODE = "MS-7KQ2";
const PID = "P-4KQ7ZD";

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[460px] w-full max-w-[300px] flex-col rounded-[32px] border border-line bg-warm p-5">
      <p className="display text-[13px]">Moreeb Shots</p>
      <div className="mt-4 flex flex-1 flex-col">{children}</div>
    </div>
  );
}
const H = ({ children }: { children: React.ReactNode }) => <p className="display text-[22px] leading-none">{children}</p>;
const Btn = ({ children, outline }: { children: React.ReactNode; outline?: boolean }) => (
  <div
    className={`flex h-11 items-center justify-center rounded-xl text-[14px] font-semibold ${outline ? "border border-char/15" : "bg-char text-warm"}`}
  >
    {children}
  </div>
);
const Box = ({ on, children }: { on?: boolean; children: React.ReactNode }) => (
  <div className="flex items-start gap-2.5 text-[13px] leading-snug">
    <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border ${on ? "border-char bg-char text-warm" : "border-char/30"}`}>
      {on && <span className="text-[10px] leading-none">✓</span>}
    </span>
    <span>{children}</span>
  </div>
);
const Field = ({ value }: { value: string }) => (
  <div className="wide flex h-12 items-center justify-center rounded-xl border border-line bg-white text-lg font-bold tracking-[0.06em]">
    {value}
  </div>
);

function CardStep() {
  const [card, setCard] = useState("");
  useEffect(() => {
    let url = "";
    fetch("/demo/suv.jpg")
      .then((r) => r.blob())
      .then(makeClimbCard)
      .then((b) => setCard((url = URL.createObjectURL(b))))
      .catch(() => {});
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, []);
  return (
    <Phone>
      <div className="grid grid-cols-2 items-start gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo/suv.jpg" alt="The bought photo, no watermark" className="rounded-lg" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {card ? <img src={card} alt="My climb card" className="rounded-lg" /> : <div className="aspect-[9/16] rounded-lg bg-sand-soft" />}
      </div>
      <div className="mt-auto grid gap-2 pt-4">
        <Btn>Make my climb card</Btn>
        <Btn outline>Download photo</Btn>
      </div>
    </Phone>
  );
}

const STEPS: Step[] = [
  {
    side: "driver",
    title: "Get a code before you drive",
    body: "The driver scans the sign at the dune and ticks one box. Showing their face or plate is optional and off by default.",
    screen: (
      <Phone>
        <H>Get a code</H>
        <div className="mt-4 rounded-xl border border-line bg-white p-3">
          <Box on>I agree to be photographed. Faces and plates are blurred unless you choose to show yours.</Box>
        </div>
        <div className="mt-4 grid gap-2.5 px-1">
          <Box>Show my face in my photos</Box>
          <Box>Show my number plate in my photos</Box>
        </div>
        <div className="mt-auto pt-4">
          <Btn>Get my code</Btn>
        </div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Show the code to the photographer",
    body: "No name or phone is stored. The driver can put the code full screen on the windscreen so the photographer can read it.",
    screen: (
      <Phone>
        <p className="display text-[44px] leading-none">{CODE}</p>
        <p className="mt-3 text-[13px] leading-snug">
          This is your code. Show it to the photographer before you drive, and keep it: it&apos;s the only way to find your photos.
        </p>
        <div className="mt-auto grid gap-2 pt-4">
          <Btn>Full screen for the windscreen</Btn>
          <Btn outline>See my photos later</Btn>
        </div>
      </Phone>
    ),
  },
  {
    side: "photographer",
    title: "Check the driver's code",
    body: "A young Al Dhafra photographer types the code. Without a code that has the driver's consent behind it, nothing can be uploaded.",
    screen: (
      <Phone>
        <div className="flex items-baseline justify-between">
          <H>Shoot</H>
          <span className="wide text-[11px] font-bold">{PID}</span>
        </div>
        <p className="mt-5 text-[12px] text-stone">The driver&apos;s code</p>
        <div className="mt-2">
          <Field value={CODE} />
        </div>
        <p className="mt-3 border-y border-line py-3 text-[13px] leading-snug">
          The driver of <span className="wide font-bold">{CODE}</span> has agreed to be photographed.
        </p>
        <div className="mt-auto pt-4">
          <Btn outline>Choose photos</Btn>
        </div>
      </Phone>
    ),
  },
  {
    side: "photographer",
    title: "The windscreen and plate are blurred on the phone",
    body: "Before anything is uploaded, the phone blurs the car's whole windscreen and window area, so the driver and passengers can't be seen, and the photographer blurs the plate. They check every photo and tap anything that was missed.",
    screen: (
      <Phone>
        <p className="text-[13px] leading-snug">The car windows are blurred. Check every photo before you upload.</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-full bg-char px-3 py-1 text-[11px] font-semibold text-warm">Blur a window</span>
          <span className="rounded-full border border-char/15 px-3 py-1 text-[11px] font-semibold">Blur a face</span>
          <span className="rounded-full border border-char/15 px-3 py-1 text-[11px] font-semibold">Blur a plate</span>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo/suv.jpg" alt="Sample photo with the windscreen and plate blurred" className="mt-3 rounded-xl" />
        <div className="mt-auto pt-4">
          <Box on>I checked every photo. No face, plate or person behind the glass is visible.</Box>
          <div className="mt-3">
            <Btn>Upload 2 photos</Btn>
          </div>
        </div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Find your photos with your code",
    body: "Later, the driver enters the code and sees watermarked previews. Unbought photos are deleted after 24 hours.",
    screen: (
      <Phone>
        <H>Your photos</H>
        <p className="mt-1 text-[12px] text-stone">
          Taken for code <span className="wide font-bold text-char">{CODE}</span>
        </p>
        <div className="mt-3 grid gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/demo/suv-preview.jpg" alt="Watermarked preview" className="rounded-xl" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/demo/dust-preview.jpg" alt="Watermarked preview" className="rounded-xl" />
        </div>
        <div className="mt-auto pt-4">
          <Btn>Buy for AED 25</Btn>
        </div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Buy the photo",
    body: "In the demo the payment is simulated. AED 20 of every AED 25 goes to the photographer.",
    screen: (
      <Phone>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo/suv-preview.jpg" alt="Watermarked preview" className="rounded-xl opacity-60" />
        <div className="mt-auto rounded-2xl border border-line bg-white p-4">
          <p className="display text-[18px]">Buy this photo</p>
          <p className="mt-2 text-[12px] leading-snug">
            AED 25 for the full photo without a watermark. AED 20 goes to the young Al Dhafra photographer who shot it.
          </p>
          <p className="mt-2 text-[11px] text-stone">This is a demo, so no money is charged.</p>
          <div className="mt-3">
            <Btn>Confirm demo purchase</Btn>
          </div>
        </div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Download it and share the climb card",
    body: "The full photo comes without the watermark, plus a story card ready for WhatsApp or Instagram.",
    screen: <CardStep />,
  },
  {
    side: "photographer",
    title: "The photographer gets paid",
    body: "Every sale shows up in the photographer's earnings. In this demo the figures are made up.",
    screen: (
      <Phone>
        <div className="flex items-baseline justify-between">
          <H>My earnings</H>
          <span className="wide text-[11px] font-bold">{PID}</span>
        </div>
        <p className="display mt-4 text-[38px] leading-none">AED 20</p>
        <p className="mt-2 text-[11px] text-stone">These are demo figures. You keep 80% of AED 25 for every photo sold.</p>
        <div className="mt-5 grid grid-cols-3 border-y border-line py-3 text-center">
          {[
            ["2", "Uploaded"],
            ["1", "Sold"],
            ["50%", "Sell rate"],
          ].map(([n, l]) => (
            <div key={l}>
              <p className="display text-[18px] leading-none">{n}</p>
              <p className="mt-1 text-[10px] text-stone">{l}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-between text-[12px]">
          <span className="wide font-bold">{CODE}</span>
          <span>+AED 20</span>
        </div>
      </Phone>
    ),
  },
];

const VIEWS: [string, Side | "both"][] = [
  ["Both sides", "both"],
  ["Driver", "driver"],
  ["Photographer", "photographer"],
];

export default function Demo() {
  const [view, setView] = useState<Side | "both">("both");
  const steps = useMemo(() => STEPS.filter((s) => view === "both" || s.side === view), [view]);
  const [i, setI] = useState(0);
  const step = steps[Math.min(i, steps.length - 1)];

  function go(n: number) {
    setI(Math.max(0, Math.min(steps.length - 1, n)));
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }

  // Deep links for the pitch: /demo?view=driver&step=3
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const v = q.get("view");
    if (v === "driver" || v === "photographer" || v === "both") setView(v);
    const n = Number(q.get("step"));
    if (n >= 1) setI(n - 1);
  }, []);

  return (
    <div>
      <p className="text-[15px] leading-snug text-stone">
        This is a demo with sample photos. Nothing here is saved or counted.
      </p>
      <h1 className="display mt-6 text-[30px] leading-none">How it works</h1>

      <div className="mt-5 grid grid-cols-3 rounded-xl border border-line p-1" role="tablist" aria-label="Whose view">
        {VIEWS.map(([label, v]) => (
          <button
            key={v}
            role="tab"
            aria-selected={view === v}
            onClick={() => {
              setView(v);
              setI(0);
            }}
            className={`h-10 rounded-lg text-[14px] font-semibold transition-colors ${view === v ? "bg-char text-warm" : "text-char"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div key={`${view}-${i}`} className="page-in mt-6">
        <p className="text-[14px] text-stone">
          Step {Math.min(i, steps.length - 1) + 1} of {steps.length}, {step.side === "driver" ? "driver" : "photographer"}
        </p>
        <h2 className="mt-1 text-[20px] leading-snug font-bold">{step.title}</h2>
        <p className="mt-2 text-[16px] leading-relaxed text-char/85">{step.body}</p>
        <div className="mt-6">{step.screen}</div>
      </div>

      {/* Pinned to the bottom of the screen so every step can be clicked through without scrolling. */}
      <div className="h-28" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-warm">
        <div className="mx-auto grid max-w-md grid-cols-2 gap-3 px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button className="btn-outline" disabled={i === 0} onClick={() => go(i - 1)}>
            Previous step
          </button>
          {i < steps.length - 1 ? (
            <button className="btn" onClick={() => go(i + 1)}>
              Next step
            </button>
          ) : (
            <Link href="/" className="btn">
              Done
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
