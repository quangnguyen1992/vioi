-- 0015: job applications from the public careers pages (owner approved publishing real openings, 2026-12-01).
--
-- Trust boundary, same as site_submissions (0005): job_applications has RLS and no policies, so vioi_app cannot read
-- or write it directly. Rows arrive only through job_apply(); admins read and change them only through admin_*
-- functions that check the role (owner, support) and audit without personal data.
--
-- Two narrow worker functions run from the minute cron as vioi_app and hand out personal data once per purpose:
--   * job_followups_due() returns applications that are 3 days old and still undecided, and marks them so each
--     applicant gets the follow-up mail at most once;
--   * job_crm_claim() / job_crm_done() hand pending applications to the VNIS CRM sync (5 attempts, then 'failed').
--     When the CRM is not configured nothing is claimed and rows stay 'pending'.
-- Retention: applications are deleted 12 months after they arrive (job_applications_purge, run by the cron).
--
-- mail_enqueue() is redefined only to add four transactional templates for applicants. The per-recipient cap is
-- 60/hour for 'apply-new' (notices to hello@vioi.app) instead of 10; the global cap and the apply rate limits still apply.

create table job_applications (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique check (ref ~ '^UV-[A-Z0-9]{6}$'),
  job_slug text not null check (job_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(job_slug) <= 60),
  job_title text not null check (length(job_title) between 1 and 120),
  name text not null check (length(name) between 1 and 120),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254 and email = lower(email)),
  phone text check (phone ~ '^[0-9 +().-]{8,20}$'),
  cv_url text not null check (cv_url ~ '^https://[^\s]+$' and length(cv_url) <= 500),
  note text check (length(note) <= 3000),
  locale text not null default 'vi' check (locale in ('vi','en')),
  consent_version text not null check (length(consent_version) between 1 and 20),
  consented_at timestamptz not null default now(),
  status text not null default 'new' check (status in ('new','screening','interview','offer','hired','rejected','withdrawn')),
  admin_note text check (length(admin_note) <= 4000),
  followup_at timestamptz,
  crm_state text not null default 'pending' check (crm_state in ('pending','claimed','synced','failed')),
  crm_attempts int not null default 0 check (crm_attempts between 0 and 10),
  crm_claimed_at timestamptz,
  crm_ref text check (crm_ref ~ '^[A-Za-z0-9-]{1,40}$'),
  crm_error text check (length(crm_error) <= 120),
  crm_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index job_applications_created on job_applications (created_at desc, id desc);
create index job_applications_email_job on job_applications (email, job_slug, created_at);
create index job_applications_crm on job_applications (crm_state) where crm_state in ('pending','claimed');
alter table job_applications enable row level security;
-- deliberately no policies
comment on table job_applications is 'Job applications from vioi.app/careers. Retention 12 months. Never logged. Synced to VNIS CRM ATS when configured.';

-- Store one application. Returns the new reference, or null when the same address applied for the same role in the
-- last 24 hours (the caller then queues no mail and answers the same way, so nothing is revealed).
create function job_apply(p_job_slug text, p_job_title text, p_name text, p_email text, p_phone text, p_cv_url text,
                          p_note text, p_locale text, p_consent_version text, p_consent boolean) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, ''))); r text; begin
  if p_consent is not true then raise exception 'consent required' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('apply:' || e || ':' || coalesce(p_job_slug, ''), 6));
  if exists (select 1 from public.job_applications a where a.email = e and a.job_slug = p_job_slug
              and a.created_at > pg_catalog.now() - interval '24 hours') then return null; end if;
  loop
    r := 'UV-' || pg_catalog.upper(pg_catalog.substr(pg_catalog.encode(extensions.gen_random_bytes(6), 'hex'), 1, 6));
    exit when not exists (select 1 from public.job_applications a where a.ref = r);
  end loop;
  insert into public.job_applications(ref, job_slug, job_title, name, email, phone, cv_url, note, locale, consent_version)
  values (r, p_job_slug, pg_catalog.btrim(p_job_title), pg_catalog.btrim(p_name), e, nullif(pg_catalog.btrim(coalesce(p_phone, '')), ''),
          pg_catalog.btrim(p_cv_url), nullif(pg_catalog.btrim(coalesce(p_note, '')), ''), coalesce(p_locale, 'vi'), p_consent_version);
  insert into public.audit_events(action, target, meta) values ('site.apply', 'job_applications', pg_catalog.jsonb_build_object('job', p_job_slug));
  return r;
