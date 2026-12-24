"use client";
// On an accepted job: where the driver's car is right now, while they share their live location, and how far that is from here.
// The photographer's own place is worked out on their phone and never sent. One finger scrolls the page, two fingers zoom the map.
import { useCallback, useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import * as L from "leaflet";
import { track } from "@/lib/beta";
import { useT } from "@/lib/i18n";
import type { Where } from "@/lib/live";
import { clockText } from "@/lib/when";
import { fromYou } from "@/lib/where";

type At = { lat: number; lon: number };
const pin = (cls: string) => {
  const e = document.createElement("div");
  e.className = `spot-pin right ${cls}`;
  e.innerHTML = `<span class="dot" aria-hidden="true"></span><span class="name"><span dir="auto"></span></span>`;
  return e;
};

export default function CarMap({ where, car }: { where: Where; car: string }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ map: L.Map; car: L.Marker; you: L.Marker; near: L.Circle; carPin: HTMLElement; youPin: HTMLElement } | null>(null);
  const held = useRef(false); // the photographer zoomed: the map stays as they left it
  const [you, setYou] = useState<At | null>(null);
  const [asking, setAsking] = useState(false);
  const [off, setOff] = useState(false);
  const [, tick] = useState(0);

  // Where this phone is: asked for with a tap the first time, by itself once it is allowed.
  const watch = useRef<number | null>(null);
  const look = useCallback(() => {
    if (watch.current !== null || !navigator.geolocation) return;
    watch.current = navigator.geolocation.watchPosition(
      (p) => (setAsking(false), setYou({ lat: p.coords.latitude, lon: p.coords.longitude })),
      () => (setAsking(false), setOff(true)),
      { enableHighAccuracy: true, timeout: 20000 }, // no maximumAge: after a saved position Safari sends no new ones
    );
  }, []);
  useEffect(() => {
    navigator.permissions?.query({ name: "geolocation" }).then((s) => s.state === "granted" && look()).catch(() => {});
    const id = setInterval(() => tick((n) => n + 1), 5000);
    return () => {
      clearInterval(id);
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
      watch.current = null;
    };
  }, [look]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const m = L.map(el, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, zoomSnap: 0, minZoom: 6, maxZoom: 18, center: [where.lat, where.lon], zoom: 15 });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, className: "map-tiles" }).addTo(m);
    const carPin = pin("picked"), youPin = pin("you");
    const icon = (html: HTMLElement) => L.divIcon({ html, className: "", iconSize: [0, 0] });
    const near = L.circle([where.lat, where.lon], { radius: 0, className: "near", interactive: false }).addTo(m);
    map.current = {
      map: m, near, carPin, youPin,
      you: L.marker([where.lat, where.lon], { icon: icon(youPin), interactive: false, keyboard: false }),
      car: L.marker([where.lat, where.lon], { icon: icon(carPin), interactive: false, keyboard: false, zIndexOffset: 1000 }).addTo(m),
    };
    const touch = (e: TouchEvent) => e.touches.length > 1 && (held.current = true);
    el.addEventListener("touchstart", touch, { passive: true });
    const size = new ResizeObserver(() => m.invalidateSize({ animate: false }));
    size.observe(el);
    return () => {
      size.disconnect();
      map.current = null;
      m.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The car (and this phone) move on the map without rebuilding it.
  const { lat, lon, acc } = where;
  useEffect(() => {
    const k = map.current;
    if (!k) return;
    k.car.setLatLng([lat, lon]);
    k.near.setLatLng([lat, lon]).setRadius(acc && acc > 25 ? acc : 0);
    k.carPin.querySelector(".name span")!.textContent = car;
    k.youPin.querySelector(".name span")!.textContent = t("You");
    if (you) k.you.setLatLng([you.lat, you.lon]).addTo(k.map);
    if (held.current) return;
    // Both on the map, with room for their names, which stand to the right.
    if (you) k.map.fitBounds([[lat, lon], [you.lat, you.lon]], { paddingTopLeft: [34, 34], paddingBottomRight: [150, 40], maxZoom: 16, animate: false });
    else k.map.setView([lat, lon], 15, { animate: false });
  }, [lat, lon, acc, you, car, t]);

  const old = Date.now() - Date.parse(where.at), min = Math.floor(old / 60000);
  return (
    <div className="car-map mt-5">
      <div className="frame">
        <div ref={box} role="img" aria-label={t("Map of where the car is")} dir="ltr" className="live-map" />
        <a className="map-credit" dir="ltr" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          © OpenStreetMap
        </a>
      </div>
      {you && <p className="t-headline mt-3">{fromYou(t, you, where)}</p>}
      <p className={`t-foot text-stone ${you ? "" : "mt-2.5"}`}>
        {old < 60000 ? t("Live until {time}.", { time: t(clockText(where.until)) }) : t(`Last seen here ${min} min ago. The driver's phone may be locked or have no signal.`)}
      </p>
      {!you && !off && (
        <button type="button" className="ios-plain small" disabled={asking} onClick={() => (setAsking(true), track("tap", { label: "Show how far it is", el: "button" }), look())}>
          {t(asking ? "Finding you" : "Show how far it is")}
        </button>
      )}
      {off && !you && <p className="t-foot text-stone">{t("Your location is off, so we can't show how far it is.")}</p>}
    </div>
  );
}
