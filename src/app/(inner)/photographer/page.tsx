"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Chevron, DoneMark, Page, Row, Section, Switch } from "@/components/ios";
import Upload from "@/components/Upload";
import { call } from "@/lib/api";
import { track, uid } from "@/lib/beta";
import { carName } from "@/lib/car";
import { useT } from "@/lib/i18n";
import type { Job } from "@/lib/jobs";
import { listPending, removePending, type Pending } from "@/lib/pendingUploads";
import { forgetPhotographer, photographerId } from "@/lib/phone";
import { spotOf, type SpotId } from "@/lib/spots";
import { useUpload, type For } from "@/lib/useUpload";
import { and, clockText, whenWords } from "@/lib/when";

type View = { on: boolean; name: string; spots: SpotId[]; open: Job[]; mine: Job[]; done: Job[]; sale: { share: number; car: string } | null };
const DRONE: For = { drone: true };
const photos = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

// The photographer's first screen: one switch, the drivers who need a photographer, a card for every accepted job, and drone photos.
function Jobs() {
  const t = useT();
  const [v, setV] = useState<View | null>(null);
  const [on, setOn] = useState<boolean | null>(null); // the switch moves at once; the server follows
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [cutOff, setCutOff] = useState<Pending[]>([]); // photos from an upload that stopped when the app closed
  const pid = useRef("");
  const [who, setWho] = useState("");
  const drone = useUpload(who, DRONE); // photos of many cars at once: the erase job reads the plates and gives each driver theirs
  const droneBox = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setWho((pid.current = await photographerId()));
    if (!pid.current) return setMessage("No connection. Please try again.");
    const r = await call<View>(`/api/jobs?pid=${pid.current}&uid=${uid()}`);
    if (r.open) setV(r as View);
    setMessage((m) => (r.ok ? (m === "No connection. Please try again." ? "" : m) : r.error!));
  }, []);

  useEffect(() => {
    track("jobs_shown");
    load();
    listPending().then(setCutOff).catch(() => {});
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [load]);

  async function turn(next: boolean) {
    setOn(next);
    setMessage("");
    const post = async () => call("/api/jobs", { action: "duty", pid: (pid.current = await photographerId()), uid: uid(), on: next });
    let r = await post();
    if (r.status === 401) {
      forgetPhotographer(); // the server no longer has this phone's record: make a new one and try once more
      r = await post();
    }
    if (r.ok) track(next ? "duty_on" : "duty_off", { pid: pid.current });
    else setMessage(r.error!);
    await load();
    setOn(null);
  }

  async function accept(j: Job) {
    setBusy(j.ref);
    setMessage("");
    const r = await call("/api/jobs", { action: "accept", pid: pid.current, uid: uid(), job: j.ref });
    if (r.ok) track("request_accepted", { job: j.ref, day: j.day, part: j.part, others: j.others });
    else if (r.status === 409) track("request_taken", { job: j.ref });
    if (!r.ok) setMessage(r.error!);
    await load();
    setBusy(null);
  }

  if (!v) return <Page title="Jobs" tabs="photographer">{message ? <p className="t-body mt-2 text-alert">{t(message)}</p> : null}</Page>;
  const duty = on ?? v.on;
  const when = (j: Job) => (j.part === "Now" ? t("Now") : whenWords(t, j.day, j.part));
  const place = (j: Job) => t(spotOf(j.spot).name);

  // Photos that stopped are offered one car at a time, the oldest first. A second batch of drone photos isn't mixed into them.
  const cut = cutOff.filter((p) => p.code === cutOff[0].code && p.drone === cutOff[0].drone), n = cut.length;
  const discard = () => (cut.forEach((p) => removePending(p.id).catch(() => {})), setCutOff(cutOff.filter((p) => !cut.includes(p))));
  const resumeDrone = () => {
    setCutOff(cutOff.filter((p) => !cut.includes(p)));
    drone.resume().then(() => droneBox.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <Page title="Jobs" tabs="photographer">
      <div className="duty">
        <div>
          <p className="t-headline">{t("On duty")}</p>
          <p className="t-foot text-stone">{t(duty ? "Drivers can book you, {name}." : "Turn it on to get jobs.", { name: v.name })}</p>
        </div>
        <Switch label="On duty" on={duty} onChange={turn} />
      </div>
      {message && <p className="t-foot mt-3 font-semibold text-alert">{t(message)}</p>}

      {n > 0 && (
        <Section
          prominent
          plain
          header="Didn't finish sending"
          footer={cut[0].drone ? t(`${n} drone ${n === 1 ? "photo" : "photos"} stopped when the app closed. They're still on this phone.`) : t(`${photos(n)} for the {car} stopped when the app closed. They're still on this phone.`, { car: cut[0].car ?? t("driver") })}
        >
          <div className="grid grid-cols-2 gap-3 pt-2">
            {cut[0].drone ? (
              <button type="button" className="ios-btn" onClick={resumeDrone}>
                {t("Send them now")}
              </button>
            ) : (
              <Link href={`/photographer/job?b=${cut[0].job ?? cut[0].code}&resume=1`} className="ios-btn">
                {t("Send them now")}
              </Link>
            )}
            <button type="button" className="btn-outline" onClick={discard}>
              {t("Discard them")}
            </button>
          </div>
        </Section>
      )}

      {v.sale && (
        <Section>
          <Row icon={<DoneMark />} label={<span className="font-bold">{t(`AED ${v.sale.share} to you`)}</span>} sub={v.sale.car ? t("The driver of the {car} bought a photo.", { car: v.sale.car }) : "A driver bought a photo."} />
        </Section>
      )}

      {duty && (
        <Section prominent header="New" footer={v.open.length ? undefined : t("No one needs a photographer right now. New jobs at {places} show here by themselves.", { places: v.spots.map((s) => t(spotOf(s).name)).join(t(", ")) })}>
          {v.open.map((j) => (
            <Row
              key={j.ref}
              label={<span className="font-bold">{carName(j)}</span>}
              sub={
                <>
                  <span className="block">{when(j)}</span>
                  <span className="block">{place(j)}</span>
                  {j.others > 0 && <span className="block font-semibold text-amber">{t(`${j.others} ${j.others === 1 ? "photographer" : "photographers"} already going`)}</span>}
                </>
              }
              trailing={
                <button type="button" className="ios-btn compact shrink-0" disabled={busy !== null} onClick={() => accept(j)}>
                  {t("Accept")}
                </button>
              }
            />
          ))}
        </Section>
      )}

      {v.mine.length > 0 && (
        <Section prominent plain header="Your jobs">
          <div className="grid gap-3 pt-2">
            {v.mine.map((j) => (
              // The plate is on the card, so what is tapped here is never recorded (data-beta-private).
              <Link key={j.ref} href={`/photographer/job?b=${j.ref}`} className="job-card" data-beta-private="" onClick={() => track("job_card_opened", { job: j.ref })}>
                <span className="flex items-center justify-between gap-3">
                  <span className="t-title3 min-w-0">{carName(j)}</span>
                  <Chevron />
                </span>
                {j.plate && (
                  <bdi dir="ltr" className="plate">
                    {j.plate}
                  </bdi>
                )}
                <span className="mt-3 block font-semibold">{when(j)}</span>
                <span className="t-sub block text-stone">{place(j)}</span>
                {j.sharing && <span className="t-sub block font-semibold text-amber">{t("Live location until {time}", { time: t(clockText(j.sharing)) })}</span>}
                {j.others > 0 && <span className="t-sub block text-stone">{t(`${j.others} other ${j.others === 1 ? "photographer is" : "photographers are"} going too`)}</span>}
              </Link>
            ))}
          </div>
        </Section>
      )}

      {v.done.length > 0 && (
        <Section prominent header="Done today">
          {v.done.map((j) => (
            <Row key={j.ref} label={<span className="font-bold">{carName(j)}</span>} sub={and(t, place(j), t(photos(j.photos)))} href={`/photographer/job?b=${j.ref}`} />
          ))}
        </Section>
      )}

      <div ref={droneBox} className="scroll-mt-14">
        <Section prominent plain header="Drone photos" className="!mt-[30px]">
          <p className="t-sub text-stone">{t("One upload for many cars. Each photo goes to every booked driver whose plate is in it.")}</p>
          <Upload up={drone} inline add="Add drone photos" sentNote="Drivers get them in a few minutes. Photos without a booked car are deleted." onDone={drone.clear} />
        </Section>
      </div>
    </Page>
  );
}

export default function GatedJobs() {
  return (
    <BetaGate role="photographer">
      <Jobs />
    </BetaGate>
  );
}