end $$;

-- ---------- cron workers (vioi_app) ----------
create function job_followups_due(p_limit int)
returns table (ref text, name text, email text, job_title text, locale text)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin
  return query
  update public.job_applications a set followup_at = pg_catalog.now()
   where a.id in (select x.id from public.job_applications x
                   where x.followup_at is null and x.status in ('new','screening')
                     and x.created_at < pg_catalog.now() - interval '3 days' and x.created_at > pg_catalog.now() - interval '30 days'
                   order by x.created_at limit least(greatest(coalesce(p_limit, 20), 1), 50) for update skip locked)
  returning a.ref, a.name, a.email, a.job_title, a.locale;
end $$;

create function job_crm_claim(p_limit int)
returns table (id uuid, ref text, job_slug text, job_title text, name text, email text, phone text, cv_url text, note text, locale text, consent_version text, consented_at timestamptz)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin
  -- a claim that never came back (crashed instance) is retried after 10 minutes
  update public.job_applications a set crm_state = case when a.crm_attempts >= 5 then 'failed' else 'pending' end,
         crm_error = case when a.crm_attempts >= 5 then 'timeout' else a.crm_error end, crm_claimed_at = null
   where a.crm_state = 'claimed' and a.crm_claimed_at < pg_catalog.now() - interval '10 minutes';
  return query
  update public.job_applications a set crm_state = 'claimed', crm_claimed_at = pg_catalog.now(), crm_attempts = a.crm_attempts + 1
   where a.id in (select x.id from public.job_applications x where x.crm_state = 'pending' and x.crm_attempts < 5
                   order by x.created_at limit least(greatest(coalesce(p_limit, 10), 1), 25) for update skip locked)
  returning a.id, a.ref, a.job_slug, a.job_title, a.name, a.email, a.phone, a.cv_url, a.note, a.locale, a.consent_version, a.consented_at;
end $$;

-- p_ok: synced (p_ref = the CRM candidate code, may be null for a duplicate). Not ok: back to pending, or 'failed'
-- after 5 attempts or when p_retry is false. The error is a short code, never a provider message.
create function job_crm_done(p_id uuid, p_ok boolean, p_ref text, p_error text, p_retry boolean) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a public.job_applications; err text := pg_catalog.left(pg_catalog.regexp_replace(coalesce(p_error, 'error'), '[^A-Za-z0-9 :._/-]', '', 'g'), 120); begin
  select * into a from public.job_applications x where x.id = p_id and x.crm_state = 'claimed' for update;
  if not found then return 'gone'; end if;
  if p_ok then
    update public.job_applications set crm_state = 'synced', crm_ref = case when p_ref ~ '^[A-Za-z0-9-]{1,40}$' then p_ref end,
           crm_error = null, crm_synced_at = pg_catalog.now(), crm_claimed_at = null where id = p_id;
    return 'synced';
  end if;
  if p_retry is null then   -- released unsent (CRM rejected our key): back in the queue, the attempt does not count
    update public.job_applications set crm_state = 'pending', crm_attempts = greatest(a.crm_attempts - 1, 0), crm_error = err, crm_claimed_at = null where id = p_id;
    return 'released';
  end if;
  update public.job_applications set crm_state = case when p_retry is not true or a.crm_attempts >= 5 then 'failed' else 'pending' end,
         crm_error = err, crm_claimed_at = null where id = p_id;
  return case when p_retry is not true or a.crm_attempts >= 5 then 'failed' else 'retry' end;
