// Server only. The queries behind /admin and its CSV downloads.
import { sql } from "./db";

export async function usersList(withInternal: boolean) {
  return (await sql.query(
    `with s as (
       select user_id, count(*) as sessions, sum(span) as total_s from (
         select user_id, session_id, extract(epoch from max(at) - min(at)) as span
         from beta_events where session_id is not null group by 1, 2) q group by 1),
     e as (select user_id, count(*) as errors from beta_errors group by 1),
     f as (select user_id, count(*) as feedback from beta_feedback group by 1)
     select u.id, u.name, u.email, array_to_string(u.roles, ', ') as roles, u.signup_role, u.signed_up_at, u.country, u.region,
       u.device_type, u.os, u.os_version, u.browser, u.browser_version, u.first_seen, u.last_active,
       coalesce(s.sessions, 0)::int as sessions, round(coalesce(s.total_s, 0))::int as total_seconds,
       coalesce(e.errors, 0)::int as errors, coalesce(f.feedback, 0)::int as feedback, u.internal, u.app_version, u.consent_version
     from beta_users u left join s on s.user_id = u.id left join e on e.user_id = u.id left join f on f.user_id = u.id
     where $1 or not u.internal
     order by u.signed_up_at desc`,
    [withInternal],
  )) as Record<string, unknown>[];
}

export async function errorsList(withInternal: boolean) {
  return (await sql.query(
    `select r.id, r.at, r.kind, r.message, r.screen, r.device, r.app_version, r.role, r.user_id, u.name, u.email,
       r.recent, r.stack, r.details, r.internal
     from beta_errors r left join beta_users u on u.id = r.user_id
     where $1 or not (r.internal or coalesce(u.internal, false))
     order by r.at desc limit 1000`,
    [withInternal],
  )) as Record<string, unknown>[];
}

export async function feedbackList(withInternal: boolean) {
  return (await sql.query(
    `select f.id, f.at, f.kind, f.role, f.who, f.from_dhafra, f.come_back, f.rating, f.went_wrong, f.would_add, f.screen, f.app_version, f.user_id, u.name, u.email, f.recent, f.internal
     from beta_feedback f left join beta_users u on u.id = f.user_id
     where $1 or not (f.internal or coalesce(u.internal, false))
     order by f.at desc limit 1000`,
    [withInternal],
  )) as Record<string, unknown>[];
}

/** One user's activity in order: screens, actions, uploads, overnight results, purchases, errors, feedback. */
export async function timeline(id: string) {
  const [user] = (await sql.query(`select * from beta_users where id = $1`, [id])) as Record<string, unknown>[];
  const items = (await sql.query(
    `select at, 'event' as type, name as event, screen, role, session_id, details from beta_events where user_id = $1 and name <> 'heartbeat'
     union all
     select at, 'error', kind, screen, role, session_id, jsonb_build_object('message', message, 'device', device, 'version', app_version, 'recent', recent, 'stack', stack) from beta_errors where user_id = $1
     union all
     select at, 'feedback', kind, screen, role, null, jsonb_build_object('who', who, 'fromDhafra', from_dhafra, 'rating', rating, 'wentWrong', went_wrong, 'wouldAdd', would_add) from beta_feedback where user_id = $1
     order by at asc limit 5000`,
    [id],
  )) as Record<string, unknown>[];
  return { user: user ?? null, items };
}
