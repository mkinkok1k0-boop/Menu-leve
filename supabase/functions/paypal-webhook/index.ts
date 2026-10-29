import {
  getAdminClient,
  getPayPalAccessToken,
  getPayPalConfig,
  payPalRequest,
  paymentsAreEnabled
} from "../_shared/paypal-api.ts";

interface PayPalEvent {
  id?: string;
  event_type?: string;
  resource?: Record<string, unknown>;
}
interface PayPalCaptureDetails {
  id?: string;
  status?: string;
  amount?: { value?: string; currency_code?: string };
  supplementary_data?: { related_ids?: { order_id?: string; capture_id?: string } };
}

function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

async function resolveCaptureDetails(
  config: ReturnType<typeof getPayPalConfig>,
  accessToken: string,
  captureId: string
): Promise<PayPalCaptureDetails> {
  return await payPalRequest<PayPalCaptureDetails>(
    config, accessToken, `/v2/payments/captures/${encodeURIComponent(captureId)}`
  );
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json(405, { error: "Method not allowed." });
  if (!paymentsAreEnabled()) return json(503, { error: "Payment notifications are not enabled." });

  const config = getPayPalConfig();
  if (!config.webhookId) return json(503, { error: "Payment notification verification is not configured." });

  let event: PayPalEvent;
  try {
    event = await request.json();
  } catch {
    return json(400, { error: "Invalid event body." });
  }
  if (!event.id || !event.event_type || !event.resource) return json(400, { error: "Event identifiers are missing." });

  try {
    const accessToken = await getPayPalAccessToken(config);
    const verification = await payPalRequest<{ verification_status?: string }>(
      config,
      accessToken,
      "/v1/notifications/verify-webhook-signature",
      {
        method: "POST",
        body: JSON.stringify({
          auth_algo: request.headers.get("paypal-auth-algo"),
          cert_url: request.headers.get("paypal-cert-url"),
          transmission_id: request.headers.get("paypal-transmission-id"),
          transmission_sig: request.headers.get("paypal-transmission-sig"),
          transmission_time: request.headers.get("paypal-transmission-time"),
          webhook_id: config.webhookId,
          webhook_event: event
        })
      }
    );
    if (verification.verification_status !== "SUCCESS") return json(400, { error: "Event signature was not verified." });

    const resource = event.resource as Record<string, any>;
    const eventType = event.event_type;
    let mappedType: string | null = null;
    let orderId = resource?.supplementary_data?.related_ids?.order_id as string | undefined;
    let captureId = resource?.id as string | undefined;
    let status = typeof resource?.status === "string" ? resource.status : eventType;
    let amount = resource?.amount?.value !== undefined ? Number(resource.amount.value) : undefined;
    let currency = typeof resource?.amount?.currency_code === "string" ? resource.amount.currency_code : "USD";

    if (eventType === "PAYMENT.CAPTURE.COMPLETED") mappedType = "one_time.completed";
    else if (eventType === "PAYMENT.CAPTURE.DENIED") mappedType = "one_time.failed";
    else if (eventType === "PAYMENT.CAPTURE.REFUNDED") {
      mappedType = "one_time.refunded";
      captureId = (resource?.supplementary_data?.related_ids?.capture_id as string | undefined) || captureId;
    } else if (eventType === "CUSTOMER.DISPUTE.CREATED") {
      mappedType = "one_time.disputed";
      const disputed = resource?.disputed_transactions?.[0]?.seller_transaction_id;
      if (typeof disputed === "string") captureId = disputed;
    } else {
      // Subscription checkout is deliberately not enabled in this initial release.
      return json(200, { received: true, ignored: true });
    }

    if (!orderId && captureId) {
      const details = await resolveCaptureDetails(config, accessToken, captureId);
      orderId = details.supplementary_data?.related_ids?.order_id;
      if (details.id) captureId = details.id;
      if (eventType === "PAYMENT.CAPTURE.COMPLETED" || eventType === "PAYMENT.CAPTURE.DENIED") {
        status = details.status || status;
        amount = details.amount?.value !== undefined ? Number(details.amount.value) : amount;
        currency = details.amount?.currency_code || currency;
      }
    }
    if (!orderId || !captureId) return json(200, { received: true, ignored: true });

    const admin = await getAdminClient();
    const { data: intent, error: lookupError } = await admin.from("payment_intents")
      .select("id,amount_usd,currency,status")
      .eq("provider", "paypal")
      .eq("provider_reference", orderId)
      .maybeSingle();
    if (lookupError) return json(503, { error: "Could not look up the purchase record." });
    if (!intent) return json(200, { received: true, ignored: true });

    const { data: outcome, error: rpcError } = await admin.rpc("record_verified_billing_event", {
      p_provider_event_reference: event.id,
      p_event_type: mappedType,
      p_provider_reference: orderId,
      p_provider_capture_reference: captureId,
      p_status: status,
      p_amount_usd: amount ?? intent.amount_usd,
      p_currency: currency || intent.currency,
      p_current_period_end: null,
      p_cancel_at_period_end: false
    });
    if (rpcError) return json(503, { error: "Could not apply the verified payment event." });
    return json(200, { received: true, outcome: String(outcome || "ignored") });
  } catch (error) {
    console.error("PayPal webhook processing failed", error instanceof Error ? error.message : "unknown error");
    return json(502, { error: "Could not process the provider notification yet." });
  }
});
