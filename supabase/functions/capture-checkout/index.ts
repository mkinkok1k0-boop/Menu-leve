import {
  getAdminClient,
  getPayPalAccessToken,
  getPayPalConfig,
  getSignedInUser,
  isAllowedOrigin,
  payPalRequest,
  paymentsAreEnabled,
  responseJson
} from "../_shared/paypal-api.ts";

const appOrigin = Deno.env.get("APP_ORIGIN") || "https://menu-leve.pages.dev";
const ONE_TIME_MENU_PRICE_USD = 3.68;

type PayPalCapture = {
  id: string;
  status: string;
  amount?: { value?: string; currency_code?: string };
};
type PayPalOrder = {
  id: string;
  status: string;
  purchase_units?: Array<{
    custom_id?: string;
    amount?: { value?: string; currency_code?: string };
    payments?: { captures?: PayPalCapture[] };
  }>;
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return responseJson(204, {}, appOrigin);
  if (request.method !== "POST") return responseJson(405, { error: "Method not allowed." }, appOrigin);
  if (!isAllowedOrigin(request, appOrigin)) return responseJson(403, { error: "Origin is not allowed." }, appOrigin);
  if (!paymentsAreEnabled()) return responseJson(503, { error: "Checkout is not enabled yet." }, appOrigin);

  const user = await getSignedInUser(request).catch(() => null);
  if (!user) return responseJson(401, { error: "Please sign in again to verify checkout." }, appOrigin);

  let body: { order_id?: unknown };
  try {
    body = await request.json();
  } catch {
    return responseJson(400, { error: "Invalid request body." }, appOrigin);
  }
  if (typeof body.order_id !== "string" || !/^[A-Za-z0-9_-]{5,80}$/.test(body.order_id)) {
    return responseJson(400, { error: "Invalid order reference." }, appOrigin);
  }

  const admin = await getAdminClient();
  const { data: intent, error: lookupError } = await admin.from("payment_intents")
    .select("id,user_id,product_type,amount_usd,currency,status,provider_reference")
    .eq("provider", "paypal")
    .eq("provider_reference", body.order_id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (lookupError) return responseJson(503, { error: "Could not verify the checkout record." }, appOrigin);
  if (!intent) return responseJson(404, { error: "This checkout does not belong to your account." }, appOrigin);
  if (intent.status === "completed") return responseJson(200, { status: "completed" }, appOrigin);
  if (intent.status !== "pending" || intent.product_type !== "one_time_menu") {
    return responseJson(409, { error: "This checkout is no longer pending." }, appOrigin);
  }

  const config = getPayPalConfig();
  try {
    const accessToken = await getPayPalAccessToken(config);
    const existingOrder = await payPalRequest<PayPalOrder>(
      config, accessToken, `/v2/checkout/orders/${encodeURIComponent(body.order_id)}`
    );
    const purchaseUnit = existingOrder.purchase_units?.[0];
    if (existingOrder.id !== body.order_id || purchaseUnit?.custom_id !== intent.id) {
      return responseJson(409, { error: "The checkout does not match this purchase." }, appOrigin);
    }
    if (purchaseUnit.amount?.currency_code !== "USD" || Number(purchaseUnit.amount?.value).toFixed(2) !== ONE_TIME_MENU_PRICE_USD.toFixed(2)) {
      return responseJson(409, { error: "The provider's order amount does not match this purchase." }, appOrigin);
    }

    let completedOrder = existingOrder;
    if (existingOrder.status === "APPROVED") {
      completedOrder = await payPalRequest<PayPalOrder>(
        config,
        accessToken,
        `/v2/checkout/orders/${encodeURIComponent(body.order_id)}/capture`,
        { method: "POST", headers: { "PayPal-Request-Id": `capture-${intent.id}` }, body: "{}" }
      );
    }
    const capture = completedOrder.purchase_units?.[0]?.payments?.captures?.[0];
    if (completedOrder.status !== "COMPLETED" || !capture || capture.status !== "COMPLETED" ||
        capture.amount?.currency_code !== "USD" || Number(capture.amount?.value).toFixed(2) !== ONE_TIME_MENU_PRICE_USD.toFixed(2)) {
      return responseJson(409, { error: "The provider has not confirmed a completed payment." }, appOrigin);
    }

    const { data: outcome, error: rpcError } = await admin.rpc("record_verified_billing_event", {
      p_provider_event_reference: `capture:${capture.id}`,
      p_event_type: "one_time.completed",
      p_provider_reference: body.order_id,
      p_provider_capture_reference: capture.id,
      p_status: capture.status,
      p_amount_usd: Number(capture.amount.value),
      p_currency: capture.amount.currency_code,
      p_current_period_end: null,
      p_cancel_at_period_end: false
    });
    if (rpcError) return responseJson(503, { error: "Payment was captured but account activation could not be confirmed yet. Contact support before retrying." }, appOrigin);
    if (!(["applied", "already_completed", "duplicate"] as string[]).includes(String(outcome))) {
      return responseJson(409, { error: "The provider confirmed the payment, but the purchase did not pass account validation." }, appOrigin);
    }
    return responseJson(200, { status: "completed" }, appOrigin);
  } catch (error) {
    return responseJson(502, { error: error instanceof Error ? error.message : "Could not verify checkout." }, appOrigin);
  }
});
