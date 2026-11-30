-- 0006: admin tools (M5 backend slice): support inbox for site forms, time-limited user-granted support access,
-- and the business P&L ledger (company finance, not user data).
--
-- Trust boundary: vioi_app gets NO table privileges on anything new (runtime_grants is untouched). Every operation is a
-- narrow SECURITY DEFINER function with a pinned search_path. Admin functions take the admin session token hash and prove
-- the caller and their role inside the function (admin_require, fail closed: unknown session, disabled admin, expired
-- session, null/empty role list all refuse with 42501). Every read of personal data and every write writes an audit row;
-- audit meta never carries an address, message, note or amount.
--
-- Role rules (admin_users.role in owner, editor, support, finance):
--   site submissions (read, delete)  owner, support    (they hold the visitors' addresses and messages)
--   user overview (needs a grant)    owner, support
--   business P&L (read, write)       owner, finance
--   editor                           none of the above (content only)

-- ---------- tables ----------
-- A signed-in user grants support staff a window of access to a minimal view of their own data.
create table support_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  note text check (length(note) between 1 and 200),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '24 hours 1 minute')
);
create index on support_grants (user_id, expires_at);

-- Manual and CSV-imported business P&L lines. Whole VND, never negative; the sign comes from the category:
--   revenue_subscription, revenue_other  add to net
--   cost_infrastructure, cost_people, cost_marketing, cost_other  subtract from net
create table biz_pnl_lines (
  id uuid primary key default gen_random_uuid(),
  period text not null check (period ~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$'),
  category text not null check (category in ('revenue_subscription','revenue_other','cost_infrastructure','cost_people','cost_marketing','cost_other')),
  amount bigint not null check (amount >= 0 and amount <= 9007199254740991),
  basis text not null check (basis in ('cash','accrual')),
  kind text not null check (kind in ('actual','forecast')),
  source text not null check (source = 'manual' or (source ~ '^csv:' and length(source) between 5 and 104)),
  source_ref text check (length(source_ref) between 1 and 100),
  note text check (length(note) <= 500),
  created_by uuid not null references admin_users(id),
  created_at timestamptz not null default now(),
  check (source = 'manual' or source_ref is not null)
);
-- re-importing the same CSV row is a no-op: no duplicate revenue
create unique index biz_pnl_lines_source_ref on biz_pnl_lines (source, source_ref) where source_ref is not null;
create index on biz_pnl_lines (period, basis);

alter table support_grants enable row level security;
alter table biz_pnl_lines enable row level security;
-- deliberately no policies and no grants: vioi_app cannot touch these tables directly.

-- ---------- internal helper (not granted to anyone) ----------
create function admin_require(p_token bytea, p_roles text[]) returns uuid
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare r record; begin
  select * into r from public.admin_session_resolve(p_token);
  if r.admin_id is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_roles is null or r.role is null or not coalesce(r.role = any(p_roles), false) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return r.admin_id;
end $$;

-- ---------- site submissions (support tool) ----------
-- Newest first, keyset paged on (created_at, id). The cursor is returned as text with microsecond precision.
create function admin_site_submissions_list(p_token bytea, p_kind text, p_limit int, p_before_at timestamptz, p_before_id uuid)
returns table (id uuid, kind text, email text, name text, topic text, message text, locale text, consented_at timestamptz, created_at timestamptz, cursor text)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','support']); lim int := least(greatest(coalesce(p_limit, 50), 1), 100); n int; begin
  if p_kind is not null and p_kind not in ('waitlist','contact') then raise exception 'invalid kind' using errcode = '22023'; end if;
  if (p_before_at is null) <> (p_before_id is null) then raise exception 'invalid cursor' using errcode = '22023'; end if;
  select count(*) into n from (select 1 from public.site_submissions s
    where (p_kind is null or s.kind = p_kind) and (p_before_at is null or (s.created_at, s.id) < (p_before_at, p_before_id))
    order by s.created_at desc, s.id desc limit lim) c;
  insert into public.audit_events(actor_admin_id, action, target, meta)
  values (a, 'admin.site_submissions_list', 'site_submissions',
          pg_catalog.jsonb_build_object('kind', p_kind, 'limit', lim, 'count', n, 'paged', p_before_at is not null));
  return query select s.id, s.kind, s.email, s.name, s.topic, s.message, s.locale, s.consented_at, s.created_at,
                      pg_catalog.to_char(s.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '~' || s.id::text
               from public.site_submissions s
               where (p_kind is null or s.kind = p_kind) and (p_before_at is null or (s.created_at, s.id) < (p_before_at, p_before_id))
               order by s.created_at desc, s.id desc limit lim;
end $$;

-- Hard delete (erasure requests). Audited with the kind only.
create function admin_site_submission_delete(p_token bytea, p_id uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','support']); k text; begin
  delete from public.site_submissions where id = p_id returning kind into k;
  if k is null then return false; end if;
  insert into public.audit_events(actor_admin_id, action, target, meta)
  values (a, 'admin.site_submission_delete', p_id::text, pg_catalog.jsonb_build_object('kind', k));
  return true;
end $$;

-- ---------- support grants: the user's side (identity = app.user_id of the request) ----------
create function me_support_grant_create(p_minutes int, p_note text) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); g uuid; nt text := nullif(pg_catalog.btrim(p_note), ''); begin
  if u is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_minutes is null or p_minutes not between 15 and 1440 then raise exception 'invalid minutes' using errcode = '22023'; end if;
  if nt is not null and length(nt) > 200 then raise exception 'note too long' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('support_grant:' || u::text, 2));
  if (select count(*) from public.support_grants where user_id = u and revoked_at is null and expires_at > pg_catalog.now()) >= 5 then
    raise exception 'too many active grants' using errcode = '54000';
  end if;
  insert into public.support_grants(user_id, note, expires_at)
  values (u, nt, pg_catalog.now() + pg_catalog.make_interval(mins => p_minutes)) returning id into g;
  insert into public.audit_events(actor_user_id, action, target, meta)
  values (u, 'support.grant_create', g::text, pg_catalog.jsonb_build_object('minutes', p_minutes));
  return g;
end $$;

-- Only the owner of the grant can revoke it; anyone else gets false (indistinguishable from "no such grant").
create function me_support_grant_revoke(p_id uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); n int; begin
  if u is null then raise exception 'not signed in' using errcode = '42501'; end if;
  update public.support_grants set revoked_at = pg_catalog.now() where id = p_id and user_id = u and revoked_at is null;
  get diagnostics n = row_count;
  if n = 0 then return false; end if;
  insert into public.audit_events(actor_user_id, action, target, meta) values (u, 'support.grant_revoke', p_id::text, '{}'::jsonb);
  return true;
end $$;

create function me_support_grants_list() returns table (id uuid, note text, created_at timestamptz, expires_at timestamptz, revoked_at timestamptz, active boolean)
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); begin
  if u is null then raise exception 'not signed in' using errcode = '42501'; end if;
  return query select g.id, g.note, g.created_at, g.expires_at, g.revoked_at, (g.revoked_at is null and g.expires_at > pg_catalog.now())
               from public.support_grants g where g.user_id = u order by g.created_at desc, g.id limit 50;
