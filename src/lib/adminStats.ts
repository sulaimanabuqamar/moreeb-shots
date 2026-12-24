// Server only. Part 2 of /admin: everything below is worked out from the one event stream (beta_events),
// plus the users, errors and feedback tables. $1 = include team devices.
import { sql } from "./db";

type Row = Record<string, unknown>;
const q = async (text: string, all: boolean) => (await sql.query(text, [all])) as Row[];

// Events and users, without team devices unless asked.
const EV = `ev as (select e.* from beta_events e left join beta_users u on u.id = e.user_id
  where $1 or not (e.internal or coalesce(u.internal, false)))`;
const US = `us as (select * from beta_users where $1 or not internal)`;
const DAY = (col: string) => `((${col}) at time zone 'Asia/Dubai')::date`;

// Claude Sonnet 5.5 list price on the Claude API (USD per million tokens) and the dirham peg.
export const PRICE = { inputUsdPerMTok: 2, outputUsdPerMTok: 10, aedPerUsd: 3.6725 };
const COST_AED = (inTok: string, outTok: string) =>
  `round(((coalesce(${inTok},0) * ${PRICE.inputUsdPerMTok} + coalesce(${outTok},0) * ${PRICE.outputUsdPerMTok}) / 1e6 * ${PRICE.aedPerUsd})::numeric, 4)`;

// Overnight results arrive once for the driver and once for the photographer: keep one row per photo per run.
const OV = `ov as (
  select * from (
    select distinct on (e.details->>'run', e.details->>'photo', coalesce(e.details->>'code', ''))
      e.*, u.internal as uinternal
    from beta_events e left join beta_users u on u.id = e.user_id
    where e.name = 'overnight_result'
    order by e.details->>'run', e.details->>'photo', coalesce(e.details->>'code', ''), (e.role = 'driver') desc
  ) x where $1 or not coalesce(x.uinternal, false))`;

