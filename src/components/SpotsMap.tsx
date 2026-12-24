"use client";
// The map on the driver's first screen. The live map loads by itself; if it can't (no connection), the drawn map takes its place.
import { useCallback, useEffect, useState, type ComponentType } from "react";
import type { MapProps } from "@/components/LiveMap";
import SpotMap from "@/components/SpotMap";
import { spotOf, type SpotId } from "@/lib/spots";
import { useT } from "@/lib/i18n";

export default function SpotsMap({ picked, done, onPick }: { picked: SpotId; done: SpotId[]; onPick: (id: SpotId) => void }) {
  const t = useT();
  const [Live, setLive] = useState<ComponentType<MapProps> | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let here = true;
    import("@/components/LiveMap").then((m) => here && setLive(() => m.default)).catch(() => here && setFailed(true));
    return () => {
      here = false;
    };
  }, []);
  const name = useCallback((id: SpotId) => t(spotOf(id).short), [t]);
  if (Live) return <Live picked={picked} done={done} name={name} town={t} label={t("Map of the spots")} onPick={onPick} />;
  return failed ? <SpotMap picked={picked} done={done} onPick={onPick} /> : null;
}
