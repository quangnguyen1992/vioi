-- 0008: rate limits shared by every API instance (M7).
--
-- The API runs as many short-lived instances (Next.js route handlers on Vercel), so an in-process counter only
-- limits one instance. Counters therefore live here. Fixed-window counters keyed by (bucket, sha256(key)):
-- the caller passes the raw key (IP or lowercased email, or an opaque id) to rate_limit_hit(); only its sha256
-- is stored, never the value. The runtime role gets no table access at all: RLS is on with no policies and no
-- grants; rows are reached only through the SECURITY DEFINER function below.
--
-- rate_limit_hit() counts one hit and returns 0 when the call is within the limit, or the number of seconds
-- until the window ends (>= 1) when it is over. It does NOT raise, so the increment survives even when the
-- caller then aborts its own transaction; the API calls it in a short transaction of its own and answers 429.
-- Rejected calls still count (a client that keeps hammering stays blocked until it stops for a window).
-- Expired windows are deleted opportunistically (at most 25 rows per call), so no cron is needed.

create table rate_limits (
  bucket text not null check (bucket ~ '^[a-z0-9_.:-]{1,48}$'),
  key_hash bytea not null check (octet_length(key_hash) = 32),
  window_start timestamptz not null,
  window_end timestamptz not null,
  hits int not null check (hits > 0),
  primary key (bucket, key_hash, window_start)
);
create index rate_limits_expiry on rate_limits (window_end);

alter table rate_limits enable row level security;
-- deliberately no policies and no grants: vioi_app cannot read or write this table directly.
comment on table rate_limits is 'Fixed-window rate-limit counters shared by all API instances. key_hash = sha256(raw key); raw IPs and addresses are never stored. Touched only by rate_limit_hit().';

create function rate_limit_hit(p_bucket text, p_key text, p_limit int, p_window_seconds int) returns int
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  t timestamptz := pg_catalog.clock_timestamp();
  w timestamptz; wend timestamptz; n int;
begin
  if p_bucket is null or p_bucket !~ '^[a-z0-9_.:-]{1,48}$' then raise exception 'invalid bucket' using errcode = '22023'; end if;
  if p_key is null or pg_catalog.length(p_key) not between 1 and 320 then raise exception 'invalid key' using errcode = '22023'; end if;
  if p_limit is null or p_limit not between 1 and 1000000 then raise exception 'invalid limit' using errcode = '22023'; end if;
  if p_window_seconds is null or p_window_seconds not between 1 and 86400 then raise exception 'invalid window' using errcode = '22023'; end if;

  w := pg_catalog.to_timestamp(pg_catalog.floor(pg_catalog.date_part('epoch', t) / p_window_seconds) * p_window_seconds);
  wend := w + pg_catalog.make_interval(secs => p_window_seconds);

  -- opportunistic cleanup of expired windows (bounded work per call)
  delete from public.rate_limits r where (r.bucket, r.key_hash, r.window_start) in
    (select e.bucket, e.key_hash, e.window_start from public.rate_limits e where e.window_end < t order by e.window_end limit 25);

  insert into public.rate_limits(bucket, key_hash, window_start, window_end, hits)
  values (p_bucket, pg_catalog.sha256(pg_catalog.convert_to(p_key, 'UTF8')), w, wend, 1)
  on conflict (bucket, key_hash, window_start) do update set hits = public.rate_limits.hits + 1
  returning hits into n;

  if n <= p_limit then return 0; end if;
  return greatest(1, pg_catalog.ceil(pg_catalog.date_part('epoch', wend - t))::int);
end $$;

revoke execute on function rate_limit_hit(text, text, int, int) from public;
grant execute on function rate_limit_hit(text, text, int, int) to vioi_app;

do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;
