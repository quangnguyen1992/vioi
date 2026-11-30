-- 0001: tenancy + double-entry ledger with database-enforced invariants (rev. after Codex review m0-1).
-- Invariants (ARCHITECTURE.md): money is bigint minor units + ISO currency; journal entries balance;
-- posted entries are immutable (correct via reversal); idempotency per household; every tenant row is
-- protected by RLS keyed on the request's app.user_id; no line may be both debit and credit.


-- ---------- roles ----------
-- vioi_app is the runtime role. RLS only protects tenants if no runtime principal can act as a superuser,
-- bypass RLS, or own (or become the owner of) the tables. runtime_role_violation() returns why a role is
-- unsafe, or null. It is checked here for a pre-existing vioi_app (fail closed) and, through
-- assert_runtime_session(), by the API on every pooled connection before it serves a request.
-- runtime_grants is the explicit allowlist of table privileges the runtime role may hold; each migration
-- adds its rows. Any other effective table or sequence privilege (including ones that arrive through
-- ALTER DEFAULT PRIVILEGES, PUBLIC or inherited grants) is a violation.
create table runtime_grants (
  table_name name not null,
  privilege text not null check (privilege in ('SELECT','INSERT','UPDATE','DELETE')),
  primary key (table_name, privilege)
);

-- Checked for the role, every role it can become (MEMBER covers INHERIT and SET grants) and PUBLIC.
-- Security definer only so it can read runtime_grants; it reads catalogs and that table, nothing else.
create function runtime_role_violation(r name) returns text language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case
    when not exists (select 1 from pg_catalog.pg_roles where rolname = r) then 'role does not exist'
    when exists (select 1 from pg_catalog.pg_roles x where (x.rolsuper or x.rolbypassrls) and pg_catalog.pg_has_role(r, x.oid, 'MEMBER'))
      then 'can act as a superuser or BYPASSRLS role'
    when exists (select 1 from pg_catalog.pg_roles x where (x.rolcreaterole or x.rolreplication or x.rolcreatedb) and pg_catalog.pg_has_role(r, x.oid, 'MEMBER'))
      then 'can act as a role with CREATEROLE, CREATEDB or REPLICATION'
    when exists (select 1 from pg_catalog.pg_roles x where x.rolname like 'pg\_%' and pg_catalog.pg_has_role(r, x.oid, 'MEMBER'))
      then 'is a member of a predefined pg_* role (database owner, server files or programs, all data, ...)'
    when exists (select 1 from pg_catalog.pg_database d where d.datname = pg_catalog.current_database() and pg_catalog.pg_has_role(r, d.datdba, 'MEMBER'))
      then 'owns, or can become the owner of, the database'
    when exists (select 1 from pg_catalog.pg_namespace n where n.nspname = 'public' and pg_catalog.pg_has_role(r, n.nspowner, 'MEMBER'))
      then 'owns, or can become the owner of, schema public'
    when pg_catalog.has_schema_privilege(r, 'public', 'CREATE')
      then 'can create objects in schema public'
    when exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                 where n.nspname = 'public' and pg_catalog.pg_has_role(r, c.relowner, 'MEMBER'))
      then 'owns, or can become the owner of, a table in schema public'
    when exists (select 1 from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and pg_catalog.pg_has_role(r, p.proowner, 'MEMBER'))
      then 'owns, or can become the owner of, a function in schema public'
    when exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                 cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) as p(priv)
                 where n.nspname = 'public' and c.relkind in ('r','p','v','m','f')
                   and pg_catalog.has_table_privilege(r, c.oid, p.priv)
                   and not exists (select 1 from public.runtime_grants g where g.table_name = c.relname and g.privilege = p.priv))
      then 'holds a table privilege outside the runtime allowlist'
    when exists (select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
                 cross join unnest(array['USAGE','SELECT','UPDATE']) as p(priv)
                 where n.nspname = 'public' and c.relkind = 'S' and pg_catalog.has_sequence_privilege(r, c.oid, p.priv))
      then 'holds a sequence privilege'
  end $$;

do $$ declare why text; begin
  if not exists (select 1 from pg_catalog.pg_roles where rolname = 'vioi_app') then
    create role vioi_app nologin nosuperuser nobypassrls nocreaterole noreplication;
  end if;
  why := public.runtime_role_violation('vioi_app');
  if why is not null then
    raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501';
  end if;
end $$;

