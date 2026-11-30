-- 0005: public website forms (vioi.app): waitlist signup and contact message.
--
-- Trust boundary: these endpoints are unauthenticated, so the runtime role gets no table access at all.
-- site_submissions has RLS enabled and no policies; rows arrive only through site_submit(), a narrowly checked
-- SECURITY DEFINER function. Nothing here sends mail or queues mail (real mail is out of scope until authorised);
-- submissions are read by an operator as the database owner.
--
-- Retention (enforced by an operator job later, no cron here): contact messages are deletable 24 months after
-- created_at; waitlist rows are deletable on request or once the waitlist is closed. The audit trail records
-- only that a submission happened (kind and locale), never the address or the message.

create table site_submissions (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('waitlist','contact')),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(email) <= 254 and email = lower(email)),
  name text check (length(name) between 1 and 120),
  topic text check (topic in ('support','privacy','business','press','other')),
  message text check (length(message) between 1 and 4000),
  locale text not null default 'vi' check (locale in ('vi','en')),
  consent_version text not null check (length(consent_version) between 1 and 40),
  consented_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (kind <> 'contact' or (name is not null and topic is not null and message is not null)),
  check (kind <> 'waitlist' or (name is null and topic is null and message is null))
);
-- one waitlist row per address; contact messages may repeat
create unique index site_submissions_waitlist_email on site_submissions (email) where kind = 'waitlist';
create index site_submissions_kind_created on site_submissions (kind, created_at);

alter table site_submissions enable row level security;
-- deliberately no policies: vioi_app cannot read or write this table directly.
comment on table site_submissions is 'Public website form submissions. Retention: contact rows deletable after 24 months; waitlist rows on request. Never logged, never mailed.';

-- Store one submission. Always returns void so the caller (and thus the public) cannot tell a new address
-- from a repeat one. Consent must be explicit and versioned.
create function site_submit(p_kind text, p_email text, p_name text, p_topic text, p_message text,
                            p_locale text, p_consent_version text, p_consent boolean) returns void
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_email, ''))); n int; begin
  if p_consent is distinct from true then raise exception 'consent required' using errcode = '22023'; end if;
  if p_kind not in ('waitlist','contact') then raise exception 'invalid kind' using errcode = '22023'; end if;
  insert into public.site_submissions(kind, email, name, topic, message, locale, consent_version)
  values (p_kind, e,
          case when p_kind = 'contact' then pg_catalog.btrim(p_name) end,
          case when p_kind = 'contact' then p_topic end,
          case when p_kind = 'contact' then pg_catalog.btrim(p_message) end,
          coalesce(p_locale, 'vi'), p_consent_version)
  on conflict (email) where kind = 'waitlist' do nothing;
  get diagnostics n = row_count;
  if n = 1 then
    insert into public.audit_events(action, target, meta) values ('site.' || p_kind, 'site_submissions', pg_catalog.jsonb_build_object('locale', coalesce(p_locale, 'vi')));
  end if;
end $$;

revoke execute on function site_submit(text, text, text, text, text, text, text, boolean) from public;
grant execute on function site_submit(text, text, text, text, text, text, text, boolean) to vioi_app;

do $$ declare why text := public.runtime_role_violation('vioi_app'); begin
  if why is not null then raise exception 'unsafe runtime role vioi_app: %', why using errcode = '42501'; end if;
end $$;
