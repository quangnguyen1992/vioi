-- 0007 (M6): consent records, self-service data export and account deletion.
--
-- Trust boundary: same pattern as 0005/0006. vioi_app gets NO table privileges on anything new. Every operation is a
-- SECURITY DEFINER function with a pinned search_path (pg_temp last), EXECUTE revoked from PUBLIC and granted to vioi_app
-- only, and the caller is always app_user_id() (the request's user, set per transaction by the API). Nothing here takes a
-- user id as a parameter, so a caller can only ever act on their own account. Audit rows carry no address, name, memo or
-- amount.
--
-- Account deletion design (what is deleted, what is kept):
--   * Households where the user is the only member: deleted with all their data (ledger included).
--   * Households with other members: the user leaves. Their private accounts, private entries that sit wholly on private
--     accounts, private assets/loans/recurring rules and split payout details are deleted; shared ledger rows other
--     members rely on stay. Personal references on kept rows are detached or pseudonymised (see below).
--   * The users row stays as a tombstone: random uuid, created_at, deleted_at. No email, no display name, no identity, no
--     session. Shared rows keep created_by pointing at it, which is a pseudonym nobody can resolve to a person. No hash of
--     the email is kept, so the same address can sign up again and gets a brand new account.
-- The ledger is append-only (0001), so the erasure path needs a narrow, unspoofable bypass: erasure_scope. A row in that
-- table for the current top-level transaction lets the two ledger triggers (and the archived-group guard) allow the
-- erasure's own deletes. vioi_app cannot read or write the table, so it can never switch the bypass on.

alter table users add column deleted_at timestamptz;

-- ---------- consents ----------
-- Append-only history of consent events. The latest event per kind is the current state. terms and privacy are
-- recorded acceptances of a document version; marketing_email is opt-in and is simply absent (= not granted) until
-- the user grants it.
create table consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references users(id) on delete cascade,
  kind text not null check (kind in ('terms','privacy','marketing_email')),
  version text not null check (version ~ '^[A-Za-z0-9._-]{1,40}$'),
  granted boolean not null,
  source text not null check (source in ('web','app')),
  at timestamptz not null default now(),
  check (kind = 'marketing_email' or granted)       -- terms and privacy are acceptances; withdrawing them means deleting the account
);
create index on consent_events (user_id, kind, id desc);
alter table consent_events enable row level security;

-- erasure bypass marker (see header). One row per transaction that is currently running an account erasure.
create table erasure_scope (txid xid8 primary key default pg_catalog.pg_current_xact_id());
alter table erasure_scope enable row level security;

-- ---------- ledger triggers: append-only, except inside an erasure ----------
-- Inside an erasure: deletes of ledger rows are allowed, and the only update allowed is clearing a private entry's memo.
create function forbid_ledger_mutation() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin
  if exists (select 1 from public.erasure_scope where txid = pg_catalog.pg_current_xact_id()) then
    if tg_op = 'DELETE' then return old; end if;
    if tg_table_name = 'journal_entries' and (pg_catalog.to_jsonb(new) - 'memo') = (pg_catalog.to_jsonb(old) - 'memo') then return new; end if;
  end if;
  raise exception '% is append-only; post a reversal instead', tg_table_name using errcode = '42501';
end $$;
drop trigger journal_entries_immutable on journal_entries;
drop trigger journal_lines_append_only on journal_lines;
create trigger journal_entries_immutable before update or delete on journal_entries for each row execute function forbid_ledger_mutation();
create trigger journal_lines_append_only before update or delete on journal_lines for each row execute function forbid_ledger_mutation();

-- Archived split groups are frozen (0004); an erasure may still detach the leaving user from them.
create or replace function split_group_open() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare g uuid := coalesce(new.group_id, old.group_id); begin
  if exists (select 1 from public.erasure_scope where txid = pg_catalog.pg_current_xact_id()) then return coalesce(new, old); end if;
  if exists (select 1 from public.split_groups sg where sg.id = g and sg.archived_at is not null) then
    raise exception 'split group % is archived', g using errcode = '55000'; end if;
  return coalesce(new, old);
end $$;

-- A deleted account can never get a session again, even if some future code path forgot to remove its identity.
create function sessions_live_user() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin
  if exists (select 1 from public.users u where u.id = new.user_id and u.deleted_at is not null) then
    raise exception 'account deleted' using errcode = '42501'; end if;
  return new;
