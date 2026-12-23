import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "Unauthorized" }, 401);

  const caller = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: authError } = await caller.auth.getUser();
  if (authError || !user || user.app_metadata?.role !== "owner") return json({ error: "Owner access required" }, 403);

  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
  const body = await req.json();
  const action = body.action;

  if (action === "create") {
    const code = String(body.code ?? "").trim().toUpperCase();
    const name = String(body.name ?? "").trim();
    const password = String(body.password ?? "");
    if (!/^[A-Z0-9_-]{2,24}$/.test(code) || !name || password.length < 10) {
      return json({ error: "รหัสสาขาต้องเป็น A-Z/0-9 และรหัสผ่านเริ่มต้นอย่างน้อย 10 ตัวอักษร" }, 400);
    }
    const loginEmail = `${code.toLowerCase()}@lucky.ais-shop.local`;
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email: loginEmail, password, email_confirm: true,
      app_metadata: { role: "branch", location_code: code },
      user_metadata: { display_name: name, must_change_password: true },
    });
    if (createError || !created.user) return json({ error: createError?.message ?? "Create account failed" }, 400);
    const { data: location, error: locationError } = await admin.from("locations").insert({
      code, name, login_email: loginEmail, auth_user_id: created.user.id,
    }).select().single();
    if (locationError) {
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: locationError.message }, 400);
    }
    const { error: profileError } = await admin.from("user_profiles").insert({
      user_id: created.user.id, location_id: location.id, display_name: name,
    });
    if (profileError) {
      await admin.from("locations").delete().eq("id", location.id);
      await admin.auth.admin.deleteUser(created.user.id);
      return json({ error: profileError.message }, 400);
    }
    return json({ location });
  }

  if (action === "update") {
    const id = String(body.id ?? "");
    const code = String(body.code ?? "").trim().toUpperCase();
    const name = String(body.name ?? "").trim();
    const is_active = Boolean(body.is_active);
    const { data: location, error } = await admin.from("locations")
      .update({ code, name, is_active, updated_at: new Date().toISOString() })
      .eq("id", id).select().single();
    if (error) return json({ error: error.message }, 400);
    if (location.auth_user_id) {
      await admin.auth.admin.updateUserById(location.auth_user_id, {
        app_metadata: { role: "branch", location_code: code },
        user_metadata: { display_name: name },
      });
      await admin.from("user_profiles").update({ display_name: name }).eq("user_id", location.auth_user_id);
    }
    return json({ location });
  }

  if (action === "reset_password") {
    const id = String(body.id ?? "");
    const password = String(body.password ?? "");
    if (password.length < 10) return json({ error: "Password ต้องมีอย่างน้อย 10 ตัวอักษร" }, 400);
    const { data: loc, error } = await admin.from("locations").select("auth_user_id").eq("id", id).single();
    if (error || !loc?.auth_user_id) return json({ error: "Location account not found" }, 404);
    const { error: updateError } = await admin.auth.admin.updateUserById(loc.auth_user_id, {
      password, user_metadata: { must_change_password: true },
    });
    if (updateError) return json({ error: updateError.message }, 400);
    return json({ ok: true });
  }

  if (action === "delete") {
    const id = String(body.id ?? "");
    const { data: loc, error } = await admin.from("locations").select("*").eq("id", id).single();
    if (error || !loc) return json({ error: "Location not found" }, 404);
    // Preserve inventory as historical records; detach location reference and retain branch text.
    await admin.from("lucky_numbers").update({ location_id: null }).eq("location_id", id);
    await admin.from("user_profiles").delete().eq("location_id", id);
    const { error: deleteLocationError } = await admin.from("locations").delete().eq("id", id);
    if (deleteLocationError) return json({ error: deleteLocationError.message }, 400);
    if (loc.auth_user_id) await admin.auth.admin.deleteUser(loc.auth_user_id);
    return json({ ok: true, archived_inventory: true });
  }

  return json({ error: "Unknown action" }, 400);
});
