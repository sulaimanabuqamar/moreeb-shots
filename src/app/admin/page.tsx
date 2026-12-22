"use client";
import { useCallback, useEffect, useState } from "react";
import Overview, { Downloads, ListTable } from "./Overview";
import { Alert, FieldRow, Icons, Page, Row, Section, Switch, TabButtons } from "@/components/ios";

// Beta-test admin. Behind ADMIN_PASSWORD. Never shows plates or photos. Names and emails carry the class "pii".
type Rw = Record<string, unknown>;
type View = "overview" | "users" | "sessions" | "requests" | "errors" | "feedback" | "consent";
type Tab = "overview" | "users" | "requests" | "feedback" | "more";
type UserData = { user: Rw | null; items: Rw[]; use?: { screens: Rw[]; buttons: Rw[] }; sessions?: Rw[] };

const REGION: Record<string, string> = { AZ: "Abu Dhabi", DU: "Dubai", SH: "Sharjah", AJ: "Ajman", UQ: "Umm Al Quwain", RK: "Ras Al Khaimah", FU: "Fujairah" };
let countryNames: Intl.DisplayNames | null = null;
function place(c: unknown, r: unknown) {
  if (!c) return "";
  try {
    countryNames ??= new Intl.DisplayNames(["en"], { type: "region" });
  } catch {}
  const cn = countryNames?.of(String(c)) ?? String(c);
  const rn = c === "AE" ? REGION[String(r)] ?? r : r;
  return rn ? `${cn}, ${rn}` : cn;
}
const t = (v: unknown) => (v ? new Date(String(v)).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "");
function dur(s: number) {
  if (!s) return "0 s";
  if (s < 60) return `${Math.round(s)} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
  return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`;
}
const str = (v: unknown) => (v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));

