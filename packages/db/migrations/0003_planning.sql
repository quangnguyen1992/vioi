-- 0003: planning objects on top of the ledger — budgets, goals, recurring rules. These are mutable household
-- settings, never money movements: postings still go only through journal_entries/journal_lines.
-- Trust boundary: same as 0001 (RLS by household membership; writers = owner/admin/member). Referenced
-- accounts must be visible to the caller (RLS-filtered subquery), so a row can never point at another
-- member's private account; budgets and goals reference shared accounts only.

-- Idempotent replay must not silently return a different entry: the API stores a SHA-256 digest of the
-- canonical request and answers a replay with a different payload with 409 (interim review M1 #5).
alter table journal_entries add column request_digest bytea check (length(request_digest) = 32);

create function keep_household() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$ begin
  if new.household_id <> old.household_id or new.created_by <> old.created_by then
    raise exception 'household and creator are immutable' using errcode = '23514';
  end if;
  return new;
end $$;

create table budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  account_id uuid not null,
  month date not null check (extract(day from month) = 1),
  limit_minor money_minor not null check (limit_minor > 0),
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  unique (household_id, account_id, month),
  foreign key (account_id, household_id) references accounts(id, household_id) on delete cascade
);

create table goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  target_minor money_minor not null check (target_minor > 0),
  due_on date,
  account_id uuid,                                   -- savings account whose balance is the progress
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  foreign key (account_id, household_id) references accounts(id, household_id) on delete set null (account_id)
);

create table recurring_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  created_by uuid not null references users(id),
  visibility text not null default 'shared' check (visibility in ('shared','private')),
  kind text not null check (kind in ('income','expense','transfer')),
  amount_minor money_minor not null check (amount_minor > 0),
  from_account_id uuid not null,                     -- credited
  to_account_id uuid not null,                       -- debited
  memo text check (length(memo) <= 200),
  cadence text not null check (cadence in ('weekly','monthly')),
  day_of_month int check (day_of_month between 1 and 28),
  next_on date not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((cadence = 'monthly') = (day_of_month is not null)),
  check (from_account_id <> to_account_id),
  foreign key (from_account_id, household_id) references accounts(id, household_id) on delete cascade,
  foreign key (to_account_id, household_id) references accounts(id, household_id) on delete cascade
);
create index on recurring_rules (household_id, next_on) where active;

create trigger budgets_keep before update on budgets for each row execute function keep_household();
create trigger goals_keep before update on goals for each row execute function keep_household();
create trigger recurring_keep before update on recurring_rules for each row execute function keep_household();

alter table budgets enable row level security;
alter table goals enable row level security;
alter table recurring_rules enable row level security;

create policy budgets_read on budgets for select using (is_member(household_id));
create policy budgets_insert on budgets for insert with check (can_write(household_id) and created_by = app_user_id()
  and exists (select 1 from accounts a where a.id = account_id and a.visibility = 'shared' and a.type = 'expense'));
create policy budgets_update on budgets for update using (can_write(household_id)) with check (can_write(household_id)
  and exists (select 1 from accounts a where a.id = account_id and a.visibility = 'shared' and a.type = 'expense'));
create policy budgets_delete on budgets for delete using (can_write(household_id));

create policy goals_read on goals for select using (is_member(household_id));
create policy goals_insert on goals for insert with check (can_write(household_id) and created_by = app_user_id()
  and (account_id is null or exists (select 1 from accounts a where a.id = account_id and a.visibility = 'shared')));
create policy goals_update on goals for update using (can_write(household_id)) with check (can_write(household_id)
  and (account_id is null or exists (select 1 from accounts a where a.id = account_id and a.visibility = 'shared')));
create policy goals_delete on goals for delete using (can_write(household_id));

-- a private rule (touching a private account) is visible only to its creator
create policy recurring_read on recurring_rules for select using (is_member(household_id) and (visibility = 'shared' or created_by = app_user_id()));
-- Both accounts must be visible to the caller (RLS on accounts hides other members' private accounts) and
-- the rule's visibility is derived from them: private exactly when it touches a private account.
create function recurring_visibility_ok(p_from uuid, p_to uuid, p_vis text) returns boolean language sql stable
set search_path = pg_catalog, pg_temp as $$
  select (select count(*) from public.accounts a where a.id in (p_from, p_to)) = 2
     and p_vis = case when exists (select 1 from public.accounts a where a.id in (p_from, p_to) and a.visibility = 'private')
                      then 'private' else 'shared' end $$;
create policy recurring_insert on recurring_rules for insert with check (can_write(household_id) and created_by = app_user_id()
  and recurring_visibility_ok(from_account_id, to_account_id, visibility));
create policy recurring_update on recurring_rules for update
  using (can_write(household_id) and (visibility = 'shared' or created_by = app_user_id()))
  with check (can_write(household_id) and recurring_visibility_ok(from_account_id, to_account_id, visibility));
create policy recurring_delete on recurring_rules for delete using (can_write(household_id) and (visibility = 'shared' or created_by = app_user_id()));

-- ---------- privileges ----------
revoke execute on function keep_household(), recurring_visibility_ok(uuid, uuid, text) from public;
grant execute on function recurring_visibility_ok(uuid, uuid, text) to vioi_app;
grant select, insert, update, delete on budgets, goals, recurring_rules to vioi_app;
insert into runtime_grants(table_name, privilege) values
  ('budgets','SELECT'), ('budgets','INSERT'), ('budgets','UPDATE'), ('budgets','DELETE'),
  ('goals','SELECT'), ('goals','INSERT'), ('goals','UPDATE'), ('goals','DELETE'),
  ('recurring_rules','SELECT'), ('recurring_rules','INSERT'), ('recurring_rules','UPDATE'), ('recurring_rules','DELETE');

do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;
