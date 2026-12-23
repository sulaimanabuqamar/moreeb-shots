"use client";
// Photographer's Settings: the spots they work at, one tick each. They only see bookings and requests from those.
import { useEffect, useState } from "react";
import { track } from "@/lib/beta";
import { SPOTS, type SpotId } from "@/lib/spots";
import { Section } from "@/components/ios";
import { useT } from "@/lib/i18n";

export default function WorkSpots({ pid }: { pid: string }) {
  const t = useT();
  const [spots, setSpots] = useState<SpotId[] | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    fetch(`/api/spots?pid=${pid}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setSpots(j.spots ?? null))
      .catch(() => {});
  }, [pid]);

  async function toggle(id: SpotId) {
    if (!spots) return;
    const was = spots;
    const next = was.includes(id) ? was.filter((x) => x !== id) : [...was, id];
    setMsg("");
    if (!next.length) return setMsg("Keep at least one spot ticked.");
    setSpots(next);
    const r = await fetch("/api/spots", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pid, spots: next }) }).catch(() => null);
    if (!r?.ok) {
      setSpots(was);
      return setMsg("Couldn't save that. Please try again.");
    }
    track("work_spots", { pid, spots: next });
  }

  return (
    <Section prominent header="Where can you work?" footer="You only see drivers at the spots you tick.">
      {SPOTS.map((s) => (
        <label key={s.id} className="ios-row cursor-pointer">
          <input type="checkbox" className="ios-check" checked={!!spots?.includes(s.id)} disabled={!spots} onChange={() => toggle(s.id)} />
          <span className="ios-row-main">
            <span className="block">{t(s.name)}</span>
            <span className="ios-row-sub block">{t("Nearest town: {town}", { town: t(s.town) })}</span>
          </span>
        </label>
      ))}
      {msg && <p className="t-foot mt-2 text-alert">{t(msg)}</p>}
    </Section>
  );
}
