-- 0001: tenancy + double-entry ledger with database-enforced invariants.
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

-- current request user (set per transaction by the API: set local app.user_id = '<uuid>')
create function app_user_id() returns uuid language sql stable as
$$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

create function is_member(h uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from memberships m where m.household_id = h and m.user_id = app_user_id()) $$;
create function can_write(h uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from memberships m where m.household_id = h and m.user_id = app_user_id() and m.role in ('owner','admin','member')) $$;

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

create table journal_entries (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete restrict,
  created_by uuid not null references users(id),
  occurred_on date not null,
  memo text check (length(memo) <= 500),
  idempotency_key text not null check (length(idempotency_key) between 8 and 128),
  status text not null default 'posted' check (status in ('posted')),
  reverses_entry_id uuid references journal_entries(id),
  currency char(3) not null default 'VND' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  unique (household_id, idempotency_key),
  unique (id, household_id),
  unique (reverses_entry_id)                              -- an entry can be reversed at most once
);

create table journal_lines (
  id bigint generated always as identity primary key,
  entry_id uuid not null,
  household_id uuid not null,
  account_id uuid not null,
  currency char(3) not null,
  debit bigint not null default 0 check (debit >= 0),
  credit bigint not null default 0 check (credit >= 0),
  check ((debit > 0) <> (credit > 0)),                    -- exactly one side, non-zero
  foreign key (entry_id, household_id) references journal_entries(id, household_id) on delete restrict,
  foreign key (account_id, household_id, currency) references accounts(id, household_id, currency)  -- no cross-tenant or cross-currency account
);
create index on journal_lines (entry_id);
create index on journal_lines (account_id);

-- balanced-entry check, deferred to commit so lines can be inserted one by one
create function check_entry_balanced() returns trigger language plpgsql as $$
declare d numeric; c numeric; n int; e uuid := coalesce(new.entry_id, old.entry_id); begin
  select coalesce(sum(debit),0), coalesce(sum(credit),0), count(*) into d, c, n from journal_lines where entry_id = e;
  if n < 2 or d <> c or d = 0 then
    raise exception 'journal entry % unbalanced (debit %, credit %, lines %)', e, d, c, n using errcode = '23514';
  end if;
  if exists (select 1 from journal_lines l join journal_entries j on j.id = l.entry_id where l.entry_id = e and l.currency <> j.currency) then
    raise exception 'journal entry % mixes currencies', e using errcode = '23514';
  end if;
  return null;
end $$;
create constraint trigger journal_lines_balanced after insert or update or delete on journal_lines
  deferrable initially deferred for each row execute function check_entry_balanced();

-- an entry with zero lines is also unbalanced
create function check_entry_has_lines() returns trigger language plpgsql as $$ begin
  if not exists (select 1 from journal_lines where entry_id = new.id) then
    raise exception 'journal entry % has no lines', new.id using errcode = '23514';
  end if; return null; end $$;
create constraint trigger journal_entries_have_lines after insert on journal_entries
  deferrable initially deferred for each row execute function check_entry_has_lines();

-- immutability: posted history is append-only (corrections are reversal entries)
create function forbid_mutation() returns trigger language plpgsql as $$ begin
  raise exception '% is append-only; post a reversal instead', tg_table_name using errcode = '42501';
end $$;
create trigger journal_entries_immutable before update or delete on journal_entries for each row execute function forbid_mutation();
-- lines may only be inserted while their entry is being created in the same transaction
-- epoch-safe: xmin holds only the low 32 bits of the 64-bit transaction id
create function lines_insert_same_tx() returns trigger language plpgsql as $$ begin
  if not exists (select 1 from journal_entries where id = new.entry_id and xmin::text::bigint = (pg_current_xact_id()::text::bigint % 4294967296)) then
    raise exception 'lines can only be added in the transaction that creates the entry' using errcode = '42501';
  end if; return new; end $$;
create trigger journal_lines_append_only before update or delete on journal_lines for each row execute function forbid_mutation();
create trigger journal_lines_same_tx before insert on journal_lines for each row execute function lines_insert_same_tx();

-- ---------- RLS ----------
alter table households enable row level security;
alter table memberships enable row level security;
alter table accounts enable row level security;
alter table journal_entries enable row level security;
alter table journal_lines enable row level security;
alter table users enable row level security;
alter table identities enable row level security;
alter table households force row level security;
alter table memberships force row level security;
alter table accounts force row level security;
alter table journal_entries force row level security;
alter table journal_lines force row level security;
alter table users force row level security;
alter table identities force row level security;

create policy users_self on users for select using (id = app_user_id());
create policy identities_self on identities for select using (user_id = app_user_id());
create policy households_member on households for select using (is_member(id));
create policy memberships_member on memberships for select using (is_member(household_id));

-- private accounts are visible only to their owner, even inside the household
create policy accounts_read on accounts for select using (is_member(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()));
create policy accounts_write on accounts for insert with check (can_write(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()));

create policy entries_read on journal_entries for select using (is_member(household_id));
create policy entries_write on journal_entries for insert with check (can_write(household_id) and created_by = app_user_id());

-- a line is visible only if its account is visible to the caller (hides private-account activity)
create policy lines_read on journal_lines for select using (
  is_member(household_id) and exists (select 1 from accounts a where a.id = account_id));
create policy lines_write on journal_lines for insert with check (
  can_write(household_id) and exists (select 1 from accounts a where a.id = account_id));

grant usage on schema public to vioi_app;
grant select on users, identities, households, memberships to vioi_app;
grant select, insert on accounts, journal_entries, journal_lines to vioi_app;
grant execute on function app_user_id(), is_member(uuid), can_write(uuid) to vioi_app;