end $$;
create trigger sessions_live_user before insert on sessions for each row execute function sessions_live_user();

-- ---------- consents: the caller's side ----------
-- Records one event. An identical repeat of the latest event is ignored (no audit noise, no duplicate rows).
create function me_consent_record(p_kind text, p_version text, p_granted boolean, p_source text) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); l public.consent_events; begin
  if u is null or not exists (select 1 from public.users x where x.id = u and x.deleted_at is null) then
    raise exception 'not signed in' using errcode = '42501'; end if;
  if p_kind is null or p_kind not in ('terms','privacy','marketing_email') or p_granted is null or p_source is null or p_source not in ('web','app') then
    raise exception 'invalid consent' using errcode = '22023'; end if;
  if p_version is null or p_version !~ '^[A-Za-z0-9._-]{1,40}$' then raise exception 'invalid version' using errcode = '22023'; end if;
  if p_kind <> 'marketing_email' and p_granted is not true then raise exception 'terms and privacy cannot be withdrawn here' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('consent:' || u::text, 4));
  select * into l from public.consent_events c where c.user_id = u and c.kind = p_kind order by c.id desc limit 1;
  if l.id is not null and l.version = p_version and l.granted = p_granted then return; end if;
  insert into public.consent_events(user_id, kind, version, granted, source) values (u, p_kind, p_version, p_granted, p_source);
  insert into public.audit_events(actor_user_id, action, target, meta)
  values (u, 'consent.record', p_kind, pg_catalog.jsonb_build_object('version', p_version, 'granted', p_granted, 'source', p_source));
end $$;

-- Current state per kind. Always three rows; a kind never recorded is not granted (marketing_email is opt-in).
create function me_consents() returns table (kind text, version text, granted boolean, at timestamptz, source text, recorded boolean)
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); begin
  if u is null then raise exception 'not signed in' using errcode = '42501'; end if;
  return query
    select k.kind, l.version, coalesce(l.granted, false), l.at, l.source, l.id is not null
      from (values ('terms'), ('privacy'), ('marketing_email')) as k(kind)
      left join lateral (select c.* from public.consent_events c where c.user_id = u and c.kind = k.kind order by c.id desc limit 1) l on true
     order by case k.kind when 'terms' then 1 when 'privacy' then 2 else 3 end;
end $$;