export async function overview(all: boolean) {
  const [now, days, weeks, retention, inactive, funnel, abandoned, screens, buttons, uploads, overnight, overnightByUser, payments, versions, nets, loads, api, errorKinds, sessionStats] =
    await Promise.all([
      q(`with ${EV}, ${US} select
          (select count(distinct user_id) from ev where at > now() - interval '75 seconds')::int as online_now,
          (select count(distinct user_id) from ev where at > now() - interval '1 day')::int as active_24h,
          (select count(distinct user_id) from ev where at > now() - interval '7 days')::int as active_7d,
          (select count(*) from us)::int as signed_up,
          (select count(distinct user_id) from ev where name = 'screen_view')::int as visitors`, all),
      q(`with ${EV}, ${US}, d as (select generate_series(${DAY("now()")} - 13, ${DAY("now()")}, interval '1 day')::date as day)
         select d.day,
           (select count(distinct user_id) from ev where ${DAY("at")} = d.day)::int as active,
           (select count(distinct user_id) from ev where name = 'screen_view' and ${DAY("at")} = d.day)::int as visitors,
           (select count(*) from us where ${DAY("signed_up_at")} = d.day)::int as new_users,
           (select count(distinct session_id) from ev where ${DAY("at")} = d.day)::int as sessions
         from d order by d.day`, all),
      q(`with ${EV}, ${US}, w as (select generate_series(date_trunc('week', ${DAY("now()")}) - interval '3 weeks', date_trunc('week', ${DAY("now()")}), interval '1 week')::date as week)
         select w.week,
           (select count(distinct user_id) from ev where ${DAY("at")} >= w.week and ${DAY("at")} < w.week + 7)::int as active,
           (select count(*) from us where ${DAY("signed_up_at")} >= w.week and ${DAY("signed_up_at")} < w.week + 7)::int as new_users
         from w order by w.week`, all),
      q(`with ${EV}, ${US}, s as (select user_id, count(distinct session_id) as n from ev where session_id is not null group by 1)
         select
           (select count(*) from us)::int as users,
           (select count(*) from us join s on s.user_id = us.id where s.n >= 2)::int as came_back,
           (select count(*) from us where signed_up_at < now() - interval '1 day')::int as d1_eligible,
           (select count(*) from us where signed_up_at < now() - interval '1 day'
              and exists (select 1 from ev where ev.user_id = us.id and ev.at >= us.signed_up_at + interval '1 day'))::int as d1_returned,
           (select count(*) from us where signed_up_at < now() - interval '7 days')::int as d7_eligible,
           (select count(*) from us where signed_up_at < now() - interval '7 days'
              and exists (select 1 from ev where ev.user_id = us.id and ev.at >= us.signed_up_at + interval '7 days'))::int as d7_returned`, all),
      q(`with ${US} select id, name, array_to_string(roles, ', ') as roles, last_active,
           floor(extract(epoch from now() - last_active) / 86400)::int as days_inactive
         from us where last_active < now() - interval '1 day' order by last_active`, all),
      q(`with ${EV},
         drivers as (select distinct user_id from ev where name = 'code_created'),
         dcodes as (select l.user_id, l.value as code from beta_links l join drivers d on d.user_id = l.user_id where l.kind = 'code')
         select
           (select count(distinct user_id) from ev where name = 'screen_view')::int as opened,
           (select count(distinct user_id) from ev where name = 'signed_up')::int as signed_up,
           (select count(*) from drivers)::int as got_code,
           (select count(distinct dc.user_id) from dcodes dc where exists (select 1 from beta_events x
              where (x.name = 'photo_uploaded' or x.name = 'overnight_result') and x.details->>'code' = dc.code))::int as photos_uploaded,
           (select count(distinct dc.user_id) from dcodes dc where exists (select 1 from beta_events x
              where x.name = 'overnight_result' and x.details->>'code' = dc.code and x.details->>'status' = 'ready'))::int as overnight_ready,
           (select count(distinct user_id) from ev where name = 'gallery_loaded' and (details->>'photos')::int > 0)::int as saw_photos,
           (select count(distinct user_id) from ev where name = 'buy_confirmed')::int as bought,
           (select count(distinct user_id) from ev where name in ('photo_downloaded', 'climb_card_made'))::int as downloaded_or_card`, all),
      q(`with ${EV} select
           (select count(*) from (select distinct user_id from ev where name = 'signup_shown'
              except select distinct user_id from ev where name = 'signed_up') x)::int as signup_left,
           (select count(*) from (select distinct user_id from ev where name = 'screen_view' and screen in ('/book', '/driver/new')
              except select distinct user_id from ev where name = 'code_created') x)::int as get_code_left,
           (select count(*) from (select distinct user_id from ev where name = 'photos_added'
              except select distinct user_id from ev where name = 'upload_started') x)::int as photos_chosen_not_uploaded,
           (select count(*) from ev where name = 'upload_started')::int as uploads_started,
           (select count(*) from ev where name = 'upload_finished')::int as uploads_finished,
           (select count(*) from ev where name = 'buy_opened')::int as buy_opened,
           (select count(*) from ev where name = 'buy_confirmed')::int as buy_confirmed,
           (select count(*) from ev where name = 'feedback_skipped')::int as feedback_skipped,
           (select count(*) from ev where name = 'feedback_sent')::int as feedback_sent`, all),
      q(`with ${EV}, t as (select details->>'screen' as screen, avg((details->>'ms')::numeric) / 1000 as avg_s, sum((details->>'ms')::numeric) / 1000 as total_s
           from ev where name = 'screen_leave' group by 1)
         select v.screen, count(*)::int as views, count(distinct v.user_id)::int as users,
           round(coalesce(t.avg_s, 0))::int as avg_seconds, round(coalesce(t.total_s, 0))::int as total_seconds
         from ev v left join t on t.screen = v.screen where v.name = 'screen_view' group by v.screen, t.avg_s, t.total_s order by views desc`, all),
      q(`with ${EV} select details->>'label' as label, count(*)::int as taps, count(distinct user_id)::int as users
         from ev where name = 'tap' and coalesce(details->>'label', '') <> '' group by 1 order by taps desc, label`, all),
      q(`with ${EV} select
           (select count(*) from ev where name = 'photo_uploaded')::int as photos,
           (select count(*) from ev where name = 'upload_finished')::int as batches,
           (select round(avg((details->>'kb')::numeric)) from ev where name = 'photo_uploaded')::int as avg_kb,
           (select round(sum((details->>'kb')::numeric) / 1024, 1) from ev where name = 'photo_uploaded') as total_mb,
           (select round(avg((details->>'ms')::numeric)) from ev where name = 'photo_uploaded')::int as avg_ms,
           (select round(percentile_cont(0.5) within group (order by (details->>'ms')::numeric))::int from ev where name = 'photo_uploaded') as p50_ms,
           (select round(sum((details->>'bytes')::numeric) / nullif(sum((details->>'count')::numeric), 0) / 1024) from ev where name = 'photos_added')::int as avg_original_kb,
           (select coalesce(sum((details->>'failed')::int), 0) from ev where name = 'upload_finished')::int as failed_photos,
           (select count(*) from beta_errors r left join beta_users u on u.id = r.user_id
              where r.kind = 'upload' and ($1 or not (r.internal or coalesce(u.internal, false))))::int as upload_errors`, all),
      q(`with ${OV} select
           count(*)::int as photos,
           count(*) filter (where details->>'status' = 'ready')::int as ready,
           count(*) filter (where details->>'how' = 'plate')::int as by_plate,
           count(*) filter (where details->>'how' = 'look')::int as by_look,
           count(*) filter (where details->>'how' = 'only vehicle')::int as only_vehicle,
           count(*) filter (where details->>'how' = 'driver kept other cars')::int as kept_others,
           count(*) filter (where details->>'how' = 'drone, plate')::int as drone_filed,
           count(*) filter (where (details->>'erased')::int > 0)::int as with_cars_erased,
           coalesce(sum((details->>'erased')::int), 0)::int as cars_erased,
           count(*) filter (where details->>'status' = 'held')::int as held,
           count(*) filter (where details->>'status' = 'discard')::int as no_match,
           coalesce(sum((details->'claude'->>'calls')::int), 0)::int as claude_calls,
           coalesce(sum((details->'claude'->>'input_tokens')::int), 0)::int as input_tokens,
           coalesce(sum((details->'claude'->>'output_tokens')::int), 0)::int as output_tokens,
           round(avg((details->'claude'->>'ms')::numeric / nullif((details->'claude'->>'calls')::numeric, 0)))::int as avg_claude_ms,
           ${COST_AED("sum((details->'claude'->>'input_tokens')::numeric)", "sum((details->'claude'->>'output_tokens')::numeric)")} as cost_aed,
           count(distinct details->>'run')::int as runs
         from ov`, all),
      q(`with ${OV} select coalesce(u.name, 'Not signed up (' || coalesce(ov.details->>'code', ov.details->>'pid') || ')') as who, ov.user_id,
           count(*)::int as photos, coalesce(sum((ov.details->'claude'->>'calls')::int), 0)::int as claude_calls,
           ${COST_AED("sum((ov.details->'claude'->>'input_tokens')::numeric)", "sum((ov.details->'claude'->>'output_tokens')::numeric)")} as cost_aed
         from ov left join beta_users u on u.id = ov.user_id group by 1, 2 order by photos desc`, all),
      q(`with ${EV} select
           (select count(*) from ev where name = 'buy_opened')::int as opened,
           (select count(*) from ev where name = 'buy_confirmed')::int as confirmed,
           (select count(*) from ev where name = 'buy_cancelled')::int as cancelled,
           (select count(*) from ev where name = 'buy_failed')::int as failed,
           (select coalesce(sum((details->>'priceAED')::numeric), 0) from ev where name = 'buy_confirmed')::int as demo_aed`, all),
      q(`with ${EV} select app_version as version, count(distinct user_id)::int as users, count(*)::int as events, min(at) as first, max(at) as last
         from ev group by 1 order by last desc`, all),
      q(`with ${EV} select coalesce(details->>'net', 'not reported') as network, count(distinct user_id)::int as users
         from ev where name = 'page_load' group by 1 order by users desc`, all),
      q(`with ${EV} select count(*)::int as loads,
           round(avg((details->>'loadMs')::numeric))::int as avg_load_ms,
           round(percentile_cont(0.5) within group (order by (details->>'loadMs')::numeric))::int as p50_load_ms,
           round(avg((details->>'ttfb')::numeric))::int as avg_ttfb_ms
         from ev where name = 'page_load'`, all),
      q(`with ${EV} select details->>'path' as endpoint, count(*)::int as calls,
           round(avg((details->>'ms')::numeric))::int as avg_ms,
           round(percentile_cont(0.95) within group (order by (details->>'ms')::numeric))::int as p95_ms,
           count(*) filter (where (details->>'status')::int >= 400 or (details->>'status')::int = 0)::int as failures,
           round(100.0 * count(*) filter (where (details->>'status')::int >= 400 or (details->>'status')::int = 0) / count(*), 1) as failure_pct
         from ev where name = 'api' group by 1 order by calls desc`, all),
      q(`select r.kind, count(*)::int as errors from beta_errors r left join beta_users u on u.id = r.user_id
         where $1 or not (r.internal or coalesce(u.internal, false)) group by 1 order by errors desc`, all),
      q(`with ${EV}, s as (select user_id, session_id, extract(epoch from max(at) - min(at)) as secs,
             extract(epoch from min(at) filter (where name in ('code_created', 'photo_uploaded')) - min(at)) as first_action
           from ev where session_id is not null group by 1, 2)
         select count(*)::int as sessions, round(avg(secs))::int as avg_seconds,
           round(percentile_cont(0.5) within group (order by secs))::int as median_seconds,
           round(avg(first_action))::int as avg_seconds_to_first_action, count(first_action)::int as sessions_with_action from s`, all),
    ]);
  return {
    now: now[0], days, weeks, retention: retention[0], inactive, funnel: funnel[0], abandoned: abandoned[0], screens, buttons,
    uploads: uploads[0], overnight: overnight[0], overnightByUser, payments: payments[0], versions, nets, loads: loads[0], api,
    errorKinds, sessionStats: sessionStats[0], price: PRICE, requests: await requestStats(all), comeBack: await comeBackStats(all),
    returning: await returningStats(all),
  };
}