-- ---------- identity & tenancy ----------
create table users (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  locale text not null default 'vi' check (locale in ('vi','en')),
  timezone text not null default 'Asia/Ho_Chi_Minh'
);
-- External IdP subject mapping. Never link accounts by unverified email.
create table identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null check (provider in ('clerk','apple','google','email','passkey')),
  subject text not null check (length(subject) between 1 and 255),
  created_at timestamptz not null default now(),
  unique (provider, subject)
);
create table households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 80),
  kind text not null default 'personal' check (kind in ('personal','family','group')),
  created_at timestamptz not null default now()
);
create table memberships (
  household_id uuid not null references households(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- current request user (set per transaction by the API: set local app.user_id = '<uuid>').
-- Helpers pin search_path (pg_temp last, so a temp object can never shadow them) and schema-qualify
-- every relation. EXECUTE is revoked from PUBLIC and granted only to the app role (end of file).
create function app_user_id() returns uuid language sql stable set search_path = pg_catalog, pg_temp as
$$ select nullif(pg_catalog.current_setting('app.user_id', true), '')::uuid $$;

-- security definer: runs as the migration owner, which is exempt from RLS (tables are not FORCEd; see RLS
-- section), so the membership lookup is never recursive regardless of whether the owner is a superuser.
create function is_member(h uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as
$$ select exists (select 1 from public.memberships m where m.household_id = h and m.user_id = public.app_user_id()) $$;
create function can_write(h uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as
$$ select exists (select 1 from public.memberships m where m.household_id = h and m.user_id = public.app_user_id() and m.role in ('owner','admin','member')) $$;

-- ---------- ledger ----------
create table accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  owner_user_id uuid references users(id),               -- private accounts only: their owner; null for shared
  visibility text not null default 'shared' check (visibility in ('shared','private')),
  name text not null check (length(name) between 1 and 80),
  type text not null check (type in ('asset','liability','income','expense','equity')),
  currency char(3) not null default 'VND' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  check ((visibility = 'shared' and owner_user_id is null) or (visibility = 'private' and owner_user_id is not null)),
  unique (id, household_id),
  unique (id, household_id, currency)
);

-- Largest amount shared code can represent exactly (Number.MAX_SAFE_INTEGER); keeps DB and finance-core aligned.
create domain money_minor as bigint check (value >= 0 and value <= 9007199254740991);

create table journal_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete restrict,
  created_by uuid not null references users(id),
  -- private: header (memo, creator, dates) visible only to created_by. Required when any line touches a
  -- private account; only that account's owner may create it. Shared-side lines stay visible (see lines_read).
  visibility text not null default 'shared' check (visibility in ('shared','private')),
  occurred_on date not null,
  memo text check (length(memo) <= 500),
  idempotency_key text not null check (length(idempotency_key) between 8 and 128),
  status text not null default 'posted' check (status in ('posted')),
  reverses_entry_id uuid,
  currency char(3) not null default 'VND' check (currency ~ '^[A-Z]{3}$'),
  created_txid xid8 not null,                              -- set by trigger; full 64-bit top-level txid
  created_at timestamptz not null default now(),
  unique (household_id, idempotency_key),
  unique (id, household_id),
  unique (reverses_entry_id),                             -- an entry can be reversed at most once
  check (reverses_entry_id is null or reverses_entry_id <> id),
  foreign key (reverses_entry_id, household_id) references journal_entries(id, household_id)  -- same household only
);

create table journal_lines (
  id bigint generated always as identity primary key,
  entry_id uuid not null,
  household_id uuid not null,
  account_id uuid not null,
  currency char(3) not null,
  debit money_minor not null default 0,
  credit money_minor not null default 0,
  check ((debit > 0) <> (credit > 0)),                    -- exactly one side, non-zero
  foreign key (entry_id, household_id) references journal_entries(id, household_id) on delete restrict,
  foreign key (account_id, household_id, currency) references accounts(id, household_id, currency)  -- no cross-tenant or cross-currency account
);
create index on journal_lines (entry_id, id);
create index on journal_lines (account_id);

-- Invariant checks run as the migration owner (security definer, exempt from RLS) so they see every line,
-- not only the caller's visible ones.

-- A reversal must be the exact mirror of its target: for every account, the reversal's total debit equals
-- the target's total credit and vice versa (gross legs, not only net), with the same currency and visibility.
-- Called after every line statement touching either entry and when the reversal header commits.
create function check_reversal(rev uuid) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r public.journal_entries; o public.journal_entries; begin
  select * into r from public.journal_entries where id = rev;
  if r.reverses_entry_id is null then return; end if;
  select * into o from public.journal_entries where id = r.reverses_entry_id;
  if o.currency <> r.currency or o.visibility <> r.visibility then
    raise exception 'reversal % must match currency and visibility of entry %', r.id, o.id using errcode = '23514';
  end if;
  if exists (
    select 1 from
      (select account_id, sum(debit) d, sum(credit) c from public.journal_lines where entry_id = o.id group by account_id) a
      full join
      (select account_id, sum(debit) d, sum(credit) c from public.journal_lines where entry_id = r.id group by account_id) b
      using (account_id)
    where coalesce(a.d, 0) <> coalesce(b.c, 0) or coalesce(a.c, 0) <> coalesce(b.d, 0)) then
    raise exception 'reversal % does not exactly mirror entry % per account', r.id, o.id using errcode = '23514';
  end if;
end $$;

-- Lines are validated once per INSERT statement (statement-level trigger with a transition table): every
-- entry touched by the statement is re-checked in full, together with its reversal links. Work is linear in
-- the number of lines (Codex m0-3: per-row deferred checks were quadratic). Contract: all lines of an entry
-- are inserted in one statement; a later statement adding lines re-validates the whole entry, so an entry is
-- never left unbalanced or a reversal non-mirroring at any statement boundary.
create function check_entries(ids uuid[]) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r record; begin
  for r in
    select j.id, j.visibility, j.created_by, j.currency,
           coalesce(sum(l.debit),0)::numeric d, coalesce(sum(l.credit),0)::numeric c, count(l.id) n,
           bool_or(l.currency <> j.currency) mixed,
           bool_or(a.visibility = 'private' and (j.visibility <> 'private' or a.owner_user_id <> j.created_by)) bad_private,
           coalesce(bool_or(a.visibility = 'private'), false) any_private
    from public.journal_entries j
    left join public.journal_lines l on l.entry_id = j.id
    left join public.accounts a on a.id = l.account_id
    where j.id = any(ids) group by j.id
  loop
    if r.n < 2 or r.d <> r.c or r.d = 0 then
      raise exception 'journal entry % unbalanced (debit %, credit %, lines %)', r.id, r.d, r.c, r.n using errcode = '23514';
    end if;
    if r.d > 9007199254740991 then  -- same limit as finance-core journalBalance (Number.MAX_SAFE_INTEGER)
      raise exception 'journal entry % total % exceeds the supported maximum', r.id, r.d using errcode = '23514';
    end if;
    if r.mixed then raise exception 'journal entry % mixes currencies', r.id using errcode = '23514'; end if;
    if r.bad_private then
      raise exception 'journal entry % touches a private account: it must be private and created by that account''s owner', r.id using errcode = '23514';
    end if;
    if r.visibility = 'private' and not r.any_private then
      raise exception 'private journal entry % must touch a private account', r.id using errcode = '23514';
    end if;
    perform public.check_reversal(r.id);
  end loop;
  perform public.check_reversal(x.id) from public.journal_entries x where x.reverses_entry_id = any(ids);
end $$;

create function check_lines_statement() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  perform public.check_entries(array(select distinct entry_id from new_lines));
  return null;
end $$;
create trigger journal_lines_checked after insert on journal_lines
  referencing new table as new_lines for each statement execute function check_lines_statement();

-- per entry header: has lines; a reversal mirrors its target (check_reversal)
create function check_entry_complete() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if not exists (select 1 from public.journal_lines where entry_id = new.id) then
    raise exception 'journal entry % has no lines', new.id using errcode = '23514';
  end if;
  perform public.check_reversal(new.id);
  return null; end $$;
create constraint trigger journal_entries_complete after insert on journal_entries
  deferrable initially deferred for each row execute function check_entry_complete();

-- header insert: stamp the creating transaction; a reversal target must be visible to the caller
-- (invoker rights, so RLS decides: you cannot reverse what you cannot read)
create function stamp_entry() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$ begin
  new.created_txid := pg_catalog.pg_current_xact_id();
  if new.reverses_entry_id is not null and not exists (select 1 from public.journal_entries where id = new.reverses_entry_id) then
    raise exception 'entry % to reverse not found', new.reverses_entry_id using errcode = '42501';
  end if;
  return new; end $$;
create trigger journal_entries_stamp before insert on journal_entries for each row execute function stamp_entry();

-- immutability: posted history is append-only (corrections are reversal entries)
create function forbid_mutation() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$ begin
  raise exception '% is append-only; post a reversal instead', tg_table_name using errcode = '42501';
end $$;
create trigger journal_entries_immutable before update or delete on journal_entries for each row execute function forbid_mutation();
create trigger journal_lines_append_only before update or delete on journal_lines for each row execute function forbid_mutation();

-- lines may only be inserted in the (top-level) transaction that created the entry. pg_current_xact_id()
-- is the top-level 64-bit id even inside a savepoint, so nested transactions work and epochs are safe.
create function lines_insert_same_tx() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin
  if not exists (select 1 from public.journal_entries where id = new.entry_id and created_txid = pg_catalog.pg_current_xact_id()) then
    raise exception 'lines can only be added in the transaction that creates the entry' using errcode = '42501';
  end if; return new; end $$;
create trigger journal_lines_same_tx before insert on journal_lines for each row execute function lines_insert_same_tx();

-- ---------- RLS ----------
-- RLS binds the runtime role vioi_app (never a table owner, never BYPASSRLS; enforced by runtime_role_violation). Tables are
-- deliberately NOT FORCE'd: the security-definer helpers and invariant checks above run as the owner and must
-- see all rows. The migration owner is never used at runtime.
alter table households enable row level security;
alter table memberships enable row level security;
alter table accounts enable row level security;
alter table journal_entries enable row level security;
alter table journal_lines enable row level security;
alter table users enable row level security;
alter table identities enable row level security;

create policy users_self on users for select using (id = app_user_id());
create policy identities_self on identities for select using (user_id = app_user_id());
create policy households_member on households for select using (is_member(id));
create policy memberships_member on memberships for select using (is_member(household_id));

-- private accounts are visible only to their owner, even inside the household
create policy accounts_read on accounts for select using (is_member(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()));
create policy accounts_write on accounts for insert with check (can_write(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()));

-- private entry headers (memo, creator, dates) are visible only to their creator
create policy entries_read on journal_entries for select using (is_member(household_id) and (visibility = 'shared' or created_by = app_user_id()));
create policy entries_write on journal_entries for insert with check (can_write(household_id) and created_by = app_user_id());

-- A line is visible iff its account is visible to the caller. For a mixed private posting the household
-- therefore sees only the shared-side line (account, amount, entry id) and never the private header or side.
create policy lines_read on journal_lines for select using (
  is_member(household_id) and exists (select 1 from accounts a where a.id = account_id));
create policy lines_write on journal_lines for insert with check (
  can_write(household_id) and exists (select 1 from accounts a where a.id = account_id));

-- re-check now that the tables exist (ownership of any of them is a violation)
do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;

-- ---------- runtime session guard ----------
-- The API calls this once per pooled connection, before serving requests, and refuses to start on error.
-- It checks the login (session_user) and the active role, so a pool principal that could escalate to the
-- owner or bypass RLS fails closed. Invoker rights: it reads only world-readable catalogs.
create function assert_runtime_session() returns void language plpgsql stable set search_path = pg_catalog, pg_temp as $$
declare why text; begin
  if not pg_catalog.pg_has_role(session_user, 'vioi_app', 'MEMBER') then
    raise exception 'session user % is not a member of vioi_app', session_user using errcode = '42501';
  end if;
  why := coalesce(public.runtime_role_violation(session_user), public.runtime_role_violation(current_user));
  if why is not null then
    raise exception 'unsafe database session (% / %): %', session_user, current_user, why using errcode = '42501';
  end if;
end $$;

-- ---------- privileges ----------
-- Revoke only the functions this migration creates; other functions in the schema keep their ACLs.
revoke execute on function app_user_id(), is_member(uuid), can_write(uuid), runtime_role_violation(name),
  check_reversal(uuid), check_entries(uuid[]), check_lines_statement(), check_entry_complete(), stamp_entry(), forbid_mutation(),
  lines_insert_same_tx(), assert_runtime_session() from public;
grant usage on schema public to vioi_app;
grant select on users, identities, households, memberships to vioi_app;
grant select, insert on accounts, journal_entries, journal_lines to vioi_app;
grant execute on function app_user_id(), is_member(uuid), can_write(uuid), runtime_role_violation(name),
  assert_runtime_session() to vioi_app;
insert into runtime_grants(table_name, privilege) values
  ('users','SELECT'), ('identities','SELECT'), ('households','SELECT'), ('memberships','SELECT'),
  ('accounts','SELECT'), ('accounts','INSERT'), ('journal_entries','SELECT'), ('journal_entries','INSERT'),
  ('journal_lines','SELECT'), ('journal_lines','INSERT');
revoke all on runtime_grants from public;
revoke execute on function check_entries(uuid[]) from public;

-- final check: the effective privileges after this migration's grants (and any default privileges) are exactly allowed
do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;
