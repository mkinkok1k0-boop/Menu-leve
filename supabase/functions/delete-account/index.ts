import { createClient } from "https://esm.sh/@supabase/supabase-js@2.118.0";

const appOrigin = Deno.env.get("APP_ORIGIN") || "https://menu-leve.pages.dev";
const corsHeaders = {
  "Access-Control-Allow-Origin": appOrigin || "null",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

Deno.serve(async (request) => {
  if (!appOrigin) {
    return new Response(JSON.stringify({ error: "The account-deletion function is not configured." }), {
      status: 503, headers: corsHeaders
    });
  }
  if (request.headers.get("Origin") !== appOrigin) {
    return new Response(JSON.stringify({ error: "Origin is not allowed." }), {
      status: 403, headers: corsHeaders
    });
  }
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: corsHeaders });
  }

  const authorization = request.headers.get("Authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!token || !url || !anonKey || !serviceKey) {
    return new Response(JSON.stringify({ error: "Authentication or server configuration is missing." }), {
      status: 401, headers: corsHeaders
    });
  }

  const userClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data: userData, error: userError } = await userClient.auth.getUser(token);
  if (userError || !userData.user) {
    return new Response(JSON.stringify({ error: "The sign-in session is invalid or expired." }), {
      status: 401, headers: corsHeaders
    });
  }

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: subscriptions, error: subscriptionError } = await admin
    .from("subscriptions")
    .select("status,current_period_end")
    .eq("user_id", userData.user.id)
    .in("status", ["active", "past_due", "pending"])
    .limit(1);
  if (subscriptionError) {
    return new Response(JSON.stringify({ error: "Could not verify subscription status. Try again later." }), {
      status: 503, headers: corsHeaders
    });
  }
  if (subscriptions?.some((subscription) => {
    if (subscription.status !== "active") return true;
    return !subscription.current_period_end || new Date(subscription.current_period_end) > new Date();
  })) {
    return new Response(JSON.stringify({ error: "Cancel or resolve the subscription before deleting this account." }), {
      status: 409, headers: corsHeaders
    });
  }

  const { error: deletionError } = await admin.auth.admin.deleteUser(userData.user.id);
  if (deletionError) {
    return new Response(JSON.stringify({ error: "Account deletion failed. Contact support before retrying." }), {
      status: 500, headers: corsHeaders
    });
  }
  return new Response(JSON.stringify({ deleted: true }), { status: 200, headers: corsHeaders });
});
