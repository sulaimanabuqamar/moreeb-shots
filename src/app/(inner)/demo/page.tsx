"use client";
// "How it works", with sample photos. Fully static: no API calls, nothing is stored or counted.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { makeClimbCard } from "@/lib/card";
import { carName } from "@/lib/car";
import { PHOTOGRAPHER_SHARE, PRICE_AED } from "@/lib/codes";
import { Icons, Page } from "@/components/ios";
import { useT } from "@/lib/i18n";

type Side = "driver" | "photographer";
type Step = { side: Side; title: string; body: string; screen: React.ReactNode };
const SHARE = PRICE_AED * PHOTOGRAPHER_SHARE;

// The drawn phones. Their words are translated where they are drawn.
function Phone({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-[460px] w-full max-w-[300px] flex-col rounded-[36px] border-[6px] border-[var(--ms-edge)] bg-[var(--ms-bg)] p-5 pt-7">{children}</div>;
}
const L = ({ s, vars }: { s: string; vars?: Record<string, string | number> }) => <>{useT()(s, vars)}</>;
/** A made-up car: "White Patrol". */
function Car({ colour, model }: { colour: string; model: string }) {
  const t = useT();
  return <>{carName({ colour: t(colour), model: t(model) })}</>;
}
/** The car on the photographer's map, drawn. */
const Tag = ({ x, y, on, children }: { x: string; y: string; on?: boolean; children: React.ReactNode }) => (
  <span className="absolute flex items-center gap-1.5" style={{ left: x, top: y }}>
    <span className={`size-3.5 rounded-full border-2 ${on ? "border-[var(--ms-bg)] bg-[var(--ms-amber)]" : "border-[var(--ms-btn)] bg-[var(--ms-sea)]"}`} />
    <span className={`rounded-lg px-2 py-0.5 text-[12px] font-bold ${on ? "bg-[var(--ms-btn)] text-[var(--ms-on-tint)]" : "bg-[var(--ms-bg)]"}`}>{children}</span>
  </span>
);
const H = ({ s }: { s: string }) => <p className="t-title2"><L s={s} /></p>;
const Small = ({ s, vars }: { s: string; vars?: Record<string, string | number> }) => <p className="text-[12.5px] leading-snug text-stone"><L s={s} vars={vars} /></p>;
const Btn = ({ s, vars, outline }: { s: string; vars?: Record<string, string | number>; outline?: boolean }) => (
  <div className={`flex h-11 items-center justify-center rounded-xl px-2 text-center text-[14px] font-semibold ${outline ? "border border-[var(--ms-edge)]" : "bg-[var(--ms-btn)] text-[var(--ms-on-tint)]"}`}>
    <L s={s} vars={vars} />
  </div>
);
const Pick = ({ s, on }: { s: string; on?: boolean }) => (
  <div className={`flex h-10 items-center justify-center rounded-xl border px-1 text-center text-[13px] font-semibold ${on ? "border-[var(--ms-sand)] bg-[var(--ms-sand)] text-[var(--ms-on-sand)]" : "border-[var(--ms-edge)]"}`}>
    <L s={s} />
  </div>
);
const Line = ({ name, value }: { name: string; value: string }) => (
  <div className="border-b border-line pb-1.5">
    <p className="text-[11px] text-stone"><L s={name} /></p>
    <p className="text-[15px] font-semibold"><L s={value} /></p>
  </div>
);
/* eslint-disable @next/next/no-img-element */
const Photo = ({ src, alt, className = "" }: { src: string; alt: string; className?: string }) => <img src={src} alt={useT()(alt)} className={`rounded-xl ${className}`} />;
/* eslint-enable @next/next/no-img-element */

function CardStep() {
  const [card, setCard] = useState("");
  useEffect(() => {
    let url = "";
    fetch("/demo/car-1.jpg")
      .then((r) => r.blob())
      .then((b) => makeClimbCard(b))
      .then((b) => setCard((url = URL.createObjectURL(b))))
      .catch(() => {});
    return () => URL.revokeObjectURL(url);
  }, []);
  return (
    <Phone>
      <div className="grid grid-cols-2 items-start gap-3">
        <Photo src="/demo/car-1.jpg" alt="The bought photo, no watermark" />
        {card ? <Photo src={card} alt="My climb card" /> : <div className="aspect-[9/16] rounded-xl bg-sand-soft" />}
      </div>
      <div className="mt-auto grid gap-2 pt-4">
        <Btn s="Download photo" />
        <div className="grid grid-cols-2 gap-2">
          <Btn outline s="Share" />
          <Btn outline s="Climb card" />
        </div>
      </div>
    </Phone>
  );
}

const STEPS: Step[] = [
  {
    side: "driver",
    title: "Pick a place on the map",
    body: "Each place shows how far it is and the best time for photos.",
    screen: (
      <Phone>
        <Photo src="/spots/moreeb-s.jpg" alt="Tal Moreeb" className="aspect-[4/3] w-full object-cover" />
        <div className="mt-4"><H s="Tal Moreeb" /></div>
        <div className="mt-1"><Small s="35 min from Mezaira'a" /><Small s="Best in the late afternoon" /></div>
        <div className="mt-auto pt-4"><Btn s="Book a photographer here" /></div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Book for now, or pick a half hour",
    body: "Today, or any day in the next 180. Booking is free.",
    screen: (
      <Phone>
        <H s="Which day?" />
        <div className="mt-2 grid grid-cols-2 gap-2"><Pick on s="Today" /><Pick s="Tomorrow" /></div>
        <div className="mt-5"><H s="What time?" /></div>
        <div className="mt-2 grid grid-cols-2 gap-2"><Pick on s="Now, I'm here" /><Pick s="4:30 to 5 PM" /><Pick s="5 to 5:30 PM" /><Pick s="Another time" /></div>
        <div className="mt-auto pt-4"><Btn s="Book for now" /></div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Add your car, once",
    body: "The driver agrees to be photographed, for everyone in the car. Without that, no photo can be added.",
    screen: (
      <Phone>
        <H s="Your car" />
        <div className="mt-4 grid grid-cols-2 gap-2.5"><Line name="Colour" value="White" /><Line name="Model" value="Patrol" /></div>
        <div className="mt-3 grid grid-cols-[1.3fr_0.7fr_1fr] gap-2.5"><Line name="Plate from" value="Dubai" /><Line name="Letter" value="G" /><Line name="Number" value="47213" /></div>
        <div className="mt-5 flex items-start gap-2.5 text-[13px] leading-snug">
          <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-[5px] bg-[var(--ms-btn)] text-[10px] leading-none text-[var(--ms-on-tint)]">✓</span>
          <span><L s="I agree to be photographed, with everyone in my car." /></span>
        </div>
        <div className="mt-auto pt-4"><Btn s="Save my car" /></div>
      </Phone>
    ),
  },
  {
    side: "photographer",
    title: "Up to three photographers accept",
    body: "They see the car, the time and the place, never the driver's name. More photographers, more photos to pick from.",
    screen: (
      <Phone>
        <H s="Jobs" />
        {[["White", "Patrol", "Now", "1 photographer already going"], ["Black", "Wrangler", "5 to 5:30 PM", ""]].map(([colour, model, when, going]) => (
          <div key={model} className="flex items-center justify-between gap-3 border-b border-line py-3">
            <div>
              <p className="text-[14px] font-bold"><Car colour={colour} model={model} /></p>
              <Small s={when} /><Small s="Tal Moreeb" />
              {going && <p className="text-[12.5px] font-semibold leading-snug text-amber"><L s={going} /></p>}
            </div>
            <span className="shrink-0 rounded-lg bg-[var(--ms-btn)] px-3 py-2 text-[13px] font-semibold text-[var(--ms-on-tint)]"><L s="Accept" /></span>
          </div>
        ))}
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Share your live location",
    body: "Only if you want to: for 15 minutes, 30 minutes or an hour. Only the photographers who accepted see the car on their map.",
    screen: (
      <Phone>
        <p className="t-title2"><Car colour="White" model="Patrol" /></p>
        <div className="relative mt-4 h-[210px] overflow-hidden rounded-2xl bg-[var(--ms-fill)]" dir="ltr">
          <svg viewBox="0 0 240 210" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <path d="M-10 176C40 168 62 130 104 124s70-26 150-88" fill="none" stroke="var(--ms-road)" strokeWidth="7" />
            <path d="M104 124c10 28 34 48 92 96" fill="none" stroke="var(--ms-road)" strokeWidth="4" />
          </svg>
          <Tag x="46%" y="20%" on><Car colour="White" model="Patrol" /></Tag>
          <Tag x="16%" y="69%"><L s="You" /></Tag>
        </div>
        <p className="mt-3 text-[15px] font-bold"><L s="350 m north-east of you" /></p>
        <div className="mt-auto pt-4"><Btn outline s="Directions to the car" /></div>
      </Phone>
    ),
  },
  {
    side: "photographer",
    title: "Find the car, then add the photos",
    body: "Only the photographers who accepted see the plate. The photos go straight to that driver.",
    screen: (
      <Phone>
        <p className="t-title2"><Car colour="White" model="Patrol" /></p>
        <div className="mt-4"><Small s="Look for this plate" /></div>
        <p><bdi dir="ltr" className="plate !text-[17px]">DUBAI G 47213</bdi></p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Photo src="/demo/car-1.jpg" alt="Sample photo of the car on the dune" />
          <Photo src="/demo/car-2.jpg" alt="Second sample photo" />
        </div>
        <div className="mt-auto pt-4"><Btn s="Send 2 photos" /></div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "The photos are ready in about a minute",
    body: "The AI keeps the driver's car and erases the others. Photos nobody buys go after 24 hours.",
    screen: (
      <Phone>
        <H s="Your photos" />
        <div className="mt-3 grid gap-3">
          <Photo src="/demo/car-1-preview.jpg" alt="Watermarked preview" />
          <Photo src="/demo/car-2-preview.jpg" alt="Watermarked preview" />
        </div>
        <div className="mt-auto pt-4"><Btn s="Buy this photo" /></div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Buy the ones you like",
    body: "Test payments, no money moves.",
    screen: (
      <Phone>
        <Photo src="/demo/car-1-preview.jpg" alt="Watermarked preview" />
        <p className="t-price mt-5"><L s={`AED ${PRICE_AED}`} /></p>
        <Small s={`AED ${SHARE} goes to your photographer`} />
        <div className="mt-auto pt-4"><Btn s="Buy this photo" /></div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Download it and share the climb card",
    body: "The full photo has no watermark, and comes with a story card for WhatsApp or Instagram.",
    screen: <CardStep />,
  },
  {
    side: "photographer",
    title: "The photographer gets paid",
    body: "Every sale shows in the photographer's earnings. In this demo the figures are made up.",
    screen: (
      <Phone>
        <H s="Earnings" />
        <p className="display mt-3 text-[38px] leading-tight"><L s={`AED ${SHARE}`} /></p>
        <Small s={`These are demo figures. You keep ${PHOTOGRAPHER_SHARE * 100}% of AED ${PRICE_AED} for every photo sold.`} />
        <div className="mt-5 flex items-center justify-between gap-3 border-y border-line py-3">
          <span className="flex items-center gap-2.5 text-[14px] font-bold">{Icons.car}<Car colour="White" model="Patrol" /></span>
          <span className="text-[14px]"><L s={`AED ${SHARE}`} /></span>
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
  const t = useT();
  const [view, setView] = useState<Side | "both">("both");
  const steps = useMemo(() => STEPS.filter((s) => view === "both" || s.side === view), [view]);
  const [i, setI] = useState(0);
  const at = Math.min(i, steps.length - 1), step = steps[at];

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
    <Page title="How it works" back>
      <p className="t-sub text-stone">{t("This is a demo with sample photos. Nothing here is saved or counted.")}</p>

      <div className="ios-seg fit mt-5" role="tablist" aria-label={t("Whose view")}>
        {VIEWS.map(([label, v]) => (
          <button key={v} role="tab" className="ios-choice" aria-selected={view === v} aria-pressed={view === v} onClick={() => (setView(v), setI(0))}>
            {t(label)}
          </button>
        ))}
      </div>

      <div key={`${view}-${i}`} className="mt-6">
        <h2 className="t-title2">{t(step.title)}</h2>
        <p className="t-sub mt-2 text-stone">{t(step.body)}</p>
        <div className="mt-6">{step.screen}</div>
      </div>

      {/* A toolbar pinned to the bottom, so every step can be clicked through without scrolling. */}
      <div className="h-28" aria-hidden="true" />
      <div className="ios-toolbar">
        <div className="mx-auto grid max-w-[640px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-[22px] pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <button className="btn-outline half" disabled={at === 0} onClick={() => go(at - 1)}>
            {t("Previous step")}
          </button>
          <p className="t-foot whitespace-nowrap text-stone" aria-live="polite">{t(`${at + 1} of ${steps.length}`)}</p>
          {at < steps.length - 1 ? (
            <button className="ios-btn !px-2.5" onClick={() => go(at + 1)}>
              {t("Next step")}
            </button>
          ) : (
            <Link href="/" className="ios-btn">
              {t("Done")}
            </Link>
          )}
        </div>
      </div>
    </Page>
  );
}
