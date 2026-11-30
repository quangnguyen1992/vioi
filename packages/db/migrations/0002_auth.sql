-- 0002: passwordless identity (email OTP), revocable sessions, admin identities with TOTP, audit log.
-- Trust boundary: the API never holds owner rights. Auth tables have RLS enabled and NO policy for vioi_app,
-- so the runtime role cannot read or write them directly; it can only call the security-definer functions
-- below, each of which does one narrowly checked operation. Secrets never reach the database in clear:
-- the API sends HMAC-SHA256(pepper, ...) of OTP codes and SHA-256 of session tokens; TOTP seeds are
-- AES-256-GCM encrypted by the API before storage.

create table auth_challenges (
  id uuid primary key default gen_random_uuid(),
  audience text not null check (audience in ('consumer','admin')),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254 and email = lower(email)),
  code_hash bytea not null check (length(code_hash) = 32),
  attempts int not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  bound_at timestamptz,                    -- set when a consumed challenge has opened a session (once only)
  created_at timestamptz not null default now()
);
create index on auth_challenges (email, created_at);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash bytea not null unique check (length(token_hash) = 32),
  device text check (length(device) <= 120),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index on sessions (user_id);

create table admin_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and length(email) <= 254),
  role text not null check (role in ('owner','editor','support','finance')),
  totp_secret_enc bytea not null,          -- AES-256-GCM(iv|tag|ciphertext) by the API; key never in the DB
  totp_last_step bigint not null default 0, -- replay protection: a TOTP step is accepted at most once
  disabled_at timestamptz,
  created_at timestamptz not null default now()
);
create table admin_sessions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references admin_users(id) on delete cascade,
  token_hash bytea not null unique check (length(token_hash) = 32),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

-- append-only audit trail; written only through audit_log(), never updated or deleted
create table audit_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_user_id uuid,
  actor_admin_id uuid,
  action text not null check (action ~ '^[a-z][a-z0-9_.]{2,63}$'),
  target text check (length(target) <= 200),
  meta jsonb not null default '{}'::jsonb check (pg_column_size(meta) <= 4096)
);
create trigger audit_events_immutable before update or delete on audit_events for each row execute function forbid_mutation();

alter table auth_challenges enable row level security;
alter table sessions enable row level security;
alter table admin_users enable row level security;
alter table admin_sessions enable row level security;
alter table audit_events enable row level security;
-- deliberately no policies: vioi_app has no direct access to these tables.

-- consumer actions: the actor is always the request's app.user_id
create function audit_log(p_action text, p_target text, p_meta jsonb) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into public.audit_events(actor_user_id, action, target, meta)
  values (public.app_user_id(), p_action, p_target, coalesce(p_meta, '{}'::jsonb)) $$;

-- admin actions: the actor is proven by the admin session token
create function admin_audit_log(p_token_hash bytea, p_action text, p_target text, p_meta jsonb) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid; begin
  select r.admin_id into a from public.admin_session_resolve(p_token_hash) r;
  if a is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into public.audit_events(actor_admin_id, action, target, meta) values (a, p_action, p_target, coalesce(p_meta, '{}'::jsonb));
end $$;

-- Issue a one-time code. At most 5 challenges per email and audience per 15 minutes (fail closed: raises).
create function auth_challenge_issue(p_audience text, p_email text, p_code_hash bytea, p_ttl_seconds int) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare cid uuid; begin
  if p_ttl_seconds not between 60 and 900 then raise exception 'invalid ttl' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_audience || ':' || p_email, 0));
  if (select count(*) from public.auth_challenges where email = p_email and audience = p_audience
      and created_at > pg_catalog.now() - interval '15 minutes') >= 5 then
    raise exception 'too many codes requested' using errcode = 'P0429';
  end if;
  -- admin codes are only issued for an active admin; the API returns the same response either way
  if p_audience = 'admin' and not exists (select 1 from public.admin_users where email = p_email and disabled_at is null) then
    return null;
  end if;
  insert into public.auth_challenges(audience, email, code_hash, expires_at)
  values (p_audience, p_email, p_code_hash, pg_catalog.now() + pg_catalog.make_interval(secs => p_ttl_seconds)) returning id into cid;
  return cid;
end $$;