export default function Admin() {
  const [auth, setAuth] = useState<"unknown" | "in" | "out">("unknown");
  const [pw, setPw] = useState("");
  const [pwError, setPwError] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [list, setList] = useState<View | null>(null); // a list opened from More
  const [internal, setInternal] = useState(false);
  const [rows, setRows] = useState<Rw[] | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [ov, setOv] = useState<Rw | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [stack, setStack] = useState<{ title: string; node: React.ReactNode }[]>([]);
  const [locking, setLocking] = useState(false);

  const view: View = tab === "more" ? list ?? "overview" : tab;
  const load = useCallback(async () => {
    if (tab === "more" && !list && !userId) return;
    const q = new URLSearchParams({ view: userId ? "user" : view, internal: internal ? "1" : "0" });
    if (userId) q.set("id", userId);
    const r = await fetch(`/api/admin/data?${q}`, { cache: "no-store" });
    if (r.status === 401) return setAuth("out");
    setAuth("in");
    const j = await r.json();
    if (userId) setUser(j);
    else if (view === "overview") setOv(j);
    else setRows(j.rows);
  }, [view, internal, userId, tab, list]);

  useEffect(() => {
    load();
  }, [load]);
  // Check the password cookie once, even when the first tab doesn't load anything.
  useEffect(() => {
    fetch("/api/admin/data?view=overview&internal=0", { cache: "no-store" }).then((r) => setAuth(r.status === 401 ? "out" : "in"));
  }, []);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setPwError("");
    const r = await fetch("/api/admin/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password: pw }) });
    setPw("");
    if (!r.ok) return setPwError("Wrong password.");
    load();
  }

  if (auth === "unknown") return null;
  if (auth === "out")
    return (
      <Page title="Admin">
        <form onSubmit={login}>
          <Section footer={pwError ? <span className="text-alert">{pwError}</span> : "Moreeb Shots beta. Names and emails stay on this screen."}>
            <FieldRow label="Password" id="pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </Section>
          <button className="ios-btn mt-8" disabled={!pw}>
            Open
          </button>
        </form>
      </Page>
    );

  const csv = (table: string, anon: boolean, id?: string) =>
    `/api/admin/csv?${new URLSearchParams({ table, anon: anon ? "1" : "0", internal: internal ? "1" : "0", ...(id ? { id } : {}) })}`;
  const push = (title: string, node: React.ReactNode) => (setStack((s) => [...s, { title, node }]), window.scrollTo(0, 0));
  const pop = () => setStack((s) => s.slice(0, -1));
  const openRecord = (title: string, fields: [string, React.ReactNode, boolean?][], extra?: React.ReactNode) =>
    push(
      title,
      <>
        <Section>
          {fields
            .filter(([, v]) => v !== "" && v != null)
            .map(([label, v, pii]) => (
              <Row key={label} label={label} sub={<span className={`text-char ${pii ? "pii" : ""}`}>{v}</span>} />
            ))}
        </Section>
        {extra}
      </>,
    );
  const team = (
    <Row label="Show team devices">
      <Switch label="Show team devices" on={internal} onChange={(v) => (setRows(null), setInternal(v))} />
    </Row>
  );
  const changeTab = (v: Tab) => (setStack([]), setUserId(null), setUser(null), setRows(null), setList(null), setTab(v), window.scrollTo(0, 0));

  const TABS: [Tab, string, React.ReactNode][] = [
    ["overview", "Overview", Icons.chart],
    ["users", "Users", Icons.people],
    ["requests", "Requests", Icons.car],
    ["feedback", "Feedback", Icons.bubble],
    ["more", "More", Icons.more],
  ];
  const bar = <TabButtons tabs={TABS} value={tab} onChange={changeTab} />;
  const top = stack[stack.length - 1];

  // A screen pushed on top: a section of the overview, or one record.
  if (top)
    return (
      <>
        <Page title={top.title} onBack={pop} backLabel={stack.length > 1 ? stack[stack.length - 2].title : TABS.find((x) => x[0] === tab)?.[1]}>
          <div className="push-in pb-24">{top.node}</div>
        </Page>
        {bar}
      </>
    );

  if (userId)
    return (
      <>
        <Page title={user?.user ? str(user.user.name) : "Person"} onBack={() => (setUserId(null), setUser(null))} backLabel="Users">
          <div className="pb-24">
            <Timeline data={user} downloads={<Downloads href={(anon) => csv("timeline", anon, userId)} />} />
          </div>
        </Page>
        {bar}
      </>
    );

  const titles: Record<Tab, string> = { overview: "Overview", users: "Users", requests: "Requests", feedback: "Feedback", more: "More" };
  const listTitles: Partial<Record<View, string>> = { sessions: "Sessions", errors: "Errors", consent: "Consent" };
  const title = tab === "more" && list ? listTitles[list] ?? "More" : titles[tab];
  const count = rows ? `${rows.length} ${view === "users" ? "people signed up" : view}` : "Loading";

  return (
    <>
      <Page title={title} onBack={tab === "more" && list ? () => (setList(null), setRows(null)) : undefined} backLabel="More">
        <div className="pb-24">
          {view === "overview" && tab === "overview" &&
            (ov ? <Overview o={ov} csv={(table, anon) => csv(table, anon)} push={push} team={team} /> : <p className="t-foot mt-4 px-4 text-stone">Loading</p>)}

          {tab === "more" && !list && (
            <>
              <Section>
                <Row label="Sessions" chevron onClick={() => (setRows(null), setList("sessions"))} />
                <Row label="Errors" chevron onClick={() => (setRows(null), setList("errors"))} />
                <Row label="Consent" chevron onClick={() => (setRows(null), setList("consent"))} />
              </Section>
              <Section>
                {team}
                <Row label="Refresh" tone="tinted" onClick={() => load()} />
                <Row label="Lock" tone="destructive" onClick={() => setLocking(true)} />
              </Section>
            </>
          )}

          {view !== "overview" && (
            <>
              {view === "users" && rows && (
                <ListTable
                  header={count}
                  rows={rows}
                  pii={["name"]}
                  cols={[
                    ["name", "Name", (v, r) => `${str(v)}${r.internal ? " (team)" : ""}`],
                    ["last_active", "Last active", (v) => t(v)],
                    ["roles", "Role"],
                    ["sessions", "sessions"],
                    ["errors", "errors"],
                  ]}
                  onOpen={(r) => setUserId(str(r.id))}
                />
              )}
              {view === "errors" && rows && (
                <ListTable
                  header={count}
                  rows={rows}
                  cols={[["message", "Message", (v) => <span className="text-alert">{str(v)}</span>], ["at", "When", (v) => t(v)], ["kind", "Kind"], ["screen", "on"]]}
                  onOpen={(e) =>
                    openRecord(
                      "Error",
                      [
                        ["Time", t(e.at)],
                        ["Kind", str(e.kind)],
                        ["Message", str(e.message)],
                        ["Screen", str(e.screen)],
                        ["Device", str(e.device)],
                        ["Version", str(e.app_version)],
                        ["User", str(e.name) || (e.user_id ? "Not signed up" : ""), true],
                        ["Details", str(e.details)],
                      ],
                      <>
                        <Recent list={e.recent} />
                        {e.stack ? (
                          <Section header="Stack">
                            <pre className="t-caption max-h-72 overflow-auto px-4 py-3 whitespace-pre-wrap text-stone">{str(e.stack)}</pre>
                          </Section>
                        ) : null}
                      </>,
                    )
                  }
                />
              )}
              {view === "feedback" && rows && (
                <ListTable
                  header={count}
                  rows={rows}
                  pii={["name"]}
                  cols={[
                    ["kind", "Kind", (v, f) => (v === "problem" ? `Problem report${f.went_wrong ? `: ${str(f.went_wrong).slice(0, 40)}` : ""}` : `Feedback${f.who ? `, ${str(f.who)}` : ""}`)],
                    ["rating", "Rating", (v) => (v ? `${str(v)} of 5` : "")],
                    ["at", "", (v) => t(v)],
                    ["come_back", "come back:", (v) => (v == null ? "" : str(v))],
                  ]}
                  onOpen={(f) =>
                    openRecord(f.kind === "problem" ? "Problem report" : "Feedback", [
                      ["Time", t(f.at)],
                      ["Role", str(f.role)],
                      ["Who they are", str(f.who)],
                      ["From Al Dhafra", f.from_dhafra == null ? "" : f.from_dhafra ? "Yes" : "No"],
                      ["Would come back", f.come_back == null ? "" : str(f.come_back).replace(/^./, (c) => c.toUpperCase())],
                      ["Rating", str(f.rating)],
                      ["What went wrong", str(f.went_wrong)],
                      ["What they would add", str(f.would_add)],
                      ["Screen", str(f.screen)],
                      ["User", str(f.name), true],
                    ])
                  }
                />
              )}
              {view === "sessions" && rows && (
                <ListTable
                  header={count}
                  rows={rows}
                  pii={["name"]}
                  cols={[
                    ["name", "Who", (v, r) => (r.user_id ? str(v) || "Not signed up" : "Visitor")],
                    ["seconds", "Length", (v) => dur(Number(v))],
                    ["started", "", (v) => t(v)],
                    ["taps", "taps"],
                  ]}
                  onOpen={(r) =>
                    openRecord("Session", [
                      ["Started", t(r.started)],
                      ["Who", str(r.name) || "Not signed up", true],
                      ["Length", dur(Number(r.seconds))],
                      ["To first code or upload", r.seconds_to_first_action == null ? "" : dur(Number(r.seconds_to_first_action))],
                      ["Taps", str(r.taps)],
                      ["Screens in order", str(r.path)],
                    ])
                  }
                />
              )}
              {view === "requests" && rows && (
                <ListTable
                  header={count}
                  rows={rows}
                  pii={["photographer_name"]}
                  cols={[
                    ["code", "Code", (v, r) => `${str(v)}, ${str(r.colour)} ${str(r.model)}`],
                    ["status", "Status"],
                    ["created_at", "asked", (v) => t(v)],
                    ["photos", "photos"],
                  ]}
                  onOpen={(r) =>
                    openRecord(str(r.code), [
                      ["Asked", t(r.created_at)],
                      ["Car", `${str(r.colour)} ${str(r.model)}`],
                      ["Status", str(r.status)],
                      ["Photographer", str(r.photographer_name), true],
                      ["Accepted after", r.seconds_to_accept == null ? "" : dur(Number(r.seconds_to_accept))],
                      ["Shooting after", r.seconds_to_shooting == null ? "" : dur(Number(r.seconds_to_shooting))],
                      ["Done after", r.seconds_to_done == null ? "" : dur(Number(r.seconds_to_done))],
                      ["Photos", str(r.photos)],
                    ])
                  }
                />
              )}
              {view === "consent" && rows && (
                <ListTable
                  header={count}
                  rows={rows}
                  pii={["name"]}
                  cols={[
                    ["event", "What", (v) => (v === "signed_up" ? "Agreed to the test (sign-up)" : v === "consent_changed" ? "Ticked or unticked a box" : "Got a code with consent")],
                    ["at", "When", (v) => t(v)],
                    ["name", "by", (v, r) => (r.user_id ? str(v) || "Not signed up" : "")],
                    ["role", "side"],
                    ["details", "", (v) => consentDetails(v)],
                  ]}
                />
              )}
              {!rows && <p className="t-foot mt-4 px-4 text-stone">Loading</p>}
              {rows && <Downloads href={(anon) => csv(view, anon)} />}
            </>
          )}
        </div>
      </Page>
      {bar}
      {locking && (
        <Alert
          title="Lock the admin?"
          message="You'll need the password to open it again."
          actions={[
            { label: "Cancel", style: "cancel", onPress: () => setLocking(false) },
            {
              label: "Lock",
              style: "destructive",
              onPress: async () => {
                setLocking(false);
                await fetch("/api/admin/login", { method: "DELETE" });
                setAuth("out");
              },
            },
          ]}
        />
      )}
    </>
  );
}