/** Every session: who, when, how long, the screens in order, and the time to the first code or upload. */
export async function sessions(all: boolean, userId?: string) {
  return (await sql.query(
    `with ${EV}
     select e.user_id, u.name, e.session_id, min(e.at) as started, max(e.at) as ended,
       round(extract(epoch from max(e.at) - min(e.at)))::int as seconds,
       array_to_string(array_agg(e.screen order by e.at) filter (where e.name = 'screen_view'), ' > ') as path,
       round(extract(epoch from min(e.at) filter (where e.name in ('code_created', 'photo_uploaded')) - min(e.at)))::int as seconds_to_first_action,
       count(*) filter (where e.name = 'tap')::int as taps
     from ev e left join beta_users u on u.id = e.user_id
     where e.session_id is not null and ($2::text is null or e.user_id = $2)
     group by 1, 2, 3 order by started desc limit 500`,
    [all, userId ?? null],
  )) as Row[];
}

/** One user's screens and buttons, most used first. */
export async function userUse(id: string) {
  const [screens, buttons] = await Promise.all([
    sql.query(
      `select v.screen, count(*)::int as views,
         round(coalesce((select sum((l.details->>'ms')::numeric) / 1000 from beta_events l where l.user_id = $1 and l.name = 'screen_leave' and l.details->>'screen' = v.screen), 0))::int as seconds
       from beta_events v where v.user_id = $1 and v.name = 'screen_view' group by 1 order by views desc`,
      [id],
    ),
    sql.query(
      `select details->>'label' as label, count(*)::int as taps from beta_events where user_id = $1 and name = 'tap'
       group by 1 order by taps desc`,
      [id],
    ),
  ]);
  return { screens: screens as Row[], buttons: buttons as Row[] };
}

