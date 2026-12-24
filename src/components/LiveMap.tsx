"use client";
// The driver's map: OpenStreetMap tiles with one named pin for each spot. One finger moves it, two zoom it, a tap picks the nearest
// spot. Under the tiles lies the app's own drawn map (coast, roads, towns), so with no signal the pins are still on a map.
// Drawn with the Leaflet library (BSD-2), loaded by SpotsMap.
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import * as L from "leaflet";
import { SPOTS, type SpotId } from "@/lib/spots";
import { MAP, ROADS, ROADS2, SEA, TOWNS } from "@/lib/spotsMap";
import { spread } from "@/lib/spread";

// The corners of the drawn map (scripts/make-spots-data.py).
const DRAWN: L.LatLngBoundsExpression = [[22.8, 52.4632], [24.66, 55.1768]];
// Names stand on the side with room: the spots in Liwa to the right of their pins, the other two to the left.
const LEFT: SpotId[] = ["tropic", "museum"];
const GAP = 38; // from one name to the next, so each is easy to hit
const REACH = 46; // how far from a pin a tap still counts
const PIN = `<svg class="line" aria-hidden="true"><line x1="0" y1="0" x2="0" y2="0"/></svg>
<span class="dot" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24"><path d="M5 12.5L9.5 17 19 7.5" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
<button type="button" class="name"><span dir="auto"></span></button>`;

// Where the driver left the map, so it is still there when they come back from a spot's page.
let left: { at: L.LatLng; zoom: number } | null = null;

export type MapProps = { picked: SpotId; done: SpotId[]; name: (id: SpotId) => string; town: (name: string) => string; label: string; onPick: (id: SpotId) => void };

export default function LiveMap({ picked, done, name, town, label, onPick }: MapProps) {
  const box = useRef<HTMLDivElement>(null);
  const pins = useRef<Partial<Record<SpotId, HTMLElement>>>({});
  const pick = useRef(onPick);
  useEffect(() => {
    pick.current = onPick;
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const map = L.map(el, { zoomControl: false, attributionControl: false, zoomSnap: 0, minZoom: 6.5, maxZoom: 16, maxBounds: [[20.5, 49.5], [27.5, 58.5]], maxBoundsViscosity: 0.7 });
    // The opening view: all five spots, with room for the names below the three in Liwa and for the status bar above.
    const all = () => map.fitBounds(L.latLngBounds(SPOTS.map((s) => s.at)), { paddingTopLeft: [28, 56], paddingBottomRight: [28, 66], animate: false });
    if (left) map.setView(left.at, left.zoom, { animate: false });
    else all();

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${MAP.w} ${MAP.h}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("class", "drawn-map");
    svg.innerHTML =
      `<path d="${SEA}" class="sea" fill-rule="evenodd"/><path d="${ROADS2}" class="road small"/><path d="${ROADS}" class="road"/>` +
      Object.values(TOWNS).map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9" class="town"/><text x="${x}" y="${y - 2.4}" text-anchor="middle" class="town"></text>`).join("");
    svg.querySelectorAll("text").forEach((e, i) => (e.textContent = town(Object.keys(TOWNS)[i])));
    map.createPane("drawn").style.zIndex = "100"; // the tiles are at 200
    L.svgOverlay(svg, DRAWN, { pane: "drawn" }).addTo(map);
    const tiles = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 16, className: "map-tiles" }).addTo(map);
    const again = () => tiles.redraw();
    window.addEventListener("online", again);

    for (const s of SPOTS) {
      const pin = document.createElement("div");
      pin.className = `spot-pin ${LEFT.includes(s.id) ? "left" : "right"}`;
      pin.innerHTML = PIN;
      L.DomEvent.on(pin.querySelector("button")!, "click", (e) => (L.DomEvent.stop(e), pick.current(s.id)));
      L.marker(s.at, { icon: L.divIcon({ html: pin, className: "", iconSize: [0, 0] }), interactive: false, keyboard: false }).addTo(map);
      pins.current[s.id] = pin;
    }

    // Names never overlap: worked out again whenever the zoom changes.
    const layout = () => {
      const at = SPOTS.map((s) => map.latLngToContainerPoint(s.at).y);
      spread(at, GAP).forEach((y, i) => {
        const pin = pins.current[SPOTS[i].id], line = pin?.querySelector("line");
        if (!pin || !line) return;
        pin.style.setProperty("--dy", `${(y - at[i]).toFixed(1)}px`);
        line.setAttribute("x2", LEFT.includes(SPOTS[i].id) ? "-18" : "18");
        line.setAttribute("y2", (y - at[i]).toFixed(1));
      });
    };
    map.on("zoom", layout);
    layout();

    map.on("click", (e) => {
      const p = map.latLngToContainerPoint(e.latlng);
      const [near] = SPOTS.map((s) => ({ id: s.id, d: map.latLngToContainerPoint(s.at).distanceTo(p) })).sort((a, b) => a.d - b.d);
      if (near.d <= REACH) pick.current(near.id);
    });

    // The final size can come a moment late on a phone (its bars slide away): the opening view follows until the driver moves the map.
    let touched = !!left;
    const touch = () => (touched = true);
    el.addEventListener("pointerdown", touch);
    el.addEventListener("wheel", touch, { passive: true });
    map.on("moveend zoomend", () => touched && (left = { at: map.getCenter(), zoom: map.getZoom() }));
    const size = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      if (!touched) all();
      layout();
    });
    size.observe(el);
    return () => {
      size.disconnect();
      window.removeEventListener("online", again);
      pins.current = {};
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The picked spot, the ticks and the names change without touching the map.
  useEffect(() => {
    for (const s of SPOTS) {
      const pin = pins.current[s.id], b = pin?.querySelector("button");
      if (!pin || !b) continue;
      pin.classList.toggle("picked", s.id === picked);
      pin.classList.toggle("done", done.includes(s.id));
      pin.parentElement!.style.zIndex = s.id === picked ? "1000" : "";
      b.querySelector("span")!.textContent = name(s.id);
      b.setAttribute("aria-pressed", String(s.id === picked));
    }
  }, [picked, done, name]);

  return <div ref={box} role="group" aria-label={label} dir="ltr" className="live-map" />;
}
