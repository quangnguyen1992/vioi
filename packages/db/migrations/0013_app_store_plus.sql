-- 0013: Vioi Plus bought in the iPhone app (App Store auto-renewable subscription).
-- The API verifies every App Store signed transaction (Apple Root CA - G3 chain, bundle id, environment) before
-- calling these functions; the database keeps one row per Apple subscription (original transaction id) and
-- links it to exactly one Vioi account. The purchase itself is bound to the account at buy time: the app sets
-- StoreKit's appAccountToken to the Vioi user id, and the API accepts a transaction only for that same user.
-- Plus is in effect while expires_at is in the future and the purchase was not refunded (revoked_at).

create table app_store_subscriptions (
  original_transaction_id text primary key check (original_transaction_id ~ '^[0-9]{1,30}$'),
  user_id uuid not null references users(id) on delete cascade,
  product_id text not null check (product_id in ('app.vioi.ios.plus.monthly', 'app.vioi.ios.plus.yearly')),
  environment text not null check (environment in ('Production', 'Sandbox')),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  signed_at timestamptz not null,          -- Apple's signedDate of the newest transaction applied (older ones are ignored)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index app_store_subscriptions_user on app_store_subscriptions(user_id);
alter table app_store_subscriptions enable row level security;   -- no policies: only the functions below touch it

-- A verified transaction sent by the signed-in buyer (purchase, renewal seen by the app, restore).
-- Returns 'ok', 'stale' (an older transaction than the one already applied) or 'other_account'
-- (this Apple subscription already belongs to a different Vioi account; nothing changes).
create function billing_apple_record(p_original text, p_product text, p_environment text, p_expires timestamptz,
                                     p_revoked timestamptz, p_signed timestamptz) returns text
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare u uuid := public.app_user_id(); cur public.app_store_subscriptions; begin
  if u is null or not exists (select 1 from public.users x where x.id = u and x.deleted_at is null) then
    raise exception 'not signed in' using errcode = '42501'; end if;
  if p_original is null or p_product is null or p_environment is null or p_expires is null or p_signed is null then
    raise exception 'invalid transaction' using errcode = '22023'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('appstore:' || p_original, 13));
  select * into cur from public.app_store_subscriptions s where s.original_transaction_id = p_original;
  if cur.original_transaction_id is not null and cur.user_id <> u then return 'other_account'; end if;
  if cur.original_transaction_id is not null and cur.signed_at > p_signed then return 'stale'; end if;
  insert into public.app_store_subscriptions(original_transaction_id, user_id, product_id, environment, expires_at, revoked_at, signed_at)
  values (p_original, u, p_product, p_environment, p_expires, p_revoked, p_signed)
  on conflict (original_transaction_id) do update set product_id = excluded.product_id, environment = excluded.environment,
    expires_at = excluded.expires_at, revoked_at = excluded.revoked_at, signed_at = excluded.signed_at, updated_at = pg_catalog.now();
  if cur.original_transaction_id is null then
    insert into public.audit_events(actor_user_id, action, target, meta)
    values (u, 'billing.apple.link', p_original, pg_catalog.jsonb_build_object('product', p_product, 'environment', p_environment));
  end if;
  return 'ok';
end $$;

-- A verified App Store Server Notification (renewal, expiry, refund). Updates a subscription Vioi already knows;
-- an unknown one is ignored (it gets linked when the buyer's app sends it). Returns whether a row changed.
create function billing_apple_notify(p_original text, p_product text, p_environment text, p_expires timestamptz,
                                     p_revoked timestamptz, p_signed timestamptz) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if p_original is null or p_product is null or p_environment is null or p_expires is null or p_signed is null then
    raise exception 'invalid transaction' using errcode = '22023'; end if;
  update public.app_store_subscriptions s set product_id = p_product, environment = p_environment, expires_at = p_expires,
         revoked_at = p_revoked, signed_at = p_signed, updated_at = pg_catalog.now()
   where s.original_transaction_id = p_original and s.signed_at <= p_signed;
  return found;
end $$;

-- The caller's plan. 'plus' while any linked subscription is unexpired and not refunded.
create function me_plan() returns table (plan text, expires_at timestamptz, product_id text, environment text)
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select case when s.original_transaction_id is null then 'free' else 'plus' end, s.expires_at, s.product_id, s.environment
    from (select 1) one
    left join lateral (select * from public.app_store_subscriptions x
                        where x.user_id = public.app_user_id() and x.revoked_at is null and x.expires_at > pg_catalog.now()
                        order by x.expires_at desc limit 1) s on true
$$;

create function me_is_plus() returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from public.app_store_subscriptions x
                  where x.user_id = public.app_user_id() and x.revoked_at is null and x.expires_at > pg_catalog.now())
$$;

revoke execute on function billing_apple_record(text, text, text, timestamptz, timestamptz, timestamptz),
  billing_apple_notify(text, text, text, timestamptz, timestamptz, timestamptz), me_plan(), me_is_plus() from public;
grant execute on function billing_apple_record(text, text, text, timestamptz, timestamptz, timestamptz),
  billing_apple_notify(text, text, text, timestamptz, timestamptz, timestamptz), me_plan(), me_is_plus() to vioi_app;
