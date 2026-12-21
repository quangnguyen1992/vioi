-- 0011: email queue upgrade (idempotency, retry with backoff, dead letters, marketing consent, unsubscribe).
-- Builds on mail_outbox from 0002. The trust boundary is unchanged: vioi_app never reads the outbox (a sign-in code
-- is queued by auth_challenge_issue only), vioi_mailer can only claim, mark sent and mark failed.
--
-- New rules:
--   * Every row has an expiry. Sign-in codes keep the old 15 minutes (column default); other mail gets its TTL at enqueue.
--     Expired, undelivered rows are dead-lettered and their payload erased.
--   * A claim counts one attempt (so a worker that crashes mid-send still counts). After 5 attempts, or on a permanent
--     failure (a 4xx from the provider other than 408/429), the row becomes a dead letter: dead_at set, vars erased,
--     last_error kept (status text only). Backoff between attempts: 15 s * 4^(attempt-1), capped at 1 h.
--   * mail_enqueue() is the only way the API can queue mail other than sign-in codes. It cannot queue otp, admin-otp or
--     recovery (those carry a secret that only the database may generate), derives the category from the template,
--     is idempotent on its key, is capped per recipient and globally, and for marketing mail refuses to queue unless
--     the recipient has an account whose latest marketing_email consent is granted.
--   * Marketing consent is checked again when the row is claimed, so a withdrawal after queueing stops the mail.
--   * mail_unsubscribe() withdraws marketing_email consent for an address (called after the HMAC-signed link is verified).

alter table mail_outbox drop constraint mail_outbox_template_check;
alter table mail_outbox add constraint mail_outbox_template_format check (template ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(template) <= 40);
alter table mail_outbox
  add column category text not null default 'security' check (category in ('security','transactional','marketing')),
  add column idempotency_key text check (idempotency_key ~ '^[A-Za-z0-9:._-]{8,120}$'),
  add column attempts int not null default 0 check (attempts between 0 and 10),
  add column next_attempt_at timestamptz not null default now(),
  add column expires_at timestamptz not null default now() + interval '15 minutes',
  add column dead_at timestamptz,
  add column last_error text check (length(last_error) <= 120);
-- NOT VALID: existing rows came from validated sign-in addresses; every new row is checked.
alter table mail_outbox add constraint mail_outbox_to_email_format
  check (length(to_email) <= 254 and to_email ~ '^[^@[:space:]<>,;"]{1,64}@[^@[:space:]<>,;"]+\.[^@[:space:]<>,;"]{2,}$') not valid;
alter table mail_outbox add constraint mail_outbox_vars_size check (vars is null or pg_column_size(vars) <= 4096);
create unique index mail_outbox_idempotency on mail_outbox (idempotency_key) where idempotency_key is not null;
create index mail_outbox_pending on mail_outbox (next_attempt_at) where sent_at is null and dead_at is null;
create index mail_outbox_recipient on mail_outbox (lower(to_email), created_at);

-- ---------- consent lookup (used by enqueue and claim) ----------
create function mail_has_marketing_consent(p_email text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((
    select c.granted
      from public.identities i
      join public.users u on u.id = i.user_id and u.deleted_at is null
      join public.consent_events c on c.user_id = i.user_id and c.kind = 'marketing_email'
     where i.provider = 'email' and pg_catalog.lower(i.subject) = pg_catalog.lower(p_email)
     order by c.id desc limit 1), false) $$;

-- ---------- enqueue (vioi_app) ----------
create function mail_enqueue(p_to text, p_template text, p_vars jsonb, p_key text, p_ttl_seconds int) returns bigint
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare cat text; to_norm text := pg_catalog.lower(pg_catalog.btrim(p_to)); mid bigint; begin
  cat := case p_template
    when 'new-login' then 'security' when 'revoked-session' then 'security'
    when 'welcome' then 'transactional' when 'group-invite' then 'transactional' when 'budget-warning' then 'transactional'
    when 'recurring-bill' then 'transactional' when 'goal-met' then 'transactional' when 'repayment-reminder' then 'transactional'
    when 'settlement' then 'transactional' when 'ticket-received' then 'transactional' when 'support-reply' then 'transactional'
    when 'weekly-digest' then 'marketing'
    else null end;
  if cat is null then raise exception 'template cannot be queued by the API' using errcode = '22023'; end if;
  if p_key is null or p_key !~ '^[A-Za-z0-9:._-]{8,120}$' then raise exception 'invalid idempotency key' using errcode = '22023'; end if;
  if p_ttl_seconds is null or p_ttl_seconds not between 60 and 604800 then raise exception 'invalid ttl' using errcode = '22023'; end if;
  if p_vars is null or pg_catalog.jsonb_typeof(p_vars) <> 'object' or pg_catalog.pg_column_size(p_vars) > 4096 then raise exception 'invalid vars' using errcode = '22023'; end if;
  if to_norm is null or length(to_norm) > 254 or to_norm !~ '^[^@[:space:]<>,;"]{1,64}@[^@[:space:]<>,;"]+\.[^@[:space:]<>,;"]{2,}$' then
    raise exception 'invalid recipient' using errcode = '22023'; end if;
  select m.id into mid from public.mail_outbox m where m.idempotency_key = p_key;
  if mid is not null then return mid; end if;                         -- replay: same message, nothing new queued
  if cat = 'marketing' and not public.mail_has_marketing_consent(to_norm) then return null; end if;   -- no consent: not queued
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mail:' || to_norm, 5));
  if (select count(*) from public.mail_outbox m where pg_catalog.lower(m.to_email) = to_norm and m.created_at > pg_catalog.now() - interval '1 hour') >= 10
     or (select count(*) from public.mail_outbox m where m.sent_at is null and m.dead_at is null) >= 5000 then
    raise exception 'too much mail queued' using errcode = 'P0429'; end if;
  insert into public.mail_outbox(to_email, template, category, vars, idempotency_key, expires_at)
  values (to_norm, p_template, cat, p_vars, p_key, pg_catalog.now() + pg_catalog.make_interval(secs => p_ttl_seconds))
  on conflict (idempotency_key) where idempotency_key is not null do nothing returning id into mid;
  if mid is null then select m.id into mid from public.mail_outbox m where m.idempotency_key = p_key; end if;   -- lost a race
  return mid;
end $$;

-- ---------- unsubscribe (vioi_app, after the signed link was verified by the API) ----------
create function mail_unsubscribe(p_email text) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid; begin
  select i.user_id into u from public.identities i join public.users x on x.id = i.user_id and x.deleted_at is null
   where i.provider = 'email' and pg_catalog.lower(i.subject) = pg_catalog.lower(p_email) limit 1;
  if u is null or not public.mail_has_marketing_consent(p_email) then return false; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('consent:' || u::text, 4));
  insert into public.consent_events(user_id, kind, version, granted, source) values (u, 'marketing_email', 'unsubscribe-link', false, 'web');
  insert into public.audit_events(actor_user_id, action, target, meta)
  values (u, 'consent.record', 'marketing_email', pg_catalog.jsonb_build_object('version', 'unsubscribe-link', 'granted', false, 'source', 'web'));
  return true;