end $$;

-- ---------- support grants: the admin's side ----------
-- Minimal view: household role and kind, counts and the last activity date. No amounts, memos, names or entries.
-- Without an unexpired, unrevoked grant from that user the function returns no row (the API answers 403 no_grant)
-- and records the denied attempt. It returns no row rather than raising so the audit row commits.
create function admin_user_overview(p_token bytea, p_user uuid)
returns table (user_id uuid, grant_id uuid, grant_expires_at timestamptz, households jsonb, account_count bigint, entry_count bigint, last_activity_on date)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','support']); g public.support_grants; hs uuid[]; begin
  select * into g from public.support_grants x
   where x.user_id = p_user and x.revoked_at is null and x.expires_at > pg_catalog.now()
   order by x.expires_at desc limit 1;
  if g.id is null then
    insert into public.audit_events(actor_admin_id, action, target, meta)
    values (a, 'admin.user_overview_denied', p_user::text, pg_catalog.jsonb_build_object('reason', 'no_grant'));
    return;
  end if;
  select pg_catalog.array_agg(m.household_id) into hs from public.memberships m where m.user_id = p_user;
  insert into public.audit_events(actor_admin_id, action, target, meta)
  values (a, 'admin.user_overview', p_user::text, pg_catalog.jsonb_build_object('grant', g.id));
  return query select p_user, g.id, g.expires_at,
    coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', h.id, 'kind', h.kind, 'role', m.role) order by h.created_at, h.id)
              from public.memberships m join public.households h on h.id = m.household_id where m.user_id = p_user), '[]'::jsonb),
    (select count(*) from public.accounts x where x.household_id = any(coalesce(hs, '{}'::uuid[]))),
    (select count(*) from public.journal_entries x where x.household_id = any(coalesce(hs, '{}'::uuid[]))),
    (select max(x.created_at)::date from public.journal_entries x where x.household_id = any(coalesce(hs, '{}'::uuid[])));
