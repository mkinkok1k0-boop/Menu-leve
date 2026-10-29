export type PayPalMode = "sandbox" | "live";

export interface PayPalConfig {
  mode: PayPalMode;
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  webhookId: string;
}

export class PayPalApiError extends Error {
  constructor(message: string, readonly status: number = 502) {
    super(message);
    this.name = "PayPalApiError";
  }
}

export function getPayPalConfig(): PayPalConfig {
  const rawMode = (Deno.env.get("PAYPAL_MODE") || "sandbox").toLowerCase();
  if (rawMode !== "sandbox" && rawMode !== "live") {
    throw new PayPalApiError("The PayPal environment is not configured.", 503);
  }
  return {
    mode: rawMode,
    baseUrl: rawMode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com",
    clientId: Deno.env.get("PAYPAL_CLIENT_ID") || "",
    clientSecret: Deno.env.get("PAYPAL_CLIENT_SECRET") || "",
    webhookId: Deno.env.get("PAYPAL_WEBHOOK_ID") || ""
  };
}

export function paymentsAreEnabled(): boolean {
  return Deno.env.get("PAYMENTS_ENABLED") === "true" &&
    Deno.env.get("PAYMENT_PROVIDER") === "paypal";
}

export async function getPayPalAccessToken(config = getPayPalConfig()): Promise<string> {
  if (!config.clientId || !config.clientSecret) {
    throw new PayPalApiError("The payment provider has not been configured.", 503);
  }
  const response = await fetch(`${config.baseUrl}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${config.clientId}:${config.clientSecret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: "grant_type=client_credentials"
  });
  if (!response.ok) throw new PayPalApiError(`Payment provider authentication failed (${response.status}).`, 502);
  const data = await response.json();
  if (typeof data.access_token !== "string" || !data.access_token) {
    throw new PayPalApiError("The payment provider did not return an access token.", 502);
  }
  return data.access_token;
}

export async function payPalRequest<T>(
  config: PayPalConfig,
  accessToken: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  headers.set("Accept", "application/json");
  if (init.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${config.baseUrl}${path}`, { ...init, headers });
  if (!response.ok) {
    throw new PayPalApiError(`Payment provider request failed (${response.status}).`, 502);
  }
  if (response.status === 204) return {} as T;
  return await response.json() as T;
}

export function responseJson(status: number, body: Record<string, unknown>, origin = "https://menu-leve.pages.dev"): Response {
  // Fetch forbids a response body for 204/304. Browsers send OPTIONS preflight
  // requests to these functions before invoking the authenticated POST.
  const responseBody = status === 204 || status === 304 ? null : JSON.stringify(body);
  return new Response(responseBody, {
    status,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export async function getSignedInUser(request: Request) {
  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!token || !url || !anonKey) return null;
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.118.0");
  const userClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data, error } = await userClient.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

export async function getAdminClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) throw new PayPalApiError("The billing database is not configured.", 503);
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2.118.0");
  return createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function isAllowedOrigin(request: Request, origin: string): boolean {
  return request.headers.get("Origin") === origin;
}
