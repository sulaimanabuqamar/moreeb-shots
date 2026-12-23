"use client";
// The small map on Hotspots: roads and coast drawn from OpenStreetMap data, with a named pin for each spot.
import Link from "next/link";
import { AT, MAP, ROADS, ROADS2, SEA, TOWNS } from "@/lib/spotsMap";
import { SPOTS, type SpotId } from "@/lib/spots";
import { useT } from "@/lib/i18n";

// Where each name sits: the three spots in Liwa are close together, so their names are spread out beside them.
const LABEL: Record<SpotId, { side: "left" | "right"; x: number; y: number }> = {
  fort: { side: "left", x: 128, y: 192 },
  "dune-road": { side: "left", x: 128, y: 219 },
  moreeb: { side: "left", x: 128, y: 246 },
  tropic: { side: "left", x: 238, y: 168 },
  museum: { side: "left", x: 241, y: 86 },
};
const TOWN: Record<string, { dx: number; dy: number; end?: boolean }> = {
  "Abu Dhabi": { dx: -7, dy: 3.5, end: true },
  "Zayed City": { dx: -7, dy: 3.5, end: true },
  "Mezaira'a": { dx: 7, dy: -3 },
  Hameem: { dx: 7, dy: 4 },
  "Al Ruwais": { dx: 0, dy: 14 },
};

export default function SpotMap({ done }: { done: SpotId[] }) {
  const t = useT();
  return (
    <div className="spot-map" dir="ltr" role="group" aria-label={t("Map of the spots")}>
      <svg viewBox={`0 0 ${MAP.w} ${MAP.h}`} aria-hidden="true">
        <path d={SEA} className="sea" fillRule="evenodd" />
        <path d={ROADS2} className="road" strokeWidth="1.3" />
        <path d={ROADS} className="road" strokeWidth="2" />
        {Object.entries(TOWNS).map(([n, [x, y]]) => (
          <g key={n}>
            <circle cx={x} cy={y} r="1.8" className="town" />
            <text x={x + TOWN[n].dx} y={y + TOWN[n].dy} textAnchor={TOWN[n].end ? "end" : "start"} className="town">
              {t(n)}
            </text>
          </g>
        ))}
        {SPOTS.map((s) => {
          const [x, y] = AT[s.id], l = LABEL[s.id];
          return <path key={s.id} d={`M${l.x} ${l.y}L${x} ${y}`} className="lead" />;
        })}
        {SPOTS.map((s) => (
          <circle key={s.id} cx={AT[s.id][0]} cy={AT[s.id][1]} r="5" className={`pin ${done.includes(s.id) ? "done" : ""}`} />
        ))}
        <text x={MAP.w - 5} y={MAP.h - 5} textAnchor="end" className="town credit">
          © OpenStreetMap
        </text>
      </svg>
      {SPOTS.map((s) => {
        const l = LABEL[s.id];
        return (
          <Link
            key={s.id}
            href={`/hotspots/${s.id}`}
            className="spot-label"
            style={{ top: `${(l.y / MAP.h) * 100}%`, ...(l.side === "left" ? { right: `${100 - (l.x / MAP.w) * 100}%` } : { left: `${(l.x / MAP.w) * 100}%` }) }}
          >
            <span dir="auto">{t(s.short)}</span>
          </Link>
        );
      })}
    </div>
  );
}
