"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import Overview, { Table } from "./Overview";

// Beta-test admin. Behind ADMIN_PASSWORD. Never shows plates or photos. Names and emails carry the class "pii".
type Row = Record<string, unknown>;
type View = "overview" | "users" | "sessions" | "requests" | "errors" | "feedback" | "consent";
const TABS: [View, string][] = [["overview", "Overview"], ["users", "Users"], ["sessions", "Sessions"], ["requests", "Requests"], ["errors", "Errors"], ["feedback", "Feedback"], ["consent", "Consent"]];
type UserData = { user: Row | null; items: Row[]; use?: { screens: Row[]; buttons: Row[] }; sessions?: Row[] };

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
  const [view, setView] = useState<View>("overview");
  const [internal, setInternal] = useState(false);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [user, setUser] = useState<UserData | null>(null);
  const [ov, setOv] = useState<Row | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const load = useCallback(async () => {
    const q = new URLSearchParams({ view: userId ? "user" : view, internal: internal ? "1" : "0" });
    if (userId) q.set("id", userId);
    const r = await fetch(`/api/admin/data?${q}`, { cache: "no-store" });
    if (r.status === 401) return setAuth("out");
    setAuth("in");
    const j = await r.json();
    if (userId) setUser(j);
    else if (view === "overview") setOv(j);
    else setRows(j.rows);
  }, [view, internal, userId]);

  useEffect(() => {
    load();
  }, [load]);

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
      <main className="mx-auto max-w-sm px-6 pt-24">
        <h1 className="display text-[34px] leading-none">Admin</h1>
        <form onSubmit={login} className="mt-8 grid gap-3">
          <label htmlFor="pw" className="text-[15px] text-stone">
            Password
          </label>
          <input id="pw" type="password" className="input" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          {pwError && <p className="text-[15px] text-alert">{pwError}</p>}
          <button className="btn mt-1" disabled={!pw}>
            Open
          </button>
        </form>
      </main>
    );

  const csv = (table: string, anon: boolean, id?: string) =>
    `/api/admin/csv?${new URLSearchParams({ table, anon: anon ? "1" : "0", internal: internal ? "1" : "0", ...(id ? { id } : {}) })}`;
  const Downloads = ({ table, id }: { table: string; id?: string }) => (
    <div className="flex gap-4 text-[14px]">
      <a className="link" href={csv(table, false, id)}>
        Download CSV
      </a>
      <a className="link" href={csv(table, true, id)}>
        Download CSV without names and emails
      </a>
    </div>
  );

  return (
    <main className="mx-auto max-w-[1400px] px-6 py-8 text-[14px]">
      <header className="flex flex-wrap items-baseline justify-between gap-4 border-b border-line pb-4">
        <h1 className="display text-[26px] leading-none">Moreeb Shots beta</h1>
        <div className="flex items-center gap-5">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-[#262320]" checked={internal} onChange={(e) => setInternal(e.target.checked)} />
            Show team devices
          </label>
          <button className="link" onClick={() => load()}>
            Refresh
          </button>
          <button
            className="link text-stone"
            onClick={async () => {
              await fetch("/api/admin/login", { method: "DELETE" });
              setAuth("out");
            }}
          >
            Lock
          </button>
        </div>
      </header>

      {userId ? (
        <Timeline data={user} back={() => (setUserId(null), setUser(null))} downloads={<Downloads table="timeline" id={userId} />} />
      ) : (
        <>
          <nav className="mt-5 flex gap-2">
            {TABS.map(([v, label]) => (
              <button
                key={v}
                onClick={() => (setRows(null), setOpen(null), setView(v))}
                className={`rounded-xl px-4 py-2 font-semibold ${view === v ? "bg-char text-warm" : "bg-sand-soft"}`}
              >
                {label}
              </button>
            ))}
          </nav>
          {view === "overview" && (ov ? <Overview o={ov} csv={(table, anon) => csv(table, anon)} /> : <p className="mt-6 text-stone">Loading</p>)}
          {view !== "overview" && (
          <>
          <div className="mt-4 flex items-center justify-between">
            <p className="text-stone">{rows ? `${rows.length} ${view === "users" ? "people signed up" : view}` : "Loading"}</p>
            <Downloads table={view} />
          </div>
          <div className="mt-3 overflow-x-auto">
            {rows && view === "users" && (
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-stone">
                    {["Name", "Email", "Role", "Signed up", "Place", "Device", "System", "Browser", "First seen", "Last active", "Sessions", "Time in app", "Errors", "Feedback"].map((h) => (
                      <th key={h} className="py-2 pr-4 font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => (
                    <tr key={str(u.id)} className="cursor-pointer border-b border-line hover:bg-sand-soft" onClick={() => setUserId(str(u.id))}>
                      <td className="pii py-2 pr-4 font-semibold whitespace-nowrap">
                        {str(u.name)}
                        {u.internal ? <span className="ml-2 text-stone">(team)</span> : null}
                      </td>
                      <td className="pii py-2 pr-4">{str(u.email)}</td>
                      <td className="py-2 pr-4">{str(u.roles)}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{t(u.signed_up_at)}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{place(u.country, u.region)}</td>
                      <td className="py-2 pr-4">{str(u.device_type)}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{`${str(u.os)} ${str(u.os_version)}`}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{`${str(u.browser)} ${str(u.browser_version)}`}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{t(u.first_seen)}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{t(u.last_active)}</td>
                      <td className="py-2 pr-4">{str(u.sessions)}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{dur(Number(u.total_seconds))}</td>
                      <td className={`py-2 pr-4 ${Number(u.errors) ? "font-bold text-alert" : ""}`}>{str(u.errors)}</td>
                      <td className="py-2 pr-4">{str(u.feedback)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {rows && view === "errors" && (
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-stone">
                    {["Time", "Kind", "Message", "Screen", "Device", "Version", "User"].map((h) => (
                      <th key={h} className="py-2 pr-4 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => (
                    <Fragment key={str(e.id)}>
                      <tr className="cursor-pointer border-b border-line align-top hover:bg-sand-soft" onClick={() => setOpen(open === Number(e.id) ? null : Number(e.id))}>
                        <td className="py-2 pr-4 whitespace-nowrap">{t(e.at)}</td>
                        <td className="py-2 pr-4">{str(e.kind)}</td>
                        <td className="py-2 pr-4 font-semibold text-alert">{str(e.message)}</td>
                        <td className="py-2 pr-4">{str(e.screen)}</td>
                        <td className="py-2 pr-4">{str(e.device)}</td>
                        <td className="py-2 pr-4">{str(e.app_version)}</td>
                        <td className="pii py-2 pr-4 whitespace-nowrap">{str(e.name) || (e.user_id ? "Not signed up" : "")}</td>
                      </tr>
                      {open === Number(e.id) && (
                        <tr className="border-b border-line bg-sand-soft/50">
                          <td colSpan={7} className="px-4 py-3">
                            <Recent list={e.recent} />
                            {e.stack ? <pre className="mt-3 max-h-60 overflow-auto text-[12px] whitespace-pre-wrap text-stone">{str(e.stack)}</pre> : null}
                            {e.details ? <p className="mt-2 text-stone">{str(e.details)}</p> : null}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            )}
            {rows && view === "feedback" && (
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-line text-left text-stone">
                    {["Time", "Kind", "Role", "Who they are", "From Al Dhafra", "Would come back", "Rating", "What went wrong", "What they would add", "Screen", "User"].map((h) => (
                      <th key={h} className="py-2 pr-4 font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((f) => (
                    <tr key={str(f.id)} className="border-b border-line align-top">
                      <td className="py-2 pr-4 whitespace-nowrap">{t(f.at)}</td>
                      <td className="py-2 pr-4">{f.kind === "problem" ? "Problem report" : "Feedback"}</td>
                      <td className="py-2 pr-4">{str(f.role)}</td>
                      <td className="py-2 pr-4">{str(f.who)}</td>
                      <td className="py-2 pr-4">{f.from_dhafra == null ? "" : f.from_dhafra ? "Yes" : "No"}</td>
                      <td className="py-2 pr-4">{f.come_back == null ? "" : str(f.come_back).replace(/^./, (c) => c.toUpperCase())}</td>
                      <td className="py-2 pr-4 font-bold">{str(f.rating)}</td>
                      <td className="py-2 pr-4">{str(f.went_wrong)}</td>
                      <td className="py-2 pr-4">{str(f.would_add)}</td>
                      <td className="py-2 pr-4">{str(f.screen)}</td>
                      <td className="pii py-2 pr-4 whitespace-nowrap">{str(f.name)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {rows && view === "sessions" && (
              <Table
                rows={rows}
                pii={["name"]}
                cols={[
                  ["started", "Started", (v) => t(v)],
                  ["name", "Who", (v, r) => (r.user_id ? <button className="link text-left" onClick={() => setUserId(String(r.user_id))}>{str(v) || "Not signed up"}</button> : "")],
                  ["seconds", "Length", (v) => dur(Number(v))],
                  ["seconds_to_first_action", "To first code or upload", (v) => (v == null ? "" : dur(Number(v)))],
                  ["taps", "Taps"],
                  ["path", "Screens in order"],
                ]}
              />
            )}
            {rows && view === "requests" && (
              <Table
                rows={rows}
                pii={["photographer_name"]}
                cols={[
                  ["created_at", "Asked", (v) => t(v)],
                  ["code", "Code"],
                  ["colour", "Car", (v, r) => `${str(v)} ${str(r.model)}`],
                  ["status", "Status"],
                  ["photographer_name", "Photographer"],
                  ["seconds_to_accept", "Accepted after", (v) => (v == null ? "" : dur(Number(v)))],
                  ["seconds_to_shooting", "Shooting after", (v) => (v == null ? "" : dur(Number(v)))],
                  ["seconds_to_done", "Done after", (v) => (v == null ? "" : dur(Number(v)))],
                  ["photos", "Photos"],
                ]}
              />
            )}
            {rows && view === "consent" && (
              <Table
                rows={rows}
                pii={["name"]}
                cols={[
                  ["at", "When", (v) => t(v)],
                  ["name", "Who", (v, r) => (r.user_id ? <button className="link text-left" onClick={() => setUserId(String(r.user_id))}>{str(v) || "Not signed up"}</button> : "")],
                  ["role", "Side"],
                  ["event", "What", (v) => (v === "signed_up" ? "Agreed to the test (sign-up)" : v === "consent_changed" ? "Ticked or unticked a box" : "Got a code with consent")],
                  ["details", "Details", (v) => consentDetails(v)],
                ]}
              />
            )}
          </div>
          </>
          )}
        </>
      )}
    </main>
  );
}

function Recent({ list }: { list: unknown }) {
  const items = Array.isArray(list) ? list : [];
  if (!items.length) return <p className="text-stone">No actions recorded before this error.</p>;
  return (
    <div>
      <p className="font-semibold">Last {items.length} actions before the error</p>
      <ol className="mt-1 list-decimal pl-5">
        {items.map((a, i) => {
          const x = (typeof a === "string" ? safeParse(a) : a) as Row;
          return (
            <li key={i}>
              <span className="text-stone">{t(x.t)}</span> {str(x.screen)} <b>{str(x.name)}</b> {x.d ? <span className="text-stone">{str(x.d)}</span> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
function safeParse(s: string) {
  try {
    return JSON.parse(s);
  } catch {
    return { name: s };
  }
}

function describe(i: Row): string {
  const d = (i.details ?? {}) as Row;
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
  const d = (typeof v === "string" ? safeParse(v) : v) as Row | null;
  if (!d) return "";
  const parts: string[] = [];
  if (d.box) parts.push(`${str(d.box)}: ${d.checked ? "ticked" : "unticked"}`);
  if (d.consentVersion ?? d.version) parts.push(`version ${str(d.consentVersion ?? d.version)}`);
  if (d.keepOthers !== undefined) parts.push(d.keepOthers ? "keep other cars" : "remove other cars");
  return parts.join(", ") || str(d);
}

function Timeline({ data, back, downloads }: { data: UserData | null; back: () => void; downloads: React.ReactNode }) {
  if (!data) return <p className="mt-6 text-stone">Loading</p>;
  const u = data.user ?? {};
  return (
    <section className="mt-5">
      <button className="link" onClick={back}>
        All users
      </button>
      <h2 className="pii mt-3 text-[22px] font-bold">{str(u.name)}</h2>
      <p className="mt-1 flex flex-wrap gap-x-6 text-stone">
        <span className="pii">{str(u.email)}</span>
        <span>{str((u.roles as string[] | undefined)?.join(", "))}</span>
        <span>{place(u.country, u.region)}</span>
        <span>
          {str(u.os)} {str(u.os_version)}, {str(u.browser)} {str(u.browser_version)}, {str(u.device_type)}
        </span>
        <span>Signed up {t(u.signed_up_at)}</span>
      </p>
      {data.sessions && (
        <div className="mt-6">
          <h3 className="font-bold">Sessions ({data.sessions.length})</h3>
          <Table
            rows={data.sessions}
            cols={[
              ["started", "Started", (v) => t(v)],
              ["seconds", "Length", (v) => dur(Number(v))],
              ["seconds_to_first_action", "To first code or upload", (v) => (v == null ? "" : dur(Number(v)))],
              ["path", "Screens in order"],
            ]}
          />
        </div>
      )}
      {data.use && (
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="font-bold">Screens</h3>
            <Table rows={data.use.screens} cols={[["screen", "Screen"], ["views", "Views"], ["seconds", "Time", (v) => dur(Number(v))]]} />
          </div>
          <div>
            <h3 className="font-bold">Buttons and links</h3>
            <Table rows={data.use.buttons} cols={[["label", "Label"], ["taps", "Taps"]]} />
          </div>
        </div>
      )}
      <div className="mt-6 flex justify-between">
        <p className="text-stone">{data.items.length} entries, oldest first</p>
        {downloads}
      </div>
      <ol className="mt-3 border-t border-line">
        {data.items.map((i, k) => (
          <li
            key={k}
            className={`grid grid-cols-[150px_110px_1fr] gap-4 border-b border-line py-1.5 ${i.type === "error" ? "text-alert" : i.type === "feedback" ? "font-semibold" : i.event === "screen_view" ? "font-semibold" : ""}`}
          >
            <span className="text-stone">{t(i.at)}</span>
            <span className="text-stone">{str(i.role)}</span>
            <span>{describe(i)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
