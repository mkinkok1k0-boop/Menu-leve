import { getPaymentProvider } from "../_shared/payment-provider.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") || "null",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

Deno.serve((request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: corsHeaders });
  }
  const provider = getPaymentProvider();
  if (provider.id !== "disabled") {
    return new Response(JSON.stringify({ error: "The selected payment provider is not enabled." }), {
      status: 503, headers: corsHeaders
    });
  }
  return new Response(JSON.stringify({
    error: "Payments are disabled. No payment provider is configured or approved."
  }), { status: 503, headers: corsHeaders });
});
