-- 0014: hardening of 0013 after review.
-- 1. A verified App Store notification is now remembered even when Vioi does not know the subscription yet
--    (app_store_notices). Without it, a buyer could hold back the signed transaction, get a refund (whose
--    notification was dropped), then post the old pre-refund transaction and get Plus until it expired.
--    billing_apple_record now applies the newest state Apple has told Vioi about, whichever path it came by.
-- 2. notify takes the same per-subscription lock as record, and neither overwrites a newer state.
-- 3. Sandbox purchases (TestFlight, App Review) grant at most one day of Plus per transaction.

create table app_store_notices (
  original_transaction_id text primary key check (original_transaction_id ~ '^[0-9]{1,30}$'),
  product_id text not null check (product_id in ('app.vioi.ios.plus.monthly', 'app.vioi.ios.plus.yearly')),
  environment text not null check (environment in ('Production', 'Sandbox')),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  signed_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table app_store_notices enable row level security;   -- no policies: only the functions below touch it

create or replace function billing_apple_record(p_original text, p_product text, p_environment text, p_expires timestamptz,
                                                p_revoked timestamptz, p_signed timestamptz) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); cur public.app_store_subscriptions; n public.app_store_notices; begin
  if u is null or not exists (select 1 from public.users x where x.id = u and x.deleted_at is null) then
    raise exception 'not signed in' using errcode = '42501'; end if;
  if p_original is null or p_product is null or p_environment is null or p_expires is null or p_signed is null then
    raise exception 'invalid transaction' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('appstore:' || p_original, 13));
  select * into cur from public.app_store_subscriptions s where s.original_transaction_id = p_original;
  if cur.original_transaction_id is not null and cur.user_id <> u then return 'other_account'; end if;
  -- a newer state from Apple's notifications (renewal, expiry, refund) wins over the transaction the app sent
  select * into n from public.app_store_notices x where x.original_transaction_id = p_original;
  if n.original_transaction_id is not null and n.signed_at > p_signed then
    p_product := n.product_id; p_environment := n.environment; p_expires := n.expires_at; p_revoked := n.revoked_at; p_signed := n.signed_at;
  end if;
  if cur.original_transaction_id is not null and cur.signed_at > p_signed then return 'stale'; end if;
  if p_environment = 'Sandbox' then p_expires := least(p_expires, p_signed + interval '1 day'); end if;
  insert into public.app_store_subscriptions(original_transaction_id, user_id, product_id, environment, expires_at, revoked_at, signed_at)
  values (p_original, u, p_product, p_environment, p_expires, p_revoked, p_signed)
  on conflict (original_transaction_id) do update set product_id = excluded.product_id, environment = excluded.environment,
    expires_at = excluded.expires_at, revoked_at = excluded.revoked_at, signed_at = excluded.signed_at, updated_at = pg_catalog.now()
    where public.app_store_subscriptions.signed_at <= excluded.signed_at;
  if cur.original_transaction_id is null then
    insert into public.audit_events(actor_user_id, action, target, meta)
    values (u, 'billing.apple.link', p_original, pg_catalog.jsonb_build_object('product', p_product, 'environment', p_environment));
  end if;
  return 'ok';
end $$;

create or replace function billing_apple_notify(p_original text, p_product text, p_environment text, p_expires timestamptz,
                                                p_revoked timestamptz, p_signed timestamptz) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare e timestamptz := p_expires; begin
  if p_original is null or p_product is null or p_environment is null or p_expires is null or p_signed is null then
    raise exception 'invalid transaction' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('appstore:' || p_original, 13));
  insert into public.app_store_notices(original_transaction_id, product_id, environment, expires_at, revoked_at, signed_at)
  values (p_original, p_product, p_environment, p_expires, p_revoked, p_signed)
  on conflict (original_transaction_id) do update set product_id = excluded.product_id, environment = excluded.environment,
    expires_at = excluded.expires_at, revoked_at = excluded.revoked_at, signed_at = excluded.signed_at, updated_at = pg_catalog.now()
    where public.app_store_notices.signed_at <= excluded.signed_at;
  if p_environment = 'Sandbox' then e := least(p_expires, p_signed + interval '1 day'); end if;
  update public.app_store_subscriptions s set product_id = p_product, environment = p_environment, expires_at = e,
         revoked_at = p_revoked, signed_at = p_signed, updated_at = pg_catalog.now()
   where s.original_transaction_id = p_original and s.signed_at <= p_signed;
  return found;
end $$;

revoke execute on function billing_apple_record(text, text, text, timestamptz, timestamptz, timestamptz),
  billing_apple_notify(text, text, text, timestamptz, timestamptz, timestamptz) from public;
grant execute on function billing_apple_record(text, text, text, timestamptz, timestamptz, timestamptz),
  billing_apple_notify(text, text, text, timestamptz, timestamptz, timestamptz) to vioi_app;
