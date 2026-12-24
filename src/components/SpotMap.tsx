"use client";
// The drawn map on its own, for when the map library can't be loaded: roads and coast from OpenStreetMap data, the same named pins.
import { AT, MAP, ROADS, ROADS2, SEA, TOWNS } from "@/lib/spotsMap";
import { SPOTS, type SpotId } from "@/lib/spots";
import { useT } from "@/lib/i18n";

// Where each name sits: the three spots in Liwa are close together, so their names are spread out beside them.
const LABEL: Record<SpotId, { x: number; y: number }> = {
  fort: { x: 128, y: 178 },
  "dune-road": { x: 128, y: 212 },
  moreeb: { x: 128, y: 246 },
  tropic: { x: 238, y: 158 },
  museum: { x: 241, y: 80 },
};
const TOWN: Record<string, { dx: number; dy: number; end?: boolean }> = {
  "Abu Dhabi": { dx: -7, dy: 3.5, end: true },
  "Zayed City": { dx: -7, dy: 3.5, end: true },
  "Mezaira'a": { dx: 7, dy: -3 },
  Hameem: { dx: 7, dy: 4 },
  "Al Ruwais": { dx: 0, dy: 14 },
};

export default function SpotMap({ done, picked, onPick }: { done: SpotId[]; picked: SpotId; onPick: (id: SpotId) => void }) {
  const t = useT();
  return (
    <div className="spot-map" dir="ltr" role="group" aria-label={t("Map of the spots")}>
      <div>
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
          {SPOTS.map((s) => (
            <path key={s.id} d={`M${LABEL[s.id].x} ${LABEL[s.id].y}L${AT[s.id][0]} ${AT[s.id][1]}`} className="lead" />
          ))}
          {SPOTS.map((s) => (
            <circle key={s.id} cx={AT[s.id][0]} cy={AT[s.id][1]} r={s.id === picked ? 6.5 : 5} className={`pin ${s.id === picked ? "picked" : ""}`} />
          ))}
        </svg>
        {SPOTS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={s.id === picked}
            onClick={() => onPick(s.id)}
            className={`spot-label ${s.id === picked ? "picked" : ""}`}
            style={{ top: `${(LABEL[s.id].y / MAP.h) * 100}%`, right: `${100 - (LABEL[s.id].x / MAP.w) * 100}%` }}
          >
            <span dir="auto">
              {done.includes(s.id) && "✓ "}
              {t(s.short)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
