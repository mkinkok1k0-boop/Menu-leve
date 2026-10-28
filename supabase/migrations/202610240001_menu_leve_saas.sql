create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now()
);

create table public.menu_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  free_used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.payment_intents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  product_type text not null check (product_type in ('one_time_menu', 'subscription')),
  amount_usd numeric(10,2) not null check (amount_usd > 0),
  currency text not null check (currency = 'USD'),
  status text not null default 'pending' check (
    status in ('pending', 'completed', 'failed', 'refunded', 'disputed', 'expired')
  ),
  provider text not null check (provider in ('paypal', 'disabled')),
  provider_reference text unique,
  provider_capture_reference text unique,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table public.menu_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  content jsonb not null check (octet_length(content::text) <= 8388608),
  entitlement_type text not null check (entitlement_type in ('free', 'one_time', 'subscription')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index menu_projects_owner_updated_idx
  on public.menu_projects (owner_id, updated_at desc);

create table public.menu_credits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  payment_intent_id uuid not null unique references public.payment_intents(id),
  status text not null default 'available' check (status in ('available', 'redeemed', 'revoked')),
  project_id uuid unique references public.menu_projects(id) on delete set null,
  created_at timestamptz not null default now(),
  redeemed_at timestamptz
);

create index menu_credits_available_idx
  on public.menu_credits (user_id, created_at)
  where status = 'available';

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  provider text not null check (provider in ('paypal')),
  provider_subscription_reference text not null unique,
  status text not null check (
    status in ('pending', 'active', 'past_due', 'cancelled', 'expired', 'suspended')
  ),
  monthly_price_usd numeric(10,2) not null check (monthly_price_usd > 0),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index subscriptions_user_status_idx
  on public.subscriptions (user_id, status, current_period_end desc);

create table public.billing_event_receipts (
  provider text not null check (provider in ('paypal')),
  provider_event_reference text not null,
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  outcome text not null default 'received' check (outcome in ('received', 'applied', 'rejected')),
  received_at timestamptz not null default now(),
  primary key (provider, provider_event_reference)
);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger menu_projects_touch_updated_at
before update on public.menu_projects
for each row execute function public.touch_updated_at();

