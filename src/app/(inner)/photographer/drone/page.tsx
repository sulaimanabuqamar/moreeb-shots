"use client";
import BetaGate from "@/components/BetaGate";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Fresh, Page } from "@/components/ios";
import Upload from "@/components/Upload";
import { track } from "@/lib/beta";
import { useT } from "@/lib/i18n";
import { goBack } from "@/lib/nav";
import { photographerId } from "@/lib/phone";
import { useUpload, type For } from "@/lib/useUpload";

const DRONE: For = { drone: true };

// Photos of many cars at once: the erase job reads the plates and files each photo under the right driver.
function Drone() {
  const t = useT();
  const router = useRouter();
  const [pid, setPid] = useState("");
  const up = useUpload(pid, DRONE);
  const resumed = useRef(false);
  const { resume } = up;
  useEffect(() => {
    track("drone_mode");
    photographerId().then(setPid);
  }, []);
  useEffect(() => {
    if (!pid || resumed.current || !new URLSearchParams(window.location.search).get("resume")) return;
    resumed.current = true;
    resume();
  }, [pid, resume]);

  return (
    <Page title="Drone photos" back={!up.sending} tabs="photographer">
      {up.sent === null && <p className="t-body text-stone">{t("For photos of many cars at once. Each one goes to the driver whose plate is in it. The rest are deleted.")}</p>}
      <Upload up={up} main add="Choose photos" sentNote="Usually in a few minutes, each photo goes to the driver whose plate is in it. The rest are deleted." onDone={() => goBack(router, "/photographer")} />
    </Page>
  );
}

export default function GatedDrone() {
  return (
    <BetaGate role="photographer">
      <Fresh>
        <Drone />
      </Fresh>
    </BetaGate>
  );
}