-- Check a code. Returns the challenge row on success (and consumes it), null otherwise. Wrong codes count
-- towards 5 attempts and are committed (the function returns null instead of raising).
create function auth_challenge_check(p_audience text, p_challenge uuid, p_code_hash bytea) returns public.auth_challenges
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c public.auth_challenges; begin
  select * into c from public.auth_challenges where id = p_challenge and audience = p_audience for update;
  if not found or c.consumed_at is not null or c.expires_at <= pg_catalog.now() or c.attempts >= 5 then return null; end if;
  if c.code_hash <> p_code_hash then
    update public.auth_challenges set attempts = attempts + 1 where id = c.id;
    return null;
  end if;
  update public.auth_challenges set consumed_at = pg_catalog.now() where id = c.id returning * into c;
  return c;
end $$;

-- Consumer email sign-in: the code is verified here, so the runtime role cannot mint a session without it.
-- Links only by verified identity (provider 'email', subject = verified address); a new subject creates a
-- new user with a personal household. Returns one row (user_id, session_id, created) or no row.
create function auth_email_sign_in(p_challenge uuid, p_code_hash bytea, p_token_hash bytea, p_ttl_seconds int, p_device text)
returns table (user_id uuid, session_id uuid, created boolean)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c public.auth_challenges; u uuid; h uuid; s uuid; isnew boolean := false; begin
  if p_ttl_seconds not between 300 and 7776000 then raise exception 'invalid ttl' using errcode = '22023'; end if;
  c := public.auth_challenge_check('consumer', p_challenge, p_code_hash);
  if c.id is null then return; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('email:' || c.email, 1));
  select i.user_id into u from public.identities i where i.provider = 'email' and i.subject = c.email;
  if u is null then
    insert into public.users default values returning id into u;
    insert into public.identities(user_id, provider, subject) values (u, 'email', c.email);
    insert into public.households(name, kind) values ('Cá nhân', 'personal') returning id into h;
    insert into public.memberships(household_id, user_id, role) values (h, u, 'owner');
    isnew := true;
  end if;
  insert into public.sessions(user_id, token_hash, device, expires_at)
  values (u, p_token_hash, nullif(left(p_device, 120), ''), pg_catalog.now() + pg_catalog.make_interval(secs => p_ttl_seconds)) returning id into s;
  update public.auth_challenges set bound_at = pg_catalog.now() where id = c.id;
  insert into public.audit_events(actor_user_id, action, target, meta) values (u, 'auth.sign_in', 'email', pg_catalog.jsonb_build_object('session', s, 'new_user', isnew));
  return query select u, s, isnew;
end $$;

-- Resolve a bearer token. Expired or revoked sessions resolve to nothing.
create function auth_session_resolve(p_token_hash bytea) returns table (user_id uuid, session_id uuid)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin
  return query
    update public.sessions x set last_seen_at = pg_catalog.now()
    where x.token_hash = p_token_hash and x.revoked_at is null and x.expires_at > pg_catalog.now()
    returning x.user_id, x.id;
end $$;

-- The caller's own sessions (never token hashes).
create function auth_sessions_mine() returns table (id uuid, device text, created_at timestamptz, last_seen_at timestamptz, expires_at timestamptz)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select id, device, created_at, last_seen_at, expires_at from public.sessions
  where user_id = public.app_user_id() and revoked_at is null and expires_at > pg_catalog.now() order by last_seen_at desc $$;

-- Revoke one of the caller's sessions (or, with p_all_except, all others). Returns how many were revoked.
create function auth_session_revoke(p_session uuid, p_all_except uuid default null) returns int
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n int; u uuid := public.app_user_id(); begin
  if u is null then raise exception 'not signed in' using errcode = '42501'; end if;
  update public.sessions set revoked_at = pg_catalog.now()
  where user_id = u and revoked_at is null
    and (case when p_all_except is not null then id <> p_all_except else id = p_session end);
  get diagnostics n = row_count;
  insert into public.audit_events(actor_user_id, action, target, meta) values (u, 'auth.session_revoke', coalesce(p_session, p_all_except)::text, pg_catalog.jsonb_build_object('count', n, 'others', p_all_except is not null));
  return n;
end $$;