create trigger subscriptions_touch_updated_at
before update on public.subscriptions
for each row execute function public.touch_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.profiles (user_id, display_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 120)
  )
  on conflict (user_id) do nothing;

  insert into public.menu_entitlements (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.menu_entitlements enable row level security;
alter table public.menu_projects enable row level security;
alter table public.menu_credits enable row level security;
alter table public.payment_intents enable row level security;
alter table public.subscriptions enable row level security;
alter table public.billing_event_receipts enable row level security;

create policy profiles_read_own on public.profiles
  for select to authenticated using (user_id = (select auth.uid()));
create policy entitlements_read_own on public.menu_entitlements
  for select to authenticated using (user_id = (select auth.uid()));
create policy projects_read_own on public.menu_projects
  for select to authenticated using (owner_id = (select auth.uid()));
create policy projects_update_own on public.menu_projects
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy projects_delete_own on public.menu_projects
  for delete to authenticated using (owner_id = (select auth.uid()));
create policy credits_read_own on public.menu_credits
  for select to authenticated using (user_id = (select auth.uid()));
create policy payment_intents_read_own on public.payment_intents
  for select to authenticated using (user_id = (select auth.uid()));
create policy subscriptions_read_own on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.profiles, public.menu_entitlements, public.menu_projects,
  public.menu_credits, public.payment_intents, public.subscriptions,
  public.billing_event_receipts from public, anon, authenticated;

grant select on public.profiles, public.menu_entitlements, public.menu_projects,
  public.menu_credits, public.payment_intents, public.subscriptions to authenticated;
grant update (name, content) on public.menu_projects to authenticated;
grant delete on public.menu_projects to authenticated;
grant all on public.profiles, public.menu_entitlements, public.menu_projects,
  public.menu_credits, public.payment_intents, public.subscriptions,
  public.billing_event_receipts to service_role;

create or replace function public.create_menu_project(p_name text, p_content jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_free_used_at timestamptz;
  v_credit public.menu_credits%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_project public.menu_projects%rowtype;
  v_entitlement_type text;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100 then
    raise exception 'Menu name must contain 1 to 100 characters' using errcode = '22023';
  end if;
  if p_content is null or jsonb_typeof(p_content) <> 'object'
     or octet_length(p_content::text) > 8388608 then
    raise exception 'Menu content is invalid or exceeds 8 MB' using errcode = '22023';
  end if;

  insert into public.menu_entitlements (user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select free_used_at into v_free_used_at
  from public.menu_entitlements
  where user_id = v_user_id
  for update;

  if v_free_used_at is null then
    update public.menu_entitlements set free_used_at = now()
    where user_id = v_user_id;
    v_entitlement_type := 'free';
  else
    select * into v_subscription
    from public.subscriptions
    where user_id = v_user_id
      and status = 'active'
      and (current_period_end is null or current_period_end > now())
    order by current_period_end desc nulls first
    limit 1;

    if found then
      v_entitlement_type := 'subscription';
    else
      select * into v_credit
      from public.menu_credits
      where user_id = v_user_id and status = 'available'
      order by created_at, id
      limit 1
      for update skip locked;

      if found then
        v_entitlement_type := 'one_time';
      else
        raise exception 'No menu entitlement is available' using errcode = 'P0001';
      end if;
    end if;
  end if;

  insert into public.menu_projects (owner_id, name, content, entitlement_type)
  values (v_user_id, btrim(p_name), p_content, v_entitlement_type)
  returning * into v_project;

  if v_entitlement_type = 'one_time' then
    update public.menu_credits
    set status = 'redeemed', project_id = v_project.id, redeemed_at = now()
    where id = v_credit.id and status = 'available';
    if not found then
      raise exception 'Menu credit could not be reserved' using errcode = 'P0001';
    end if;
  end if;

  return jsonb_build_object(
    'id', v_project.id,
    'name', v_project.name,
    'entitlement_type', v_project.entitlement_type,
    'created_at', v_project.created_at
  );
end;
$$;

create or replace function public.get_menu_account_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_user_id uuid := auth.uid();
  v_summary jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  select jsonb_build_object(
    'free_menu_available', coalesce(e.free_used_at is null, true),
    'paid_menu_credits', (
      select count(*) from public.menu_credits c
      where c.user_id = v_user_id and c.status = 'available'
    ),
    'subscription', (
      select jsonb_build_object(
        'status', s.status,
        'current_period_end', s.current_period_end,
        'cancel_at_period_end', s.cancel_at_period_end,
        'monthly_price_usd', s.monthly_price_usd
      )
      from public.subscriptions s
      where s.user_id = v_user_id
      order by s.updated_at desc
      limit 1
    )
  ) into v_summary
  from (select 1) as singleton
  left join public.menu_entitlements e on e.user_id = v_user_id;
  return v_summary;
end;
$$;

create or replace function public.record_verified_billing_event(
  p_provider_event_reference text,
  p_event_type text,
  p_provider_reference text,
  p_provider_capture_reference text default null,
  p_status text default '',
  p_amount_usd numeric default null,
  p_currency text default 'USD',
  p_current_period_end timestamptz default null,
  p_cancel_at_period_end boolean default false
)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_intent public.payment_intents%rowtype;
  v_subscription public.subscriptions%rowtype;
  v_inserted_count integer;
  v_expected_status text;
begin
  if nullif(btrim(p_provider_event_reference), '') is null
     or nullif(btrim(p_event_type), '') is null
     or nullif(btrim(p_provider_reference), '') is null then
    raise exception 'Billing event identifiers are required' using errcode = '22023';
  end if;

  insert into public.billing_event_receipts (provider, provider_event_reference, event_type)
  values ('paypal', p_provider_event_reference, p_event_type)
  on conflict do nothing;
  get diagnostics v_inserted_count = row_count;
  if v_inserted_count = 0 then
    return 'duplicate';
  end if;

  if p_event_type in ('one_time.completed', 'one_time.failed', 'one_time.refunded', 'one_time.disputed') then
    select * into v_intent
    from public.payment_intents
    where provider = 'paypal' and provider_reference = p_provider_reference
    for update;
    if not found or v_intent.product_type <> 'one_time_menu' then
      update public.billing_event_receipts set outcome = 'rejected'
      where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
      return 'rejected';
    end if;

    if p_event_type = 'one_time.completed' then
      if v_intent.user_id is null or p_status <> 'COMPLETED' or p_amount_usd is distinct from v_intent.amount_usd
         or upper(coalesce(p_currency, '')) <> v_intent.currency
         or v_intent.amount_usd <> 3.68
         or nullif(btrim(p_provider_capture_reference), '') is null then
        update public.billing_event_receipts set outcome = 'rejected'
        where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
        return 'rejected';
      end if;
      if v_intent.status = 'completed' then
        update public.billing_event_receipts set outcome = 'applied'
        where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
        return 'already_completed';
      end if;
      if v_intent.status <> 'pending' then
        update public.billing_event_receipts set outcome = 'rejected'
        where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
        return 'rejected';
      end if;

      update public.payment_intents
      set status = 'completed',
          provider_capture_reference = p_provider_capture_reference,
          completed_at = now()
      where id = v_intent.id;
      insert into public.menu_credits (user_id, payment_intent_id)
      values (v_intent.user_id, v_intent.id)
      on conflict (payment_intent_id) do nothing;
      update public.billing_event_receipts set user_id = v_intent.user_id, outcome = 'applied'
      where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
      return 'applied';
    end if;

    if p_event_type = 'one_time.failed' then
      update public.payment_intents set status = 'failed'
      where id = v_intent.id and status = 'pending';
      update public.billing_event_receipts set user_id = v_intent.user_id, outcome = 'applied'
      where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
      return 'failed';
    end if;

    if p_event_type = 'one_time.refunded' then
      update public.payment_intents set status = 'refunded' where id = v_intent.id;
      update public.menu_credits set status = 'revoked'
      where payment_intent_id = v_intent.id and status = 'available';
    else
      update public.payment_intents set status = 'disputed' where id = v_intent.id;
      update public.menu_credits set status = 'revoked'
      where payment_intent_id = v_intent.id and status = 'available';
    end if;
    update public.billing_event_receipts set user_id = v_intent.user_id, outcome = 'applied'
    where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
    return 'applied';
  end if;

  if p_event_type in (
    'subscription.activated', 'subscription.renewed', 'subscription.cancelled',
    'subscription.expired', 'subscription.suspended', 'subscription.payment_failed'
  ) then
    select * into v_subscription from public.subscriptions
    where provider = 'paypal' and provider_subscription_reference = p_provider_reference
    for update;
    if not found then
      update public.billing_event_receipts set outcome = 'rejected'
      where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
      return 'rejected';
    end if;

    if p_event_type in ('subscription.activated', 'subscription.renewed') then
      if p_status not in ('ACTIVE', 'COMPLETED') or p_amount_usd is distinct from v_subscription.monthly_price_usd
         or upper(coalesce(p_currency, '')) <> 'USD'
         or p_current_period_end is null or p_current_period_end <= now() then
        update public.billing_event_receipts set outcome = 'rejected'
        where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
        return 'rejected';
      end if;
      v_expected_status := 'active';
    elsif p_event_type = 'subscription.cancelled' then
      v_expected_status := case when p_cancel_at_period_end and v_subscription.current_period_end > now()
        then 'active' else 'cancelled' end;
    elsif p_event_type = 'subscription.expired' then
      v_expected_status := 'expired';
    elsif p_event_type = 'subscription.suspended' then
      v_expected_status := 'suspended';
    else
      v_expected_status := 'past_due';
    end if;

    update public.subscriptions
    set status = v_expected_status,
        current_period_end = coalesce(p_current_period_end, current_period_end),
        cancel_at_period_end = p_cancel_at_period_end
    where id = v_subscription.id;
    update public.billing_event_receipts set user_id = v_subscription.user_id, outcome = 'applied'
    where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
    return 'applied';
  end if;

  update public.billing_event_receipts set outcome = 'rejected'
  where provider = 'paypal' and provider_event_reference = p_provider_event_reference;
  return 'ignored';
end;
$$;

revoke all on function public.create_menu_project(text, jsonb) from public, anon;
grant execute on function public.create_menu_project(text, jsonb) to authenticated;
revoke all on function public.get_menu_account_summary() from public, anon;
grant execute on function public.get_menu_account_summary() to authenticated;
revoke all on function public.record_verified_billing_event(text, text, text, text, text, numeric, text, timestamptz, boolean)
  from public, anon, authenticated;
grant execute on function public.record_verified_billing_event(text, text, text, text, text, numeric, text, timestamptz, boolean)
  to service_role;

comment on table public.menu_projects is
  'Private editable menus. Owners can edit and export projects regardless of subscription expiry.';
comment on table public.menu_entitlements is
  'One lifetime free-project claim per auth account. Project deletion does not reset it.';
comment on table public.menu_credits is
  'Idempotent one-time menu credits. Redeemed credits remain consumed if a project is deleted.';
comment on table public.payment_intents is
  'Minimal server-created billing intents. No raw card data is stored.';
comment on table public.billing_event_receipts is
  'Minimal provider event identifiers for idempotency; do not store webhook payloads or card data.';
