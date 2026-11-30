-- 0010: multi-currency and reconciliation.
-- The 0001 invariants are unchanged: every journal entry is in one currency and balances in it. A movement in
-- another currency is posted as ordinary entries plus one immutable fx_conversions row that records what the
-- user typed (currency, amount, rate) and the base amount, which the database recomputes and checks.
--   * money account in the base currency (VND), amount in a foreign one: one VND entry; the row points at it.
--   * money account in the foreign currency: a foreign entry (account against the "fx:XXX" clearing account)
--     and a VND entry (category or VND account against the "fx:VND" clearing account), in one transaction.
--     Each clearing pair nets to zero at the rate of the day, so reports in VND never mix currencies.
-- Rates are typed by the household (there is no market feed); each conversion keeps the rate it used, so a
-- later rate never rewrites history. fx_rates only values foreign balances for net worth.
-- Reconciliation compares a statement balance with the book balance of one money account at a date. The book
-- balance is computed here, never taken from the client; an optional adjustment entry must close the gap exactly.
-- Trust boundary: as 0001/0003 (RLS by membership, writers owner/admin/member, private accounts owner-only).

-- Minor-unit exponent of the currencies Vioi supports; null means unsupported.
create function currency_exp(c text) returns int language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when c in ('VND','JPY','KRW') then 0
              when c in ('USD','EUR','GBP','AUD','CAD','SGD','HKD','CNY','THB','TWD','MYR','CHF','NZD') then 2 end $$;

-- System accounts (fx clearing, reconciliation adjustments) are found by key, created by the API on first use.
alter table accounts add column system_key text check (system_key ~ '^(fx|adj):[A-Z]{3}$');
alter table accounts add constraint accounts_system_shape check (system_key is null
  or (type = 'equity' and visibility = 'shared' and split_part(system_key, ':', 2) = currency));
alter table accounts add constraint accounts_system_unique unique (household_id, system_key);
-- reports are in VND: categories never hold another currency (not valid: existing rows are left as they are)
alter table accounts add constraint accounts_category_base check (type not in ('income','expense') or currency = 'VND') not valid;
alter table accounts add constraint accounts_currency_supported check (currency_exp(currency) is not null) not valid;

create table fx_conversions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  created_by uuid not null references users(id),
  base_entry_id uuid not null,
  foreign_entry_id uuid,
  currency char(3) not null check (currency <> 'VND' and currency_exp(currency) is not null),
  amount_minor money_minor not null check (amount_minor > 0),
  rate numeric(20,8) not null check (rate > 0),               -- VND per one major unit of `currency`
  base_minor money_minor not null check (base_minor > 0),
  created_at timestamptz not null default now(),
  unique (base_entry_id),
  unique (foreign_entry_id),
  check (foreign_entry_id is null or foreign_entry_id <> base_entry_id),
  foreign key (base_entry_id, household_id) references journal_entries(id, household_id) on delete cascade,
  foreign key (foreign_entry_id, household_id) references journal_entries(id, household_id) on delete cascade
);
create index on fx_conversions (household_id, currency, created_at desc);

-- A conversion describes entries its creator posted in the same transaction, and its numbers are those entries'
-- totals: base = round(amount × rate / 10^exp), half away from zero (numeric round), the same rule as the API.
create function check_fx_conversion() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare b public.journal_entries; f public.journal_entries; total numeric; begin
  select * into b from public.journal_entries where id = new.base_entry_id;
  if b.currency <> 'VND' or b.created_by <> new.created_by or b.created_txid <> pg_catalog.pg_current_xact_id() or b.reverses_entry_id is not null then
    raise exception 'conversion base entry must be a new VND entry by the same user' using errcode = '23514';
  end if;
  select sum(debit) into total from public.journal_lines where entry_id = b.id;
  if total is distinct from new.base_minor::numeric then
    raise exception 'conversion base amount % does not match entry total %', new.base_minor, total using errcode = '23514';
  end if;
  if new.base_minor::numeric <> round(new.amount_minor::numeric * new.rate / power(10::numeric, public.currency_exp(new.currency))) then
    raise exception 'conversion base amount is not amount × rate' using errcode = '23514';
  end if;
  if new.foreign_entry_id is not null then
    select * into f from public.journal_entries where id = new.foreign_entry_id;
    if f.currency <> new.currency or f.created_by <> new.created_by or f.created_txid <> pg_catalog.pg_current_xact_id() or f.reverses_entry_id is not null then
      raise exception 'conversion foreign entry must be a new % entry by the same user', new.currency using errcode = '23514';
    end if;
    select sum(debit) into total from public.journal_lines where entry_id = f.id;
    if total is distinct from new.amount_minor::numeric then
      raise exception 'conversion amount % does not match foreign entry total %', new.amount_minor, total using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger fx_conversions_checked before insert on fx_conversions for each row execute function check_fx_conversion();
-- immutable at runtime: vioi_app holds only select and insert on it

create table fx_rates (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  currency char(3) not null check (currency <> 'VND' and currency_exp(currency) is not null),
  rate numeric(20,8) not null check (rate > 0 and rate < 1000000000),
  as_of date not null,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  unique (household_id, currency, as_of)
);
create trigger fx_rates_keep before update on fx_rates for each row execute function keep_household();