/** Every consent given or changed: beta sign-up, ticking and unticking boxes, codes created with consent. */
export async function consentLog(all: boolean) {
  return (await sql.query(
    `with ${EV}
     select e.at, e.user_id, u.name, e.role, e.name as event, e.details from ev e left join beta_users u on u.id = e.user_id
     where e.name in ('signed_up', 'consent_changed', 'code_created') order by e.at desc limit 1000`,
    [all],
  )) as Row[];
}

/** Photographer requests made from the car: how many, how fast a photographer accepted, how fast they were done. */
export async function requestStats(all: boolean) {
  return ((await sql.query(
    `select count(*)::int as requests,
       count(*) filter (where accepted_at is not null)::int as accepted,
       count(*) filter (where done_at is not null)::int as done,
       count(*) filter (where status = 'waiting')::int as waiting_now,
       count(*) filter (where status = 'waiting' and created_at < now() - interval '5 minutes')::int as waiting_over_5_min,
       round(percentile_cont(0.5) within group (order by extract(epoch from accepted_at - created_at)))::int as median_seconds_to_accept,
       round(percentile_cont(0.5) within group (order by extract(epoch from done_at - created_at)))::int as median_seconds_to_done
     from ms_requests where $1 or not internal`,
    [all],
  )) as Row[])[0];
}