end $$;

-- ---------- business P&L ----------
create function admin_pnl_line_add(p_token bytea, p_period text, p_category text, p_amount bigint, p_basis text, p_kind text, p_note text) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','finance']); new_id uuid; begin
  insert into public.biz_pnl_lines(period, category, amount, basis, kind, source, note, created_by)
  values (p_period, p_category, p_amount, p_basis, p_kind, 'manual', nullif(pg_catalog.btrim(p_note), ''), a) returning biz_pnl_lines.id into new_id;
  insert into public.audit_events(actor_admin_id, action, target, meta)
  values (a, 'admin.pnl_line_add', new_id::text, pg_catalog.jsonb_build_object('period', p_period, 'category', p_category, 'basis', p_basis, 'kind', p_kind));
  return new_id;
end $$;

-- All-or-nothing: one statement-level transaction (the function), any bad row raises with its 1-based row number and
-- nothing is stored. Rows: [{period, category, amount (digits), basis, kind, ref, note}]. ref is required so a re-import
-- is idempotent; a row whose (source, ref) already exists is skipped, not duplicated.
create function admin_pnl_import(p_token bytea, p_filename text, p_rows jsonb) returns table (inserted int, skipped int)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','finance']); r record; src text; n int; ins int := 0; skp int := 0; amt numeric; begin
  if p_filename is null or p_filename !~ '^[A-Za-z0-9._ -]{1,100}$' then raise exception 'invalid filename' using errcode = '22023'; end if;
  if p_rows is null or pg_catalog.jsonb_typeof(p_rows) <> 'array' or pg_catalog.jsonb_array_length(p_rows) not between 1 and 2000 then
    raise exception 'rows must be an array of 1 to 2000 items' using errcode = '22023';
  end if;
  src := 'csv:' || p_filename;
  for r in select e.value v, e.ordinality i from pg_catalog.jsonb_array_elements(p_rows) with ordinality e loop
    if pg_catalog.jsonb_typeof(r.v) <> 'object' then raise exception 'invalid row %: not an object', r.i using errcode = '22023'; end if;
    if coalesce(r.v->>'period', '') !~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$' then raise exception 'invalid row %: period', r.i using errcode = '22023'; end if;
    if coalesce(r.v->>'category', '') not in ('revenue_subscription','revenue_other','cost_infrastructure','cost_people','cost_marketing','cost_other') then
      raise exception 'invalid row %: category', r.i using errcode = '22023'; end if;
    if coalesce(r.v->>'amount', '') !~ '^[0-9]{1,16}$' then raise exception 'invalid row %: amount', r.i using errcode = '22023'; end if;
    amt := (r.v->>'amount')::numeric;
    if amt > 9007199254740991 then raise exception 'invalid row %: amount', r.i using errcode = '22023'; end if;
    if coalesce(r.v->>'basis', '') not in ('cash','accrual') then raise exception 'invalid row %: basis', r.i using errcode = '22023'; end if;
    if coalesce(r.v->>'kind', '') not in ('actual','forecast') then raise exception 'invalid row %: kind', r.i using errcode = '22023'; end if;
    if length(coalesce(r.v->>'ref', '')) not between 1 and 100 then raise exception 'invalid row %: ref', r.i using errcode = '22023'; end if;
    if length(coalesce(r.v->>'note', '')) > 500 then raise exception 'invalid row %: note', r.i using errcode = '22023'; end if;
    insert into public.biz_pnl_lines(period, category, amount, basis, kind, source, source_ref, note, created_by)
    values (r.v->>'period', r.v->>'category', amt::bigint, r.v->>'basis', r.v->>'kind', src, r.v->>'ref', nullif(pg_catalog.btrim(r.v->>'note'), ''), a)
    on conflict (source, source_ref) where source_ref is not null do nothing;
    get diagnostics n = row_count;
    if n = 1 then ins := ins + 1; else skp := skp + 1; end if;
  end loop;
  insert into public.audit_events(actor_admin_id, action, target, meta)
  values (a, 'admin.pnl_import', src, pg_catalog.jsonb_build_object('rows', pg_catalog.jsonb_array_length(p_rows), 'inserted', ins, 'skipped', skp));
  return query select ins, skp;
