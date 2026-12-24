"use client";
import BetaGate from "@/components/BetaGate";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Fresh, Page } from "@/components/ios";
import Upload from "@/components/Upload";
import { call } from "@/lib/api";
import { track, uid } from "@/lib/beta";
import { carName } from "@/lib/car";
import { dubaiToday } from "@/lib/days";
import { useT } from "@/lib/i18n";
import type { OneJob } from "@/lib/jobs";
import { mapsLink } from "@/lib/maps";
import { goBack } from "@/lib/nav";
import { photographerId } from "@/lib/phone";
import { spotOf } from "@/lib/spots";
import { useUpload } from "@/lib/useUpload";
import { and, dayWord, whenWords } from "@/lib/when";

// One accepted job: the car and its plate, the way there, and the photos.
function OneJobPage() {
  const t = useT();
  const router = useRouter();
  const [pid, setPid] = useState("");
  const [j, setJ] = useState<OneJob | null | undefined>(undefined); // null = gone: the driver cancelled, or it was never theirs
  const up = useUpload(pid, j?.code ? { code: j.code, job: j.ref, car: carName(j) } : null);
  const resumed = useRef(false);

  const load = useCallback(async () => {
    const q = new URLSearchParams(window.location.search), ref = q.get("b") || q.get("code"); // ?code: an old link
    if (!ref) return router.replace("/photographer");
    const p = await photographerId();
    setPid(p);
    const r = await call<{ job: OneJob }>(`/api/jobs?pid=${p}&uid=${uid()}&job=${encodeURIComponent(ref)}`);
    if (r.status === 404) return setJ(null);
    if (!r.job) return; // no connection: the page keeps what it last knew
    setJ(r.job);
    // The driver's page moves on to "taking your photos" once its time has come and the photographer has opened the job.
    if (r.job.status === "mine" && r.job.live && r.job.time && !r.job.taking) {
      track("job_opened", { job: r.job.ref });
      call("/api/jobs", { action: "open", pid: p, job: r.job.ref });
    }
  }, [router]);
  useEffect(() => {
    load();
    const id = setInterval(load, 8000);
    return () => clearInterval(id);
  }, [load]);

  // "Send them now" on Jobs: the photos that were cut off come back onto this page.
  const { resume } = up, code = j?.code;
  useEffect(() => {
    if (!code || resumed.current || !new URLSearchParams(window.location.search).get("resume")) return;
    resumed.current = true;
    resume();
  }, [code, resume]);

  if (j === undefined) return <Page title="Job details" back large={false} tabs="photographer">{null}</Page>;
  if (!j)
    return (
      <Page title="This job is gone" back tabs="photographer">
        <p className="t-body text-stone">{t("The driver cancelled it, or another photographer has it.")}</p>
        <Link href="/photographer" className="ios-btn mt-6">
          {t("See your jobs")}
        </Link>
      </Page>
    );

  const spot = spotOf(j.spot);
  const directions = (
    <a href={mapsLink(spot.at)} target="_blank" rel="noreferrer" onClick={() => track("job_directions", { spot: spot.id })} className="btn-outline">
      {t("Directions")}
    </a>
  );
  return (
    <Page title={carName(j)} sub={and(t, j.part !== "Now" ? whenWords(t, j.day, j.part) : j.status === "done" ? dayWord(t, j.day) : t("Now"), t(spot.where))} back={!up.sending} tabs="photographer">
      {j.plate && up.sent === null && (
        <>
          <p className="t-sub mt-6 text-stone">{t("Look for this plate")}</p>
          <p className="mono-code text-[clamp(28px,8.5vw,34px)] leading-10">
            <bdi dir="ltr">{j.plate}</bdi>
          </p>
        </>
      )}
      {j.live ? (
        <>
          <Upload up={up} main add="Add photos" sentNote="The driver gets them in about a minute. Photos nobody buys are deleted after 24 hours." onDone={() => goBack(router, "/photographer")}>
            {up.items.length === 0 && directions}
          </Upload>
          {up.items.length === 0 && (
            <p className="t-foot mt-4 text-stone">
              {t(j.photos ? `You sent ${j.photos} ${j.photos === 1 ? "photo" : "photos"}. You can still add more.` : "Take the photos with your camera, then add them here. The driver gets them in about a minute.")}
            </p>
          )}
        </>
      ) : (
        <>
          <p className="t-body mt-6">{t(j.day > dubaiToday() ? "The car's plate and the button to add photos show here on the day." : "Waiting for the driver to add their plate.")}</p>
          <div className="mt-7">{directions}</div>
        </>
      )}
    </Page>
  );
}

export default function GatedJob() {
  return (
    <BetaGate role="photographer">
      <Fresh>
        <OneJobPage />
      </Fresh>
    </BetaGate>
  );
}