/** Every request with its times. The photographer's display name is treated as personal (dropped from no-names CSVs). */
export async function requestsList(all: boolean) {
  return (await sql.query(
    `select created_at, code, spot, colour, model, status, accepted_name as photographer_name,
       round(extract(epoch from accepted_at - created_at))::int as seconds_to_accept,
       round(extract(epoch from shooting_at - created_at))::int as seconds_to_shooting,
       round(extract(epoch from uploading_at - created_at))::int as seconds_to_upload,
       round(extract(epoch from done_at - created_at))::int as seconds_to_done,
       photos, accepted_at, done_at, internal
     from ms_requests where $1 or not internal order by created_at desc limit 500`,
    [all],
  )) as Row[];
}

/** "Would you come back to Tal Moreeb outside the festival to get photos like this?" Yes / Maybe / No, latest answer per person. */
export async function comeBackStats(all: boolean) {
  return (await sql.query(
    `with f as (
       select distinct on (f.user_id) f.come_back from beta_feedback f left join beta_users u on u.id = f.user_id
       where f.kind = 'feedback' and f.come_back is not null and ($1 or not (f.internal or coalesce(u.internal, false)))
       order by f.user_id, f.at desc)
     select a.answer, count(f.come_back)::int as people
     from (values ('yes', 1), ('maybe', 2), ('no', 3)) as a(answer, o) left join f on f.come_back = a.answer
     group by a.answer, a.o order by a.o`,
    [all],
  )) as Row[];
}

/** Coming back: albums kept, photos in albums, climbs booked ahead (and accepted), share links and their views. */
export async function returningStats(all: boolean) {
  const r = ((await sql.query(
    `with us as (select id from beta_users where $1 or not internal),
       ahead as (select b.*, coalesce(b.accepted_pid, r.accepted_pid) is not null as taken from ms_bookings b join us on us.id = b.user_id
         left join ms_requests r on r.code = b.code where b.part <> 'Now' and b.status <> 'cancelled')
     select
       (select count(*) from ms_album_consent c join us on us.id = c.user_id)::int as albums,
       (select count(*) from ms_album a join us on us.id = a.user_id)::int as album_photos,
       (select count(distinct (a.user_id, a.climb_on)) from ms_album a join us on us.id = a.user_id)::int as album_climbs,
       (select count(*) from ahead)::int as booked,
       (select count(*) from ahead where taken)::int as booked_accepted,
       (select count(*) from ahead where extract(isodow from climb_on) in (6, 7))::int as booked_weekend,
       (select count(*) from ms_shares s join us on us.id = s.user_id)::int as share_links,
       (select coalesce(sum(s.views), 0) from ms_shares s join us on us.id = s.user_id)::int as share_views`,
    [all],
  )) as Row[])[0];
  return r;
}
