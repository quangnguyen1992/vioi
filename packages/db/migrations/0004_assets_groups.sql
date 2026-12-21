-- 0004 (M3): shared households with invites, manual assets and loans, Chia tiền (split groups).
-- Trust boundary: as 0001, RLS by household membership, writers = owner/admin/member, viewers read only.
-- Data classification: asset values, loan terms and bank-account details for VietQR are confidential
-- financial data. No land-certificate (sổ đỏ) numbers, addresses or document images are stored here.
-- Membership changes only happen through the security-definer functions below; the runtime role still has
-- no INSERT/UPDATE/DELETE on households or memberships.

create function can_admin(h uuid) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as
$$ select exists (select 1 from public.memberships m where m.household_id = h and m.user_id = public.app_user_id() and m.role in ('owner','admin')) $$;

-- ---------- households and invites ----------
create function household_create(p_name text, p_kind text) returns uuid language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); h uuid; begin
  if u is null then raise exception 'no user' using errcode = '42501'; end if;
  if p_kind not in ('family','group') then raise exception 'invalid kind' using errcode = '22023'; end if;
  if (select count(*) from public.memberships m where m.user_id = u) >= 20 then
    raise exception 'too many households' using errcode = '54000'; end if;
  insert into public.households(name, kind) values (p_name, p_kind) returning id into h;
  insert into public.memberships(household_id, user_id, role) values (h, u, 'owner');
  return h;
end $$;

-- An invite is a single-use bearer link. Only the SHA-256 of the token is stored; the API returns the token
-- once. Owners may invite admins; admins may invite members and viewers.
create table household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  token_hash bytea not null unique check (length(token_hash) = 32),
  role text not null check (role in ('admin','member','viewer')),
  created_by uuid not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  accepted_by uuid references users(id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz
);
create index on household_invites (household_id) where accepted_at is null and revoked_at is null;

create function household_invite_create(p_household uuid, p_role text, p_token_hash bytea, p_ttl_seconds int) returns uuid
language plpgsql volatile security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); r text; id uuid; begin
  select m.role into r from public.memberships m where m.household_id = p_household and m.user_id = u;
  if r is null or r not in ('owner','admin') or (p_role = 'admin' and r <> 'owner') then
    raise exception 'not allowed' using errcode = '42501'; end if;
  if (select kind from public.households where households.id = p_household) = 'personal' then
    raise exception 'personal households cannot be shared' using errcode = '42501'; end if;
  if p_ttl_seconds not between 3600 and 604800 then raise exception 'invalid ttl' using errcode = '22023'; end if;
  if (select count(*) from public.household_invites i where i.household_id = p_household
      and i.accepted_at is null and i.revoked_at is null and i.expires_at > now()) >= 20 then
    raise exception 'too many open invites' using errcode = '54000'; end if;
  insert into public.household_invites(household_id, token_hash, role, created_by, expires_at)
    values (p_household, p_token_hash, p_role, u, now() + make_interval(secs => p_ttl_seconds)) returning household_invites.id into id;
  return id;
end $$;

