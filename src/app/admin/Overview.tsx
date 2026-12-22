"use client";
// Admin overview: the key numbers as a short list; every section opens on its own screen.
// Everything here comes from the one event stream (see src/lib/adminStats.ts).
import { Row, Section } from "@/components/ios";

type R = Record<string, unknown>;
const str = (v: unknown) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
const n = (v: unknown) => Number(v ?? 0);
const pct = (a: unknown, b: unknown) => (n(b) ? `${Math.round((100 * n(a)) / n(b))}%` : "");
const t = (v: unknown) => (v ? new Date(String(v)).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const day = (v: unknown) => (v ? new Date(String(v)).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "");
export function dur(s: unknown) {
  const x = n(s);
  if (!x) return "0 s";
  if (x < 60) return `${Math.round(x)} s`;
  if (x < 3600) return `${Math.floor(x / 60)} min ${Math.round(x % 60)} s`;
  return `${Math.floor(x / 3600)} h ${Math.round((x % 3600) / 60)} min`;
}

export type Col = [key: string, label: string, fmt?: (v: unknown, r: R) => React.ReactNode];

/** A table as an iOS list: the first column is the row's title, the second its value, the rest a grey line under it. */
export function ListTable({ rows, cols, pii = [], header, footer, onOpen }: { rows: R[]; cols: Col[]; pii?: string[]; header?: string; footer?: React.ReactNode; onOpen?: (r: R) => void }) {
  if (!rows.length) return <Section header={header} footer={footer ?? "Nothing yet."} />;
  const cell = (c: Col, r: R) => (c[2] ? c[2](r[c[0]], r) : str(r[c[0]]));
  const [first, second, ...rest] = cols;
  return (
    <Section header={header} footer={footer}>
      {rows.map((r, i) => (
        <Row
          key={i}
          label={<span className={pii.includes(first[0]) ? "pii" : ""}>{cell(first, r)}</span>}
          detail={second ? <span className={pii.includes(second[0]) ? "pii" : ""}>{cell(second, r)}</span> : undefined}
          sub={
            rest.length ? (
              <>
                {rest.map((c, k) => {
                  const v = cell(c, r);
                  if (v === "" || v == null) return null;
                  return (
                    <span key={c[0]} className={pii.includes(c[0]) ? "pii" : ""}>
                      {k ? ", " : ""}
                      {c[1]} {v}
                    </span>
                  );
                })}
              </>
            ) : undefined
          }
          onClick={onOpen ? () => onOpen(r) : undefined}
          chevron={!!onOpen}
        />
      ))}
    </Section>
  );
}

export function Downloads({ href }: { href: (anon: boolean) => string }) {
  return (
    <Section>
      <Row label="Download CSV" tone="tinted" href={href(false)} external />
      <Row label="Download CSV without names and emails" tone="tinted" href={href(true)} external />
    </Section>
  );
}

type Push = (title: string, node: React.ReactNode) => void;

export default function Overview({ o, csv, push, team }: { o: R; csv: (table: string, anon: boolean) => string; push: Push; team: React.ReactNode }) {
  const now = (o.now ?? {}) as R;
  const ret = (o.retention ?? {}) as R;
  const f = (o.funnel ?? {}) as R;
  const ab = (o.abandoned ?? {}) as R;
  const up = (o.uploads ?? {}) as R;
  const ov = (o.overnight ?? {}) as R;
  const pay = (o.payments ?? {}) as R;
  const loads = (o.loads ?? {}) as R;
  const ss = (o.sessionStats ?? {}) as R;
  const price = (o.price ?? {}) as R;
  const rq = (o.requests ?? {}) as R;
  const rt = (o.returning ?? {}) as R;
  const days = (o.days ?? []) as R[];
  const screens = (o.screens ?? []) as R[];
  const buttons = (o.buttons ?? []) as R[];
  const comeBack = (o.comeBack ?? []) as R[];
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
  const dl = (k: string) => <Downloads href={(anon) => csv(`overview-${k}`, anon)} />;
  const kv = (rows: [string, React.ReactNode, React.ReactNode?][], footer?: React.ReactNode, header?: string) => (
    <Section header={header} footer={footer}>
      {rows.map(([label, value, sub]) => (
        <Row key={label} label={label} detail={value} sub={sub} />
      ))}
    </Section>
  );
  const yes = comeBack.find((r) => r.answer === "yes");

  const pages: [string, React.ReactNode, () => React.ReactNode][] = [
    [
      "Started and not finished",
      "",
      () =>
        kv([
          ["Saw the sign-up and left", str(ab.signup_left)],
          ["Opened Get a code and left without a code", str(ab.get_code_left)],
          ["Chose photos and never tapped Upload", str(ab.photos_chosen_not_uploaded)],
          ["Uploads started / finished", `${str(ab.uploads_started)} / ${str(ab.uploads_finished)}`],
          ["Buy sheets opened / confirmed", `${str(ab.buy_opened)} / ${str(ab.buy_confirmed)}`],
          ["Feedback sent / skipped", `${str(ab.feedback_sent)} / ${str(ab.feedback_skipped)}`],
        ]),
    ],
    [
      "Active people per day",
      days.length ? `${str(days[0]?.active)} today` : "",
      () => (
        <>
          <ListTable header="Dubai time" rows={days} cols={[["day", "Day", (v) => day(v)], ["active", "Active"], ["visitors", "opened the app"], ["new_users", "new sign-ups"], ["sessions", "sessions"]]} />
          <ListTable header="Per week" rows={(o.weeks ?? []) as R[]} cols={[["week", "Week starting", (v) => day(v)], ["active", "Active"], ["new_users", "new sign-ups"]]} />
          {dl("days")}
        </>
      ),
    ],
    [
      "Coming back",
      pct(ret.d1_returned, ret.d1_eligible) || "",
      () => (
        <>
          {kv([
            ["Day 1 retention", pct(ret.d1_returned, ret.d1_eligible) || "none yet", `${str(ret.d1_returned)} of ${str(ret.d1_eligible)} used it again 24 h or more after signing up`],
            ["Day 7 retention", pct(ret.d7_returned, ret.d7_eligible) || "none yet", `${str(ret.d7_returned)} of ${str(ret.d7_eligible)} used it again 7 days or more after signing up`],
          ])}
          <ListTable header="Inactive for a day or more" rows={(o.inactive ?? []) as R[]} pii={["name"]} cols={[["name", "Name"], ["days_inactive", "Days since"], ["roles", "Role"], ["last_active", "last active", (v) => t(v)]]} />
          {dl("inactive")}
        </>
      ),
    ],
    [
      "Would they come back outside the festival?",
      yes ? `${str(yes.people)} yes` : "",
      () => (
        <>
          <ListTable
            footer='Feedback question: "Would you come back to Tal Moreeb outside the festival to get photos like this?" Latest answer per person.'
            rows={comeBack}
            cols={[["answer", "Answer", (v) => str(v).replace(/^./, (c) => c.toUpperCase())], ["people", "People"]]}
          />
          {kv(
            [
              ["People keeping an album", str(rt.albums)],
              ["Photos in albums / climbs in albums", `${str(rt.album_photos)} / ${str(rt.album_climbs)}`],
              ["Climbs booked ahead (on a weekend) / accepted", `${str(rt.booked)} (${str(rt.booked_weekend)}) / ${str(rt.booked_accepted)}`],
              ["Share links made / times opened", `${str(rt.share_links)} / ${str(rt.share_views)}`],
            ],
            undefined,
            "Albums, booked climbs and share links",
          )}
          {dl("comeBack")}
        </>
      ),
    ],
    [
      "Sessions",
      str(ss.sessions),
      () =>
        kv(
          [
            ["Sessions", str(ss.sessions)],
            ["Average length", dur(ss.avg_seconds)],
            ["Median length", dur(ss.median_seconds)],
            ["Time to first code or upload", dur(ss.avg_seconds_to_first_action), `average, over ${str(ss.sessions_with_action)} sessions that had one`],
          ],
          "Every session with its screen-by-screen path is under More, Sessions.",
        ),
    ],
    [
      "Photographer requests from the car",
      str(rq.requests),
      () => (
        <>
          {kv(
            [
              ["Requests", str(rq.requests)],
              ["Accepted", str(rq.accepted), rq.median_seconds_to_accept != null ? `median ${dur(rq.median_seconds_to_accept)} to accept` : undefined],
              ["Done", str(rq.done), rq.median_seconds_to_done != null ? `median ${dur(rq.median_seconds_to_done)} from asking` : undefined],
              ["Waiting now", str(rq.waiting_now), `${str(rq.waiting_over_5_min)} for more than 5 minutes`],
            ],
            "Each request with its times is in the Requests tab.",
          )}
          {dl("requests")}
        </>
      ),
    ],
    [
      "Screens",
      "",
      () => (
        <>
          <ListTable rows={screens} cols={[["screen", "Screen"], ["views", "Views"], ["users", "people"], ["avg_seconds", "average", (v) => dur(v)], ["total_seconds", "total", (v) => dur(v)]]} />
          {dl("screens")}
        </>
      ),
    ],
    [
      "Buttons and links tapped",
      "",
      () => (
        <>
          <ListTable footer="Most used first." rows={buttons} cols={[["label", "Label"], ["taps", "Taps"], ["users", "people"]]} />
          {dl("buttons")}
        </>
      ),
    ],
    [
      "Uploads",
      str(up.photos),
      () => (
        <>
          {kv([
            ["Photos uploaded", str(up.photos), `in ${str(up.batches)} uploads`],
            ["Average size sent", `${str(up.avg_kb)} KB`, `original ${str(up.avg_original_kb)} KB; ${str(up.total_mb)} MB in all`],
            ["Time per photo", `${(n(up.avg_ms) / 1000).toFixed(1)} s`, `median ${(n(up.p50_ms) / 1000).toFixed(1)} s`],
            ["Failed", str(up.failed_photos), `${str(up.upload_errors)} upload errors recorded`],
          ])}
          {dl("uploads")}
        </>
      ),
    ],
    [
      "Erase job",
      `${str(ov.photos)} photos`,
      () => (
        <>
          {kv([
            ["Photos processed", str(ov.photos), `${str(ov.runs)} runs`],
            ["Car found by plate", str(ov.by_plate)],
            ["Car found by look", str(ov.by_look)],
            ["Only one car in the photo", str(ov.only_vehicle)],
            ["Driver kept other cars", str(ov.kept_others)],
            ["Drone shots filed", str(ov.drone_filed)],
            ["Photos with cars erased", str(ov.with_cars_erased), `${str(ov.cars_erased)} cars erased`],
            ["Held back", str(ov.held), "customer's car not recognised"],
            ["No match", str(ov.no_match), "drone shots with no customer's plate"],
          ])}
          {kv(
            [
              ["Claude requests", str(ov.claude_calls), `${str(ov.input_tokens)} tokens in, ${str(ov.output_tokens)} out`],
              ["Claude response time", ov.avg_claude_ms ? `${(n(ov.avg_claude_ms) / 1000).toFixed(1)} s` : "none yet"],
              ["Claude cost", `AED ${n(ov.cost_aed).toFixed(3)}`, `AED ${n(ov.photos) ? (n(ov.cost_aed) / n(ov.photos)).toFixed(4) : "0"} per photo`],
            ],
            `At Claude Sonnet 5.5 list price, USD ${str(price.inputUsdPerMTok)} per million tokens in and USD ${str(price.outputUsdPerMTok)} out, AED ${str(price.aedPerUsd)} to the dollar. Photos with one car, or where the driver kept other cars, need no Claude request.`,
          )}
          <ListTable header="Per person" rows={(o.overnightByUser ?? []) as R[]} pii={["who"]} cols={[["who", "Driver"], ["cost_aed", "Cost (AED)", (v) => n(v).toFixed(4)], ["photos", "photos"], ["claude_calls", "Claude requests"]]} />
          {dl("overnight")}
        </>
      ),
    ],
    [
      "Demo payments",
      str(pay.confirmed),
      () => (
        <>
          {kv([
            ["Buy sheets opened", str(pay.opened)],
            ["Confirmed (demo)", str(pay.confirmed), `AED ${str(pay.demo_aed)}, demo: no money moved`],
            ["Cancelled", str(pay.cancelled)],
            ["Failed", str(pay.failed)],
          ])}
          {dl("payments")}
        </>
      ),
    ],
    [
      "Technical",
      loads.avg_load_ms ? `${(n(loads.avg_load_ms) / 1000).toFixed(1)} s load` : "",
      () => (
        <>
          {kv([["Page load", loads.avg_load_ms ? `${(n(loads.avg_load_ms) / 1000).toFixed(1)} s` : "none yet", `median ${(n(loads.p50_load_ms) / 1000).toFixed(1)} s, first byte ${str(loads.avg_ttfb_ms)} ms, ${str(loads.loads)} loads`]])}
          <ListTable header="API calls per endpoint" rows={(o.api ?? []) as R[]} cols={[["endpoint", "Endpoint"], ["calls", "Calls"], ["avg_ms", "average ms"], ["p95_ms", "95% under ms"], ["failures", "failures"], ["failure_pct", "failure rate", (v) => `${str(v)}%`]]} />
          <ListTable header="App versions" rows={(o.versions ?? []) as R[]} cols={[["version", "Version"], ["users", "People"], ["last", "last seen", (v) => t(v)]]} />
          <ListTable header="Network" footer="iPhone Safari does not report a network type." rows={(o.nets ?? []) as R[]} cols={[["network", "Type"], ["users", "People"]]} />
          <ListTable header="Errors by kind" rows={(o.errorKinds ?? []) as R[]} cols={[["kind", "Kind"], ["errors", "Errors"]]} />
        </>
      ),
    ],
  ];

  return (
    <>
      <Section footer="Online now means active in the last 75 s. Came back: signed-up people with 2 or more sessions.">
        {team}
        <Row label="Online now" detail={str(now.online_now)} />
        <Row label="Active in 24 h" detail={str(now.active_24h)} />
        <Row label="Active in 7 days" detail={str(now.active_7d)} />
        <Row label="Signed up" detail={str(now.signed_up)} />
        <Row label="Visitors" detail={str(now.visitors)} />
        <Row label="Came back" detail={str(ret.came_back)} />
      </Section>

      <Section header="Funnel" footer="Share of everyone who opened the app.">
        {steps.map(([k, label]) => (
          <Row key={k} label={label} detail={`${str(f[k])}${f.opened ? `, ${pct(f[k], f.opened)}` : ""}`} />
        ))}
      </Section>

      <Section header="Details">
        {pages.map(([title, value, render]) => (
          <Row key={title} label={title} detail={value || undefined} chevron onClick={() => push(title, render())} />
        ))}
      </Section>
      {dl("funnel")}
    </>
  );
}