end $$;

-- Aggregated totals only for (month, category, kind) that have at least one row: a missing combination yields NO row
-- (the API reports it as null, never zero). Totals are exact (numeric sums returned as text).
create function admin_pnl_report(p_token bytea, p_from text, p_to text, p_basis text, p_export boolean)
returns table (month text, category text, kind text, total text)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','finance']); begin
  if p_from !~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$' or p_to !~ '^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$' or p_from > p_to then
    raise exception 'invalid range' using errcode = '22023';
  end if;
  if p_basis not in ('cash','accrual') then raise exception 'invalid basis' using errcode = '22023'; end if;
  insert into public.audit_events(actor_admin_id, action, target, meta)
  values (a, case when p_export then 'admin.pnl_export' else 'admin.pnl_read' end, 'biz_pnl_lines',
          pg_catalog.jsonb_build_object('from', p_from, 'to', p_to, 'basis', p_basis));
  return query select l.period, l.category, l.kind, sum(l.amount)::text
               from public.biz_pnl_lines l where l.basis = p_basis and l.period between p_from and p_to
               group by l.period, l.category, l.kind order by l.period, l.category, l.kind;
end $$;

-- ---------- privileges ----------
revoke execute on function admin_require(bytea, text[]),
  admin_site_submissions_list(bytea, text, int, timestamptz, uuid), admin_site_submission_delete(bytea, uuid),
  me_support_grant_create(int, text), me_support_grant_revoke(uuid), me_support_grants_list(),
  admin_user_overview(bytea, uuid), admin_pnl_line_add(bytea, text, text, bigint, text, text, text),
  admin_pnl_import(bytea, text, jsonb), admin_pnl_report(bytea, text, text, text, boolean) from public;
grant execute on function
  admin_site_submissions_list(bytea, text, int, timestamptz, uuid), admin_site_submission_delete(bytea, uuid),
  me_support_grant_create(int, text), me_support_grant_revoke(uuid), me_support_grants_list(),
  admin_user_overview(bytea, uuid), admin_pnl_line_add(bytea, text, text, bigint, text, text, text),
  admin_pnl_import(bytea, text, jsonb), admin_pnl_report(bytea, text, text, text, boolean) to vioi_app;

do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;