-- Returns the household joined, or null for an unknown/expired/used/revoked token (no distinction leaks).
create function household_invite_accept(p_token_hash bytea) returns uuid language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); inv public.household_invites; begin
  if u is null then raise exception 'no user' using errcode = '42501'; end if;
  select * into inv from public.household_invites i where i.token_hash = p_token_hash for update;
  if not found or inv.accepted_at is not null or inv.revoked_at is not null or inv.expires_at <= now() then return null; end if;
  -- the inviter must still be allowed to grant this role (removed or demoted inviters' links die with them)
  if not exists (select 1 from public.memberships m where m.household_id = inv.household_id and m.user_id = inv.created_by
                 and (m.role = 'owner' or (m.role = 'admin' and inv.role <> 'admin'))) then return null; end if;
  if (select count(*) from public.memberships m where m.user_id = u) >= 20 then
    raise exception 'too many households' using errcode = '54000'; end if;
  update public.household_invites set accepted_by = u, accepted_at = now() where id = inv.id;
  insert into public.memberships(household_id, user_id, role) values (inv.household_id, u, inv.role)
    on conflict (household_id, user_id) do nothing;   -- already a member: keep the existing role
  return inv.household_id;
end $$;

create function household_invite_revoke(p_invite uuid) returns boolean language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp as $$ begin
  update public.household_invites i set revoked_at = now()
   where i.id = p_invite and i.accepted_at is null and i.revoked_at is null and public.can_admin(i.household_id);
  return found;
end $$;

-- Owners change roles. There is always at least one owner.
create function household_member_set_role(p_household uuid, p_user uuid, p_role text) returns boolean
language plpgsql volatile security definer set search_path = pg_catalog, pg_temp as $$
declare me uuid := public.app_user_id(); cur text; begin
  if p_role not in ('owner','admin','member','viewer') then raise exception 'invalid role' using errcode = '22023'; end if;
  perform 1 from public.memberships m where m.household_id = p_household for update;   -- serialize; check the caller after locking
  if not exists (select 1 from public.memberships m where m.household_id = p_household and m.user_id = me and m.role = 'owner') then
    raise exception 'not allowed' using errcode = '42501'; end if;
  select role into cur from public.memberships m where m.household_id = p_household and m.user_id = p_user;
  if cur is null then return false; end if;
  if cur = 'owner' and p_role <> 'owner' and (select count(*) from public.memberships m where m.household_id = p_household and m.role = 'owner') = 1 then
    raise exception 'last owner' using errcode = '23514'; end if;
  update public.memberships m set role = p_role where m.household_id = p_household and m.user_id = p_user;
  return true;
end $$;

-- Owners remove anyone, admins remove members and viewers, anyone may leave. Never the last owner, never a
-- personal household. A removed member's private accounts stay theirs but become unreadable to them.
create function household_member_remove(p_household uuid, p_user uuid) returns boolean
language plpgsql volatile security definer set search_path = pg_catalog, pg_temp as $$
declare me uuid := public.app_user_id(); my text; their text; begin
  if (select kind from public.households h where h.id = p_household) = 'personal' then
    raise exception 'personal households cannot be left' using errcode = '42501'; end if;
  perform 1 from public.memberships m where m.household_id = p_household for update;
  select role into my from public.memberships m where m.household_id = p_household and m.user_id = me;
  select role into their from public.memberships m where m.household_id = p_household and m.user_id = p_user;
  if my is null then raise exception 'not allowed' using errcode = '42501'; end if;
  if their is null then return false; end if;
  if p_user <> me and not (my = 'owner' or (my = 'admin' and their in ('member','viewer'))) then
    raise exception 'not allowed' using errcode = '42501'; end if;
  if their = 'owner' and (select count(*) from public.memberships m where m.household_id = p_household and m.role = 'owner') = 1 then
    raise exception 'last owner' using errcode = '23514'; end if;
  delete from public.memberships m where m.household_id = p_household and m.user_id = p_user;
  update public.household_invites i set revoked_at = now()
   where i.household_id = p_household and i.created_by = p_user and i.accepted_at is null and i.revoked_at is null;
  update public.split_participants sp set user_id = null, qr_bin = null, qr_account = null, qr_name = null
   where sp.household_id = p_household and sp.user_id = p_user;
  return true;
end $$;

-- Members see each other by a display name the user chose, never by email (identities stay self-only).
alter table users add column display_name text check (length(display_name) between 1 and 60);
create function profile_set_name(p_name text) returns void language plpgsql volatile security definer
set search_path = pg_catalog, pg_temp as $$ begin
  if public.app_user_id() is null then raise exception 'no user' using errcode = '42501'; end if;
  update public.users set display_name = nullif(btrim(p_name), '') where id = public.app_user_id();
end $$;
create function household_members(p_household uuid) returns table(user_id uuid, role text, display_name text, joined_at timestamptz)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select m.user_id, m.role, u.display_name, m.created_at from public.memberships m join public.users u on u.id = m.user_id
   where m.household_id = p_household and public.is_member(p_household) order by m.created_at $$;

-- ---------- assets and loans ----------
-- Scope (shared/private) and owner never change after creation, so a co-member cannot take a shared item
-- private or re-home someone's private item.
create function keep_scope() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$ begin
  if new.household_id <> old.household_id or new.created_by <> old.created_by or new.visibility <> old.visibility
     or new.owner_user_id is distinct from old.owner_user_id then
    raise exception 'household, creator and scope are immutable' using errcode = '23514';
  end if;
  return new;
end $$;

create table assets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  visibility text not null default 'shared' check (visibility in ('shared','private')),
  owner_user_id uuid references users(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  kind text not null check (kind in ('property','vehicle','deposit','gold','securities','other')),
  status text not null default 'owned' check (status in ('owned','watchlist')),
  value_minor money_minor,                                   -- null = unknown (never counted as zero)
  ownership_units int not null default 100000000 check (ownership_units between 0 and 100000000),  -- 10^-6 %
  valued_on date,
  note text check (length(note) <= 500),
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((visibility = 'shared' and owner_user_id is null) or (visibility = 'private' and owner_user_id is not null)),
  unique (id, household_id)
);

create table loans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  visibility text not null default 'shared' check (visibility in ('shared','private')),
  owner_user_id uuid references users(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  lender text check (length(lender) <= 80),
  principal_minor money_minor not null check (principal_minor > 0),
  annual_rate_units int not null check (annual_rate_units between 0 and 100000000),           -- 10^-6 %
  months int not null check (months between 1 and 600),
  method text not null default 'annuity' check (method in ('annuity','equal-principal')),
  start_on date not null,
  balance_minor money_minor,                                 -- outstanding as the lender states it; null = unknown
  asset_id uuid,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((visibility = 'shared' and owner_user_id is null) or (visibility = 'private' and owner_user_id is not null)),
  foreign key (asset_id, household_id) references assets(id, household_id) on delete set null (asset_id)
);

create trigger assets_keep before update on assets for each row execute function keep_scope();
create trigger loans_keep before update on loans for each row execute function keep_scope();

-- the linked asset must be visible to the caller, and a shared loan may not point at a private asset
create function loan_asset_ok(p_asset uuid, p_vis text) returns boolean language sql stable set search_path = pg_catalog, pg_temp as $$
  select p_asset is null or exists (select 1 from public.assets a where a.id = p_asset and (a.visibility = 'shared' or p_vis = 'private')) $$;

alter table assets enable row level security;
alter table loans enable row level security;
create policy assets_read on assets for select using (is_member(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()));
create policy assets_insert on assets for insert with check (can_write(household_id) and created_by = app_user_id()
  and (visibility = 'shared' or owner_user_id = app_user_id()));
create policy assets_update on assets for update using (can_write(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()))
  with check (can_write(household_id));
create policy assets_delete on assets for delete using (can_write(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()));
create policy loans_read on loans for select using (is_member(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()));
create policy loans_insert on loans for insert with check (can_write(household_id) and created_by = app_user_id()
  and (visibility = 'shared' or owner_user_id = app_user_id()) and loan_asset_ok(asset_id, visibility));
create policy loans_update on loans for update using (can_write(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()))
  with check (can_write(household_id) and loan_asset_ok(asset_id, visibility));
create policy loans_delete on loans for delete using (can_write(household_id) and (visibility = 'shared' or owner_user_id = app_user_id()));

-- ---------- Chia tiền ----------
create table split_groups (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique (id, household_id)
);
-- Participants may be people without a Vioi account. user_id links a participant to the caller only ("this is
-- me"). VietQR details of a linked participant can be set only by that user, so a co-member cannot redirect
-- someone's repayments to their own bank account.
create table split_participants (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  household_id uuid not null,
  display_name text not null check (length(display_name) between 1 and 60),
  user_id uuid references users(id) on delete set null,
  qr_bin text check (qr_bin ~ '^\d{6}$'),
  qr_account text check (qr_account ~ '^[0-9A-Za-z]{1,19}$'),
  qr_name text check (length(qr_name) <= 50),
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  check ((qr_bin is null) = (qr_account is null)),
  unique (id, group_id),
  unique (group_id, user_id),
  foreign key (group_id, household_id) references split_groups(id, household_id) on delete cascade
);
create table split_expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  household_id uuid not null,
  payer_id uuid not null,
  amount_minor money_minor not null check (amount_minor > 0),
  description text not null check (length(description) between 1 and 120),
  occurred_on date not null,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  unique (id, group_id),
  foreign key (group_id, household_id) references split_groups(id, household_id) on delete cascade,
  foreign key (payer_id, group_id) references split_participants(id, group_id)
);
create table split_shares (
  expense_id uuid not null,
  participant_id uuid not null,
  group_id uuid not null,
  household_id uuid not null,
  share_minor money_minor not null,
  primary key (expense_id, participant_id),
  foreign key (expense_id, group_id) references split_expenses(id, group_id) on delete cascade,
  foreign key (participant_id, group_id) references split_participants(id, group_id),
  foreign key (group_id, household_id) references split_groups(id, household_id) on delete cascade
);
create table split_settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  household_id uuid not null,
  from_id uuid not null,
  to_id uuid not null,
  amount_minor money_minor not null check (amount_minor > 0),
  settled_on date not null,
  note text check (length(note) <= 120),
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  check (from_id <> to_id),
  foreign key (group_id, household_id) references split_groups(id, household_id) on delete cascade,
  foreign key (from_id, group_id) references split_participants(id, group_id),
  foreign key (to_id, group_id) references split_participants(id, group_id)
);
create index on split_expenses (group_id, occurred_on);
create index on split_settlements (group_id);