create table reconciliations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  account_id uuid not null,
  created_by uuid not null references users(id),
  as_of date not null,
  statement_minor bigint not null check (abs(statement_minor) <= 9007199254740991),
  book_minor bigint not null default 0,                     -- set by the trigger, before any adjustment
  adjustment_entry_id uuid,
  idempotency_key text not null check (length(idempotency_key) between 8 and 128),
  created_at timestamptz not null default now(),
  unique (adjustment_entry_id),
  unique (household_id, idempotency_key),
  foreign key (account_id, household_id) references accounts(id, household_id) on delete cascade,
  foreign key (adjustment_entry_id, household_id) references journal_entries(id, household_id) on delete set null (adjustment_entry_id)
);
create index on reconciliations (account_id, as_of desc, created_at desc);

-- Book balance of a money account at the end of a day, in its own currency (asset: debit − credit; liability:
-- credit − debit), over every line on it, whoever posted it. Callable only for an account the caller can see.
create function account_book_balance(p_account uuid, p_as_of date, p_excluding uuid default null) returns bigint
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare a public.accounts; s numeric; begin
  select * into a from public.accounts where id = p_account;
  if a.id is null or not public.is_member(a.household_id) or not (a.visibility = 'shared' or a.owner_user_id = public.app_user_id()) then
    raise exception 'account not found' using errcode = '42501';
  end if;
  select coalesce(sum(case when a.type = 'liability' then l.credit - l.debit else l.debit - l.credit end), 0) into s
    from public.journal_lines l join public.journal_entries e on e.id = l.entry_id
   where l.account_id = a.id and e.occurred_on <= p_as_of and e.id is distinct from p_excluding;
  if abs(s) > 9007199254740991 then raise exception 'balance exceeds the supported maximum' using errcode = '23514'; end if;
  return s::bigint;
end $$;

create function check_reconciliation() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a public.accounts; e public.journal_entries; effect numeric; others int; begin
  select * into a from public.accounts where id = new.account_id;
  if a.type not in ('asset','liability') or a.system_key is not null then
    raise exception 'only money accounts can be reconciled' using errcode = '23514';
  end if;
  new.book_minor := public.account_book_balance(new.account_id, new.as_of, new.adjustment_entry_id);
  if new.adjustment_entry_id is not null then
    select * into e from public.journal_entries where id = new.adjustment_entry_id;
    if e.created_by <> new.created_by or e.created_txid <> pg_catalog.pg_current_xact_id() or e.occurred_on <> new.as_of or e.reverses_entry_id is not null then
      raise exception 'adjustment must be a new entry by the same user on the reconciliation date' using errcode = '23514';
    end if;
    select coalesce(sum(case when a.type = 'liability' then l.credit - l.debit else l.debit - l.credit end), 0) into effect
      from public.journal_lines l where l.entry_id = e.id and l.account_id = a.id;
    select count(*) into others from public.journal_lines l join public.accounts x on x.id = l.account_id
     where l.entry_id = e.id and l.account_id <> a.id and x.system_key is distinct from 'adj:' || a.currency;
    if effect <> new.statement_minor::numeric - new.book_minor::numeric or effect = 0 or others > 0 then
      raise exception 'adjustment must close the difference exactly against the adjustment account' using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
create trigger reconciliations_checked before insert on reconciliations for each row execute function check_reconciliation();
-- immutable at runtime: vioi_app holds only select and insert on it

-- ---------- RLS ----------
alter table fx_conversions enable row level security;
alter table fx_rates enable row level security;
alter table reconciliations enable row level security;

-- a conversion is visible with its base entry (RLS on journal_entries decides)
create policy fx_conversions_read on fx_conversions for select using (is_member(household_id)
  and exists (select 1 from journal_entries e where e.id = base_entry_id));
create policy fx_conversions_insert on fx_conversions for insert with check (can_write(household_id) and created_by = app_user_id());

create policy fx_rates_read on fx_rates for select using (is_member(household_id));
create policy fx_rates_insert on fx_rates for insert with check (can_write(household_id) and created_by = app_user_id());
create policy fx_rates_update on fx_rates for update using (can_write(household_id)) with check (can_write(household_id));
create policy fx_rates_delete on fx_rates for delete using (can_write(household_id));

-- a reconciliation is visible with its account (another member's private account stays hidden)
create policy reconciliations_read on reconciliations for select using (is_member(household_id)
  and exists (select 1 from accounts a where a.id = account_id));
create policy reconciliations_insert on reconciliations for insert with check (can_write(household_id) and created_by = app_user_id()
  and exists (select 1 from accounts a where a.id = account_id));

-- ---------- privileges ----------
revoke execute on function currency_exp(text), check_fx_conversion(), account_book_balance(uuid, date, uuid), check_reconciliation() from public;
grant execute on function currency_exp(text), account_book_balance(uuid, date, uuid) to vioi_app;
grant select, insert on fx_conversions, reconciliations to vioi_app;
grant select, insert, update, delete on fx_rates to vioi_app;
insert into runtime_grants(table_name, privilege) values
  ('fx_conversions','SELECT'), ('fx_conversions','INSERT'), ('reconciliations','SELECT'), ('reconciliations','INSERT'),
  ('fx_rates','SELECT'), ('fx_rates','INSERT'), ('fx_rates','UPDATE'), ('fx_rates','DELETE');

do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;