function Recent({ list }: { list: unknown }) {
  const items = Array.isArray(list) ? list : [];
  if (!items.length) return <Section footer="No actions recorded before this error." />;
  return (
    <Section header={`Last ${items.length} actions before the error`}>
      {items.map((a, i) => {
        const x = (typeof a === "string" ? safeParse(a) : a) as Rw;
        return <Row key={i} label={str(x.name)} sub={`${t(x.t)}, ${str(x.screen)}${x.d ? `, ${str(x.d)}` : ""}`} />;
      })}
    </Section>
  );
}
function safeParse(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return { name: s };
  }
}

function describe(i: Rw): string {
  const d = (i.details ?? {}) as Rw;
  if (i.type === "error") return `Error (${str(i.event)}): ${str(d.message)}`;
  if (i.type === "feedback")
    return i.event === "problem"
      ? `Reported a problem: "${str(d.wentWrong)}"`
      : `Feedback: ${d.who ? `${str(d.who)}; ` : ""}${d.fromDhafra == null ? "" : `from Al Dhafra: ${d.fromDhafra ? "yes" : "no"}; `}rating ${str(d.rating) || "none"}${d.wentWrong ? `; went wrong: "${str(d.wentWrong)}"` : ""}${d.wouldAdd ? `; would add: "${str(d.wouldAdd)}"` : ""}`;
  switch (i.event) {
    case "screen_view":
      return `Opened ${str(i.screen)}${d.code ? ` (${str(d.code)})` : ""}`;
    case "screen_leave":
      return `Left ${str(d.screen)} after ${dur(Number(d.ms) / 1000)}`;
    case "tap":
      return `Tapped "${str(d.label)}"${d.href ? ` (to ${str(d.href)})` : ""}`;
    case "api":
      return `${str(d.method)} ${str(d.path)}: ${str(d.status)} in ${str(d.ms)} ms`;
    case "overnight_result":
      return `Erase job: photo ${str(d.photo)} for ${str(d.code)} ${d.status === "ready" ? `ready (${str(d.how) || "kept"}${d.erased ? `, ${str(d.erased)} other cars erased` : ""})` : str(d.status)}${d.drone ? " from a drone shot" : ""}`;
    default: {
      const rest = Object.entries(d).filter(([, v]) => v != null && v !== "");
      return `${i.event}${rest.length ? ": " + rest.map(([k, v]) => `${k} ${str(v)}`).join(", ") : ""}`;
    }
  }
}