-- Shares of an expense must add up to exactly what was paid, checked at commit (deferred) so the expense
-- and its shares can be inserted in one transaction. Definer rights: the check must see every share.
create function check_split_expense() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e uuid; amt bigint; total numeric; n int; begin
  if tg_table_name = 'split_shares' then e := new.expense_id; else e := new.id; end if;
  select amount_minor into amt from public.split_expenses where id = e;
  if amt is null then return null; end if;                       -- expense deleted later in the same transaction
  select coalesce(sum(share_minor), 0), count(*) into total, n from public.split_shares where expense_id = e;
  if n = 0 or total <> amt then
    raise exception 'shares of split expense % add up to %, expected %', e, total, amt using errcode = '23514';
  end if;
  return null;
end $$;
create constraint trigger split_expense_balanced after insert on split_expenses deferrable initially deferred
  for each row execute function check_split_expense();
create constraint trigger split_shares_balanced after insert on split_shares deferrable initially deferred
  for each row execute function check_split_expense();

create trigger split_groups_keep before update on split_groups for each row execute function keep_household();
create function keep_participant() returns trigger language plpgsql set search_path = pg_catalog, pg_temp as $$ begin
  if new.group_id <> old.group_id or new.household_id <> old.household_id or new.created_by <> old.created_by then
    raise exception 'group and creator are immutable' using errcode = '23514'; end if;
  -- a participant is linked to a user only at creation, by that user; claiming one later would let a member
  -- take over someone else's row and its payout details (M3 review #1)
  if new.user_id is not null and new.user_id is distinct from old.user_id then
    raise exception 'participant link is set at creation only' using errcode = '23514'; end if;
  return new;