-- ---------- export ----------
-- Everything about the caller, as the caller already sees it in the app: the same visibility rules as the RLS policies
-- (private accounts, entries, assets, loans and rules only for their owner/creator; household data only for members).
-- Never included: other members' emails (members appear by user id and display name, as in household_members), OTP codes,
-- the pepper, TOTP seeds, session or invite token hashes. At most 5 exports per user per hour (P0429).
create function me_export() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); out jsonb; hh jsonb := '[]'::jsonb; h record; hd jsonb; begin
  if u is null or not exists (select 1 from public.users x where x.id = u and x.deleted_at is null) then
    raise exception 'not signed in' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('export:' || u::text, 5));
  if (select count(*) from public.audit_events a where a.actor_user_id = u and a.action = 'me.export' and a.at > pg_catalog.now() - interval '1 hour') >= 5 then
    raise exception 'too many exports' using errcode = 'P0429'; end if;

  for h in select m.household_id, m.role, m.created_at joined_at from public.memberships m where m.user_id = u order by m.created_at, m.household_id loop
    hd := pg_catalog.jsonb_build_object(
      'id', h.household_id, 'role', h.role, 'joinedAt', h.joined_at,
      'household', (select pg_catalog.jsonb_build_object('name', x.name, 'kind', x.kind, 'createdAt', x.created_at) from public.households x where x.id = h.household_id),
      'members', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('userId', m.user_id, 'role', m.role, 'displayName', x.display_name, 'joinedAt', m.created_at, 'me', m.user_id = u) order by m.created_at, m.user_id)
                             from public.memberships m join public.users x on x.id = m.user_id where m.household_id = h.household_id), '[]'::jsonb),
      'accounts', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', a.id, 'name', a.name, 'type', a.type, 'currency', a.currency, 'visibility', a.visibility, 'createdAt', a.created_at) order by a.created_at, a.id)
                              from public.accounts a where a.household_id = h.household_id and (a.visibility = 'shared' or a.owner_user_id = u)), '[]'::jsonb),
      'entries', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', e.id, 'occurredOn', e.occurred_on, 'memo', e.memo, 'visibility', e.visibility, 'currency', e.currency,
                                     'reversesEntryId', e.reverses_entry_id, 'byMe', e.created_by = u, 'createdAt', e.created_at) order by e.occurred_on, e.created_at, e.id)
                             from public.journal_entries e where e.household_id = h.household_id and (e.visibility = 'shared' or e.created_by = u)), '[]'::jsonb),
      -- a line is visible when its account is (for a mixed private posting the household sees only the shared-side line)
      'lines', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('entryId', l.entry_id, 'accountId', l.account_id, 'currency', l.currency, 'debit', l.debit, 'credit', l.credit) order by l.id)
                           from public.journal_lines l join public.accounts a on a.id = l.account_id
                          where l.household_id = h.household_id and (a.visibility = 'shared' or a.owner_user_id = u)), '[]'::jsonb),
      'budgets', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', b.id, 'accountId', b.account_id, 'month', b.month, 'limitMinor', b.limit_minor, 'byMe', b.created_by = u) order by b.month, b.id)
                             from public.budgets b where b.household_id = h.household_id), '[]'::jsonb),
      'goals', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', g.id, 'name', g.name, 'targetMinor', g.target_minor, 'dueOn', g.due_on, 'accountId', g.account_id, 'closedAt', g.closed_at, 'byMe', g.created_by = u) order by g.created_at, g.id)
                           from public.goals g where g.household_id = h.household_id), '[]'::jsonb),
      'recurringRules', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', r.id, 'visibility', r.visibility, 'kind', r.kind, 'amountMinor', r.amount_minor, 'fromAccountId', r.from_account_id,
                                     'toAccountId', r.to_account_id, 'memo', r.memo, 'cadence', r.cadence, 'dayOfMonth', r.day_of_month, 'nextOn', r.next_on, 'active', r.active, 'byMe', r.created_by = u) order by r.created_at, r.id)
                                    from public.recurring_rules r where r.household_id = h.household_id and (r.visibility = 'shared' or r.created_by = u)), '[]'::jsonb),
      'assets', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', a.id, 'visibility', a.visibility, 'name', a.name, 'kind', a.kind, 'status', a.status, 'valueMinor', a.value_minor,
                                     'ownershipUnits', a.ownership_units, 'valuedOn', a.valued_on, 'note', a.note, 'byMe', a.created_by = u) order by a.created_at, a.id)
                            from public.assets a where a.household_id = h.household_id and (a.visibility = 'shared' or a.owner_user_id = u)), '[]'::jsonb),
      'loans', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', l.id, 'visibility', l.visibility, 'name', l.name, 'lender', l.lender, 'principalMinor', l.principal_minor, 'annualRateUnits', l.annual_rate_units,
                                     'months', l.months, 'method', l.method, 'startOn', l.start_on, 'balanceMinor', l.balance_minor, 'assetId', l.asset_id, 'byMe', l.created_by = u) order by l.created_at, l.id)
                           from public.loans l where l.household_id = h.household_id and (l.visibility = 'shared' or l.owner_user_id = u)), '[]'::jsonb),
      -- invites the caller created (never the token or its hash)
      'invites', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', i.id, 'role', i.role, 'createdAt', i.created_at, 'expiresAt', i.expires_at, 'acceptedAt', i.accepted_at, 'revokedAt', i.revoked_at) order by i.created_at, i.id)
                             from public.household_invites i where i.household_id = h.household_id and i.created_by = u), '[]'::jsonb),
      'splitGroups', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'id', sg.id, 'name', sg.name, 'createdAt', sg.created_at, 'archivedAt', sg.archived_at, 'byMe', sg.created_by = u,
          'participants', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', p.id, 'displayName', p.display_name, 'me', p.user_id = u, 'linked', p.user_id is not null,
                                      'qrBin', p.qr_bin, 'qrAccount', p.qr_account, 'qrName', p.qr_name) order by p.created_at, p.id)
                                      from public.split_participants p where p.group_id = sg.id), '[]'::jsonb),
          'expenses', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', x.id, 'payerId', x.payer_id, 'amountMinor', x.amount_minor, 'description', x.description, 'occurredOn', x.occurred_on, 'byMe', x.created_by = u,
                                      'shares', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('participantId', s.participant_id, 'shareMinor', s.share_minor) order by s.participant_id)
                                                           from public.split_shares s where s.expense_id = x.id), '[]'::jsonb)) order by x.occurred_on, x.created_at, x.id)
                                      from public.split_expenses x where x.group_id = sg.id), '[]'::jsonb),
          'settlements', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', t.id, 'fromId', t.from_id, 'toId', t.to_id, 'amountMinor', t.amount_minor, 'settledOn', t.settled_on, 'note', t.note, 'byMe', t.created_by = u) order by t.settled_on, t.created_at, t.id)
                                      from public.split_settlements t where t.group_id = sg.id), '[]'::jsonb)) order by sg.created_at, sg.id)
                                 from public.split_groups sg where sg.household_id = h.household_id), '[]'::jsonb));
    hh := hh || pg_catalog.jsonb_build_array(hd);
  end loop;

  out := pg_catalog.jsonb_build_object(
    'format', 'vioi-export', 'version', 1, 'generatedAt', pg_catalog.now(),
    'profile', (select pg_catalog.jsonb_build_object('id', x.id, 'createdAt', x.created_at, 'locale', x.locale, 'timezone', x.timezone, 'displayName', x.display_name,
                  'emails', coalesce((select pg_catalog.jsonb_agg(i.subject order by i.created_at) from public.identities i where i.user_id = u and i.provider = 'email'), '[]'::jsonb))
                 from public.users x where x.id = u),
    'sessions', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', s.id, 'device', s.device, 'createdAt', s.created_at, 'lastSeenAt', s.last_seen_at, 'expiresAt', s.expires_at, 'revokedAt', s.revoked_at) order by s.created_at, s.id)
                            from public.sessions s where s.user_id = u), '[]'::jsonb),
    'consents', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('kind', c.kind, 'version', c.version, 'granted', c.granted, 'source', c.source, 'at', c.at) order by c.id)
                            from public.consent_events c where c.user_id = u), '[]'::jsonb),
    'supportGrants', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', g.id, 'note', g.note, 'createdAt', g.created_at, 'expiresAt', g.expires_at, 'revokedAt', g.revoked_at) order by g.created_at, g.id)
                                 from public.support_grants g where g.user_id = u), '[]'::jsonb),
    'activity', coalesce((select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('at', a.at, 'action', a.action, 'target', a.target, 'meta', a.meta) order by a.id)
                            from (select * from public.audit_events x where x.actor_user_id = u order by x.id desc limit 1000) a), '[]'::jsonb),
    'households', hh);

  insert into public.audit_events(actor_user_id, action, target, meta)
  values (u, 'me.export', 'account', pg_catalog.jsonb_build_object('households', pg_catalog.jsonb_array_length(hh)));
  return out;
