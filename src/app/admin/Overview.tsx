"use client";
// Admin part 2: the overview. Everything here comes from the one event stream (see src/lib/adminStats.ts).

type Row = Record<string, unknown>;
const str = (v: unknown) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
const n = (v: unknown) => Number(v ?? 0);
const pct = (a: unknown, b: unknown) => (n(b) ? `${Math.round((100 * n(a)) / n(b))}%` : "");
const t = (v: unknown) =>
  v ? new Date(String(v)).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
const day = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "");
export function dur(s: unknown) {
  const x = n(s);
  if (!x) return "0 s";
  if (x < 60) return `${Math.round(x)} s`;
  if (x < 3600) return `${Math.floor(x / 60)} min ${Math.round(x % 60)} s`;
  return `${Math.floor(x / 3600)} h ${Math.round((x % 3600) / 60)} min`;
}

export function Table({ rows, cols, pii = [] }: { rows: Row[]; cols: [string, string, ((v: unknown, r: Row) => React.ReactNode)?][]; pii?: string[] }) {
  if (!rows.length) return <p className="text-stone">Nothing yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-line text-left text-stone">
            {cols.map(([, h]) => (
              <th key={h} className="py-1.5 pr-4 font-semibold whitespace-nowrap">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-b border-line align-top">
              {cols.map(([k, h, f]) => (
                <td key={h} className={`py-1.5 pr-4 ${pii.includes(k) ? "pii" : ""}`}>
                  {f ? f(r[k], r) : str(r[k])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Bar({ v, max }: { v: unknown; max: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="inline-block h-2.5 bg-char" style={{ width: `${max ? Math.max(2, (120 * n(v)) / max) : 0}px` }} />
      {str(v)}
    </span>
  );
}

function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="min-w-36">
      <p className="display text-[30px] leading-none">{value}</p>
      <p className="mt-1.5 text-stone">{label}</p>
      {note && <p className="text-[12px] text-stone">{note}</p>}
    </div>
  );
}

function Section({ title, csv, children }: { title: string; csv?: (anon: boolean) => string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between border-b border-line pb-2">
        <h2 className="text-[18px] font-bold">{title}</h2>
        {csv && (
          <a className="link text-[13px]" href={csv(false)}>
            Download CSV
          </a>
        )}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function Overview({ o, csv }: { o: Record<string, unknown>; csv: (table: string, anon: boolean) => string }) {
  const now = (o.now ?? {}) as Row;
  const ret = (o.retention ?? {}) as Row;
  const f = (o.funnel ?? {}) as Row;
  const ab = (o.abandoned ?? {}) as Row;
  const up = (o.uploads ?? {}) as Row;
  const ov = (o.overnight ?? {}) as Row;
  const pay = (o.payments ?? {}) as Row;
  const loads = (o.loads ?? {}) as Row;
  const ss = (o.sessionStats ?? {}) as Row;
  const price = (o.price ?? {}) as Row;
  const rq = (o.requests ?? {}) as Row;
  const rt = (o.returning ?? {}) as Row;
  const days = (o.days ?? []) as Row[];
  const maxDay = Math.max(1, ...days.map((d) => n(d.active)));
  const screens = (o.screens ?? []) as Row[];
  const buttons = (o.buttons ?? []) as Row[];
  const steps: [string, string][] = [
    ["opened", "Opened the app"],
    ["signed_up", "Signed up"],
    ["got_code", "Got a driver code"],
    ["photos_uploaded", "Photos uploaded to their code"],
    ["overnight_ready", "Photo processed (other cars erased)"],
    ["saw_photos", "Opened the gallery and saw photos"],
    ["bought", "Bought a photo (demo)"],
    ["downloaded_or_card", "Downloaded or made a climb card"],
  ];
  const sec = (k: string) => (anon: boolean) => csv(`overview-${k}`, anon);
  return (
    <div>
      <div className="mt-6 flex flex-wrap gap-x-12 gap-y-6">
        <Stat label="Online now" value={str(now.online_now)} note="active in the last 75 s" />
        <Stat label="Active in 24 h" value={str(now.active_24h)} />
        <Stat label="Active in 7 days" value={str(now.active_7d)} />
        <Stat label="Signed up" value={str(now.signed_up)} />
        <Stat label="Visitors" value={str(now.visitors)} note="opened any screen" />
        <Stat label="Came back" value={str(ret.came_back)} note="signed-up people with 2+ sessions" />
      </div>

      <Section title="Funnel" csv={sec("funnel")}>
        <Table
          rows={steps.map(([k, label], i) => ({ step: label, people: f[k], of_first: pct(f[k], f.opened), from_previous: i ? pct(f[k], f[steps[i - 1][0]]) : "" }))}
          cols={[["step", "Step"], ["people", "People", (v) => <Bar v={v} max={n(f.opened)} />], ["of_first", "Of everyone who opened"], ["from_previous", "From the step before"]]}
        />
        <p className="mt-4 font-semibold">Started and not finished</p>
        <Table
          rows={[
            { what: "Saw the sign-up and left", n: ab.signup_left },
            { what: "Opened Get a code and left without a code", n: ab.get_code_left },
            { what: "Chose photos and never tapped Upload", n: ab.photos_chosen_not_uploaded },
            { what: "Uploads started / finished", n: `${str(ab.uploads_started)} / ${str(ab.uploads_finished)}` },
            { what: "Buy sheets opened / confirmed", n: `${str(ab.buy_opened)} / ${str(ab.buy_confirmed)}` },
            { what: "Feedback sent / skipped", n: `${str(ab.feedback_sent)} / ${str(ab.feedback_skipped)}` },
          ]}
          cols={[["what", "What"], ["n", "People or times"]]}
        />
      </Section>

      <Section title="Active people per day (Dubai time)" csv={sec("days")}>
        <Table rows={days} cols={[["day", "Day", (v) => day(v)], ["active", "Active", (v) => <Bar v={v} max={maxDay} />], ["visitors", "Opened the app"], ["new_users", "New sign-ups"], ["sessions", "Sessions"]]} />
        <p className="mt-4 font-semibold">Per week</p>
        <Table rows={(o.weeks ?? []) as Row[]} cols={[["week", "Week starting", (v) => day(v)], ["active", "Active"], ["new_users", "New sign-ups"]]} />
      </Section>

      <Section title="Coming back" csv={sec("inactive")}>
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <Stat label="Day 1 retention" value={pct(ret.d1_returned, ret.d1_eligible) || "none yet"} note={`${str(ret.d1_returned)} of ${str(ret.d1_eligible)} used it again 24 h or more after signing up`} />
          <Stat label="Day 7 retention" value={pct(ret.d7_returned, ret.d7_eligible) || "none yet"} note={`${str(ret.d7_returned)} of ${str(ret.d7_eligible)} used it again 7 days or more after signing up`} />
        </div>
        <p className="mt-4 font-semibold">Inactive for a day or more</p>
        <Table rows={(o.inactive ?? []) as Row[]} pii={["name"]} cols={[["name", "Name"], ["roles", "Role"], ["last_active", "Last active", (v) => t(v)], ["days_inactive", "Days since"]]} />
      </Section>

      <Section title="Would they come back outside the festival?" csv={sec("comeBack")}>
        <p className="mb-2 text-stone">Feedback question: &quot;Would you come back to Tal Moreeb outside the festival to get photos like this?&quot; Latest answer per person.</p>
        <Table rows={(o.comeBack ?? []) as Row[]} cols={[["answer", "Answer", (v) => str(v).replace(/^./, (c) => c.toUpperCase())], ["people", "People"]]} />
        <p className="mt-4 font-semibold">Albums, booked climbs and share links</p>
        <Table
          rows={[
            { what: "People keeping an album", n: rt.albums },
            { what: "Photos in albums / climbs in albums", n: `${str(rt.album_photos)} / ${str(rt.album_climbs)}` },
            { what: "Climbs booked ahead (on a weekend) / accepted by a photographer", n: `${str(rt.booked)} (${str(rt.booked_weekend)}) / ${str(rt.booked_accepted)}` },
            { what: "Share links made / times opened", n: `${str(rt.share_links)} / ${str(rt.share_views)}` },
          ]}
          cols={[["what", "What"], ["n", "Count"]]}
        />
      </Section>

      <Section title="Sessions">
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <Stat label="Sessions" value={str(ss.sessions)} />
          <Stat label="Average length" value={dur(ss.avg_seconds)} />
          <Stat label="Median length" value={dur(ss.median_seconds)} />
          <Stat label="Time to first code or upload" value={dur(ss.avg_seconds_to_first_action)} note={`average, over ${str(ss.sessions_with_action)} sessions that had one`} />
        </div>
        <p className="mt-3 text-stone">Every session with its screen-by-screen path is in the Sessions tab.</p>
      </Section>

      <Section title="Photographer requests from the car" csv={sec("requests")}>
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <Stat label="Requests" value={str(rq.requests)} />
          <Stat label="Accepted" value={str(rq.accepted)} note={rq.median_seconds_to_accept != null ? `median ${dur(rq.median_seconds_to_accept)} to accept` : undefined} />
          <Stat label="Done" value={str(rq.done)} note={rq.median_seconds_to_done != null ? `median ${dur(rq.median_seconds_to_done)} from asking` : undefined} />
          <Stat label="Waiting now" value={str(rq.waiting_now)} note={`${str(rq.waiting_over_5_min)} for more than 5 minutes`} />
        </div>
        <p className="mt-3 text-stone">Each request with its times is in the Requests tab.</p>
      </Section>

      <Section title="Screens" csv={sec("screens")}>
        <Table rows={screens} cols={[["screen", "Screen"], ["views", "Views", (v) => <Bar v={v} max={n(screens[0]?.views)} />], ["users", "People"], ["avg_seconds", "Average time", (v) => dur(v)], ["total_seconds", "Total time", (v) => dur(v)]]} />
      </Section>

      <Section title="Buttons and links tapped (most used first)" csv={sec("buttons")}>
        <Table rows={buttons} cols={[["label", "Label"], ["taps", "Taps", (v) => <Bar v={v} max={n(buttons[0]?.taps)} />], ["users", "People"]]} />
      </Section>

      <Section title="Uploads" csv={sec("uploads")}>
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <Stat label="Photos uploaded" value={str(up.photos)} note={`in ${str(up.batches)} uploads`} />
          <Stat label="Average size sent" value={`${str(up.avg_kb)} KB`} note={`original ${str(up.avg_original_kb)} KB; ${str(up.total_mb)} MB in all`} />
          <Stat label="Time per photo" value={`${(n(up.avg_ms) / 1000).toFixed(1)} s`} note={`median ${(n(up.p50_ms) / 1000).toFixed(1)} s`} />
          <Stat label="Failed" value={str(up.failed_photos)} note={`${str(up.upload_errors)} upload errors recorded`} />
        </div>
      </Section>

      <Section title="Erase job" csv={sec("overnight")}>
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <Stat label="Photos processed" value={str(ov.photos)} note={`${str(ov.runs)} runs`} />
          <Stat label="Car found by plate" value={str(ov.by_plate)} />
          <Stat label="Car found by look" value={str(ov.by_look)} />
          <Stat label="Only one car in the photo" value={str(ov.only_vehicle)} />
          <Stat label="Driver kept other cars" value={str(ov.kept_others)} />
          <Stat label="Drone shots filed" value={str(ov.drone_filed)} />
          <Stat label="Photos with cars erased" value={str(ov.with_cars_erased)} note={`${str(ov.cars_erased)} cars erased`} />
          <Stat label="Held back" value={str(ov.held)} note="customer's car not recognised" />
          <Stat label="No match" value={str(ov.no_match)} note="drone shots with no customer's plate" />
        </div>
        <div className="mt-6 flex flex-wrap gap-x-12 gap-y-4">
          <Stat label="Claude requests" value={str(ov.claude_calls)} note={`${str(ov.input_tokens)} tokens in, ${str(ov.output_tokens)} out`} />
          <Stat label="Claude response time" value={ov.avg_claude_ms ? `${(n(ov.avg_claude_ms) / 1000).toFixed(1)} s` : "none yet"} />
          <Stat label="Claude cost" value={`AED ${n(ov.cost_aed).toFixed(3)}`} note={`AED ${n(ov.photos) ? (n(ov.cost_aed) / n(ov.photos)).toFixed(4) : "0"} per photo`} />
        </div>
        <p className="mt-2 text-[12px] text-stone">
          At Claude Sonnet 5.5 list price, USD {str(price.inputUsdPerMTok)} per million tokens in and USD {str(price.outputUsdPerMTok)} out, AED {str(price.aedPerUsd)} to the dollar.
          Photos with one car, or where the driver kept other cars, need no Claude request.
        </p>
        <p className="mt-4 font-semibold">Per person</p>
        <Table rows={(o.overnightByUser ?? []) as Row[]} pii={["who"]} cols={[["who", "Driver"], ["photos", "Photos"], ["claude_calls", "Claude requests"], ["cost_aed", "Cost (AED)", (v) => n(v).toFixed(4)]]} />
      </Section>

      <Section title="Demo payments" csv={sec("payments")}>
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <Stat label="Buy sheets opened" value={str(pay.opened)} />
          <Stat label="Confirmed (demo)" value={str(pay.confirmed)} note={`AED ${str(pay.demo_aed)}, demo: no money moved`} />
          <Stat label="Cancelled" value={str(pay.cancelled)} />
          <Stat label="Failed" value={str(pay.failed)} />
        </div>
      </Section>

      <Section title="Technical">
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <Stat label="Page load" value={loads.avg_load_ms ? `${(n(loads.avg_load_ms) / 1000).toFixed(1)} s` : "none yet"} note={`median ${(n(loads.p50_load_ms) / 1000).toFixed(1)} s, first byte ${str(loads.avg_ttfb_ms)} ms, ${str(loads.loads)} loads`} />
        </div>
        <p className="mt-4 font-semibold">API calls per endpoint</p>
        <Table rows={(o.api ?? []) as Row[]} cols={[["endpoint", "Endpoint"], ["calls", "Calls"], ["avg_ms", "Average ms"], ["p95_ms", "95% under ms"], ["failures", "Failures"], ["failure_pct", "Failure rate", (v) => `${str(v)}%`]]} />
        <div className="mt-4 grid gap-6 md:grid-cols-3">
          <div>
            <p className="font-semibold">App versions</p>
            <Table rows={(o.versions ?? []) as Row[]} cols={[["version", "Version"], ["users", "People"], ["last", "Last seen", (v) => t(v)]]} />
          </div>
          <div>
            <p className="font-semibold">Network</p>
            <Table rows={(o.nets ?? []) as Row[]} cols={[["network", "Type"], ["users", "People"]]} />
            <p className="mt-1 text-[12px] text-stone">iPhone Safari does not report a network type.</p>
          </div>
          <div>
            <p className="font-semibold">Errors by kind</p>
            <Table rows={(o.errorKinds ?? []) as Row[]} cols={[["kind", "Kind"], ["errors", "Errors"]]} />
          </div>
        </div>
      </Section>
    </div>
  );
}
