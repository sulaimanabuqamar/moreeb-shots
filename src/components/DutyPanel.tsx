"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/lib/beta";
import { dayLabel } from "@/lib/days";
import { FieldRow, Row, Section, Switch } from "@/components/ios";
import { useT } from "@/lib/i18n";
import { DEFAULT_SPOT, spotOf } from "@/lib/spots";

export type Req = { code: string; colour: string; model: string; status?: string; created_at: string; spot?: string };
type Booked = { id: number; climbOn: string; part: string; colour: string; model: string; spot?: string };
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
export default function DutyPanel({ pid }: { pid: string }) {
  const t = useT();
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
  const recentSale = sales?.last && Date.now() - new Date(sales.last.at).getTime() < 15 * 60000 ? sales.last : null;

  return (
    <>
      <Section footer={on ? "Drivers' requests show below." : "Go on duty to see drivers' requests. Drivers see the name you give."}>
        <Row label={on ? "You are on duty" : "You are off duty"}>
          <Switch label="On duty" on={on} disabled={busy === "duty" || (!on && !name.trim())} onChange={toggle} />
        </Row>
        {!on && (
          <FieldRow label="Your name" id="duty-name" placeholder="Hamdan" autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
        )}
      </Section>
      {msg && <p className="t-foot mt-3 font-semibold text-alert">{t(msg)}</p>}

      {sales && sales.count > 0 && (
        <Section footer={`You have earned AED ${sales.earned} from ${sales.count} ${sales.count === 1 ? "photo" : "photos"}. Test payments, no money moves.`}>
          {recentSale ? (
            <Row label={<span className="font-semibold">{t(`Sold: a photo for ${recentSale.code}, AED ${recentSale.share} to you.`).replace(/MS-/g, "MS\u2011")}</span>} href="/ledger" />
          ) : (
            <Row label="Earnings" detail={`AED ${sales.earned}`} href="/ledger" />
          )}
        </Section>
      )}

      {mine.map((r, k) => (
        <Section key={r.code} prominent header={k === 0 ? "Your drivers" : undefined} footer={r.status !== "accepted" ? "Shooting." : spotOf(r.spot).id === DEFAULT_SPOT ? "Accepted. Find the car at the foot of the dune." : t("Accepted. Meet the driver {where}.", { where: t(spotOf(r.spot).where) })}>
          <Row label={<span className="font-semibold">{r.colour} {r.model}</span>} sub={<><span className="block">{t(spotOf(r.spot).name)}</span>{t("Code")} <span className="font-semibold">{r.code}</span></>} />
          {plates[r.code] && (
            <div className="border-b border-line py-3">
              <p className="t-foot text-stone">{t("Plate")}</p>
              <p className="mono-code text-[26px] leading-8 text-char">{plates[r.code]}</p>
            </div>
          )}
          <div className={`mt-4 grid gap-2.5 ${r.status === "accepted" ? "grid-cols-2" : ""}`}>
            {r.status === "accepted" && (
              <button type="button" className="btn-outline" disabled={busy === r.code} onClick={() => shoot(r.code)}>
                {t("Start shooting")}
              </button>
            )}
            <Link href={`/photographer/upload?code=${r.code}`} className="ios-btn">
              {t("Upload photos")}
            </Link>
          </div>
        </Section>
      ))}

      {booked.mine.length > 0 && (
        <Section prominent header="Your booked climbs">
          {booked.mine.map((b) => (
            <Row key={b.id} label={`${dayLabel(b.climbOn, false)}, ${b.part.toLowerCase()}`} sub={<><span className="block">{t(spotOf(b.spot).name)}</span>{b.colour} {b.model}</>} />
          ))}
        </Section>
      )}

      {on && booked.open.length > 0 && (
        <Section prominent header="Climbs booked ahead">
          {booked.open.map((b) => (
            <Row
              key={b.id}
              label={`${dayLabel(b.climbOn, false)}, ${b.part.toLowerCase()}`}
              sub={<><span className="block">{t(spotOf(b.spot).name)}</span>{b.colour} {b.model}</>}
              trailing={
                <button type="button" className="ios-btn compact shrink-0" disabled={busy === `b${b.id}`} onClick={() => acceptBooking(b.id)}>
                  {t("Accept")}
                </button>
              }
            />
          ))}
        </Section>
      )}

      {on && (
        <Section prominent header="Drivers asking now" footer={open.length === 0 ? "Nobody is asking right now. This list updates by itself." : undefined}>
          {open.length > 0 && open.map((r) => (
            <Row
              key={r.code}
              label={<span className="font-semibold">{r.colour} {r.model}</span>}
              sub={<><span className="block">{t(spotOf(r.spot).name)}</span><span className="mono-code">{r.code}</span>, {t(`asked ${ago(r.created_at)}`)}</>}
              trailing={
                <button type="button" className="ios-btn compact shrink-0" disabled={busy === r.code} onClick={() => acceptReq(r.code)}>
                  {t("Accept")}
                </button>
              }
            />
          ))}
        </Section>
      )}
    </>
  );
}