-- ---------- admin ----------
-- Provisioned only by the migration owner (scripts/admin-create.mjs), never through the API.
-- Step 1: email code. Returns the admin's encrypted TOTP seed only after a correct email code, so the API
-- never learns whether an address is an admin before the first factor passes.
create function admin_first_factor(p_challenge uuid, p_code_hash bytea) returns table (admin_id uuid, totp_secret_enc bytea, totp_last_step bigint)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c public.auth_challenges; begin
  c := public.auth_challenge_check('admin', p_challenge, p_code_hash);
  if c.id is null then return; end if;
  return query select a.id, a.totp_secret_enc, a.totp_last_step from public.admin_users a where a.email = c.email and a.disabled_at is null;
end $$;

-- Step 2: the API verified the TOTP code for step p_step. Requires the consumed admin challenge for the same
-- admin (within 10 minutes, bound once) and a step newer than the last accepted one (no replay).
create function admin_sign_in(p_challenge uuid, p_admin uuid, p_step bigint, p_token_hash bytea, p_ttl_seconds int) returns uuid
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare s uuid; begin
  if p_ttl_seconds not between 300 and 43200 then raise exception 'invalid ttl' using errcode = '22023'; end if;
  update public.auth_challenges c set bound_at = pg_catalog.now()
  from public.admin_users a
  where c.id = p_challenge and c.audience = 'admin' and c.consumed_at > pg_catalog.now() - interval '10 minutes'
    and c.bound_at is null and a.id = p_admin and a.email = c.email and a.disabled_at is null;
  if not found then raise exception 'first factor missing or already used' using errcode = '42501'; end if;
  update public.admin_users set totp_last_step = p_step where id = p_admin and totp_last_step < p_step;
  if not found then raise exception 'totp step already used' using errcode = '42501'; end if;
  insert into public.admin_sessions(admin_id, token_hash, expires_at)
  values (p_admin, p_token_hash, pg_catalog.now() + pg_catalog.make_interval(secs => p_ttl_seconds)) returning id into s;
  insert into public.audit_events(actor_admin_id, action, target) values (p_admin, 'admin.sign_in', s::text);
  return s;
end $$;

create function admin_session_resolve(p_token_hash bytea) returns table (admin_id uuid, session_id uuid, role text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select s.admin_id, s.id, a.role from public.admin_sessions s join public.admin_users a on a.id = s.admin_id
  where s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > pg_catalog.now() and a.disabled_at is null $$;

create function admin_session_revoke(p_token_hash bytea) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  update public.admin_sessions set revoked_at = pg_catalog.now() where token_hash = p_token_hash and revoked_at is null $$;

-- Audit trail readable by owner-role admins only, proven by their session token.
create function admin_audit_recent(p_token_hash bytea, p_limit int) returns setof public.audit_events
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$ begin
  if not exists (select 1 from public.admin_session_resolve(p_token_hash) r where r.role = 'owner') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query select * from public.audit_events order by id desc limit least(greatest(p_limit, 1), 500);
end $$;

-- ---------- privileges ----------
revoke execute on function auth_challenge_check(text, uuid, bytea), audit_log(text, text, jsonb), admin_audit_log(bytea, text, text, jsonb), auth_challenge_issue(text, text, bytea, int),
  auth_email_sign_in(uuid, bytea, bytea, int, text), auth_session_resolve(bytea),
  auth_sessions_mine(), auth_session_revoke(uuid, uuid), admin_first_factor(uuid, bytea), admin_sign_in(uuid, uuid, bigint, bytea, int),
  admin_session_resolve(bytea), admin_session_revoke(bytea), admin_audit_recent(bytea, int) from public;
grant execute on function audit_log(text, text, jsonb), admin_audit_log(bytea, text, text, jsonb), auth_challenge_issue(text, text, bytea, int),
  auth_email_sign_in(uuid, bytea, bytea, int, text), auth_session_resolve(bytea),
  auth_sessions_mine(), auth_session_revoke(uuid, uuid), admin_first_factor(uuid, bytea), admin_sign_in(uuid, uuid, bigint, bytea, int),
  admin_session_resolve(bytea), admin_session_revoke(bytea), admin_audit_recent(bytea, int) to vioi_app;

do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;
