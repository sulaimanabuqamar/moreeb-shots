// Server only. Beta-test records live in Postgres (Neon, free plan), apart from the photo store.
// Names and emails are only in beta_users, except a photographer's first name (ms_duty), which drivers see.
// Plates are never here: they stay in the photo store, which deletes them by itself.
import { neon } from "@neondatabase/serverless";

export const sql = neon(process.env.DATABASE_URL || "postgres://missing");

const SCHEMA = [
  `create table if not exists beta_users (
    id text primary key,
    name text not null,
    email text not null,
    roles text[] not null default '{}',
    signup_role text not null,
    signed_up_at timestamptz not null default now(),
    consent_version text not null,
    first_seen timestamptz not null default now(),
    last_active timestamptz not null default now(),
    internal boolean not null default false,
    country text, region text,
    device_type text, os text, os_version text, browser text, browser_version text,
    app_version text)`,
  `create table if not exists beta_events (
    id bigserial primary key,
    user_id text, session_id text, role text,
    at timestamptz not null, screen text, name text not null, details jsonb,
    internal boolean not null default false, app_version text)`,
  `create index if not exists beta_events_user_at on beta_events (user_id, at)`,
  `create table if not exists beta_errors (
    id bigserial primary key,
    user_id text, session_id text, role text,
    at timestamptz not null default now(),
    kind text not null, message text, stack text, screen text, device text, app_version text,
    recent jsonb, details jsonb, internal boolean not null default false)`,
  `create table if not exists beta_feedback (
    id bigserial primary key,
    user_id text, role text, at timestamptz not null default now(),
    kind text not null, rating int, went_wrong text, would_add text, screen text,
    recent jsonb, internal boolean not null default false, app_version text)`,
  // Which beta user made which claim code or photographer code, so erase-job results reach the right timeline.
  `create table if not exists beta_links (
    kind text not null, value text not null, user_id text not null, at timestamptz not null default now(),
    primary key (kind, value))`,
  // "Photos are waiting": set on upload, cleared by the erase job after a run.
  `create table if not exists beta_pending (
    id int primary key, pending_since timestamptz, last_upload timestamptz,
    last_run_start timestamptz, last_run_end timestamptz, last_run_ok boolean, last_run_seconds int)`,
  // Erase job reports already read from the photo store.
  `create table if not exists beta_jobs (pathname text primary key, ingested_at timestamptz not null default now())`,
  // Feedback screen, 14 Dec: who the tester is and whether they are from Al Dhafra (one tap each).
  // Set when a photographer's batch has finished uploading, so the erase job starts at once instead of waiting for quiet.
  `alter table beta_pending add column if not exists batch_done boolean not null default false`,
  `alter table beta_feedback add column if not exists who text`,
  `alter table beta_feedback add column if not exists from_dhafra boolean`,
  // Photographer requests (driver taps "Request a photographer" from the car). Colour and model; the plate stays in plates/ and only the accepting photographer can read it.
  `create table if not exists ms_requests (
    code text primary key, colour text not null, model text not null, status text not null default 'waiting',
    user_id text, internal boolean not null default false,
    created_at timestamptz not null default now(), accepted_at timestamptz, accepted_pid text, accepted_name text,
    shooting_at timestamptz, uploading_at timestamptz, last_upload_at timestamptz, done_at timestamptz,
    photos int not null default 0)`,
  // Photographers on duty: their code, the name drivers see, and the switch.
  `create table if not exists ms_duty (
    pid text primary key, display_name text not null, on_duty boolean not null default false,
    updated_at timestamptz not null default now())`,
  // Photo sales through Stripe TEST mode (no money moves). The PaymentIntent id, the code and photo, the photographer.
  `create table if not exists ms_sales (
    pi text primary key, code text not null, photo text not null, pid text not null,
    price_aed int not null, share_aed numeric not null, test boolean not null default true,
    at timestamptz not null default now())`,
  `create index if not exists ms_sales_pid_at on ms_sales (pid, at)`,
  // A team test purchase (?t=internal), kept out of every count.
  `alter table ms_sales add column if not exists internal boolean not null default false`,
  // Feedback, 22 Dec: "Would you come back to Tal Moreeb outside the festival to get photos like this?" yes / maybe / no.
  `alter table beta_feedback add column if not exists come_back text`,
  // The album: a driver's bought photos, kept together across visits once they agree (one tap, per account).
  `create table if not exists ms_album_consent (user_id text primary key, at timestamptz not null default now())`,
  `create table if not exists ms_album (
    code text not null, photo text not null, user_id text not null, climb_on date not null,
    added_at timestamptz not null default now(), primary key (code, photo))`,
  `create index if not exists ms_album_user on ms_album (user_id, climb_on)`,
  // Climbs booked ahead for a future date (any day of the year, not only during the festival).
  `create table if not exists ms_bookings (
    id bigserial primary key, user_id text not null, climb_on date not null, part text not null,
    colour text not null, model text not null, status text not null default 'waiting',
    accepted_pid text, accepted_name text, accepted_at timestamptz,
    created_at timestamptz not null default now(), internal boolean not null default false)`,
  `create index if not exists ms_bookings_on on ms_bookings (climb_on, status)`,
  // Share links for bought photos: a random token, never the code, the plate or a name.
  `create table if not exists ms_shares (
    token text primary key, code text not null, photo text not null, user_id text,
    created_at timestamptz not null default now(), views int not null default 0)`,
  // "Hide my plate": the shared copy has the driver's plate pixelated (the driver's own photo never is).
  `alter table ms_shares add column if not exists hide_plate boolean not null default false`,
  // Hotspots, 24 Dec: where a request, a booking, a sale and an album photo belong. Everything from before is Tal Moreeb.
  `alter table ms_requests add column if not exists spot text not null default 'moreeb'`,
  `alter table ms_bookings add column if not exists spot text not null default 'moreeb'`,
  `alter table ms_album add column if not exists spot text not null default 'moreeb'`,
  `alter table ms_sales add column if not exists spot text not null default 'moreeb'`,
  `alter table ms_sales add column if not exists user_id text`,
  // The spots a photographer works at. No row: Tal Moreeb.
  `create table if not exists ms_work_spots (pid text primary key, spots text[] not null, updated_at timestamptz not null default now())`,
  // One booking for now, later today or another day, 25 Dec (src/lib/bookings.ts). Each has its own code, which nobody sees.
  // status 'live' = its day has come and the job is a row in ms_requests; the photo counts are kept here for later visits.
  `alter table ms_bookings add column if not exists code text`,
  `create unique index if not exists ms_bookings_code on ms_bookings (code)`,
  `create index if not exists ms_bookings_user on ms_bookings (user_id, climb_on)`,
  `alter table ms_bookings add column if not exists live_at timestamptz`,
  `alter table ms_bookings add column if not exists photos int not null default 0`,
  `alter table ms_bookings add column if not exists last_upload_at timestamptz`,
  `alter table ms_bookings add column if not exists ready int not null default 0`,
  `alter table ms_bookings add column if not exists held int not null default 0`,
  `alter table ms_bookings add column if not exists waiting int not null default 0`,
  `alter table ms_bookings add column if not exists ready_at timestamptz`,
  `alter table ms_bookings add column if not exists counted_at timestamptz`,
  // Half-hour slots, 25 Dec: "16:30" is 4:30 to 5 PM. Empty for "now", and for the times of day of the old app (part).
  `alter table ms_bookings add column if not exists slot text`,
  // Up to three photographers can accept one job (src/lib/jobs.ts). place 1 to 3 is unique for a job, so there is never a fourth.
  // The first one is also in accepted_pid and accepted_name, as before.
  `create table if not exists ms_takers (
    code text not null, place int not null, pid text not null, name text not null,
    accepted_at timestamptz not null default now(), opened_at timestamptz, done_at timestamptz, photos int not null default 0,
    primary key (code, place), unique (code, pid))`,
  `create index if not exists ms_takers_pid on ms_takers (pid)`,
  // A driver's live location, only while they share it: the latest point and nothing before it (src/lib/live.ts).
  `create table if not exists ms_live (
    code text primary key, until timestamptz not null, lat double precision not null, lon double precision not null,
    acc real, at timestamptz not null default now())`,
];

let ready: Promise<void> | null = null;
export function ensureSchema() {
  ready ??= (async () => {
    for (const s of SCHEMA) await sql.query(s);
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

export const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : v == null ? null : String(v).slice(0, n));

/** Remove things that could identify a person from error text: emails, query strings, long numbers. */
export function scrub(s: unknown, n = 2000): string | null {
  if (s == null) return null;
  return String(s)
    .replace(/[^\s@"'<>]+@[^\s@"'<>]+\.[a-z]{2,}/gi, "[email]")
    .replace(/(https?:\/\/[^\s?#)]+)\?[^\s)#]*/g, "$1")
    .replace(/\b\d{6,}\b/g, "[number]")
    .slice(0, n);
}

export const UID_RE = /^[a-zA-Z0-9-]{8,64}$/;
