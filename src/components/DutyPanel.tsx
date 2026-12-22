"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/lib/beta";
import { dayLabel } from "@/lib/days";

export type Req = { code: string; colour: string; model: string; status?: string; created_at: string };
type Booked = { id: number; climbOn: string; part: string; colour: string; model: string };
type Sales = { count: number; earned: number; last: { code: string; share: number; at: string } | null };

const ago = (iso: string) => {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  return m < 1 ? "just now" : m === 1 ? "1 minute ago" : `${m} minutes ago`;
};
const post = (body: object) =>
  fetch("/api/request", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(
    async (r) => ({ status: r.status, ...(await r.json().catch(() => ({}))) }),
  );

// Photographers at the booth: go on duty, see drivers asking from their cars, accept one, shoot, upload.
export default function DutyPanel({ pid, onUpload }: { pid: string; onUpload: (r: Req) => void }) {
  const [name, setName] = useState("");
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState<Req[]>([]);
  const [mine, setMine] = useState<Req[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [plates, setPlates] = useState<Record<string, string>>({});
  const [sales, setSales] = useState<Sales | null>(null);
  const [booked, setBooked] = useState<{ open: Booked[]; mine: Booked[] }>({ open: [], mine: [] });
  const named = useRef(false);

  const load = useCallback(async () => {
    try {
      const j = await fetch(`/api/request?pid=${pid}`, { cache: "no-store" }).then((r) => r.json());
      if (j.duty) {
        if (!named.current) setName(String(j.duty.display_name || ""));
        named.current = true;
        setOn(!!j.duty.on_duty);
      }
      setOpen(j.open || []);
      setMine(j.mine || []);
      setSales(j.sales || null);
      setBooked(j.bookings || { open: [], mine: [] });
      setLoaded(true);
    } catch {}
  }, [pid]);

  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  // Once a driver is yours, fetch their plate once, so you can find the right car among the others at the dune.
  useEffect(() => {
    for (const r of mine) {
      if (plates[r.code]) continue;
      fetch(`/api/request?pid=${pid}&plate=${r.code}`, { cache: "no-store" })
        .then((x) => (x.ok ? x.json() : null))
        .then((j) => j?.plate && setPlates((p) => ({ ...p, [r.code]: j.plate })))
        .catch(() => {});
    }
  }, [mine, pid, plates]);

  async function toggle() {
    setMsg("");
    setBusy("duty");
    const r = await post({ action: "duty", pid, name, on: !on });
    setBusy(null);
    if (r.error) return setMsg(r.error);
    named.current = true;
    setOn(!on);
    track(on ? "duty_off" : "duty_on", { pid });
    load();
  }

  async function acceptReq(code: string) {
    setMsg("");
    setBusy(code);
    const r = await post({ action: "accept", pid, code });
    setBusy(null);
    if (r.status === 409) {
      track("request_taken", { code });
      setMsg(`Another photographer accepted ${code} first.`);
    } else if (r.error) setMsg(r.error);
    else track("request_accepted", { code });
    load();
  }

  async function acceptBooking(id: number) {
    setMsg("");
    setBusy(`b${id}`);
    const r = await post({ action: "accept-booking", pid, id });
    setBusy(null);
    if (r.status === 409) {
      track("booking_taken", { id });
      setMsg("Another photographer accepted that climb first.");
    } else if (r.error) setMsg(r.error);
    else track("booking_accepted", { id });
    load();
  }

  async function shoot(code: string) {
    setBusy(code);
    await post({ action: "shooting", pid, code });
    track("request_shooting", { code });
    setBusy(null);
    load();
  }

  if (!loaded) return null;

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between gap-4 border-y border-line py-4">
        <div className="min-w-0">
          <p className="text-[17px] font-semibold">{on ? "You are on duty" : "You are off duty"}</p>
          <p className="text-[15px] text-stone">{on ? "Drivers' requests show below." : "Go on duty to see drivers' requests."}</p>
        </div>
        <button
          role="switch"
          aria-checked={on}
          aria-label="On duty"
          disabled={busy === "duty" || (!on && !name.trim())}
          onClick={toggle}
          className={`relative h-9 w-16 shrink-0 rounded-full transition-colors duration-150 disabled:opacity-35 ${on ? "bg-char" : "bg-line"}`}
        >
          <span className={`absolute top-1 size-7 rounded-full bg-white transition-[left] duration-150 ${on ? "left-8" : "left-1"}`} />
        </button>
      </div>
      {!on && (
        <div className="mt-4">
          <label htmlFor="duty-name" className="block text-[15px] text-stone">
            Your name, as drivers will see it
          </label>
          <input id="duty-name" className="input mt-2" placeholder="Hamdan" autoComplete="given-name" value={name}
            onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      {msg && <p className="mt-3 text-[15px] font-semibold text-alert">{msg}</p>}

      {sales && sales.count > 0 && (
        <div className="mt-4 border-b border-line pb-4">
          {sales.last && Date.now() - new Date(sales.last.at).getTime() < 15 * 60000 && (
            <p className="text-[17px] font-semibold">
              Sold: a photo for <span className="wide">{sales.last.code}</span>, AED {sales.last.share} to you.
            </p>
          )}
          <p className="text-[15px] text-stone">
            You have earned AED {sales.earned} from {sales.count} {sales.count === 1 ? "photo" : "photos"}. Test payments, no money moves.
          </p>
        </div>
      )}

      {mine.length > 0 && (
        <div className="mt-6">
          <h2 className="text-[19px] font-bold">Your drivers</h2>
          {mine.map((r) => (
            <div key={r.code} className="mt-3 rounded-2xl border border-char p-4">
              <p className="text-[17px] font-semibold">
                {r.colour} {r.model}
              </p>
              {plates[r.code] && (
                <p className="mt-1 text-[15px] text-stone">
                  Plate <span className="wide font-bold text-char">{plates[r.code]}</span>
                </p>
              )}
              <p className="text-[15px] text-stone">
                Code <span className="wide font-bold text-char">{r.code}</span>.{" "}
                {r.status === "accepted" ? "Accepted. Find the car at the foot of the dune." : "Shooting."}
              </p>
              <div className="mt-3 grid gap-2">
                {r.status === "accepted" && (
                  <button className="btn" disabled={busy === r.code} onClick={() => shoot(r.code)}>
                    Start shooting
                  </button>
                )}
                <button className={r.status === "accepted" ? "btn-outline" : "btn"} onClick={() => onUpload(r)}>
                  Upload photos
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {booked.mine.length > 0 && (
        <div className="mt-6">
          <h2 className="text-[19px] font-bold">Your booked climbs</h2>
          {booked.mine.map((b) => (
            <div key={b.id} className="mt-3 border-b border-line pb-3">
              <p className="text-[17px] font-semibold">
                {dayLabel(b.climbOn, false)}, {b.part.toLowerCase()}
              </p>
              <p className="text-[15px] text-stone">
                {b.colour} {b.model}
              </p>
            </div>
          ))}
        </div>
      )}

      {on && booked.open.length > 0 && (
        <div className="mt-6">
          <h2 className="text-[19px] font-bold">Climbs booked ahead</h2>
          {booked.open.map((b) => (
            <div key={b.id} className="mt-3 flex items-center justify-between gap-4 border-b border-line pb-3">
              <div className="min-w-0">
                <p className="text-[17px] font-semibold">
                  {dayLabel(b.climbOn, false)}, {b.part.toLowerCase()}
                </p>
                <p className="text-[15px] text-stone">
                  {b.colour} {b.model}
                </p>
              </div>
              <button className="btn w-auto shrink-0 px-6" disabled={busy === `b${b.id}`} onClick={() => acceptBooking(b.id)}>
                Accept
              </button>
            </div>
          ))}
        </div>
      )}

      {on && (
        <div className="mt-6">
          <h2 className="text-[19px] font-bold">Drivers asking now</h2>
          {open.length === 0 ? (
            <p className="mt-2 text-[15px] text-stone">Nobody is asking right now. This list updates by itself.</p>
          ) : (
            open.map((r) => (
              <div key={r.code} className="mt-3 flex items-center justify-between gap-4 border-b border-line pb-3">
                <div className="min-w-0">
                  <p className="text-[17px] font-semibold">
                    {r.colour} {r.model}
                  </p>
                  <p className="text-[15px] text-stone">
                    <span className="wide font-bold text-char">{r.code}</span>, asked {ago(r.created_at)}
                  </p>
                </div>
                <button className="btn w-auto shrink-0 px-6" disabled={busy === r.code} onClick={() => acceptReq(r.code)}>
                  Accept
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </section>
  );
}
