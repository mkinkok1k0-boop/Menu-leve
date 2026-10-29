import {
  getAdminClient,
  getPayPalAccessToken,
  getPayPalConfig,
  isAllowedOrigin,
  PayPalApiError,
  payPalRequest,
  paymentsAreEnabled,
  responseJson
} from "../_shared/paypal-api.ts";

const appOrigin = Deno.env.get("APP_ORIGIN") || "https://menu-leve.pages.dev";
const ONE_TIME_MENU_PRICE_USD = 3.68;

type PayPalOrder = {
  id: string;
  status: string;
  links?: Array<{ href: string; rel: string; method?: string }>;
};

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return responseJson(204, {}, appOrigin);
  if (request.method !== "POST") return responseJson(405, { error: "Method not allowed." }, appOrigin);
  if (!isAllowedOrigin(request, appOrigin)) return responseJson(403, { error: "Origin is not allowed." }, appOrigin);
  if (!paymentsAreEnabled()) {
    return responseJson(503, { error: "Checkout is not enabled yet." }, appOrigin);
  }

  const contentLength = Number(request.headers.get("Content-Length") || "0");
  if (contentLength > 2048) return responseJson(413, { error: "Request is too large." }, appOrigin);

  const user = await (async () => {
    try {
      const { getSignedInUser } = await import("../_shared/paypal-api.ts");
      return await getSignedInUser(request);
    } catch {
      return null;
    }
  })();
  if (!user) return responseJson(401, { error: "Please sign in again before checkout." }, appOrigin);

  let body: { product_type?: unknown };
  try {
    body = await request.json();
  } catch {
    return responseJson(400, { error: "Invalid request body." }, appOrigin);
  }
  if (body.product_type !== "one_time_menu") {
    return responseJson(400, { error: "Only one-time menu purchases are currently available." }, appOrigin);
  }

  const config = getPayPalConfig();
  let intentId: string | null = null;
  const admin = await getAdminClient();
  try {
    const { data: intent, error: insertError } = await admin
      .from("payment_intents")
      .insert({
        user_id: user.id,
        product_type: "one_time_menu",
        amount_usd: ONE_TIME_MENU_PRICE_USD,
        currency: "USD",
        status: "pending",
        provider: "paypal"
      })
      .select("id")
      .single();
    if (insertError || !intent?.id) throw new Error("Could not create checkout record.");
    intentId = intent.id;

    const accessToken = await getPayPalAccessToken(config);
    const order = await payPalRequest<PayPalOrder>(config, accessToken, "/v2/checkout/orders", {
      method: "POST",
      headers: {
        "PayPal-Request-Id": `menu-leve-${intent.id}`,
        Prefer: "return=representation"
      },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{
          reference_id: intent.id,
          custom_id: intent.id,
          description: "Menu Leve — one-time menu credit",
          amount: { currency_code: "USD", value: ONE_TIME_MENU_PRICE_USD.toFixed(2) }
        }],
        application_context: {
          brand_name: "Menu Leve",
          user_action: "PAY_NOW",
          shipping_preference: "NO_SHIPPING",
          return_url: `${appOrigin}/?checkout=paypal-return`,
          cancel_url: `${appOrigin}/?checkout=cancelled`
        }
      })
    });
    const approval = order.links?.find((link) => link.rel === "approve" || link.rel === "payer-action");
    if (!order.id || !approval?.href) throw new Error("The provider did not return an approval link.");

    const { error: updateError } = await admin.from("payment_intents")
      .update({ provider_reference: order.id })
      .eq("id", intent.id);
    if (updateError) throw new Error("Could not save the checkout reference.");

    return responseJson(200, {
      product_type: "one_time_menu",
      checkout_url: approval.href,
      order_id: order.id,
      amount: ONE_TIME_MENU_PRICE_USD,
      currency: "USD"
    }, appOrigin);
  } catch (error) {
    if (intentId) {
      await admin.from("payment_intents").update({ status: "failed" }).eq("id", intentId).eq("status", "pending");
    }
    const status = error instanceof PayPalApiError ? error.status : 502;
    return responseJson(status, { error: error instanceof Error ? error.message : "Could not start checkout." }, appOrigin);
  }
});
