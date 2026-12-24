"use client";
// The photos on their way: a picker, small pictures with their state, and Send. Used by a job, and (inline) by Drone photos on Jobs.
import { useEffect, useState } from "react";
import FeedbackSheet, { canAsk } from "@/components/FeedbackSheet";
import { DoneMark, Row, Section } from "@/components/ios";
import { useT } from "@/lib/i18n";
import type { useUpload } from "@/lib/useUpload";

const count = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

export default function Upload({ up, main, inline, add, sentNote, onDone, children }: { up: ReturnType<typeof useUpload>; main?: boolean; inline?: boolean; add: string; sentNote: string; onDone: () => void; children?: React.ReactNode }) {
  const t = useT();
  const { items, adding, sending, sent, left } = up;
  const done = sent !== null && left === 0;
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!done) return;
    if (!inline) window.scrollTo({ top: 0, behavior: "smooth" });
    const id = setTimeout(() => canAsk() && setAsking(true), 2500);
    return () => clearTimeout(id);
  }, [done, inline]);

  // One button to pick photos: the main one until some are picked, then Send takes over.
  const picker = (
    <label className={`${main && !items.length ? "ios-btn" : "btn-outline"} cursor-pointer ${adding || sending || up.full ? "pointer-events-none opacity-40" : ""}`}>
      <span>{t(adding ? "Adding photos…" : items.length ? "Add more photos" : add)}</span>
      <input
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        disabled={adding || sending || up.full}
        onChange={(e) => {
          up.add(e.target.files);
          e.target.value = "";
        }}
      />
    </label>
  );

  return (
    <>
      {done && (
        <Section className="!mt-4" footer={t(sentNote)}>
          <Row icon={<DoneMark />} label={<span className="font-semibold">{t(`${count(sent)} sent`)}</span>} />
        </Section>
      )}
      {items.length > 0 && (
        <div className="mt-6 grid grid-cols-3 gap-1.5">
          {items.map((it) => (
            <figure key={it.id} className="relative overflow-hidden rounded-[12px]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={it.view} alt="" className="aspect-square w-full object-cover" />
              <figcaption className="t-caption absolute inset-x-0 bottom-0 bg-[#262320]/60 px-2 py-1 text-white">
                {t({ ready: "Ready", sending: "Sending", sent: "Sent", failed: "Not sent" }[it.state])}
              </figcaption>
              {it.state === "ready" && !sending && (
                <button type="button" className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center" onClick={() => up.remove(it.id)} aria-label={t("Remove this photo")}>
                  <span aria-hidden="true" className="flex h-6 w-6 items-center justify-center rounded-full bg-[#262320]/75 text-[15px] leading-none text-white">
                    ×
                  </span>
                </button>
              )}
            </figure>
          ))}
        </div>
      )}
      {up.message && <p className="t-foot mt-3 font-semibold text-alert">{t(up.message)}</p>}
      <div className={`grid gap-3 ${items.length ? "mt-6" : inline ? "mt-4" : "mt-8"}`}>
        {left > 0 && (
          <div className="ios-cta">
            <button type="button" className="ios-btn" disabled={sending || adding} onClick={up.send}>
              {t(sending ? "Sending" : `Send ${count(left)}`)}
            </button>
          </div>
        )}
        {done && (
          <button type="button" className="ios-btn" onClick={onDone}>
            {t("Done")}
          </button>
        )}
        {picker}
        {children}
      </div>
      {asking && <FeedbackSheet title="How was uploading?" onClose={() => setAsking(false)} />}
    </>
  );
}
