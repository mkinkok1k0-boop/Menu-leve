import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const migration = await readFile(new URL("../supabase/migrations/20261029172618_menu_leve_saas_core.sql", import.meta.url), "utf8");
const accessMigration = await readFile(new URL("../supabase/migrations/20261029172652_tighten_billing_schema_access.sql", import.meta.url), "utf8");
const db = new PGlite();
const userA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const userB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const content = { schemaVersion: 2, categories: [], products: [] };

async function asUser(id, sql, params = []) {
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
    await db.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

async function asService(sql, params = []) {
  await db.exec("set role service_role");
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role");
  }
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (
      id uuid primary key,
      raw_user_meta_data jsonb not null default '{}'::jsonb
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
  `);
  await db.exec(migration);
  await db.exec(accessMigration);
  await db.exec(`insert into auth.users (id) values ('${userA}'), ('${userB}')`);
  console.log("PASS migration applies to PostgreSQL-compatible PGlite");

  assert.equal((await db.query("select count(*)::int as count from public.menu_entitlements")).rows[0].count, 2);
  const first = await asUser(userA, "select public.create_menu_project($1, $2::jsonb) as project", ["First", JSON.stringify(content)]);
  const firstProject = first.rows[0].project;
  assert.equal(firstProject.entitlement_type, "free");
  await asUser(userA, "delete from public.menu_projects where id = $1", [firstProject.id]);
  await assert.rejects(
    asUser(userA, "select public.create_menu_project($1, $2::jsonb)", ["No reset", JSON.stringify(content)]),
    /No menu entitlement is available/
  );
  console.log("PASS one lifetime free project cannot be reset by deleting it");

  await db.query(`
    insert into public.payment_intents (user_id, product_type, amount_usd, currency, provider, provider_reference)
    values ($1, 'one_time_menu', 3.68, 'USD', 'paypal', 'order-good'),
           ($1, 'one_time_menu', 3.68, 'USD', 'paypal', 'order-bad-amount'),
           ($1, 'one_time_menu', 3.68, 'USD', 'paypal', 'order-failed'),
           ($1, 'one_time_menu', 3.68, 'USD', 'paypal', 'order-refund'),
           ($1, 'one_time_menu', 3.68, 'USD', 'paypal', 'order-dispute')
  `, [userA]);
  const billingRpc = `select public.record_verified_billing_event(
    $1, $2, $3, $4, $5, $6, $7, null, false
  ) as outcome`;
  const applied = await asService(billingRpc, [
    "event-good", "one_time.completed", "order-good", "capture-good", "COMPLETED", 3.68, "USD"
  ]);
  assert.equal(applied.rows[0].outcome, "applied");
  const duplicate = await asService(billingRpc, [
    "event-good", "one_time.completed", "order-good", "capture-good", "COMPLETED", 3.68, "USD"
  ]);
  assert.equal(duplicate.rows[0].outcome, "duplicate");
  const wrongAmount = await asService(billingRpc, [
    "event-bad-amount", "one_time.completed", "order-bad-amount", "capture-bad", "COMPLETED", 3.67, "USD"
  ]);
  assert.equal(wrongAmount.rows[0].outcome, "rejected");
  const failed = await asService(billingRpc, [
    "event-failed", "one_time.failed", "order-failed", null, "FAILED", 3.68, "USD"
  ]);
  assert.equal(failed.rows[0].outcome, "failed");
  for (const [eventId, orderId, captureId] of [
    ["event-refund-complete", "order-refund", "capture-refund"],
    ["event-dispute-complete", "order-dispute", "capture-dispute"]
  ]) {
    const complete = await asService(billingRpc, [
      eventId, "one_time.completed", orderId, captureId, "COMPLETED", 3.68, "USD"
    ]);
    assert.equal(complete.rows[0].outcome, "applied");
  }
  assert.equal((await asService(billingRpc, [
    "event-refunded", "one_time.refunded", "order-refund", "capture-refund", "REFUNDED", 3.68, "USD"
  ])).rows[0].outcome, "applied");
  assert.equal((await asService(billingRpc, [
    "event-disputed", "one_time.disputed", "order-dispute", "capture-dispute", "DISPUTED", 3.68, "USD"
  ])).rows[0].outcome, "applied");
  await assert.rejects(
    asUser(userA, billingRpc, ["forged-event", "one_time.completed", "order-good", "forged-capture", "COMPLETED", 3.68, "USD"]),
    /permission denied/
  );
  assert.equal((await db.query("select count(*)::int as count from public.menu_credits where user_id = $1 and status = 'available'", [userA])).rows[0].count, 1);
  assert.equal((await db.query("select count(*)::int as count from public.menu_credits where user_id = $1 and status = 'revoked'", [userA])).rows[0].count, 2);
  assert.equal((await db.query("select status from public.payment_intents where provider_reference = 'order-failed'")).rows[0].status, "failed");
  console.log("PASS verified billing events are private, amount-checked, idempotent, and handle failure/refund/dispute");

  await db.query(`
    insert into public.subscriptions (
      user_id, provider, provider_subscription_reference, status, monthly_price_usd, current_period_end
    ) values ($1, 'paypal', 'subscription-a', 'pending', 5.99, now() + interval '30 days')
  `, [userA]);
  const subscriptionRpc = `select public.record_verified_billing_event(
    $1, $2, $3, null, $4, $5, $6, $7, $8
  ) as outcome`;
  const renewalAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  assert.equal((await asService(subscriptionRpc, [
    "subscription-activated", "subscription.activated", "subscription-a", "ACTIVE", 5.99, "USD", renewalAt, false
  ])).rows[0].outcome, "applied");
  assert.equal((await asService(subscriptionRpc, [
    "subscription-activated", "subscription.activated", "subscription-a", "ACTIVE", 5.99, "USD", renewalAt, false
  ])).rows[0].outcome, "duplicate");
  const subscribedProject = await asUser(userA, "select public.create_menu_project($1, $2::jsonb) as project", [
    "Subscription menu", JSON.stringify(content)
  ]);
  assert.equal(subscribedProject.rows[0].project.entitlement_type, "subscription");
  const subscriptionProjectId = subscribedProject.rows[0].project.id;
  const paymentCreditStatus = "select c.status from public.menu_credits c join public.payment_intents p on p.id = c.payment_intent_id where p.provider_reference = 'order-good'";
  assert.equal((await db.query(paymentCreditStatus)).rows[0].status, "available");
  await db.query("update public.subscriptions set status = 'expired', current_period_end = now() - interval '1 day' where provider_subscription_reference = 'subscription-a'");
  const editSubscriptionProject = await asUser(userA, "update public.menu_projects set name = 'Still editable' where id = $1 returning name", [
    subscriptionProjectId
  ]);
  assert.equal(editSubscriptionProject.rows[0].name, "Still editable");
  const creditProject = await asUser(userA, "select public.create_menu_project($1, $2::jsonb) as project", [
    "Credit menu", JSON.stringify(content)
  ]);
  assert.equal(creditProject.rows[0].project.entitlement_type, "one_time");
  assert.equal((await db.query(paymentCreditStatus)).rows[0].status, "redeemed");
  const editExisting = await asUser(userA, "update public.menu_projects set name = 'Edited after expiry' where id = $1 returning name", [
    creditProject.rows[0].project.id
  ]);
  assert.equal(editExisting.rows[0].name, "Edited after expiry");
  assert.equal((await asService(subscriptionRpc, [
    "subscription-expired", "subscription.expired", "subscription-a", "EXPIRED", null, "USD", null, false
  ])).rows[0].outcome, "applied");
  console.log("PASS subscription access expires without removing existing projects; one-time credits remain independent");

  const userBProject = await asUser(userB, "select public.create_menu_project($1, $2::jsonb) as project", [
    "User B menu", JSON.stringify(content)
  ]);
  const privateRead = await asUser(userB, "select id from public.menu_projects where id = $1", [creditProject.rows[0].project.id]);
  assert.equal(privateRead.rows.length, 0);
  const privateWrite = await asUser(userB, "update public.menu_projects set name = 'Stolen' where id = $1 returning id", [
    creditProject.rows[0].project.id
  ]);
  assert.equal(privateWrite.rows.length, 0);
  await db.query(`
    insert into public.subscriptions (
      user_id, provider, provider_subscription_reference, status, monthly_price_usd, current_period_end
    ) values ($1, 'paypal', 'subscription-b', 'active', 5.99, now() + interval '30 days')
  `, [userB]);
  const activeProject = await asUser(userB, "select public.create_menu_project($1, $2::jsonb) as project", [
    "Active subscription menu", JSON.stringify(content)
  ]);
  assert.equal(activeProject.rows[0].project.entitlement_type, "subscription");
  const userBPeriodEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  assert.equal((await asService(subscriptionRpc, [
    "subscription-cancelled", "subscription.cancelled", "subscription-b", "CANCELLED", null, "USD", userBPeriodEnd, true
  ])).rows[0].outcome, "applied");
  const summary = await asUser(userB, "select public.get_menu_account_summary() as summary");
  assert.equal(summary.rows[0].summary.subscription.status, "active");
  assert.equal(summary.rows[0].summary.subscription.cancel_at_period_end, true);
  const duringCancellationPeriod = await asUser(userB, "select public.create_menu_project($1, $2::jsonb) as project", [
    "Subscription until renewal", JSON.stringify(content)
  ]);
  assert.equal(duringCancellationPeriod.rows[0].project.entitlement_type, "subscription");
  assert.equal((await asService(subscriptionRpc, [
    "subscription-b-expired", "subscription.expired", "subscription-b", "EXPIRED", null, "USD", null, false
  ])).rows[0].outcome, "applied");
  const stillEditable = await asUser(userB, "update public.menu_projects set name = 'Kept after expiry' where id = $1 returning name", [
    activeProject.rows[0].project.id
  ]);
  assert.equal(stillEditable.rows[0].name, "Kept after expiry");
  await assert.rejects(
    asUser(userB, "select public.create_menu_project($1, $2::jsonb)", ["After cancellation", JSON.stringify(content)]),
    /No menu entitlement is available/
  );
  assert.ok(userBProject.rows[0].project.id);
  console.log("PASS row-level isolation, active subscription access, and cancellation enforcement");

  assert.equal((await db.query(`
    select has_function_privilege(
      'authenticated',
      'public.record_verified_billing_event(text,text,text,text,text,numeric,text,timestamptz,boolean)',
      'EXECUTE'
    ) as allowed
  `)).rows[0].allowed, false);
  console.log("PASS authenticated role cannot execute the payment grant function");
} finally {
  await db.close();
}

