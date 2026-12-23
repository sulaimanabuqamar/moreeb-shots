"use client";
// Shared by the Hotspots page and each spot's page: who covers each spot, what this driver has collected, and drive times
// from the driver once they share their location (kept for this visit only, on the phone).
import { useCallback, useEffect, useState } from "react";
import { track, uid } from "@/lib/beta";
import type { SpotId } from "@/lib/spots";

let mins: (number | null)[] | null = null;

export function useSpots() {
  const [cover, setCover] = useState<Record<string, number> | null>(null);
  const [done, setDone] = useState<SpotId[]>([]);
  const [times, setTimes] = useState<(number | null)[] | null>(null);
  const [state, setState] = useState<"" | "asking" | "off" | "far">("");

  useEffect(() => {
    if (mins) setTimes(mins);
    fetch(`/api/spots?uid=${uid()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => (setCover(j.cover ?? {}), setDone(j.collected ?? [])))
      .catch(() => setCover({}));
  }, []);

  const locate = useCallback(() => {
    setState("asking");
    track("tap", { label: "Hotspots: drive times from me", el: "button" });
    const off = () => (setState("off"), track("hotspots_location", { ok: false }));
    if (!navigator.geolocation) return off();
    navigator.geolocation.getCurrentPosition(
      async (p) => {
        const { driveMinutes } = await import("@/lib/drive");
        const m = driveMinutes(p.coords.latitude, p.coords.longitude);
        track("hotspots_location", { ok: true });
        if (m.every((x) => x === null)) return setState("far");
        mins = m;
        setTimes(m);
        setState("");
      },
      off,
      { timeout: 15000, maximumAge: 600000 },
    );
  }, []);

  return { cover, done, times, state, locate };
}
