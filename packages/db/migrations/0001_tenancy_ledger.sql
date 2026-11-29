-- 0001: tenancy + double-entry ledger with database-enforced invariants (rev. after Codex review m0-1).
-- Invariants (ARCHITECTURE.md): money is bigint minor units + ISO currency; journal entries balance;
-- posted entries are immutable (correct via reversal); idempotency per household; every tenant row is
-- protected by RLS keyed on the request's app.user_id; no line may be both debit and credit.


-- ---------- roles ----------
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'vioi_app') then create role vioi_app nologin; end if;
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
  owner_user_id uuid references users(id),               -- set => private to that user
  visibility text not null default 'shared' check (visibility in ('shared','private')),
  name text not null check (length(name) between 1 and 80),
  type text not null check (type in ('asset','liability','income','expense','equity')),
  currency char(3) not null default 'VND' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  check (visibility = 'shared' or owner_user_id is not null),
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
create index on journal_lines (entry_id);
create index on journal_lines (account_id);

-- Invariant checks run as the migration owner (security definer, exempt from RLS) so they see every line,
-- not only the caller's visible ones. They are deferred to commit so lines can be inserted one by one.

-- per entry: >= 2 lines, balanced, one currency, visibility rule for private accounts
create function check_entry_balanced() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare d numeric; c numeric; n int; e uuid := coalesce(new.entry_id, old.entry_id); j public.journal_entries; begin
  select * into j from public.journal_entries where id = e;
  select coalesce(sum(debit),0), coalesce(sum(credit),0), count(*) into d, c, n from public.journal_lines where entry_id = e;
  if n < 2 or d <> c or d = 0 then
    raise exception 'journal entry % unbalanced (debit %, credit %, lines %)', e, d, c, n using errcode = '23514';
  end if;
  if exists (select 1 from public.journal_lines l where l.entry_id = e and l.currency <> j.currency) then
    raise exception 'journal entry % mixes currencies', e using errcode = '23514';
  end if;
  if exists (select 1 from public.journal_lines l join public.accounts a on a.id = l.account_id
             where l.entry_id = e and a.visibility = 'private' and (j.visibility <> 'private' or a.owner_user_id <> j.created_by)) then
    raise exception 'journal entry % touches a private account: it must be private and created by that account''s owner', e using errcode = '23514';
  end if;
  if j.visibility = 'private' and not exists (select 1 from public.journal_lines l join public.accounts a on a.id = l.account_id
             where l.entry_id = e and a.visibility = 'private') then
    raise exception 'private journal entry % must touch a private account', e using errcode = '23514';
  end if;
  return null;
end $$;
create constraint trigger journal_lines_balanced after insert or update or delete on journal_lines
  deferrable initially deferred for each row execute function check_entry_balanced();

-- per entry header: has lines; a reversal exactly negates its target per account (same currency and visibility)
create function check_entry_complete() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare o public.journal_entries; begin
  if not exists (select 1 from public.journal_lines where entry_id = new.id) then
    raise exception 'journal entry % has no lines', new.id using errcode = '23514';
  end if;
  if new.reverses_entry_id is not null then
    select * into o from public.journal_entries where id = new.reverses_entry_id;
    if o.currency <> new.currency or o.visibility <> new.visibility then
      raise exception 'reversal % must match currency and visibility of entry %', new.id, o.id using errcode = '23514';
    end if;
    if exists (
      select 1 from
        (select account_id, sum(debit - credit) net from public.journal_lines where entry_id = o.id group by account_id) a
        full join
        (select account_id, sum(debit - credit) net from public.journal_lines where entry_id = new.id group by account_id) b
        using (account_id)
      where coalesce(a.net, 0) + coalesce(b.net, 0) <> 0) then
      raise exception 'reversal % does not exactly negate entry % per account', new.id, o.id using errcode = '23514';
    end if;
  end if;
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
-- RLS binds the runtime role vioi_app (never a table owner, never BYPASSRLS; asserted by tests). Tables are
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

-- ---------- privileges ----------
revoke execute on all functions in schema public from public;
grant usage on schema public to vioi_app;
grant select on users, identities, households, memberships to vioi_app;
grant select, insert on accounts, journal_entries, journal_lines to vioi_app;
grant execute on function app_user_id(), is_member(uuid), can_write(uuid) to vioi_app;
