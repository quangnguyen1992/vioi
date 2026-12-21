-- 0012: opt-in AI category suggestions.
-- When quick input cannot place a transaction from the person's history or the keyword rules, Vioi may ask an AI
-- model to pick one of the book's own categories. That sends the typed text and the category names to a processor
-- (Anthropic), so it needs its own consent, off until the person turns it on and withdrawable at any time.
-- The AI never sees amounts, balances or other entries, never posts anything, and its answer is only a suggestion.
-- Usage is counted per person per calendar month (Vietnam time) so the monthly allowance holds across instances.

alter table consent_events drop constraint consent_events_kind_check;
alter table consent_events add constraint consent_events_kind_check check (kind in ('terms','privacy','marketing_email','ai_assist'));
alter table consent_events drop constraint consent_events_check;
alter table consent_events add constraint consent_events_check check (kind in ('marketing_email','ai_assist') or granted);

create or replace function me_consent_record(p_kind text, p_version text, p_granted boolean, p_source text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); l public.consent_events; begin
  if u is null or not exists (select 1 from public.users x where x.id = u and x.deleted_at is null) then
    raise exception 'not signed in' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('terms','privacy','marketing_email','ai_assist') or p_granted is null or p_source is null or p_source not in ('web','app') then
    raise exception 'invalid consent' using errcode = '22023'; end if;
  if p_version is null or p_version !~ '^[A-Za-z0-9._-]{1,40}$' then raise exception 'invalid version' using errcode = '22023'; end if;
  if p_kind not in ('marketing_email','ai_assist') and p_granted is not true then raise exception 'terms and privacy cannot be withdrawn here' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('consent:' || u::text, 4));
  select * into l from public.consent_events c where c.user_id = u and c.kind = p_kind order by c.id desc limit 1;
  if l.id is not null and l.version = p_version and l.granted = p_granted then return; end if;
  insert into public.consent_events(user_id, kind, version, granted, source) values (u, p_kind, p_version, p_granted, p_source);
  insert into public.audit_events(actor_user_id, action, target, meta)
  values (u, 'consent.record', p_kind, pg_catalog.jsonb_build_object('version', p_version, 'granted', p_granted, 'source', p_source));
end $$;

-- Current state per kind. Always four rows; a kind never recorded is not granted (marketing_email and ai_assist are opt-in).
create or replace function me_consents() returns table (kind text, version text, granted boolean, at timestamptz, source text, recorded boolean)
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); begin
  if u is null then raise exception 'not signed in' using errcode = '42501'; end if;
  return query
    select k.kind, l.version, coalesce(l.granted, false), l.at, l.source, l.id is not null
      from (values ('terms', 1), ('privacy', 2), ('marketing_email', 3), ('ai_assist', 4)) as k(kind, ord)
      left join lateral (select c.* from public.consent_events c where c.user_id = u and c.kind = k.kind order by c.id desc limit 1) l on true
     order by k.ord;
end $$;

create table ai_usage (
  user_id uuid not null references users(id) on delete cascade,
  month date not null,
  used int not null default 0 check (used >= 0),
  primary key (user_id, month)
);
alter table ai_usage enable row level security;   -- no policies: only the function below touches it

-- Takes one AI suggestion from the caller's monthly allowance. Returns false (and counts nothing) when consent is
-- not granted or the allowance is used up. The caller is app_user_id(); no user id is ever a parameter.
create function ai_assist_take(p_limit int) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); m date := pg_catalog.date_trunc('month', pg_catalog.timezone('Asia/Ho_Chi_Minh', pg_catalog.now()))::date; ok boolean; begin
  if u is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_limit is null or p_limit < 0 or p_limit > 10000 then raise exception 'invalid limit' using errcode = '22023'; end if;
  select coalesce((select c.granted from public.consent_events c where c.user_id = u and c.kind = 'ai_assist' order by c.id desc limit 1), false) into ok;
  if not ok then return false; end if;
  insert into public.ai_usage(user_id, month, used) values (u, m, 1)
    on conflict (user_id, month) do update set used = public.ai_usage.used + 1 where public.ai_usage.used < p_limit;
  return found;
end $$;

-- How many suggestions the caller used this month (for the settings screen).
create function ai_assist_used() returns int
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select a.used from public.ai_usage a where a.user_id = public.app_user_id()
    and a.month = pg_catalog.date_trunc('month', pg_catalog.timezone('Asia/Ho_Chi_Minh', pg_catalog.now()))::date), 0)
$$;

revoke execute on function ai_assist_take(int), ai_assist_used() from public;
grant execute on function ai_assist_take(int), ai_assist_used() to vioi_app;