end $$;

create function job_applications_purge() returns int
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare n int; begin
  delete from public.job_applications where created_at < pg_catalog.now() - interval '12 months';
  get diagnostics n = row_count;
  -- the applicant mails (address and name in vars) go with them
  delete from public.mail_outbox where template in ('apply-received', 'apply-new', 'apply-followup', 'apply-update')
     and created_at < pg_catalog.now() - interval '12 months';
  if n > 0 then insert into public.audit_events(action, target, meta) values ('retention.purge', 'job_applications', pg_catalog.jsonb_build_object('count', n)); end if;
  return n;
end $$;

-- ---------- admin (owner, support) ----------
create function admin_job_applications_list(p_token bytea, p_status text, p_job text, p_limit int, p_before_at timestamptz, p_before_id uuid)
returns table (id uuid, ref text, job_slug text, job_title text, name text, email text, status text, crm_state text, followup_at timestamptz, created_at timestamptz, cursor text)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','support']); lim int := least(greatest(coalesce(p_limit, 50), 1), 100); begin
  if (p_before_at is null) <> (p_before_id is null) then raise exception 'invalid cursor' using errcode = '22023'; end if;
  insert into public.audit_events(actor_admin_id, action, target, meta)
  values (a, 'admin.job_applications_list', 'job_applications', pg_catalog.jsonb_build_object('status', p_status, 'job', p_job, 'limit', lim));
  return query select j.id, j.ref, j.job_slug, j.job_title, j.name, j.email, j.status, j.crm_state, j.followup_at, j.created_at,
                      pg_catalog.to_char(j.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '~' || j.id::text
                 from public.job_applications j
                where (p_status is null or j.status = p_status) and (p_job is null or j.job_slug = p_job)
                  and (p_before_at is null or (j.created_at, j.id) < (p_before_at, p_before_id))
                order by j.created_at desc, j.id desc limit lim;
end $$;

create function admin_job_application_get(p_token bytea, p_id uuid) returns setof job_applications
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','support']); begin
  insert into public.audit_events(actor_admin_id, action, target, meta) values (a, 'admin.job_application_read', p_id::text, '{}'::jsonb);
  return query select * from public.job_applications j where j.id = p_id;
end $$;

-- Changes status and/or the internal note. Returns the applicant's contact data and whether the status changed, so the
-- API can queue the status mail in the same transaction. A null argument leaves that field as it is.
create function admin_job_application_update(p_token bytea, p_id uuid, p_status text, p_note text)
returns table (ref text, name text, email text, job_title text, status text, changed boolean)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','support']); old text; begin
  select j.status into old from public.job_applications j where j.id = p_id for update;
  if old is null then return; end if;
  update public.job_applications j set status = coalesce(p_status, j.status),
         admin_note = case when p_note is null then j.admin_note else nullif(pg_catalog.btrim(p_note), '') end, updated_at = pg_catalog.now()
   where j.id = p_id;
  insert into public.audit_events(actor_admin_id, action, target, meta)
  values (a, 'admin.job_application_update', p_id::text, pg_catalog.jsonb_build_object('from', old, 'to', coalesce(p_status, old), 'note', p_note is not null));
  return query select j.ref, j.name, j.email, j.job_title, j.status, coalesce(p_status, old) <> old from public.job_applications j where j.id = p_id;
end $$;

create function admin_job_application_delete(p_token bytea, p_id uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','support']); s text; begin
  delete from public.job_applications where id = p_id returning job_slug into s;
  if s is null then return false; end if;
  insert into public.audit_events(actor_admin_id, action, target, meta) values (a, 'admin.job_application_delete', p_id::text, pg_catalog.jsonb_build_object('job', s));
  return true;
end $$;

-- Pushes one application back to the CRM queue (after a 'failed' sync, once the cause is fixed).
create function admin_job_application_resync(p_token bytea, p_id uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare a uuid := public.admin_require(p_token, array['owner','support']); n int; begin
  update public.job_applications set crm_state = 'pending', crm_attempts = 0, crm_error = null where id = p_id and crm_state = 'failed';
  get diagnostics n = row_count;
  if n > 0 then insert into public.audit_events(actor_admin_id, action, target, meta) values (a, 'admin.job_application_resync', p_id::text, '{}'::jsonb); end if;
  return n > 0;
end $$;

-- ---------- mail_enqueue with the applicant templates ----------
create or replace function mail_enqueue(p_to text, p_template text, p_vars jsonb, p_key text, p_ttl_seconds int) returns bigint
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare cat text; to_norm text := pg_catalog.lower(pg_catalog.btrim(p_to)); mid bigint; begin
  cat := case p_template
    when 'new-login' then 'security' when 'revoked-session' then 'security'
    when 'welcome' then 'transactional' when 'group-invite' then 'transactional' when 'budget-warning' then 'transactional'
    when 'recurring-bill' then 'transactional' when 'goal-met' then 'transactional' when 'repayment-reminder' then 'transactional'
    when 'settlement' then 'transactional' when 'ticket-received' then 'transactional' when 'support-reply' then 'transactional'
    when 'apply-received' then 'transactional' when 'apply-new' then 'transactional'
    when 'apply-followup' then 'transactional' when 'apply-update' then 'transactional'
    when 'weekly-digest' then 'marketing'
    else null end;
  if cat is null then raise exception 'template cannot be queued by the API' using errcode = '22023'; end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9:._-]{8,120}$' then raise exception 'invalid idempotency key' using errcode = '22023'; end if;
  if p_ttl_seconds is null or p_ttl_seconds not between 60 and 604800 then raise exception 'invalid ttl' using errcode = '22023'; end if;
  if p_vars is null or pg_catalog.jsonb_typeof(p_vars) <> 'object' or pg_catalog.pg_column_size(p_vars) > 4096 then raise exception 'invalid vars' using errcode = '22023'; end if;
  if to_norm is null or length(to_norm) > 254 or to_norm !~ '^[^@[:space:]<>,;"]{1,64}@[^@[:space:]<>,;"]+\.[^@[:space:]<>,;"]{2,}$' then
    raise exception 'invalid recipient' using errcode = '22023'; end if;
  select m.id into mid from public.mail_outbox m where m.idempotency_key = p_key;
  if mid is not null then return mid; end if;
  if cat = 'marketing' and not public.mail_has_marketing_consent(to_norm) then return null; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mail:' || to_norm, 5));
  if (select count(*) from public.mail_outbox m where pg_catalog.lower(m.to_email) = to_norm and m.created_at > pg_catalog.now() - interval '1 hour')
       >= 10 + 50 * (p_template = 'apply-new')::int
     or (select count(*) from public.mail_outbox m where m.sent_at is null and m.dead_at is null) >= 5000 then
    raise exception 'too much mail queued' using errcode = 'P0429'; end if;
  insert into public.mail_outbox(to_email, template, category, vars, idempotency_key, expires_at)
  values (to_norm, p_template, cat, p_vars, p_key, pg_catalog.now() + pg_catalog.make_interval(secs => p_ttl_seconds))
  on conflict (idempotency_key) where idempotency_key is not null do nothing returning id into mid;
  if mid is null then select m.id into mid from public.mail_outbox m where m.idempotency_key = p_key; end if;
  return mid;
end $$;

revoke execute on function job_apply(text, text, text, text, text, text, text, text, text, boolean), job_followups_due(int),
  job_crm_claim(int), job_crm_done(uuid, boolean, text, text, boolean), job_applications_purge(),
  admin_job_applications_list(bytea, text, text, int, timestamptz, uuid), admin_job_application_get(bytea, uuid),
  admin_job_application_update(bytea, uuid, text, text), admin_job_application_delete(bytea, uuid),
  admin_job_application_resync(bytea, uuid), mail_enqueue(text, text, jsonb, text, int) from public;
grant execute on function job_apply(text, text, text, text, text, text, text, text, text, boolean), job_followups_due(int),
  job_crm_claim(int), job_crm_done(uuid, boolean, text, text, boolean), job_applications_purge(),
  admin_job_applications_list(bytea, text, text, int, timestamptz, uuid), admin_job_application_get(bytea, uuid),
  admin_job_application_update(bytea, uuid, text, text), admin_job_application_delete(bytea, uuid),
  admin_job_application_resync(bytea, uuid), mail_enqueue(text, text, jsonb, text, int) to vioi_app;

do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;


-- Account deletion also erases the person's job applications (same body as 0009, plus one line).
create or replace function me_account_delete(p_confirm_email text, p_session uuid) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); emails text[]; h uuid; solo uuid[] := '{}'; shared uuid[] := '{}'; ids uuid[]; n_del int := 0; n_left int := 0; begin
  if u is null or not exists (select 1 from public.users x where x.id = u and x.deleted_at is null) then
    raise exception 'not signed in' using errcode = '42501'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('account_delete:' || u::text, 6));
  -- the user row is locked for the whole deletion: a concurrent sign-in's new session waits on it (and resolves to
  -- nothing afterwards, see auth_session_resolve)
  perform 1 from public.users x where x.id = u for update;
  if p_session is null or not exists (select 1 from public.sessions s where s.id = p_session and s.user_id = u and s.revoked_at is null
        and s.expires_at > pg_catalog.now() and s.created_at > pg_catalog.now() - interval '30 minutes') then
    raise exception 'recent sign-in required' using errcode = 'P0401'; end if;
  select pg_catalog.array_agg(pg_catalog.lower(i.subject)) into emails from public.identities i where i.user_id = u and i.provider = 'email';
  if emails is null or p_confirm_email is null or pg_catalog.lower(pg_catalog.btrim(p_confirm_email)) <> all (emails) then
    raise exception 'confirmation does not match' using errcode = 'P0400'; end if;

  -- lock the user's households first (stable order): an invite accepted or an entry posted meanwhile waits on the
  -- household row, so the member count below is final
  perform 1 from public.households x where x.id in (select m.household_id from public.memberships m where m.user_id = u) order by x.id for update;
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
    -- mixed private postings keep their amounts (the shared side must still balance) but nothing the user typed:
    -- memo, the client's idempotency key and the request digest go
    update public.journal_entries set memo = null, request_digest = null, idempotency_key = 'erased-' || id::text
     where household_id = h and visibility = 'private' and created_by = u;
    delete from public.accounts a where a.household_id = h and a.visibility = 'private' and a.owner_user_id = u
       and not exists (select 1 from public.journal_lines l where l.account_id = a.id);
    update public.accounts set name = 'Tài khoản đã xoá' where household_id = h and visibility = 'private' and owner_user_id = u;
    n_left := n_left + 1;
  end loop;

  -- 3) the account itself
  delete from public.auth_challenges where audience = 'consumer' and email = any(emails);
  delete from public.mail_outbox where pg_catalog.lower(to_email) = any(emails);
  delete from public.site_submissions where email = any(emails);
  delete from public.job_applications where email = any(emails);
  delete from public.sessions where user_id = u;
  delete from public.support_grants where user_id = u;
  delete from public.consent_events where user_id = u;
  delete from public.identities where user_id = u;
  delete from public.sessions where user_id = u;
  update public.users set display_name = null, locale = 'vi', timezone = 'Asia/Ho_Chi_Minh', deleted_at = pg_catalog.now() where id = u;

  delete from public.erasure_scope where txid = pg_catalog.pg_current_xact_id();
  insert into public.audit_events(actor_user_id, action, target, meta)
  values (u, 'account.delete', 'account', pg_catalog.jsonb_build_object('households_deleted', n_del, 'households_left', n_left));
  return pg_catalog.jsonb_build_object('householdsDeleted', n_del, 'householdsLeft', n_left);
end $$;