end $$;

-- ---------- worker side (vioi_mailer) ----------
drop function mail_outbox_claim(int);
create function mail_outbox_claim(p_limit int)
returns table (id bigint, to_email text, template text, category text, vars jsonb, attempts int)
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$ begin
  -- dead-letter what can no longer be sent: expired, out of attempts (crashed workers), or marketing without consent
  update public.mail_outbox m set dead_at = pg_catalog.now(), vars = null, claimed_at = null,
         last_error = case when m.expires_at <= pg_catalog.now() then 'expired' when m.attempts >= 5 then 'max_attempts' else 'no_consent' end
   where m.sent_at is null and m.dead_at is null
     and (m.expires_at <= pg_catalog.now()
          or (m.attempts >= 5 and (m.claimed_at is null or m.claimed_at < pg_catalog.now() - interval '5 minutes'))
          or (m.category = 'marketing' and not public.mail_has_marketing_consent(m.to_email)));
  return query
  update public.mail_outbox m set claimed_at = pg_catalog.now(), attempts = m.attempts + 1
   where m.id in (select o.id from public.mail_outbox o
                   where o.sent_at is null and o.dead_at is null and o.next_attempt_at <= pg_catalog.now()
                     and o.expires_at > pg_catalog.now()
                     and (o.claimed_at is null or o.claimed_at < pg_catalog.now() - interval '5 minutes')
                   order by o.id limit least(greatest(p_limit, 1), 100) for update skip locked)
  returning m.id, m.to_email, m.template, m.category, m.vars, m.attempts;
end $$;

-- Mark failed: retry later with backoff, or dead-letter (permanent failure, or attempts exhausted). Returns 'retry', 'dead' or 'gone'.
create function mail_outbox_fail(p_id bigint, p_error text, p_retry boolean) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r public.mail_outbox; err text := pg_catalog.left(pg_catalog.regexp_replace(coalesce(p_error, 'error'), '[^A-Za-z0-9 :._/-]', '', 'g'), 120); begin
  select * into r from public.mail_outbox m where m.id = p_id and m.sent_at is null and m.dead_at is null for update;
  if not found then return 'gone'; end if;
  if p_retry is not true or r.attempts >= 5 then
    update public.mail_outbox set dead_at = pg_catalog.now(), vars = null, claimed_at = null, last_error = err where id = p_id;
    return 'dead';
  end if;
  update public.mail_outbox set claimed_at = null, last_error = err,
         next_attempt_at = pg_catalog.now() + pg_catalog.make_interval(secs => least(3600, 15 * pg_catalog.power(4, greatest(r.attempts, 1) - 1)))
   where id = p_id;
  return 'retry';
end $$;

revoke execute on function mail_has_marketing_consent(text), mail_enqueue(text, text, jsonb, text, int), mail_unsubscribe(text),
  mail_outbox_claim(int), mail_outbox_fail(bigint, text, boolean) from public;
grant execute on function mail_enqueue(text, text, jsonb, text, int), mail_unsubscribe(text) to vioi_app;
grant execute on function mail_outbox_claim(int), mail_outbox_fail(bigint, text, boolean) to vioi_mailer;
-- mail_outbox_sent(bigint[]) from 0002 keeps its grant to vioi_mailer.

do $$ declare why text; begin
  why := coalesce(public.runtime_role_violation('vioi_app'), public.runtime_role_violation('vioi_mailer'));
  if why is not null then raise exception 'unsafe runtime role: %', why using errcode = '42501'; end if;
end $$;
