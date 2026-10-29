revoke all on function public.handle_new_user() from public, anon, authenticated;

create policy billing_receipts_deny_client_access
on public.billing_event_receipts
for all
to anon, authenticated
using (false)
with check (false);

create index if not exists payment_intents_user_id_idx
  on public.payment_intents(user_id);

create index if not exists billing_event_receipts_user_id_idx
  on public.billing_event_receipts(user_id);