end $$;

-- ---------- account deletion ----------
-- p_session is the caller's current session: deletion needs a session created within the last 30 minutes (P0401, the
-- client asks for a fresh sign-in). Then, in order: the confirmation email must match (P0400), and the caller may not be
-- the only owner of a household that still has other members (P0409; they promote another owner or remove the
-- members first). Everything else happens in this one transaction: any error rolls the whole deletion back.
create function me_account_delete(p_confirm_email text, p_session uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); emails text[]; h uuid; solo uuid[] := '{}'; shared uuid[] := '{}'; ids uuid[]; n_del int := 0; n_left int := 0; begin
  if u is null or not exists (select 1 from public.users x where x.id = u and x.deleted_at is null) then
    raise exception 'not signed in' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_delete:' || u::text, 6));
  if p_session is null or not exists (select 1 from public.sessions s where s.id = p_session and s.user_id = u and s.revoked_at is null
        and s.expires_at > pg_catalog.now() and s.created_at > pg_catalog.now() - interval '30 minutes') then
    raise exception 'recent sign-in required' using errcode = 'P0401'; end if;
  select pg_catalog.array_agg(pg_catalog.lower(i.subject)) into emails from public.identities i where i.user_id = u and i.provider = 'email';
  if emails is null or p_confirm_email is null or pg_catalog.lower(pg_catalog.btrim(p_confirm_email)) <> all (emails) then
    raise exception 'confirmation does not match' using errcode = 'P0400'; end if;

  -- classify households (locking membership rows in a stable order)
  for h in select m.household_id from public.memberships m where m.user_id = u order by m.household_id loop
    perform 1 from public.memberships m where m.household_id = h order by m.user_id for update;
    if (select count(*) from public.memberships m where m.household_id = h) = 1 then solo := solo || h;
    else
      if exists (select 1 from public.memberships m where m.household_id = h and m.user_id = u and m.role = 'owner')
         and not exists (select 1 from public.memberships m where m.household_id = h and m.user_id <> u and m.role = 'owner') then
        raise exception 'ownership transfer required' using errcode = 'P0409'; end if;
      shared := shared || h;
    end if;
  end loop;

  insert into public.erasure_scope default values on conflict do nothing;

  -- 1) households only this user is in: delete them with everything in them (ledger rows first: no cascade by design)
  foreach h in array solo loop
    delete from public.journal_lines where household_id = h;
    delete from public.journal_entries where household_id = h;
    delete from public.households where id = h;
    n_del := n_del + 1;
  end loop;

  -- 2) households that continue without this user
  foreach h in array shared loop
    delete from public.memberships where household_id = h and user_id = u;
    update public.household_invites set revoked_at = pg_catalog.now() where household_id = h and created_by = u and accepted_at is null and revoked_at is null;
    update public.household_invites set accepted_by = null where household_id = h and accepted_by = u;
    -- payout details and the name the user chose for themself leave the shared split groups
    update public.split_participants set user_id = null, qr_bin = null, qr_account = null, qr_name = null, display_name = 'Người đã rời'
     where household_id = h and user_id = u;
    delete from public.loans where household_id = h and visibility = 'private' and owner_user_id = u;
    delete from public.assets where household_id = h and visibility = 'private' and owner_user_id = u;
    delete from public.recurring_rules where household_id = h and visibility = 'private' and created_by = u;
    -- private entries that sit wholly on private accounts disappear; mixed postings keep their shared-side lines (the
    -- others' ledger still balances) but lose the memo
    select pg_catalog.array_agg(e.id) into ids from public.journal_entries e
     where e.household_id = h and e.visibility = 'private' and e.created_by = u
       and not exists (select 1 from public.journal_lines l join public.accounts a on a.id = l.account_id where l.entry_id = e.id and a.visibility = 'shared');
    if ids is not null then
      delete from public.journal_lines where entry_id = any(ids);
      delete from public.journal_entries where id = any(ids);
    end if;
    update public.journal_entries set memo = null where household_id = h and visibility = 'private' and created_by = u and memo is not null;
    delete from public.accounts a where a.household_id = h and a.visibility = 'private' and a.owner_user_id = u
       and not exists (select 1 from public.journal_lines l where l.account_id = a.id);
    update public.accounts set name = 'Tài khoản đã xoá' where household_id = h and visibility = 'private' and owner_user_id = u;
    n_left := n_left + 1;
  end loop;

  -- 3) the account itself
  delete from public.auth_challenges where audience = 'consumer' and email = any(emails);
  delete from public.mail_outbox where pg_catalog.lower(to_email) = any(emails);
  delete from public.site_submissions where email = any(emails);
  delete from public.sessions where user_id = u;
  delete from public.support_grants where user_id = u;
  delete from public.consent_events where user_id = u;
  delete from public.identities where user_id = u;
  update public.users set display_name = null, locale = 'vi', timezone = 'Asia/Ho_Chi_Minh', deleted_at = pg_catalog.now() where id = u;

  delete from public.erasure_scope where txid = pg_catalog.pg_current_xact_id();
  insert into public.audit_events(actor_user_id, action, target, meta)
  values (u, 'account.delete', 'account', pg_catalog.jsonb_build_object('households_deleted', n_del, 'households_left', n_left));
  return pg_catalog.jsonb_build_object('householdsDeleted', n_del, 'householdsLeft', n_left);
end $$;

-- ---------- privileges ----------
revoke execute on function forbid_ledger_mutation(), sessions_live_user(), me_consent_record(text, text, boolean, text), me_consents(),
  me_export(), me_account_delete(text, uuid) from public;
grant execute on function me_consent_record(text, text, boolean, text), me_consents(), me_export(), me_account_delete(text, uuid) to vioi_app;
-- split_group_open() keeps the ACL it had; re-assert it (create or replace preserves it, this is a no-op safeguard)
revoke execute on function split_group_open() from public;

do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;
