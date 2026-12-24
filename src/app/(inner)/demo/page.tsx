"use client";
// Guided demo with sample photos. Fully static: no API calls, nothing is stored or counted.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { makeClimbCard } from "@/lib/card";
import { Page } from "@/components/ios";
import { useT } from "@/lib/i18n";

type Side = "driver" | "photographer";
type Step = { side: Side; title: string; body: string; screen: React.ReactNode };

const CODE = "MS-7KQ2";
const PID = "P-4KQ7ZD";

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[460px] w-full max-w-[300px] flex-col rounded-[36px] border-[6px] border-[var(--ms-edge)] bg-[var(--ms-bg)] p-5">
      <p className="t-foot text-center font-semibold"><L s={"Moreeb Shots"} /></p>
      <div className="mt-4 flex flex-1 flex-col">{children}</div>
    </div>
  );
}
// Strings inside the drawn phones are translated where they are drawn.
const L = ({ s }: { s: React.ReactNode }) => {
  const t = useT();
  return <>{typeof s === "string" ? t(s) : s}</>;
};
const H = ({ children }: { children: React.ReactNode }) => <p className="t-title2 leading-tight"><L s={children} /></p>;
const Btn = ({ children, outline }: { children: React.ReactNode; outline?: boolean }) => (
  <div
    className={`flex h-11 items-center justify-center rounded-xl text-[14px] font-semibold ${outline ? "border border-[var(--ms-edge)]" : "bg-[var(--ms-btn)] text-[var(--ms-on-tint)]"}`}
  >
    <L s={children} />
  </div>
);
const Box = ({ on, children }: { on?: boolean; children: React.ReactNode }) => (
  <div className="flex items-start gap-2.5 text-[13px] leading-snug">
    <span className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-[5px] border ${on ? "border-[var(--ms-btn)] bg-[var(--ms-btn)] text-[var(--ms-on-tint)]" : "border-char/30"}`}>
      {on && <span className="text-[10px] leading-none">✓</span>}
    </span>
    <span><L s={children} /></span>
  </div>
);
const Field = ({ value }: { value: string }) => (
  <div className="mono-code flex h-10 items-center border-b border-line text-lg">
    {value}
  </div>
);

function CardStep() {
  const [card, setCard] = useState("");
  useEffect(() => {
    let url = "";
    fetch("/demo/car-1.jpg")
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
        <img src="/demo/car-1.jpg" alt="The bought photo, no watermark" className="rounded-lg" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {card ? <img src={card} alt="My climb card" className="rounded-lg" /> : <div className="aspect-[9/16] rounded-lg bg-sand-soft" />}
      </div>
      <div className="mt-auto grid gap-2 pt-4">
        <Btn>Download photo</Btn>
        <div className="grid grid-cols-2 gap-2">
          <Btn outline>Share</Btn>
          <Btn outline>Climb card</Btn>
        </div>
      </div>
    </Phone>
  );
}

const STEPS: Step[] = [
  {
    side: "driver",
    title: "Get a code before you drive",
    body: "The driver scans the sign at the dune, types their plate and agrees for everyone in the car.",
    screen: (
      <Phone>
        <H>Get a code</H>
        <div className="mt-4 grid grid-cols-[1.3fr_0.7fr_1fr] gap-2.5">
          {[["Emirate", "Dubai"], ["Code", "A"], ["Number", "12345"]].map(([k, v]) => (
            <div key={k} className="border-b border-line pb-1.5">
              <p className="text-[11px] text-stone"><L s={k} /></p>
              <p className="text-[15px] font-semibold"><L s={v} /></p>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <Box on>Remove other cars from my photos</Box>
        </div>
        <div className="mt-4">
          <Box on>I agree to be photographed, with everyone in my car.</Box>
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
    body: "The code goes full screen on the windscreen. The photographer never sees a name.",
    screen: (
      <Phone>
        <p className="display text-[44px] leading-none">{CODE}</p>
        <p className="mt-3 text-[13px] leading-snug">
          <L s={"Keep it: it's how you find your photos."} />
        </p>
        <div className="mt-auto grid gap-2 pt-4">
          <Btn>Request a photographer</Btn>
        </div>
      </Phone>
    ),
  },
  {
    side: "photographer",
    title: "Check the driver's code",
    body: "A young Al Dhafra photographer types the code. Without the driver's consent, nothing uploads.",
    screen: (
      <Phone>
        <div className="flex items-baseline justify-between">
          <H>Shoot</H>
          <span className="wide text-[11px] font-bold">{PID}</span>
        </div>
        <p className="mt-5 text-[12px] text-stone"><L s={"The driver's code"} /></p>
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
    title: "Shoot, then upload",
    body: "The photographer uploads the shots under the driver's code. Full photos stay private until bought.",
    screen: (
      <Phone>
        <p className="text-[13px] leading-snug">
          Photos for <span className="wide font-bold">{CODE}</span>
        </p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo/car-1.jpg" alt="Sample photo of the car on the dune" className="mt-3 rounded-xl" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/demo/car-2.jpg" alt="Second sample photo" className="mt-2 rounded-xl" />
        <div className="mt-auto pt-4">
          <Btn>Upload 2 photos</Btn>
        </div>
      </Phone>
    ),
  },
  {
    side: "driver",
    title: "Find your photos with your code",
    body: "The AI keeps the driver's car and erases the others. Unbought photos go after 24 hours.",
    screen: (
      <Phone>
        <H>Your photos</H>
        <p className="mt-1 text-[12px] text-stone">
          Taken for <span className="wide font-bold text-char">{CODE}</span>
        </p>
        <div className="mt-3 grid gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/demo/car-1-preview.jpg" alt="Watermarked preview" className="rounded-xl" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/demo/car-2-preview.jpg" alt="Watermarked preview" className="rounded-xl" />
        </div>
        <div className="mt-auto pt-4">
          <Btn>Buy this photo</Btn>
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
        <img src="/demo/car-1-preview.jpg" alt="Watermarked preview" className="rounded-xl opacity-60" />
        <div className="mt-auto border-t border-line pt-4">
          <p className="display text-[18px]"><L s={"Buy this photo"} /></p>
          <p className="mt-2 text-[12px] leading-snug">
            AED 25 for the full photo without a watermark. AED 20 goes to the young Al Dhafra photographer who shot it.
          </p>
          <p className="mt-2 text-[11px] text-stone"><L s={"This is a demo, so no money is charged."} /></p>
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
    body: "The full photo has no watermark, and comes with a story card for WhatsApp or Instagram.",
    screen: <CardStep />,
  },
  {
    side: "photographer",
    title: "The photographer gets paid",
    body: "Every sale shows in the photographer's earnings. In this demo the figures are made up.",
    screen: (
      <Phone>
        <div className="flex items-baseline justify-between">
          <H>My earnings</H>
          <span className="wide text-[11px] font-bold">{PID}</span>
        </div>
        <p className="display mt-4 text-[38px] leading-none">AED 20</p>
        <p className="mt-2 text-[11px] text-stone"><L s={"These are demo figures. You keep 80% of AED 25 for every photo sold."} /></p>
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
  const t = useT();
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
    <Page title="How it works" back>
      <p className="t-sub text-stone">{t("This is a demo with sample photos. Nothing here is saved or counted.")}</p>

      <div className="ios-seg fit mt-5" role="tablist" aria-label={t("Whose view")}>
        {VIEWS.map(([label, v]) => (
          <button
            key={v}
            role="tab"
            className="ios-choice"
            aria-selected={view === v}
            aria-pressed={view === v}
            onClick={() => {
              setView(v);
              setI(0);
            }}
          >
            {t(label)}
          </button>
        ))}
      </div>

      <div key={`${view}-${i}`} className="mt-6">
        <p className="t-foot text-stone">
          {t(`Step ${Math.min(i, steps.length - 1) + 1} of ${steps.length}, ${step.side === "driver" ? "driver" : "photographer"}`)}
        </p>
        <h2 className="t-title2 mt-1">{t(step.title)}</h2>
        <p className="t-sub mt-2 text-stone">{t(step.body)}</p>
        <div className="mt-6">{step.screen}</div>
      </div>

      {/* A toolbar pinned to the bottom, so every step can be clicked through without scrolling. */}
      <div className="h-28" aria-hidden="true" />
      <div className="ios-toolbar">
        <div className="mx-auto grid max-w-[640px] grid-cols-2 items-center gap-3 px-[22px] pt-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <button className="btn-outline" disabled={i === 0} onClick={() => go(i - 1)}>
            {t("Previous step")}
          </button>
          {i < steps.length - 1 ? (
            <button className="ios-btn" onClick={() => go(i + 1)}>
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