end $$;
create trigger split_participants_keep before update on split_participants for each row execute function keep_participant();
-- An archived group is frozen: no participant, expense or settlement changes until a writer reopens it
-- (M3 review #5). Rows removed by the group's own deletion pass (the group row is gone by then).
create function split_group_open() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g uuid := coalesce(new.group_id, old.group_id); begin
  if exists (select 1 from public.split_groups sg where sg.id = g and sg.archived_at is not null) then
    raise exception 'split group % is archived', g using errcode = '55000'; end if;
  return coalesce(new, old);
end $$;
create trigger split_participants_open before insert or update or delete on split_participants for each row execute function split_group_open();
create trigger split_expenses_open before insert or delete on split_expenses for each row execute function split_group_open();
create trigger split_settlements_open before insert or delete on split_settlements for each row execute function split_group_open();

alter table split_groups enable row level security;
alter table split_participants enable row level security;
alter table split_expenses enable row level security;
alter table split_shares enable row level security;
alter table split_settlements enable row level security;
create policy sg_read on split_groups for select using (is_member(household_id));
create policy sg_insert on split_groups for insert with check (can_write(household_id) and created_by = app_user_id());
create policy sg_update on split_groups for update using (can_write(household_id)) with check (can_write(household_id));
create policy sg_delete on split_groups for delete using (can_admin(household_id) or (can_write(household_id) and created_by = app_user_id()));
create policy sp_read on split_participants for select using (is_member(household_id));
create policy sp_insert on split_participants for insert with check (can_write(household_id) and created_by = app_user_id()
  and (user_id is null or user_id = app_user_id()));
create policy sp_update on split_participants for update
  using (can_write(household_id) and (user_id = app_user_id() or (user_id is null and created_by = app_user_id())))
  with check (can_write(household_id) and (user_id = app_user_id() or (user_id is null and created_by = app_user_id())));
create policy sp_delete on split_participants for delete using (can_write(household_id) and (user_id is null or user_id = app_user_id()));
create policy se_read on split_expenses for select using (is_member(household_id));
create policy se_insert on split_expenses for insert with check (can_write(household_id) and created_by = app_user_id());
create policy se_delete on split_expenses for delete using (can_write(household_id));
create policy ss_read on split_shares for select using (is_member(household_id));
create policy ss_insert on split_shares for insert with check (can_write(household_id));
-- no share-level delete: removing one share would unbalance its expense (the trigger runs on insert only);
-- shares go away only with their expense (FK cascade).
create policy st_read on split_settlements for select using (is_member(household_id));
create policy st_insert on split_settlements for insert with check (can_write(household_id) and created_by = app_user_id());
create policy st_delete on split_settlements for delete using (can_write(household_id));
-- invites are listed to owners/admins only (token hashes are never selected by the API)
alter table household_invites enable row level security;
create policy hi_read on household_invites for select using (can_admin(household_id));

-- ---------- privileges ----------
revoke execute on function can_admin(uuid), household_create(text, text), household_invite_create(uuid, text, bytea, int),
  household_invite_accept(bytea), household_invite_revoke(uuid), household_member_set_role(uuid, uuid, text),
  household_member_remove(uuid, uuid), keep_scope(), loan_asset_ok(uuid, text), check_split_expense(), keep_participant(), split_group_open(),
  profile_set_name(text), household_members(uuid) from public;
grant execute on function can_admin(uuid), household_create(text, text), household_invite_create(uuid, text, bytea, int),
  household_invite_accept(bytea), household_invite_revoke(uuid), household_member_set_role(uuid, uuid, text),
  household_member_remove(uuid, uuid), loan_asset_ok(uuid, text), profile_set_name(text), household_members(uuid) to vioi_app;
grant select (id, household_id, role, created_by, created_at, expires_at, accepted_by, accepted_at, revoked_at) on household_invites to vioi_app;
grant select, insert, update, delete on assets, loans, split_groups, split_participants to vioi_app;
grant select, insert, delete on split_expenses, split_settlements to vioi_app;
grant select, insert on split_shares to vioi_app;
insert into runtime_grants(table_name, privilege) values
  ('household_invites','SELECT'),
  ('assets','SELECT'), ('assets','INSERT'), ('assets','UPDATE'), ('assets','DELETE'),
  ('loans','SELECT'), ('loans','INSERT'), ('loans','UPDATE'), ('loans','DELETE'),
  ('split_groups','SELECT'), ('split_groups','INSERT'), ('split_groups','UPDATE'), ('split_groups','DELETE'),
  ('split_participants','SELECT'), ('split_participants','INSERT'), ('split_participants','UPDATE'), ('split_participants','DELETE'),
  ('split_expenses','SELECT'), ('split_expenses','INSERT'), ('split_expenses','DELETE'),
  ('split_shares','SELECT'), ('split_shares','INSERT'),
  ('split_settlements','SELECT'), ('split_settlements','INSERT'), ('split_settlements','DELETE');

do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;