function consentDetails(v: unknown) {
  const d = (typeof v === "string" ? safeParse(v) : v) as Rw | null;
  if (!d) return "";
  const parts: string[] = [];
  if (d.box) parts.push(`${str(d.box)}: ${d.checked ? "ticked" : "unticked"}`);
  if (d.consentVersion ?? d.version) parts.push(`version ${str(d.consentVersion ?? d.version)}`);
  if (d.keepOthers !== undefined) parts.push(d.keepOthers ? "keep other cars" : "remove other cars");
  return parts.join(", ") || str(d);
}

function Timeline({ data, downloads }: { data: UserData | null; downloads: React.ReactNode }) {
  if (!data) return <p className="t-foot mt-4 px-4 text-stone">Loading</p>;
  const u = data.user ?? {};
  return (
    <>
      <Section>
        <Row label="Email" sub={<span className="pii text-char">{str(u.email)}</span>} />
        <Row label="Role" detail={str((u.roles as string[] | undefined)?.join(", "))} />
        <Row label="Place" detail={place(u.country, u.region)} />
        <Row label="Device" sub={<span className="text-char">{`${str(u.os)} ${str(u.os_version)}, ${str(u.browser)} ${str(u.browser_version)}, ${str(u.device_type)}`}</span>} />
        <Row label="Signed up" detail={t(u.signed_up_at)} />
      </Section>
      {data.sessions && (
        <ListTable
          header={`Sessions (${data.sessions.length})`}
          rows={data.sessions}
          cols={[["started", "Started", (v) => t(v)], ["seconds", "Length", (v) => dur(Number(v))], ["path", ""]]}
        />
      )}
      {data.use && (
        <>
          <ListTable header="Screens" rows={data.use.screens} cols={[["screen", "Screen"], ["views", "Views"], ["seconds", "time", (v) => dur(Number(v))]]} />
          <ListTable header="Buttons and links" rows={data.use.buttons} cols={[["label", "Label"], ["taps", "Taps"]]} />
        </>
      )}
      <Section header={`${data.items.length} entries, oldest first`}>
        {data.items.map((i, k) => (
          <Row
            key={k}
            label={<span className={i.type === "error" ? "text-alert" : i.type === "feedback" || i.event === "screen_view" ? "font-semibold" : ""}>{describe(i)}</span>}
            sub={`${t(i.at)}, ${str(i.role)}`}
          />
        ))}
      </Section>
      {downloads}
    </>
  );
}
